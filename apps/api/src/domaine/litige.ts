import { StatutReservation } from '@bougna/shared';
import { jourLocal } from './temps';

/**
 * Un problème se signale du jour du départ au jour du retour, jusqu'à minuit. Le
 * retour compte à la date où le loueur l'a confirmé, même en avance ou en retard.
 */
export function litigePossible(
  {
    statut,
    dateDebut,
    retourLe,
  }: { statut: StatutReservation; dateDebut: Date; retourLe: Date | null },
  maintenant: Date,
): boolean {
  switch (statut) {
    case StatutReservation.CONFIRMEE:
      return jourLocal(maintenant) >= jourLocal(dateDebut);
    case StatutReservation.EN_COURS:
      return true;
    case StatutReservation.TERMINEE:
      return retourLe !== null && jourLocal(maintenant) === jourLocal(retourLe);
    default:
      return false;
  }
}
