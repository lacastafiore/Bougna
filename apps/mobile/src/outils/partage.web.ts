import type { ActionExport, ResultatExport } from './partage.types';

export const ACTIONS_EXPORT: readonly ActionExport[] = ['enregistrer'];

/** Navigateur : téléchargement habituel. */
export async function exporterCsv(
  _action: ActionExport,
  nom: string,
  contenu: string,
): Promise<ResultatExport> {
  const adresse = URL.createObjectURL(new Blob([contenu], { type: 'text/csv;charset=utf-8' }));
  const lien = document.createElement('a');
  lien.href = adresse;
  lien.download = nom;
  lien.click();
  // Laisse au navigateur le temps de commencer la lecture.
  setTimeout(() => URL.revokeObjectURL(adresse), 10_000);
  return 'fait';
}
