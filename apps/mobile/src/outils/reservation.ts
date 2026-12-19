import type {
  PolitiqueAnnulation,
  ReponseReservation,
  StatutPaiement,
  StatutReservation,
} from '@bougna/shared';
import { jourLocal } from './dates';

export type TonStatut = 'succes' | 'attente' | 'info' | 'erreur' | 'neutre';

export const TONS_RESERVATION: Record<StatutReservation, TonStatut> = {
  EN_ATTENTE_PAIEMENT: 'attente',
  EN_ATTENTE_LOUEUR: 'attente',
  CONFIRMEE: 'succes',
  EN_COURS: 'info',
  TERMINEE: 'neutre',
  ANNULEE_CLIENT: 'neutre',
  ANNULEE_LOUEUR: 'erreur',
  ANNULEE_ADMIN: 'erreur',
  REFUSEE: 'erreur',
  EXPIREE: 'neutre',
  EN_LITIGE: 'erreur',
};

/** Demande envoyée sur le téléphone, sans réponse de l'opérateur pour l'instant. */
export const enAttenteOperateur = (statut: StatutPaiement | undefined): boolean =>
  statut === 'INITIE' || statut === 'EN_ATTENTE_CONFIRMATION';

/** Fins sans location : on propose de chercher un autre véhicule (10.3). */
export const estSansSuite = (statut: StatutReservation): boolean =>
  ['ANNULEE_CLIENT', 'ANNULEE_LOUEUR', 'ANNULEE_ADMIN', 'REFUSEE', 'EXPIREE'].includes(statut);

export const estAnnulable = (statut: StatutReservation): boolean =>
  ['EN_ATTENTE_PAIEMENT', 'EN_ATTENTE_LOUEUR', 'CONFIRMEE'].includes(statut);

/** US-LOU-05 : le client confirme la remise du véhicule à partir du jour du départ. */
export function remise(
  { statut, debut, etatsDesLieux }: ReponseReservation,
  maintenant: Date,
): 'non' | 'a_confirmer' | 'confirmee' {
  if (statut !== 'CONFIRMEE' || jourLocal(maintenant) < jourLocal(debut)) return 'non';
  const depart = etatsDesLieux.find(({ type }) => type === 'DEPART');
  return depart?.confirmeClientLe ? 'confirmee' : 'a_confirmer';
}

/** Somme rendue au client, et si elle est déjà partie. */
export function remboursement({
  statut,
  montantRembourse,
  montantTotal,
  paiement,
}: ReponseReservation): { montant: number; fait: boolean } | null {
  const fait = paiement?.statut === 'REMBOURSE' || paiement?.statut === 'REMBOURSE_PARTIEL';
  // Débit confirmé après l'expiration : tout est rendu, sans décompte d'annulation.
  const tardif = statut === 'EXPIREE' && (fait || paiement?.statut === 'REUSSI');
  const montant = montantRembourse ?? (tardif ? montantTotal : 0);
  return montant > 0 ? { montant, fait } : null;
}

export type LignePolitique =
  | { cas: 'avant' | 'apres' | 'toujours'; heures: number; pct: number }
  | { cas: 'entre'; heures: number; jusqua: number; pct: number };

/** Paliers de 10.4, du plus long délai au plus court, prêts à être mis en phrases. */
export function lignesPolitique(politique: PolitiqueAnnulation): LignePolitique[] {
  return politique.map(({ delaiMinHeures, remboursementPct: pct }, i): LignePolitique => {
    const precedent = politique[i - 1]?.delaiMinHeures;
    if (precedent === undefined) {
      return { cas: delaiMinHeures === 0 ? 'toujours' : 'avant', heures: delaiMinHeures, pct };
    }
    return delaiMinHeures === 0
      ? { cas: 'apres', heures: precedent, pct }
      : { cas: 'entre', heures: precedent, jusqua: delaiMinHeures, pct };
  });
}
