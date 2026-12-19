/** Les montants sont des entiers XAF (10.2) : toute autre valeur est un bug. */
export function verifierMontant(montant: number, nom = 'montant'): void {
  if (!Number.isSafeInteger(montant) || montant < 0) {
    throw new RangeError(`${nom} doit être un entier XAF positif ou nul, reçu : ${montant}`);
  }
}

/**
 * Pourcentage d'un montant, arrondi au franc le plus proche. Le taux (deux
 * décimales au plus, comme en base) est converti en entier pour éviter les
 * erreurs de calcul en virgule flottante.
 */
export function pourcentage(montant: number, taux: number): number {
  verifierMontant(montant);
  if (!(taux >= 0 && taux <= 100)) {
    throw new RangeError(`Le taux doit être compris entre 0 et 100, reçu : ${taux}`);
  }
  return Math.round((montant * Math.round(taux * 100)) / 10_000);
}
