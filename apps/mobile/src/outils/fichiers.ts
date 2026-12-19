import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { EST_WEB } from './config';

export interface FichierChoisi {
  uri: string;
  nom: string;
  type: string;
  taille?: number;
  /** Fichier du navigateur, absent sur le téléphone. */
  web?: File;
}

const IMAGES = ['image/jpeg', 'image/png', 'image/webp'];
const PDF = 'application/pdf';

/** « Compatible » : les photos HEIC de l'iPhone sont converties en JPEG. */
const OPTIONS_IMAGE: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  quality: 0.8,
  exif: false,
  preferredAssetRepresentationMode:
    ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
};

const lireImages = ({ canceled, assets }: ImagePicker.ImagePickerResult): FichierChoisi[] =>
  (canceled ? [] : (assets ?? [])).map((image) => ({
    uri: image.uri,
    nom: image.fileName ?? 'photo.jpg',
    type: image.mimeType ?? 'image/jpeg',
    taille: image.fileSize,
    web: image.file,
  }));
const lireImage = (resultat: ImagePicker.ImagePickerResult): FichierChoisi | null =>
  lireImages(resultat)[0] ?? null;

/** Renvoie « refuse » si l'utilisateur interdit l'appareil photo. */
export async function prendrePhoto(): Promise<FichierChoisi | null | 'refuse'> {
  const { granted } = await ImagePicker.requestCameraPermissionsAsync();
  if (!granted) return 'refuse';
  return lireImage(await ImagePicker.launchCameraAsync(OPTIONS_IMAGE));
}

export const choisirImage = async () =>
  lireImage(await ImagePicker.launchImageLibraryAsync(OPTIONS_IMAGE));

/** Plusieurs photos d'un coup, pour une annonce. */
export const choisirImages = async (maximum: number): Promise<FichierChoisi[]> =>
  lireImages(
    await ImagePicker.launchImageLibraryAsync({
      ...OPTIONS_IMAGE,
      allowsMultipleSelection: maximum > 1,
      selectionLimit: maximum,
      orderedSelection: true,
    }),
  );

/** Sur le web, un seul bouton propose les images et le PDF. */
export async function choisirDocument(): Promise<FichierChoisi | null> {
  const { canceled, assets } = await DocumentPicker.getDocumentAsync({
    type: EST_WEB ? [...IMAGES, PDF] : PDF,
    copyToCacheDirectory: true,
    base64: false,
  });
  const document = canceled ? undefined : assets?.[0];
  return document
    ? {
        uri: document.uri,
        nom: document.name,
        type: document.mimeType ?? PDF,
        taille: document.size,
        web: document.file,
      }
    : null;
}

export function ajouterFichier(formulaire: FormData, champ: string, fichier: FichierChoisi): void {
  if (fichier.web) {
    formulaire.append(champ, fichier.web, fichier.nom);
    return;
  }
  // Forme propre à React Native : le fichier est lu depuis son adresse.
  const { uri, nom: name, type } = fichier;
  formulaire.append(champ, { uri, name, type } as unknown as Blob);
}
