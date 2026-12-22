import { type PolitiqueAnnulation, StatutReservation } from '@bougna/shared';
import { pourcentage } from './argent';
import { repartir, type Repartition } from './commission';
import { HEURE_MS } from './temps';

export interface Decompte extends Repartition {
  remboursementPct: number;
  montantRembourse: number;
}

function decompter(montantTotal: number, remboursementPct: number, taux: number): Decompte {
  const montantRembourse = pourcentage(montantTotal, remboursementPct);
  return {
    remboursementPct,
    montantRembourse,
    ...repartir(montantTotal - montantRembourse, taux),
  };
}

/**
 * Annulation par le client (10.4) : le premier palier atteint s'applique, et la
 * part conservée est partagée entre le loueur et Bougna. Après l'heure de début
 * (non-présentation), c'est le dernier palier, à 0 h, qui compte.
 */
export function annulationClient(entree: {
  montantTotal: number;
  tauxCommission: number;
  debut: Date;
  maintenant: Date;
  politique: PolitiqueAnnulation;
}): Decompte {
  const { montantTotal, tauxCommission, debut, maintenant, politique } = entree;
  const delaiHeures = Math.max(0, (debut.getTime() - maintenant.getTime()) / HEURE_MS);
  const palier = politique.find(({ delaiMinHeures }) => delaiHeures >= delaiMinHeures);
  if (!palier) throw new Error("La politique d'annulation ne couvre pas ce délai");
  return decompter(montantTotal, palier.remboursementPct, tauxCommission);
}

/**
 * Annulation exceptionnelle par Bougna, absence du client comprise (arbitrage
 * ÉTAPE 4) : l'administrateur choisit la part remboursée.
 */
export function annulationAdmin(entree: {
  montantTotal: number;
  tauxCommission: number;
  remboursementPct: number;
}): Decompte {
  return decompter(entree.montantTotal, entree.remboursementPct, entree.tauxCommission);
}

/**
 * Remboursement intégral : demande annulée avant la réponse du loueur, annulation
 * par le loueur (10.4), refus ou absence de réponse à une demande (10.3).
 */
export function remboursementIntegral(montantTotal: number): Decompte {
  return decompter(montantTotal, 100, 0);
}

export type PenaliteLoueur = 'AVERTISSEMENT' | 'SUSPENSION';

/**
 * `nombre` d'annulations ou d'avertissements, celui en cours compris : suspension au
 * 3e cas par défaut (10.4).
 */
export function penaliteLoueur(nombre: number, seuilSuspension: number): PenaliteLoueur {
  return nombre >= seuilSuspension ? 'SUSPENSION' : 'AVERTISSEMENT';
}

/**
 * Montant dû au loueur pour une réservation (10.5, US-ADM-04). Tant que la prise
 * en charge n'est pas confirmée, les fonds restent en séquestre ; un litige gèle
 * le versement. `partLoueurAnnulation` vient du décompte d'annulation.
 */
export function montantAVerser(reservation: {
  statut: StatutReservation;
  montantLoueur: number;
  partLoueurAnnulation?: number;
}): number {
  switch (reservation.statut) {
    case StatutReservation.EN_COURS:
    case StatutReservation.TERMINEE:
      return reservation.montantLoueur;
    case StatutReservation.ANNULEE_CLIENT:
    case StatutReservation.ANNULEE_ADMIN:
      return reservation.partLoueurAnnulation ?? 0;
    default:
      return 0;
  }
}

/**
 * Ce que Bougna garde vraiment : la commission prévue, ou sa part après annulation.
 * null tant que rien n'est acquis (non payée, pas encore acceptée, en litige).
 */
export function commissionReelle(reservation: {
  statut: StatutReservation;
  montantTotal: number;
  montantCommission: number;
  montantRembourse: number | null;
  partLoueurAnnulation: number | null;
}): number | null {
  const { montantTotal, montantRembourse, partLoueurAnnulation } = reservation;
  switch (reservation.statut) {
    case StatutReservation.CONFIRMEE:
    case StatutReservation.EN_COURS:
    case StatutReservation.TERMINEE:
      return reservation.montantCommission;
    case StatutReservation.EN_ATTENTE_PAIEMENT:
    case StatutReservation.EN_ATTENTE_LOUEUR:
    case StatutReservation.EN_LITIGE:
      return null;
    default:
      // Sans décompte, la réservation n'a jamais été payée.
      return montantRembourse === null || partLoueurAnnulation === null
        ? 0
        : montantTotal - montantRembourse - partLoueurAnnulation;
  }
}

/** Part rendue au client, retrouvée depuis le décompte figé ; null sans annulation. */
export function partRemboursee(montantTotal: number, montantRembourse: number | null) {
  if (montantRembourse === null || montantTotal === 0) return null;
  return Math.round((montantRembourse * 100) / montantTotal);
}
