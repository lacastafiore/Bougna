import { pourcentage } from './argent';

export interface Repartition {
  montantCommission: number;
  montantLoueur: number;
}

/** Le taux propre au loueur l'emporte sur le taux global, même s'il vaut 0 (10.2). */
export function tauxApplicable(tauxGlobal: number, tauxSpecifique?: number | null): number {
  return tauxSpecifique ?? tauxGlobal;
}

/**
 * Commission = montant × taux ; le loueur reçoit le reste. La somme des deux
 * parts est donc toujours exactement égale au montant.
 */
export function repartir(montant: number, taux: number): Repartition {
  const montantCommission = pourcentage(montant, taux);
  return { montantCommission, montantLoueur: montant - montantCommission };
}
