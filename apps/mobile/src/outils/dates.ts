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
