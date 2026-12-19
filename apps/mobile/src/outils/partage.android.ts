import { File, Paths } from 'expo-file-system';
import { ResultCode, startActivityAsync } from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';
import type { ActionExport, ResultatExport } from './partage.types';

/** Le partage d'Android ne sait qu'envoyer : enregistrer et ouvrir sont des actions à part. */
export const ACTIONS_EXPORT: readonly ActionExport[] = ['enregistrer', 'ouvrir', 'partager'];

const TYPE = 'text/csv';
const LECTURE_AUTORISEE = 1; // Intent.FLAG_GRANT_READ_URI_PERMISSION

export async function exporterCsv(
  action: ActionExport,
  nom: string,
  contenu: string,
): Promise<ResultatExport> {
  if (action === 'enregistrer') return enregistrer(nom, contenu);
  const fichier = new File(Paths.cache, nom);
  await fichier.write(contenu);
  if (action === 'ouvrir') return ouvrir(fichier);
  await Sharing.shareAsync(fichier.uri, { mimeType: TYPE });
  return 'fait';
}

/** L'utilisateur choisit le dossier dans l'écran d'Android ; aucune permission n'est demandée. */
async function enregistrer(nom: string, contenu: string): Promise<ResultatExport> {
  const { resultCode, data } = await startActivityAsync('android.intent.action.CREATE_DOCUMENT', {
    type: TYPE,
    category: 'android.intent.category.OPENABLE',
    extra: { 'android.intent.extra.TITLE': nom },
  });
  if (resultCode !== ResultCode.Success || !data) return 'annule';
  await new File(data).write(contenu);
  return 'fait';
}

async function ouvrir(fichier: File): Promise<ResultatExport> {
  try {
    await startActivityAsync('android.intent.action.VIEW', {
      data: fichier.contentUri,
      type: TYPE,
      flags: LECTURE_AUTORISEE,
    });
    return 'fait';
  } catch {
    return 'sans_application';
  }
}
