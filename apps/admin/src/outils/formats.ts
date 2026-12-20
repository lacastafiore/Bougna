import { FUSEAU_HORAIRE } from '@bougna/shared';

const jour = new Intl.DateTimeFormat('fr-FR', {
  timeZone: FUSEAU_HORAIRE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
const instant = new Intl.DateTimeFormat('fr-FR', {
  timeZone: FUSEAU_HORAIRE,
  dateStyle: 'medium',
  timeStyle: 'short',
});
const nombre = new Intl.NumberFormat('fr-FR');

/** Toujours à l'heure de Libreville (RG-06). « 27/07/2026 » */
export const formaterJour = (date: string): string => jour.format(new Date(date));
/** « 27 juil. 2026, 09:00 » */
export const formaterInstant = (date: string): string => instant.format(new Date(date));
export const formaterNombre = (valeur: number): string => nombre.format(valeur);
export const formaterMontant = (montant: number): string => `${nombre.format(montant)}\u00a0FCFA`;

/** Premier ou dernier instant d'un jour de Libreville (UTC+1, sans heure d'été). */
export const debutDuJour = (jour: string) => new Date(`${jour}T00:00:00+01:00`).toISOString();
export const finDuJour = (jour: string) => new Date(`${jour}T23:59:59.999+01:00`).toISOString();

export const initiales = (nom: string): string =>
  nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((mot) => mot[0]?.toUpperCase())
    .join('');

/** Le lien signé garde l'extension choisie par l'API d'après le contenu du fichier. */
export const estPdf = (url: string): boolean => new URL(url).pathname.endsWith('.pdf');

/** Sans accent ni majuscule : « Citroën » se trouve aussi en tapant « citroen ». */
export const simplifier = (texte: string) =>
  texte
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
