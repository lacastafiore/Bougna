import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  ACCESSOIRES_SECURITE,
  Carburant,
  type ConfirmationDepart,
  type Controle,
  DOCUMENTS_VEHICULE,
  type EtatDepartSaisi,
  type EtatDesLieuxSaisi,
  type PhotoEtatSaisie,
  type ReponseReservation,
  StatutReservation,
  TypeEtatDesLieux,
} from '@bougna/shared';
import { conflit, introuvable, invalide } from '../commun/erreurs';
import { jourLocal } from '../domaine/temps';
import { TRANSITIONS_RESERVATION, verifierTransition } from '../domaine/transitions';
import type { Prisma } from '../generated/prisma/client';
import { ParametresService } from '../parametres/parametres.service';
import { cleMiniature, convertirImage, TYPE_IMAGE } from '../stockage/images';
import { StockageService } from '../stockage/stockage.service';
import { DocumentsService } from '../utilisateurs/documents.service';
import {
  accesLoueur,
  accesPartie,
  changerStatutReservation,
  type Reservation,
  variablesReservation,
} from './reservation';
import { ReservationsService } from './reservations.service';

const { DEPART, RETOUR } = TypeEtatDesLieux;

const trouverEtat = ({ etatsDesLieux }: Reservation, type: TypeEtatDesLieux) =>
  etatsDesLieux.find((etat) => etat.type === type);

/** Points contrôlés, avec le nom des équipements tel qu'il est dans l'annonce ce jour-là. */
function figerControles(
  { papiers, accessoires, equipements }: EtatDepartSaisi,
  annonces: Reservation['vehicule']['equipements'],
): Controle[] {
  return [
    ...DOCUMENTS_VEHICULE.map((code) => ({
      groupe: 'PAPIERS' as const,
      code,
      libelle: null,
      present: papiers.includes(code),
    })),
    ...ACCESSOIRES_SECURITE.map((code) => ({
      groupe: 'SECURITE' as const,
      code,
      libelle: null,
      present: accessoires.includes(code),
    })),
    ...annonces.map(({ equipement: { id, libelle } }) => ({
      groupe: 'EQUIPEMENTS' as const,
      code: id,
      libelle,
      present: equipements.includes(id),
    })),
  ];
}

/**
 * US-LOU-05 et 10.5. Au départ, le loueur remplit l'état des lieux, puis le client
 * le contrôle et l'accepte : la location commence et le séquestre est levé.
 */
@Injectable()
export class EtatsDesLieuxService {
  constructor(
    private readonly reservations: ReservationsService,
    private readonly parametres: ParametresService,
    private readonly stockage: StockageService,
    private readonly documents: DocumentsService,
  ) {}

  /** Rempli à nouveau, l'état des lieux remplace le précédent : le client doit le revoir. */
  async etablirDepart(
    loueurId: string,
    id: string,
    saisie: EtatDepartSaisi,
  ): Promise<ReponseReservation> {
    await this.reservations.agir(id, accesLoueur(loueurId), async (tx, reservation) => {
      this.exigerDepart(reservation);
      const { vehicule, clientId } = reservation;
      const { kilometrage, niveauCarburant, prochaineVidangeKm, defauts, remarques } = saisie;
      if (prochaineVidangeKm === undefined && vehicule.carburant !== Carburant.ELECTRIQUE) {
        throw invalide('VIDANGE_MANQUANTE', 'Indiquez le kilométrage de la prochaine vidange.');
      }
      const photos = trouverEtat(reservation, DEPART)?.photos ?? [];
      if (defauts && !photos.some(({ auteurId }) => auteurId === loueurId)) {
        throw conflit('PHOTO_MANQUANTE', 'Ajoutez au moins une photo des défauts signalés.');
      }
      await this.enregistrer(tx, id, DEPART, {
        kilometrage,
        niveauCarburant,
        prochaineVidangeKm: prochaineVidangeKm ?? null,
        controles: figerControles(saisie, vehicule.equipements),
        defauts,
        remarques: remarques || null,
        demandeCorrection: null,
        confirmeLoueurLe: new Date(),
      });
      const variables = variablesReservation(reservation);
      return { messages: [[clientId, 'ETAT_DES_LIEUX_PRET', variables]] };
    });
    return this.reservations.lire(loueurId, id);
  }

  async accepterDepart(
    clientId: string,
    id: string,
    { etatVuLe, remarques }: ConfirmationDepart,
  ): Promise<ReponseReservation> {
    await this.reservations.agir(id, { clientId }, async (tx, reservation) => {
      this.exigerDepart(reservation);
      const { confirmeLoueurLe } = this.exigerEtatPret(reservation);
      if (confirmeLoueurLe.getTime() !== etatVuLe.getTime()) {
        throw conflit('ETAT_MODIFIE', "L'état des lieux a changé. Relisez-le avant d'accepter.");
      }
      await this.enregistrer(tx, id, DEPART, {
        remarquesClient: remarques || null,
        confirmeClientLe: new Date(),
      });
      await changerStatutReservation(tx, reservation, StatutReservation.EN_COURS, {
        auteurId: clientId,
      });
      return { messages: [] };
    });
    return this.reservations.lire(clientId, id);
  }

  /** Désaccord : le loueur corrige, puis le client contrôle à nouveau. */
  async demanderCorrection(
    clientId: string,
    id: string,
    motif: string,
  ): Promise<ReponseReservation> {
    await this.reservations.agir(id, { clientId }, async (tx, reservation) => {
      this.exigerDepart(reservation);
      this.exigerEtatPret(reservation);
      await this.enregistrer(tx, id, DEPART, { demandeCorrection: motif, confirmeLoueurLe: null });
      const variables = { ...variablesReservation(reservation), motif };
      return { messages: [[reservation.loueurId, 'ETAT_DES_LIEUX_A_CORRIGER', variables]] };
    });
    return this.reservations.lire(clientId, id);
  }

  async confirmerRetour(
    loueurId: string,
    id: string,
    { kilometrage, niveauCarburant, remarques }: EtatDesLieuxSaisi,
  ): Promise<ReponseReservation> {
    await this.reservations.agir(id, accesLoueur(loueurId), async (tx, reservation) => {
      await changerStatutReservation(tx, reservation, StatutReservation.TERMINEE, {
        auteurId: loueurId,
      });
      await this.enregistrer(tx, id, RETOUR, {
        kilometrage,
        niveauCarburant,
        remarques,
        confirmeLoueurLe: new Date(),
      });
      const variables = variablesReservation(reservation);
      return { messages: [[reservation.clientId, 'RETOUR_CONFIRME', variables]] };
    });
    return this.reservations.lire(loueurId, id);
  }

  async ajouterPhoto(
    utilisateurId: string,
    id: string,
    { type, legende }: PhotoEtatSaisie,
    contenu: Buffer,
  ): Promise<ReponseReservation> {
    const max = (await this.parametres.lire())['etat_des_lieux.photos_max'];
    const format = await this.documents.controlerFichier(contenu);
    if (format.extension === 'pdf') {
      throw invalide('FORMAT_FICHIER', 'Formats acceptés : JPEG, PNG ou WebP.');
    }
    // L'accès est contrôlé avant de convertir l'image.
    await this.reservations.lire(utilisateurId, id);
    const { grande, miniature } = await convertirImage(contenu);
    const cle = `etats-des-lieux/${id}/${randomUUID()}.webp`;
    try {
      await this.stockage.deposerPrive(cle, grande, TYPE_IMAGE);
      await this.stockage.deposerPrive(cleMiniature(cle), miniature, TYPE_IMAGE);
      await this.reservations.agir(id, accesPartie(utilisateurId), async (tx, reservation) => {
        this.exigerPhotosModifiables(reservation, type, utilisateurId);
        const photos = trouverEtat(reservation, type)?.photos ?? [];
        if (photos.filter(({ auteurId }) => auteurId === utilisateurId).length >= max) {
          throw conflit('TROP_DE_PHOTOS', `Vous pouvez ajouter ${max} photos au maximum.`, { max });
        }
        const etat = await this.toucherPhotos(tx, reservation, type, utilisateurId);
        await tx.etatDesLieuxPhoto.create({
          data: { etatDesLieuxId: etat.id, auteurId: utilisateurId, cle, legende: legende || null },
        });
        return { messages: [] };
      });
    } catch (erreur) {
      await this.supprimerFichiers(cle);
      throw erreur;
    }
    return this.reservations.lire(utilisateurId, id);
  }

  /** Chacun ne retire que ses propres photos, et seulement avant l'accord final. */
  async supprimerPhoto(
    utilisateurId: string,
    id: string,
    photoId: string,
  ): Promise<ReponseReservation> {
    const cles: string[] = [];
    await this.reservations.agir(id, accesPartie(utilisateurId), async (tx, reservation) => {
      const etat = reservation.etatsDesLieux.find(({ photos }) =>
        photos.some((photo) => photo.id === photoId && photo.auteurId === utilisateurId),
      );
      const photo = etat?.photos.find((p) => p.id === photoId);
      if (!etat || !photo) throw introuvable('Photo introuvable.');
      this.exigerPhotosModifiables(reservation, etat.type, utilisateurId);
      await this.toucherPhotos(tx, reservation, etat.type, utilisateurId);
      await tx.etatDesLieuxPhoto.delete({ where: { id: photoId } });
      cles.push(photo.cle);
      return { messages: [] };
    });
    for (const cle of cles) await this.supprimerFichiers(cle);
    return this.reservations.lire(utilisateurId, id);
  }

  private exigerDepart({ statut, dateDebut }: Reservation): void {
    verifierTransition(TRANSITIONS_RESERVATION, statut, StatutReservation.EN_COURS);
    if (jourLocal(new Date()) < jourLocal(dateDebut)) {
      throw conflit('TROP_TOT', 'La prise en charge se confirme le jour du départ.');
    }
  }

  private exigerEtatPret(reservation: Reservation): { confirmeLoueurLe: Date } {
    const confirmeLoueurLe = trouverEtat(reservation, DEPART)?.confirmeLoueurLe;
    if (!confirmeLoueurLe) {
      throw conflit('ETAT_ATTENDU', "Le loueur doit d'abord remplir l'état des lieux.");
    }
    return { confirmeLoueurLe };
  }

  private exigerPhotosModifiables(
    reservation: Reservation,
    type: TypeEtatDesLieux,
    utilisateurId: string,
  ): void {
    const estLoueur = reservation.loueurId === utilisateurId;
    if (type === DEPART) {
      this.exigerDepart(reservation);
      if (!estLoueur) this.exigerEtatPret(reservation);
    } else if (!estLoueur || reservation.statut !== StatutReservation.EN_COURS) {
      throw conflit('PHOTOS_FERMEES', 'Les photos de cet état des lieux ne changent plus.');
    }
  }

  /** Une photo du loueur change ce que le client a sous les yeux : il doit le revoir. */
  private toucherPhotos(
    tx: Prisma.TransactionClient,
    { id, loueurId }: Reservation,
    type: TypeEtatDesLieux,
    utilisateurId: string,
  ) {
    return this.enregistrer(
      tx,
      id,
      type,
      utilisateurId === loueurId ? { confirmeLoueurLe: null } : {},
    );
  }

  private enregistrer(
    tx: Prisma.TransactionClient,
    reservationId: string,
    type: TypeEtatDesLieux,
    data: Omit<Prisma.EtatDesLieuxUncheckedCreateInput, 'reservationId' | 'type' | 'photos'>,
  ) {
    return tx.etatDesLieux.upsert({
      where: { reservationId_type: { reservationId, type } },
      create: { ...data, reservationId, type },
      update: data,
    });
  }

  private async supprimerFichiers(cle: string): Promise<void> {
    await this.stockage.supprimerPrive(cle);
    await this.stockage.supprimerPrive(cleMiniature(cle));
  }
}
