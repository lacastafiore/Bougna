import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Téléphone : le fichier est proposé aux autres applications (Fichiers, email, tableur). */
export async function partagerCsv(nom: string, contenu: string): Promise<void> {
  const fichier = new File(Paths.cache, nom);
  await fichier.write(contenu);
  await Sharing.shareAsync(fichier.uri, {
    mimeType: 'text/csv',
    UTI: 'public.comma-separated-values-text',
  });
}
