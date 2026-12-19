import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { ActionExport, ResultatExport } from './partage.types';

/** iPhone : la feuille de partage propose déjà d'enregistrer et d'ouvrir le fichier. */
export const ACTIONS_EXPORT: readonly ActionExport[] = ['partager'];

export async function exporterCsv(
  _action: ActionExport,
  nom: string,
  contenu: string,
): Promise<ResultatExport> {
  const fichier = new File(Paths.cache, nom);
  await fichier.write(contenu);
  await Sharing.shareAsync(fichier.uri, {
    mimeType: 'text/csv',
    UTI: 'public.comma-separated-values-text',
  });
  return 'fait';
}
