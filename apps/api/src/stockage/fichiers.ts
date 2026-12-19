/** Plafond technique ; la vraie limite est le paramètre document.taille_max_mo. */
export const TAILLE_MAX_OCTETS = 20 * 1024 * 1024;

export interface FormatFichier {
  extension: string;
  type: string;
}

const commencePar = (contenu: Buffer, octets: number[], position = 0) =>
  octets.every((octet, i) => contenu[position + i] === octet);

/**
 * Reconnaît un fichier à son contenu, pas au type annoncé par l'application,
 * qui peut être faux. Formats admis : image ou PDF (US-LOU-01).
 */
export function detecterFormat(contenu: Buffer): FormatFichier | null {
  if (commencePar(contenu, [0xff, 0xd8, 0xff])) return { extension: 'jpg', type: 'image/jpeg' };
  if (commencePar(contenu, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { extension: 'png', type: 'image/png' };
  }
  if (contenu.toString('latin1', 0, 4) === 'RIFF' && contenu.toString('latin1', 8, 12) === 'WEBP') {
    return { extension: 'webp', type: 'image/webp' };
  }
  if (contenu.toString('latin1', 0, 5) === '%PDF-') {
    return { extension: 'pdf', type: 'application/pdf' };
  }
  return null;
}
