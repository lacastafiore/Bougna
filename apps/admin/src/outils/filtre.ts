import { schemaId } from '@bougna/shared';

export interface Filtre<S extends string> {
  statut: S;
  page: number;
  dossier: string | null;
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
    dossier: dossier.success ? dossier.data : null,
  };
}

/** Adresse du filtre : « précédent » revient à la liste, et un dossier se partage entre agents. */
export function ecrireFiltre<S extends string>(
  { statut, page, dossier }: Filtre<S>,
  parDefaut: S,
): string {
  const parametres = new URLSearchParams();
  if (statut !== parDefaut) parametres.set('statut', statut);
  if (page > 1) parametres.set('page', String(page));
  if (dossier) parametres.set('dossier', dossier);
  return parametres.size ? `?${parametres}` : '?';
}
