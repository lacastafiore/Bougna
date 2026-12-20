import { schemaId, schemaJour } from '@bougna/shared';

export interface Filtre<S extends string> {
  statut: S;
  page: number;
  dossier: string | null;
  /** Période, en jours de Libreville. Une recherche, elle, n'est jamais dans l'adresse. */
  du?: string;
  au?: string;
}

/** Lit l'adresse de la page ; une valeur inconnue est ignorée. */
export function lireFiltre<S extends string>(
  parametres: URLSearchParams,
  statuts: readonly [S, ...S[]],
): Filtre<S> {
  const page = Number(parametres.get('page'));
  const dossier = schemaId.safeParse(parametres.get('dossier'));
  return {
    statut: statuts.find((statut) => statut === parametres.get('statut')) ?? statuts[0],
    page: Number.isInteger(page) && page > 0 ? page : 1,
    du: schemaJour.safeParse(parametres.get('du')).data,
    au: schemaJour.safeParse(parametres.get('au')).data,
    dossier: dossier.success ? dossier.data : null,
  };
}

/** Adresse du filtre : « précédent » revient à la liste, et un dossier se partage entre agents. */
export function ecrireFiltre<S extends string>(
  { statut, page, dossier, du, au }: Filtre<S>,
  parDefaut: S,
): string {
  const parametres = new URLSearchParams();
  if (statut !== parDefaut) parametres.set('statut', statut);
  if (du) parametres.set('du', du);
  if (au) parametres.set('au', au);
  if (page > 1) parametres.set('page', String(page));
  if (dossier) parametres.set('dossier', dossier);
  return parametres.size ? `?${parametres}` : '?';
}
