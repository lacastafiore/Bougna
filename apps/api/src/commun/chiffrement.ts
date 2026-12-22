import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ENV, type Env } from '../config/env';

const VERSION = 'v1';

/**
 * Chiffre en AES-256-GCM les numéros d'encaissement (US-LOU-06) et les secrets de
 * double authentification. Le contexte (le compte) est authentifié : une valeur
 * recopiée sur un autre compte ne se déchiffre pas.
 */
@Injectable()
export class ChiffrementService {
  private readonly cle: Buffer;
  private readonly cleEmpreinte: Buffer;

  constructor(@Inject(ENV) env: Env) {
    const deriver = (usage: string) =>
      Buffer.from(hkdfSync('sha256', env.CHIFFREMENT_SECRET, '', usage, 32));
    this.cle = deriver('bougna:moyen-encaissement');
    this.cleEmpreinte = deriver('bougna:empreinte-compte');
  }

  /** Même valeur, même empreinte, sans pouvoir revenir à la valeur sans le secret. */
  empreinte(valeur: string): string {
    return createHmac('sha256', this.cleEmpreinte).update(valeur).digest('base64url');
  }

  chiffrer(clair: string, contexte: string): string {
    const iv = randomBytes(12);
    const chiffreur = createCipheriv('aes-256-gcm', this.cle, iv).setAAD(Buffer.from(contexte));
    const contenu = Buffer.concat([chiffreur.update(clair, 'utf8'), chiffreur.final()]);
    return [VERSION, iv, chiffreur.getAuthTag(), contenu]
      .map((partie) => (typeof partie === 'string' ? partie : partie.toString('base64url')))
      .join('.');
  }

  dechiffrer(chiffre: string, contexte: string): string {
    const [version, ...parties] = chiffre.split('.');
    const [iv, etiquette, contenu] = parties.map((partie) => Buffer.from(partie, 'base64url'));
    if (version !== VERSION || !iv || !etiquette || !contenu) {
      throw new Error('Valeur chiffrée illisible');
    }
    const dechiffreur = createDecipheriv('aes-256-gcm', this.cle, iv, { authTagLength: 16 })
      .setAAD(Buffer.from(contexte))
      .setAuthTag(etiquette);
    return Buffer.concat([dechiffreur.update(contenu), dechiffreur.final()]).toString('utf8');
  }
}
