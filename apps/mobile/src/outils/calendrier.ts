import type { ReponseCalendrier } from '@bougna/shared';
import { ajouterJours, jourLocal, versInstant } from './dates';

type Plage = { debut: string; fin: string };

/** Jours entiers, bornes comprises. */
export interface JoursChoisis {
  premier: string;
  dernier: string;
}

/** Un blocage couvre toujours des journées entières, à l'heure de Libreville. */
export const versPlage = ({ premier, dernier }: JoursChoisis): Plage => ({
  debut: versInstant(premier, 0).toISOString(),
  fin: versInstant(ajouterJours(dernier, 1), 0).toISOString(),
});

export const versJours = ({ debut, fin }: Plage): JoursChoisis => ({
  premier: jourLocal(debut),
  // Une plage qui finit à minuit ne touche pas le jour suivant.
  dernier: jourLocal(new Date(Date.parse(fin) - 1)),
});

/** Ce qui occupe un jour, même en partie. */
export function lireJour(jour: string, { reservations, blocages }: ReponseCalendrier) {
  const touche = (plage: Plage) => {
    const { premier, dernier } = versJours(plage);
    return premier <= jour && jour <= dernier;
  };
  return { reservations: reservations.filter(touche), blocages: blocages.filter(touche) };
}

export function estLibre(jour: string, calendrier: ReponseCalendrier): boolean {
  const { reservations, blocages } = lireJour(jour, calendrier);
  return reservations.length === 0 && blocages.length === 0;
}

/**
 * Premier toucher : un jour. Deuxième : toute la plage, si elle est libre dans le
 * mois affiché. L'API refuse de toute façon une période déjà réservée.
 */
export function choisirJour(
  actuels: JoursChoisis | null,
  jour: string,
  calendrier: ReponseCalendrier,
): JoursChoisis {
  const seul = { premier: jour, dernier: jour };
  if (!actuels || actuels.premier !== actuels.dernier || !estLibre(jour, calendrier)) return seul;
  const depart = actuels.premier;
  const plage =
    jour < depart ? { premier: jour, dernier: depart } : { premier: depart, dernier: jour };
  for (let j = plage.premier; j <= plage.dernier; j = ajouterJours(j, 1)) {
    if (!estLibre(j, calendrier)) return seul;
  }
  return plage;
}
