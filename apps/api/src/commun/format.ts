import { FUSEAU_HORAIRE } from '@bougna/shared';

const nombre = new Intl.NumberFormat('fr-FR');
const instant = new Intl.DateTimeFormat('fr-FR', {
  timeZone: FUSEAU_HORAIRE,
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
});

/** Textes des messages : espaces simples, lisibles sur tous les téléphones. */
const simplifier = (texte: string) => texte.replace(/[\u00a0\u202f]/g, ' ');

export const formaterMontant = (montant: number) => simplifier(`${nombre.format(montant)} FCFA`);

/** Heure de Libreville (RG-06). */
export const formaterInstant = (date: Date) => simplifier(instant.format(date));

/** « 2026-07-31 09:00 », que les tableurs reconnaissent comme une date. */
export const dateTableur = new Intl.DateTimeFormat('sv-SE', {
  timeZone: FUSEAU_HORAIRE,
  dateStyle: 'short',
  timeStyle: 'short',
});

/** Au-delà, l'export est refusé. */
export const EXPORT_MAX = 10_000;

/**
 * Cellule CSV. Une valeur saisie par un utilisateur ne doit pas être prise pour
 * une formule par le tableur.
 */
function cellule(valeur: string | number | null): string {
  if (valeur === null) return '';
  if (typeof valeur === 'number') return String(valeur);
  const sure = /^[=+\-@\t\r]/.test(valeur) ? `'${valeur}` : valeur;
  return `"${sure.replace(/"/g, '""')}"`;
}

/** Point-virgule et BOM : s'ouvre directement dans un Excel français. */
export function versCsv(lignes: readonly (readonly (string | number | null)[])[]): string {
  return `\ufeff${lignes.map((ligne) => ligne.map(cellule).join(';')).join('\r\n')}\r\n`;
}
