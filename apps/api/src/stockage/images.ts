import sharp from 'sharp';
import { invalide } from '../commun/erreurs';

const COTE_MAX = 1600;
const COTE_MINIATURE = 480;
/** Refuse les images piégées : petit fichier, immense une fois décodé. */
const PIXELS_MAX = 50_000_000;
export const TYPE_IMAGE = 'image/webp';

export const cleMiniature = (cle: string) => cle.replace(/\.webp$/, '-miniature.webp');

/**
 * Deux tailles en WebP, légères pour les connexions mobiles (section 20). Les
 * métadonnées, dont la position GPS de prise de vue, ne sont pas conservées.
 */
export async function convertirImage(
  contenu: Buffer,
): Promise<{ grande: Buffer; miniature: Buffer }> {
  const redimensionner = (cote: number) =>
    sharp(contenu, { limitInputPixels: PIXELS_MAX })
      .rotate()
      .resize({ width: cote, height: cote, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
  try {
    return {
      grande: await redimensionner(COTE_MAX),
      miniature: await redimensionner(COTE_MINIATURE),
    };
  } catch {
    throw invalide('PHOTO_ILLISIBLE', 'Cette photo est illisible ou trop grande.');
  }
}
