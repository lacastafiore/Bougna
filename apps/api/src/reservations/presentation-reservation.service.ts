import { Injectable } from '@nestjs/common';
import {
  type ReponseReservation,
  type ReponseResumeReservation,
  schemaPolitiqueAnnulation,
} from '@bougna/shared';
import { PresentationService } from '../vehicules/presentation.service';
import { type Reservation, STATUTS_CONFIRMES } from './reservation';

/** Met les réservations au format de l'API, selon la partie qui les regarde. */
@Injectable()
export class PresentationReservationService {
  constructor(private readonly vehicules: PresentationService) {}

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

  resumer(reservation: Reservation, vuePar: 'client' | 'loueur'): ReponseResumeReservation {
    const { client, loueur, statut, montantLoueur } = reservation;
    const confirmee = STATUTS_CONFIRMES.includes(statut);
    const autre = vuePar === 'client' ? loueur : client;
    return {
      ...this.base(reservation),
      vuePar,
      contact: {
        nom: vuePar === 'client' ? this.nomLoueur(reservation) : `${client.prenom} ${client.nom}`,
        telephone: confirmee && !autre.deletedAt ? autre.telephone : null,
      },
      montantLoueur: vuePar === 'loueur' ? montantLoueur : null,
    };
  }

  /** Adresse, immatriculation et position : le client ne les a qu'après confirmation. */
  detailler(reservation: Reservation, vuePar: 'client' | 'loueur'): ReponseReservation {
    const { vehicule, paiements, etatsDesLieux, statut } = reservation;
    const devoile = vuePar === 'loueur' || STATUTS_CONFIRMES.includes(statut);
    const [paiement] = paiements;
    return {
      ...this.resumer(reservation, vuePar),
      lieuPrise: reservation.lieuPrise,
      lieuRetour: reservation.lieuRetour,
      montantLocation: reservation.montantLocation,
      montantOptions: reservation.montantOptions,
      caution: reservation.caution,
      immatriculation: devoile ? vehicule.immatriculation : null,
      adresse: devoile ? vehicule.adresse : null,
      position: devoile ? { latitude: vehicule.latitude, longitude: vehicule.longitude } : null,
      politiqueAnnulation: schemaPolitiqueAnnulation.parse(reservation.politiqueAnnulation),
      motifAnnulation: reservation.motifAnnulation,
      montantRembourse: reservation.montantRembourse,
      montantCommission: vuePar === 'loueur' ? reservation.montantCommission : null,
      partLoueurAnnulation: vuePar === 'loueur' ? reservation.partLoueurAnnulation : null,
      etatsDesLieux: etatsDesLieux.map((etat) => ({
        type: etat.type,
        kilometrage: etat.kilometrage,
        niveauCarburant: etat.niveauCarburant,
        remarques: etat.remarques,
        confirmeClientLe: etat.confirmeClientLe?.toISOString() ?? null,
        confirmeLoueurLe: etat.confirmeLoueurLe?.toISOString() ?? null,
      })),
      paiement: paiement ? { id: paiement.id, statut: paiement.statut } : null,
    };
  }
}
