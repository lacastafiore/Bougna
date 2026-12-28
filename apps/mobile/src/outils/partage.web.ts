import type { ActionExport, FichierExporte, ResultatExport } from './partage.types';

export const ACTIONS_EXPORT: readonly ActionExport[] = ['enregistrer'];

/** Navigateur : téléchargement habituel. */
export async function exporterFichier(
  _action: ActionExport,
  { nom, type, contenu }: FichierExporte,
): Promise<ResultatExport> {
  const adresse = URL.createObjectURL(new Blob([contenu], { type: `${type};charset=utf-8` }));
  const lien = document.createElement('a');
  lien.href = adresse;
  lien.download = nom;
  lien.click();
  // Laisse au navigateur le temps de commencer la lecture.
  setTimeout(() => URL.revokeObjectURL(adresse), 10_000);
  return 'fait';
}
