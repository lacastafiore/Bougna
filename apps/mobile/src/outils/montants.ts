const nombre = new Intl.NumberFormat('fr-FR');

/** « 45 000 FCFA », avec des espaces insécables que toutes les polices affichent. */
export const formaterMontant = (montant: number): string =>
  `${nombre.format(montant).replace(/\s/g, '\u00a0')}\u00a0FCFA`;
