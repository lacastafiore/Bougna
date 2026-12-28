const nombre = new Intl.NumberFormat('fr-FR');

/** « 45 000 FCFA », avec des espaces insécables que toutes les polices affichent. */
export const formaterMontant = (montant: number): string =>
  `${nombre.format(montant).replace(/\s/g, '\u00a0')}\u00a0FCFA`;

/** « 85 k », « 1,2 M » : repère d'un graphique, à côté du montant exact. */
export function formaterMontantCourt(montant: number): string {
  const [diviseur, unite] = montant >= 999_500 ? [1_000_000, 'M'] : [1_000, 'k'];
  if (montant < 1_000) return String(montant);
  const valeur = (montant / diviseur).toLocaleString('fr-FR', {
    maximumFractionDigits: unite === 'M' ? 1 : 0,
  });
  return `${valeur}\u00a0${unite}`;
}
