import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Codes à usage unique des applications d'authentification (RFC 6238), avec les
 * réglages que toutes acceptent : SHA-1, 6 chiffres, 30 secondes.
 */
const PAS_SECONDES = 30;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** Base 32 (RFC 4648) sans remplissage : le format attendu par ces applications. */
export function base32(octets: Uint8Array): string {
  let bits = '';
  for (const octet of octets) bits += octet.toString(2).padStart(8, '0');
  return (bits.match(/.{1,5}/g) ?? [])
    .map((groupe) => ALPHABET[parseInt(groupe.padEnd(5, '0'), 2)])
    .join('');
}

function depuisBase32(texte: string): Buffer {
  let bits = '';
  for (const lettre of texte) bits += ALPHABET.indexOf(lettre).toString(2).padStart(5, '0');
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((octet) => parseInt(octet, 2)));
}

const pasDe = (instant: Date) => Math.floor(instant.getTime() / 1000 / PAS_SECONDES);

function codeDuPas(secret: string, pas: number): string {
  const compteur = Buffer.alloc(8);
  compteur.writeBigUInt64BE(BigInt(pas));
  const empreinte = createHmac('sha1', depuisBase32(secret)).update(compteur).digest();
  const debut = (empreinte.at(-1) ?? 0) & 0x0f;
  const nombre = empreinte.readUInt32BE(debut) & 0x7fffffff;
  return String(nombre % 1_000_000).padStart(6, '0');
}

export const codeTotp = (secret: string, instant: Date) => codeDuPas(secret, pasDe(instant));

/**
 * Pas de temps auquel correspond le code, ou null. Un pas d'écart est toléré, pour une
 * horloge décalée ou un code saisi à la dernière seconde. `dernierPas` est celui du
 * dernier code accepté : un code ne sert qu'une fois.
 */
export function verifierTotp(
  secret: string,
  code: string,
  maintenant: Date,
  dernierPas = 0,
): number | null {
  const actuel = pasDe(maintenant);
  for (const pas of [actuel, actuel - 1, actuel + 1]) {
    const attendu = Buffer.from(codeDuPas(secret, pas));
    const recu = Buffer.from(code);
    if (pas > dernierPas && recu.length === attendu.length && timingSafeEqual(recu, attendu)) {
      return pas;
    }
  }
  return null;
}

/** Adresse lue par l'application dans le QR code. */
export function adresseTotp(secret: string, compte: string): string {
  const parametres = new URLSearchParams({ secret, issuer: 'Bougna' });
  return `otpauth://totp/Bougna:${encodeURIComponent(compte)}?${parametres}`;
}
