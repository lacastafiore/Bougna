/** « 14051992 » devient « 14/05/1992 » pendant la saisie. */
export function formaterSaisieDate(saisie: string): string {
  const chiffres = saisie.replace(/\D/g, '').slice(0, 8);
  return [chiffres.slice(0, 2), chiffres.slice(2, 4), chiffres.slice(4)].filter(Boolean).join('/');
}

/** JJ/MM/AAAA vers AAAA-MM-JJ ; null si la date n'existe pas. */
export function versIso(saisie: string): string | null {
  const [, jour, mois, annee] = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(saisie) ?? [];
  if (!jour || !mois || !annee || Number(annee) < 1900) return null;
  const iso = `${annee}-${mois}-${jour}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(iso) ? iso : null;
}

/** AAAA-MM-JJ vers JJ/MM/AAAA. */
export function depuisIso(iso: string | null): string {
  return iso ? iso.slice(0, 10).split('-').reverse().join('/') : '';
}

/** Libreville est à UTC+1 toute l'année, sans heure d'été (RG-06). */
const DECALAGE_MS = 60 * 60_000;
const JOUR_MS = 24 * 60 * 60_000;

/** Les dates sont toujours affichées à l'heure de Libreville, où que soit le téléphone. */
const local = (instant: Date | string) => new Date(new Date(instant).getTime() + DECALAGE_MS);

/** AAAA-MM-JJ à Libreville. */
export const jourLocal = (instant: Date | string): string =>
  local(instant).toISOString().slice(0, 10);
export const heureLocale = (instant: Date | string): number => local(instant).getUTCHours();

/** Heure ronde : 48 h et une milliseconde feraient 3 jours facturés. */
export const versInstant = (jour: string, heure: number): Date =>
  new Date(Date.parse(`${jour}T00:00:00Z`) + heure * 60 * 60_000 - DECALAGE_MS);

export const ajouterJours = (jour: string, nombre: number): string =>
  new Date(Date.parse(`${jour}T00:00:00Z`) + nombre * JOUR_MS).toISOString().slice(0, 10);

export const formaterHeure = (heure: number): string => `${String(heure).padStart(2, '0')}:00`;

function formateur(options: Intl.DateTimeFormatOptions) {
  const format = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...options });
  return (instant: Date | string) => format.format(local(instant));
}
/** « 31 juil. » */
export const formaterJour = formateur({ day: 'numeric', month: 'short' });
const jourAbrege = formateur({ weekday: 'short', day: 'numeric', month: 'short' });
/** « 09:05 » */
export const formaterMoment = formateur({ hour: '2-digit', minute: '2-digit' });
/** « ven. 31 juil. à 09:00 » */
export const formaterInstant = (instant: Date | string): string =>
  `${jourAbrege(instant)} à ${formaterMoment(instant)}`;
export const formaterPeriode = (debut: string, fin: string): string =>
  `${formaterJour(debut)} → ${formaterJour(fin)}`;
const moisLong = formateur({ month: 'long', year: 'numeric' });
/** « juillet 2026 », pour un mois AAAA-MM. */
export const formaterMois = (mois: string): string => moisLong(versInstant(`${mois}-01`, 0));
const moisCourt = formateur({ month: 'short' });
/** « nov. », pour un mois AAAA-MM. */
export const formaterMoisCourt = (mois: string): string => moisCourt(versInstant(`${mois}-01`, 0));
const jourComplet = formateur({ weekday: 'long', day: 'numeric', month: 'long' });
export const formaterJourComplet = (jour: string): string => jourComplet(versInstant(jour, 0));

export const decalerMois = (mois: string, nombre: number): string => {
  const [annee = 0, numero = 1] = mois.split('-').map(Number);
  return new Date(Date.UTC(annee, numero - 1 + nombre, 1)).toISOString().slice(0, 7);
};

/** Semaines d'un mois AAAA-MM, du lundi au dimanche ; null hors du mois. */
export function semainesDuMois(mois: string): (string | null)[][] {
  const premier = `${mois}-01`;
  const decalage = (new Date(`${premier}T00:00:00Z`).getUTCDay() + 6) % 7;
  const fin = `${decalerMois(mois, 1)}-01`;
  const semaines: (string | null)[][] = [];
  for (let lundi = ajouterJours(premier, -decalage); lundi < fin; lundi = ajouterJours(lundi, 7)) {
    const semaine = Array.from({ length: 7 }, (_, i) => ajouterJours(lundi, i));
    semaines.push(semaine.map((jour) => (jour.startsWith(mois) ? jour : null)));
  }
  return semaines;
}
