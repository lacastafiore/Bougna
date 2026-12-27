import type { Boite, Carburant, TRIS_RECHERCHE } from '@bougna/shared';
import type { Periode } from './periode';

export type Tri = (typeof TRIS_RECHERCHE)[number];

export type Lieu =
  | { type: 'ville'; villeId: string; zoneId?: string }
  | { type: 'position'; lat: number; lng: number; rayon: number };

export interface Filtres {
  categorieId?: string;
  boite?: Boite;
  carburant?: Carburant;
  places?: number;
  prixMin?: number;
  prixMax?: number;
  noteMin?: number;
}

export interface Criteres {
  lieu: Lieu;
  periode: Periode;
  filtres: Filtres;
  tri: Tri;
}

/** Plafond de l'API. */
const RAYON_MAX_KM = 200;

/** Rayons proposés autour du rayon par défaut des paramètres. */
export const rayonsProposes = (defaut: number): number[] =>
  [Math.max(1, Math.round(defaut / 2)), defaut, defaut * 2, defaut * 5].filter(
    (rayon, i, tous) => rayon <= RAYON_MAX_KM && tous.indexOf(rayon) === i,
  );

export const elargir = (rayon: number): number => Math.min(RAYON_MAX_KM, rayon * 2);

export const nombreFiltres = (filtres: Filtres): number =>
  Object.values(filtres).filter((valeur) => valeur !== undefined).length;

/** Critères au format de GET /vehicles/search. */
export function versParametres({ lieu, periode, filtres, tri }: Criteres): string {
  const { type: _type, ...endroit } = lieu;
  return Object.entries({ ...endroit, ...periode, ...filtres, tri })
    .filter(([, valeur]) => valeur !== undefined)
    .map(([cle, valeur]) => `${cle}=${encodeURIComponent(String(valeur))}`)
    .join('&');
}
