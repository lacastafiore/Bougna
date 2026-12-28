import { FUSEAU_HORAIRE } from '@bougna/shared';

export const MINUTE_MS = 60_000;
export const HEURE_MS = 60 * MINUTE_MS;
export const JOUR_MS = 24 * HEURE_MS;

export interface Periode {
  debut: Date;
  fin: Date;
}

const formatJour = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSEAU_HORAIRE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function ajouterMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * MINUTE_MS);
}

/** Jour calendaire à Libreville, au format AAAA-MM-JJ (RG-06). */
export function jourLocal(instant: Date): string {
  return formatJour.format(instant);
}

/** Minuit à Libreville (UTC+1 toute l'année), au début du jour de `instant`. */
export function debutDuJour(instant: Date): Date {
  return new Date(`${jourLocal(instant)}T00:00:00+01:00`);
}

/** Minuit à Libreville, à la fin d'un jour AAAA-MM-JJ. */
export function finDuJour(jour: string): Date {
  return new Date(Date.parse(`${jour}T00:00:00+01:00`) + JOUR_MS);
}

/** Samedi ou dimanche, pour un jour AAAA-MM-JJ. */
export function estWeekend(jour: string): boolean {
  const jourSemaine = new Date(`${jour}T00:00:00Z`).getUTCDay();
  return jourSemaine === 0 || jourSemaine === 6;
}

/** Nombre de jours calendaires de `de` à `a` (AAAA-MM-JJ), négatif si `a` est passé. */
export function ecartEnJours(de: string, a: string): number {
  return Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / JOUR_MS);
}

/** Années révolues entre deux jours AAAA-MM-JJ. */
export function anneesRevolues(depuis: string, jusqua: string): number {
  const annees = Number(jusqua.slice(0, 4)) - Number(depuis.slice(0, 4));
  return jusqua.slice(5) < depuis.slice(5) ? annees - 1 : annees;
}

export function verifierPeriode({ debut, fin }: Periode): void {
  if (!(fin.getTime() > debut.getTime())) {
    throw new RangeError('La fin de la période doit être postérieure au début');
  }
}
