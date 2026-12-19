import { File, FileMode, Paths } from 'expo-file-system';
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
  await remplir(new File(data), contenu);
  return 'fait';
}

/**
 * Android vient de créer le fichier, vide. On écrit directement dedans : File.write vérifie
 * d'abord qu'il existe et, si le fournisseur de documents répond mal, refuse d'écrire.
 */
async function remplir(fichier: File, contenu: string): Promise<void> {
  try {
    const acces = fichier.open(FileMode.Truncate);
    try {
      await acces.writeBytes(new TextEncoder().encode(contenu));
    } finally {
      acces.close();
    }
  } catch (directe) {
    try {
      await fichier.write(contenu);
    } catch (simple) {
      // L'écran n'affiche qu'un message général : la cause est dans la console.
      console.warn('Export CSV, écriture impossible :', String(directe), '/', String(simple));
      supprimer(fichier);
      throw simple;
    }
  }
}

/** Ne laisse pas de fichier vide derrière un échec. */
function supprimer(fichier: File): void {
  try {
    fichier.delete();
  } catch {
    // Rien de plus à faire : l'utilisateur voit déjà l'erreur d'écriture.
  }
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
