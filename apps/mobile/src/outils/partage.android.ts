import { Directory, File, Paths } from 'expo-file-system';
import { startActivityAsync } from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';
import type { ActionExport, ResultatExport } from './partage.types';

/** Le partage d'Android ne sait qu'envoyer : enregistrer et ouvrir sont des actions à part. */
export const ACTIONS_EXPORT: readonly ActionExport[] = ['enregistrer', 'ouvrir', 'partager'];

const TYPE = 'text/csv';
/** Dossier proposé en premier : Android refuse de donner accès à tout Téléchargements. */
const DOCUMENTS = 'content://com.android.externalstorage.documents/document/primary%3ADocuments';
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

/**
 * L'utilisateur choisit un dossier ; aucune permission n'est demandée. Ne pas utiliser
 * CREATE_DOCUMENT : expo-intent-launcher ne rend pas l'adresse du fichier créé.
 */
async function enregistrer(nom: string, contenu: string): Promise<ResultatExport> {
  let dossier: Directory;
  try {
    dossier = await Directory.pickDirectoryAsync(DOCUMENTS);
  } catch (erreur) {
    if (estRenoncement(erreur)) return 'annule';
    throw signaler(erreur);
  }
  let fichier: File | undefined;
  try {
    // Si le nom est déjà pris, Android numérote : « versements-bougna (1).csv ».
    fichier = dossier.createFile(nom, TYPE);
    await fichier.write(contenu);
    return 'fait';
  } catch (erreur) {
    if (fichier) supprimer(fichier);
    throw signaler(erreur);
  }
}

const estRenoncement = (erreur: unknown): boolean =>
  (erreur as { code?: unknown } | null)?.code === 'ERR_PICKER_CANCELLED' ||
  String(erreur).includes('cancelled by the user');

/** L'écran n'affiche qu'un message général : la cause est dans la console. */
function signaler(erreur: unknown): unknown {
  console.warn('Export CSV, enregistrement impossible :', String(erreur));
  return erreur;
}

/** Ne laisse pas de fichier vide derrière un échec. */
function supprimer(fichier: File): void {
  try {
    fichier.delete();
  } catch {
    // Rien de plus à faire : l'utilisateur voit déjà l'erreur d'enregistrement.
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
