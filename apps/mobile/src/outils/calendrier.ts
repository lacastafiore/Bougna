import type { ReponseCalendrier } from '@bougna/shared';
import { ajouterJours, jourLocal, versInstant } from './dates';

type Plage = { debut: string; fin: string };
type Location = Plage & Pick<ReponseCalendrier['reservations'][number], 'statut'>;
type Calendrier<R extends Location = Location> = {
  reservations: R[];
  blocages: ReponseCalendrier['blocages'];
};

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

/**
 * Ce qui occupe un jour, même en partie. Un véhicule rendu en avance est de nouveau
 * libre : une location terminée ne compte que pour les jours passés.
 */
export function lireJour<R extends Location>(
  jour: string,
  { reservations, blocages }: Calendrier<R>,
  aujourdhui: string,
) {
  const touche = (plage: Plage) => {
    const { premier, dernier } = versJours(plage);
    return premier <= jour && jour <= dernier;
  };
  return {
    reservations: reservations.filter(
      (r) => touche(r) && (r.statut !== 'TERMINEE' || jour < aujourdhui),
    ),
    blocages: blocages.filter(touche),
  };
}

export function estLibre(jour: string, calendrier: Calendrier, aujourdhui: string): boolean {
  const { reservations, blocages } = lireJour(jour, calendrier, aujourdhui);
  return reservations.length === 0 && blocages.length === 0;
}

/**
 * Premier toucher : un jour. Deuxième : toute la plage, si elle est à venir et libre
 * dans le mois affiché. Elle peut commencer un autre mois : l'API refuse de toute
 * façon une période déjà réservée.
 */
export function choisirJour(
  actuels: JoursChoisis | null,
  jour: string,
  calendrier: Calendrier,
  aujourdhui: string,
): JoursChoisis {
  const seul = { premier: jour, dernier: jour };
  if (!actuels || actuels.premier !== actuels.dernier) return seul;
  const depart = actuels.premier;
  if (jour < aujourdhui || depart < aujourdhui) return seul;
  const plage =
    jour < depart ? { premier: jour, dernier: depart } : { premier: depart, dernier: jour };
  for (let j = plage.premier; j <= plage.dernier; j = ajouterJours(j, 1)) {
    if (!estLibre(j, calendrier, aujourdhui)) return seul;
  }
  return plage;
}
