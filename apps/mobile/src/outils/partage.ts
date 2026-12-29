import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { ActionExport, FichierExporte, ResultatExport } from './partage.types';

/** iPhone : la feuille de partage propose déjà d'enregistrer et d'ouvrir le fichier. */
export const ACTIONS_EXPORT: readonly ActionExport[] = ['partager'];

/** Types d'Apple. */
const UTI = {
  'text/csv': 'public.comma-separated-values-text',
  'application/pdf': 'com.adobe.pdf',
} as const;

export async function exporterFichier(
  _action: ActionExport,
  { nom, type, contenu }: FichierExporte,
): Promise<ResultatExport> {
  const fichier = new File(Paths.cache, nom);
  await fichier.write(contenu);
  await Sharing.shareAsync(fichier.uri, { mimeType: type, UTI: UTI[type] });
  return 'fait';
}
