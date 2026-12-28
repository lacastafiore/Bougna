/** Mois de l'adresse, s'il est lisible et déjà commencé ; sinon le mois en cours. */
export const moisDemande = (demande: string | undefined, actuel: string): string =>
  demande && /^20\d{2}-(0[1-9]|1[0-2])$/.test(demande) && demande < actuel ? demande : actuel;

/** « +12 », « −20 » : le signe est toujours écrit, la couleur ne suffit pas. */
export const formaterEvolution = (pct: number): string =>
  `${pct > 0 ? '+' : pct < 0 ? '−' : ''}${Math.abs(pct)}`;

/** Part de la hauteur du graphique, de 0 à 1 ; un petit montant reste visible. */
export function hauteurBarre(montant: number, maximum: number): number {
  if (montant <= 0 || maximum <= 0) return 0;
  return Math.max(0.03, montant / maximum);
}
