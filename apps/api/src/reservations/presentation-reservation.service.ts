import { Injectable } from '@nestjs/common';
import {
  type AbsenceSignalee,
  Carburant,
  type Parametres,
  type ReponseEtatDesLieux,
  type ReponseLitige,
  type ReponsePhotoEtat,
  type ReponseReservation,
  type ReponseResumeReservation,
  schemaControle,
  schemaPolitiqueAnnulation,
  StatutAbsence,
  StatutLitige,
  StatutRemplacement,
  StatutReservation,
} from '@bougna/shared';
import { versAvisDonne, versAvisRecu } from '../avis/avis';
import { debutDeclaration } from '../domaine/absence';
import { chiffrerConditions, partRemboursee } from '../domaine/annulation';
import { dansPeriode, periodeAvis } from '../domaine/avis';
import { litigePossible } from '../domaine/litige';
import { peutEcrire } from '../domaine/messagerie';
import { cleMiniature } from '../stockage/images';
import { StockageService } from '../stockage/stockage.service';
import { PresentationService } from '../vehicules/presentation.service';
import {
  dateRetour,
  locationDiscutee,
  locationNotee,
  type Reservation,
  STATUTS_CONFIRMES,
} from './reservation';

/** Met les réservations au format de l'API, selon la partie qui les regarde. */
@Injectable()
export class PresentationReservationService {
  constructor(
    private readonly vehicules: PresentationService,
    private readonly stockage: StockageService,
  ) {}

  /** Champs communs à toutes les vues, back-office compris. */
  base(reservation: Reservation) {
    const { vehicule } = reservation;
    return {
      id: reservation.id,
      reference: reservation.reference,
      statut: reservation.statut,
      debut: reservation.dateDebut.toISOString(),
      fin: reservation.dateFin.toISOString(),
      nbJours: reservation.nbJours,
      montantTotal: reservation.montantTotal,
      vehicule: {
        id: vehicule.id,
        marque: vehicule.marque,
        modele: vehicule.modele,
        annee: vehicule.annee,
        miniature: this.vehicules.miniature(vehicule),
      },
      ville: vehicule.ville.nom,
      zone: vehicule.zone?.nom ?? null,
      expireLe: reservation.expireLe?.toISOString() ?? null,
      reponseLoueurAvant: reservation.reponseLoueurAvant?.toISOString() ?? null,
      creeeLe: reservation.createdAt.toISOString(),
    };
  }

  nomLoueur({ loueur }: Reservation): string {
    return loueur.loueurProfil?.raisonSociale ?? `${loueur.prenom} ${loueur.nom}`;
  }

  /** Nom complet de l'autre partie. */
  nomContact(reservation: Reservation, vuePar: 'client' | 'loueur'): string {
    const { client } = reservation;
    return vuePar === 'client' ? this.nomLoueur(reservation) : `${client.prenom} ${client.nom}`;
  }

  /** Messages reçus et pas encore lus. */
  nonLus({ messages, clientId, loueurId }: Reservation, vuePar: 'client' | 'loueur'): number {
    const moi = vuePar === 'client' ? clientId : loueurId;
    return messages.filter(({ auteurId }) => auteurId !== moi).length;
  }

  resumer(
    reservation: Reservation,
    vuePar: 'client' | 'loueur',
    regles: Parametres,
  ): ReponseResumeReservation {
    const { client, loueur, statut, montantLoueur, montantTotal, montantRembourse, remplacement } =
      reservation;
    const confirmee = STATUTS_CONFIRMES.includes(statut);
    const autre = vuePar === 'client' ? loueur : client;
    return {
      ...this.base(reservation),
      vuePar,
      contact: {
        nom: this.nomContact(reservation, vuePar),
        telephone: confirmee && !autre.deletedAt ? autre.telephone : null,
      },
      montantLoueur: vuePar === 'loueur' ? montantLoueur : null,
      montantRembourse,
      remboursementPct: partRemboursee(montantTotal, montantRembourse),
      partLoueurAnnulation: vuePar === 'loueur' ? reservation.partLoueurAnnulation : null,
      litigeOuvert: this.litigeOuvert(reservation),
      remplacerAvant:
        vuePar === 'client' && remplacement?.statut === StatutRemplacement.OUVERT
          ? remplacement.expireLe.toISOString()
          : null,
      avisPossible: this.avisPossible(reservation, vuePar, regles),
      noteClient:
        vuePar === 'loueur' && client.noteClient && !client.deletedAt
          ? { note: client.noteClient.toNumber(), nbAvis: client.nbAvisClient }
          : null,
    };
  }

  /** Mêmes contrôles que AvisService.donner. */
  private avisPossible(r: Reservation, vuePar: 'client' | 'loueur', regles: Parametres): boolean {
    const auteurId = vuePar === 'client' ? r.clientId : r.loueurId;
    return (
      dansPeriode(periodeAvis(locationNotee(r), regles), new Date()) &&
      !r.avis.some((avis) => avis.auteurId === auteurId || avis.visibleLe)
    );
  }

  private avis(r: Reservation, vuePar: 'client' | 'loueur', regles: Parametres) {
    const auteurId = vuePar === 'client' ? r.clientId : r.loueurId;
    const maintenant = new Date();
    const donne = r.avis.find((avis) => avis.auteurId === auteurId);
    const recu = r.avis.find((avis) => avis.auteurId !== auteurId);
    const periode = periodeAvis(locationNotee(r), regles);
    return {
      jusquAu: periode && maintenant >= periode.debut ? periode.fin.toISOString() : null,
      autreDonne: recu !== undefined,
      donne: donne ? versAvisDonne(donne, regles, maintenant) : null,
      recu: recu?.visibleLe ? versAvisRecu(recu) : null,
    };
  }

  /** Commission retenue : celle de la location, ou celle de la part gardée après annulation. */
  private commission(r: Reservation): number {
    return r.montantRembourse === null || r.partLoueurAnnulation === null
      ? r.montantCommission
      : r.montantTotal - r.montantRembourse - r.partLoueurAnnulation;
  }

  /** Les photos sont privées : seules les parties et le back-office en reçoivent les liens. */
  etatsDesLieux({ etatsDesLieux, loueurId }: Reservation): Promise<ReponseEtatDesLieux[]> {
    return Promise.all(
      etatsDesLieux.map(async (etat) => ({
        type: etat.type,
        controles: schemaControle.array().parse(etat.controles),
        defauts: etat.defauts,
        kilometrage: etat.kilometrage,
        niveauCarburant: etat.niveauCarburant,
        prochaineVidangeKm: etat.prochaineVidangeKm,
        remarques: etat.remarques,
        remarquesClient: etat.remarquesClient,
        demandeCorrection: etat.demandeCorrection,
        confirmeClientLe: etat.confirmeClientLe?.toISOString() ?? null,
        confirmeLoueurLe: etat.confirmeLoueurLe?.toISOString() ?? null,
        photos: await Promise.all(
          etat.photos.map(async (photo): Promise<ReponsePhotoEtat> => ({
            id: photo.id,
            auteur: photo.auteurId === loueurId ? 'loueur' : 'client',
            legende: photo.legende,
            url: await this.stockage.lienPrive(photo.cle),
            miniature: await this.stockage.lienPrive(cleMiniature(photo.cle)),
            date: photo.createdAt.toISOString(),
          })),
        ),
      })),
    );
  }

  private litigeOuvert({ litiges }: Reservation): boolean {
    return litiges.some(({ statut }) => statut === StatutLitige.OUVERT);
  }

  async litige(
    { clientId, loueurId }: Reservation,
    litige: Reservation['litiges'][number],
  ): Promise<ReponseLitige> {
    const partie = (auteurId: string) => (auteurId === loueurId ? 'loueur' : 'client');
    return {
      id: litige.id,
      motif: litige.motif,
      statut: litige.statut,
      auteur: partie(litige.auteurId),
      ouvertLe: litige.createdAt.toISOString(),
      issue: litige.issue,
      conclusion: litige.conclusion,
      closLe: litige.closLe?.toISOString() ?? null,
      messages: litige.messages.map(({ id, auteurId, texte, createdAt }) => ({
        id,
        // Les parties n'ont pas à connaître le nom de l'agent.
        auteur: auteurId === clientId || auteurId === loueurId ? partie(auteurId) : 'bougna',
        texte,
        date: createdAt.toISOString(),
      })),
      photos: await Promise.all(
        litige.photos.map(async (photo) => ({
          id: photo.id,
          auteur: partie(photo.auteurId),
          legende: photo.legende,
          url: await this.stockage.lienPrive(photo.cle),
          miniature: await this.stockage.lienPrive(cleMiniature(photo.cle)),
          date: photo.createdAt.toISOString(),
        })),
      ),
    };
  }

  absence({ absences: [derniere] }: Reservation): AbsenceSignalee | null {
    if (!derniere) return null;
    return {
      statut: derniere.statut,
      signaleeLe: derniere.createdAt.toISOString(),
      repondreAvant: derniere.repondreAvant.toISOString(),
      reponse: derniere.reponse,
      texte: derniere.reponseTexte,
      repondueLe: derniere.repondueLe?.toISOString() ?? null,
      motif: derniere.motif,
    };
  }

  /**
   * Un loueur ne voit que ce qui le concerne : le véhicule qu'il a proposé, et
   * l'autre réservation seulement si elle est aussi à lui. Le back-office voit tout.
   */
  remplacement({ remplacement: r, remplace, loueurId }: Reservation, vuePar?: 'client' | 'loueur') {
    const lien = (autre: { id: string; reference: string; loueurId: string } | null | undefined) =>
      autre && (vuePar !== 'loueur' || autre.loueurId === loueurId)
        ? { id: autre.id, reference: autre.reference }
        : null;
    const propose = r?.vehiculePropose;
    return {
      remplacement:
        r && (vuePar !== 'loueur' || propose)
          ? {
              statut: r.statut,
              expireLe: r.expireLe.toISOString(),
              propose: propose
                ? { id: propose.id, marque: propose.marque, modele: propose.modele }
                : null,
              nouvelle: lien(r.nouvelleReservation),
            }
          : null,
      remplace: lien(remplace?.reservation),
    };
  }

  /** Mêmes contrôles que AbsencesService.declarer. */
  private absenceDes(r: Reservation, regles: Parametres): string | null {
    const signalable =
      r.statut === StatutReservation.CONFIRMEE && r.absences[0]?.statut !== StatutAbsence.DECLAREE;
    return signalable ? debutDeclaration(r.dateDebut, regles).toISOString() : null;
  }

  /** Adresse, immatriculation et position : le client ne les a qu'après confirmation. */
  async detailler(
    reservation: Reservation,
    vuePar: 'client' | 'loueur',
    regles: Parametres,
  ): Promise<ReponseReservation> {
    const { vehicule, paiements, statut } = reservation;
    const devoile = vuePar === 'loueur' || STATUTS_CONFIRMES.includes(statut);
    const [paiement] = paiements;
    const politique = schemaPolitiqueAnnulation.parse(reservation.politiqueAnnulation);
    return {
      ...this.resumer(reservation, vuePar, regles),
      lieuPrise: reservation.lieuPrise,
      lieuRetour: reservation.lieuRetour,
      montantLocation: reservation.montantLocation,
      montantOptions: reservation.montantOptions,
      caution: reservation.caution,
      immatriculation: devoile ? vehicule.immatriculation : null,
      adresse: devoile ? vehicule.adresse : null,
      position: devoile ? { latitude: vehicule.latitude, longitude: vehicule.longitude } : null,
      politiqueAnnulation: politique,
      conditionsAnnulation: chiffrerConditions(politique, reservation),
      absence: this.absence(reservation),
      absenceDes: vuePar === 'loueur' ? this.absenceDes(reservation, regles) : null,
      ...this.remplacement(reservation, vuePar),
      motifAnnulation: reservation.motifAnnulation,
      montantCommission: vuePar === 'loueur' ? this.commission(reservation) : null,
      etatsDesLieux: await this.etatsDesLieux(reservation),
      litiges: await Promise.all(reservation.litiges.map((l) => this.litige(reservation, l))),
      litigePossible:
        !this.litigeOuvert(reservation) &&
        litigePossible(
          { statut, dateDebut: reservation.dateDebut, retourLe: dateRetour(reservation) },
          new Date(),
        ),
      aControler: {
        equipements: vehicule.equipements.map(({ equipement: { id, libelle } }) => ({
          id,
          libelle,
        })),
        vidange: vehicule.carburant !== Carburant.ELECTRIQUE,
      },
      paiement: paiement ? { id: paiement.id, statut: paiement.statut } : null,
      messagerie: {
        accessible:
          reservation.dernierMessageLe !== null ||
          peutEcrire(locationDiscutee(reservation), regles, new Date()),
        nonLus: this.nonLus(reservation, vuePar),
      },
      avis: this.avis(reservation, vuePar, regles),
    };
  }
}
