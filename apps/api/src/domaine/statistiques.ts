import { StatutAnnonce, StatutDocument } from '@bougna/shared';
import { fusionnerPeriodes } from './disponibilite';
import { ecartEnJours, JOUR_MS, jourLocal, type Periode } from './temps';

/** Nombre de mois du graphique des revenus, celui affiché compris. */
export const MOIS_GRAPHIQUE = 6;

/** Mois à Libreville, au format AAAA-MM. */
export const moisLocal = (instant: Date): string => jourLocal(instant).slice(0, 7);

export function decalerMois(mois: string, nombre: number): string {
  const [annee = 0, numero = 1] = mois.split('-').map(Number);
  return new Date(Date.UTC(annee, numero - 1 + nombre, 1)).toISOString().slice(0, 7);
}

const debutMois = (mois: string) => new Date(`${mois}-01T00:00:00+01:00`);

/** Du 1er à minuit au 1er du mois suivant, à Libreville. */
export const bornesMois = (mois: string): Periode => ({
  debut: debutMois(mois),
  fin: debutMois(decalerMois(mois, 1)),
});

/** Le mois demandé et ceux d'avant, du plus ancien au plus récent. */
export const derniersMois = (mois: string, nombre: number): string[] =>
  Array.from({ length: nombre }, (_, i) => decalerMois(mois, i - nombre + 1));

/** Écart avec le mois d'avant, en % ; null quand il n'y a rien à comparer. */
export function evolution(montant: number, precedent: number): number | null {
  return precedent > 0 ? Math.round(((montant - precedent) * 100) / precedent) : null;
}

export interface ChangementStatut {
  ancien: StatutAnnonce | null;
  nouveau: StatutAnnonce;
  date: Date;
}

/**
 * Périodes où l'annonce était publiée, d'après son historique. Avant le premier
 * changement, elle avait l'ancien statut de celui-ci.
 */
export function periodesPubliees(entree: {
  creation: Date;
  statut: StatutAnnonce;
  changements: readonly ChangementStatut[];
  maintenant: Date;
}): Periode[] {
  const { creation, maintenant } = entree;
  const changements = [...entree.changements].sort((a, b) => +a.date - +b.date);
  const premier = changements[0];
  let statut = premier ? premier.ancien : entree.statut;
  let debut = creation;
  const periodes: Periode[] = [];
  const clore = (fin: Date) => {
    if (statut === StatutAnnonce.PUBLIEE && fin > debut) periodes.push({ debut, fin });
  };
  for (const { nouveau, date } of changements) {
    clore(date);
    statut = nouveau;
    debut = date;
  }
  clore(maintenant);
  return periodes;
}

/** Parties des périodes qui tombent entre les bornes, réunies sans doublon. */
function couper(periodes: readonly Periode[], { debut, fin }: Periode): Periode[] {
  return fusionnerPeriodes(
    periodes
      .map((p) => ({ debut: p.debut > debut ? p.debut : debut, fin: p.fin < fin ? p.fin : fin }))
      .filter((p) => p.fin > p.debut),
  );
}

const duree = (periodes: readonly Periode[]) =>
  periodes.reduce((total, { debut, fin }) => total + (fin.getTime() - debut.getTime()), 0);

/** Durées en millisecondes, à additionner entre véhicules avant d'arrondir. */
export interface Occupation {
  loue: number;
  louable: number;
}

/**
 * Temps loué, sur le temps où le véhicule pouvait l'être : publié et non bloqué. Une
 * location compte toujours comme louable, même si l'annonce a été mise en pause depuis.
 */
export function calculerOccupation(entree: {
  bornes: Periode;
  locations: readonly Periode[];
  publications: readonly Periode[];
  blocages: readonly Periode[];
}): Occupation {
  const { bornes } = entree;
  if (bornes.fin <= bornes.debut) return { loue: 0, louable: 0 };
  const locations = couper(entree.locations, bornes);
  const ouvert = couper([...entree.publications, ...locations], bornes);
  const blocages = couper(entree.blocages, bornes);
  const blocagesHorsLocation = duree(fusionnerPeriodes([...blocages, ...locations]));
  const fermeOuBloque = duree(fusionnerPeriodes([...blocages, ...ouvert]));
  const loue = duree(locations);
  // Ouvert et non bloqué = (ouvert ou bloqué) − (bloqué, hors location).
  return { loue, louable: fermeOuBloque - (blocagesHorsLocation - loue) };
}

export const additionner = (occupations: readonly Occupation[]): Occupation =>
  occupations.reduce(
    (total, { loue, louable }) => ({
      loue: total.loue + loue,
      louable: total.louable + louable,
    }),
    { loue: 0, louable: 0 },
  );

/** Un temps non nul s'affiche toujours comme un jour au moins. */
const enJours = (ms: number) => (ms > 0 ? Math.max(1, Math.round(ms / JOUR_MS)) : 0);

/** `taux` vaut null quand le véhicule n'était pas à louer. */
export function presenterOccupation({ loue, louable }: Occupation) {
  return {
    taux: louable > 0 ? Math.round((loue * 100) / louable) : null,
    joursLoues: enJours(loue),
    joursLouables: enJours(louable),
  };
}

export interface PapierSuivi {
  statut: StatutDocument;
  /** AAAA-MM-JJ, dernier jour de validité inclus. */
  dateExpiration: string | null;
}

/**
 * Un papier (toutes ses versions) à renouveler : expiré, ou bientôt. null s'il est
 * en règle, ou si une nouvelle version attend déjà la décision de Bougna.
 */
export function papierARenouveler(
  versions: readonly PapierSuivi[],
  aujourdhui: string,
  delaiJours: number,
): { dateExpiration: string; expire: boolean } | null {
  if (versions.some(({ statut }) => statut === StatutDocument.EN_ATTENTE)) return null;
  const derniere = versions
    .filter(({ statut }) => statut === StatutDocument.VALIDE || statut === StatutDocument.EXPIRE)
    .flatMap(({ dateExpiration }) => dateExpiration ?? [])
    .sort()
    .at(-1);
  if (!derniere || ecartEnJours(aujourdhui, derniere) > delaiJours) return null;
  return { dateExpiration: derniere, expire: derniere < aujourdhui };
}
