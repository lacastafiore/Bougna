import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { IncomingHttpHeaders } from 'node:http';
import { Inject, Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { API_PREFIX, PrestatairePaiement } from '@bougna/shared';
import { z } from 'zod';
import { ENV, type Env } from '../config/env';
import {
  type OperationPaiement,
  PaymentProvider,
  type ResultatPaiement,
  type ResultatTransfert,
  SignatureInvalide,
  type WebhookPaiement,
} from './prestataire';

export const EN_TETE_SIGNATURE = 'x-mock-signature';
const TOLERANCE_SECONDES = 5 * 60;
/** Temps que met le « client » à valider sur son téléphone. */
const DELAI_VALIDATION_MS = 5_000;

const schemaWebhook = z.object({
  idEvenement: z.string().min(1).max(200),
  reference: z.uuid(),
  referenceExterne: z.string().min(1).max(200),
  etat: z.enum(['REUSSI', 'ECHOUE']),
  montant: z.int().nonnegative(),
});

type Scenario = 'SUCCES' | 'ECHEC' | 'MUET' | 'ABANDON';

/** Les derniers chiffres du numéro choisissent le scénario de test. */
function scenario(telephone: string): Scenario {
  if (telephone.endsWith('00')) return 'ECHEC';
  if (telephone.endsWith('98')) return 'MUET';
  if (telephone.endsWith('99')) return 'ABANDON';
  return 'SUCCES';
}

const empreinte = (texte: string) =>
  createHash('sha256').update(texte).digest('base64url').slice(0, 22);

/**
 * Bac à sable : aucun argent ne circule. Numéros de test du payeur :
 * - …00 : refusé (solde insuffisant) ;
 * - …98 : payé, mais sans webhook (le résultat vient de la vérification) ;
 * - …99 : jamais validé, la réservation expire ;
 * - tout autre numéro : payé après quelques secondes.
 * Un versement vers un numéro finissant par 00 échoue.
 *
 * L'état tient dans la référence externe : il survit à un redémarrage.
 */
@Injectable()
export class PrestataireMock extends PaymentProvider implements OnApplicationShutdown {
  readonly nom = PrestatairePaiement.MOCK;
  private readonly logger = new Logger('PaiementSimulé');
  private readonly envois = new Set<NodeJS.Timeout>();

  constructor(@Inject(ENV) private readonly env: Env) {
    super();
    if (env.NODE_ENV === 'production') {
      this.logger.warn('Paiements simulés : aucun argent ne circule.');
    }
  }

  async initier({
    reference,
    montant,
    telephone,
  }: Parameters<PaymentProvider['initier']>[0]): ReturnType<PaymentProvider['initier']> {
    const cas = scenario(telephone);
    const referenceExterne = ['MOCK', cas, Date.now(), montant, empreinte(reference)].join('.');
    if (cas === 'SUCCES' || cas === 'ECHEC') this.programmer({ reference, referenceExterne });
    return { etat: 'EN_ATTENTE', referenceExterne };
  }

  async verifier({ referenceExterne }: OperationPaiement): Promise<ResultatPaiement> {
    const [prefixe, cas, creeLe, montant] = referenceExterne?.split('.') ?? [];
    if (prefixe !== 'MOCK') return { etat: 'INCONNU', montant: 0, referenceExterne };
    const enAttente = cas === 'ABANDON' || Date.now() - Number(creeLe) < DELAI_VALIDATION_MS;
    return {
      etat: enAttente ? 'EN_ATTENTE' : cas === 'ECHEC' ? 'ECHOUE' : 'REUSSI',
      montant: Number(montant),
      referenceExterne,
    };
  }

  async rembourser({
    reference,
  }: Parameters<PaymentProvider['rembourser']>[0]): Promise<ResultatTransfert> {
    return { etat: 'EFFECTUE', referenceExterne: `MOCK.RMB.${empreinte(reference)}` };
  }

  async verser({
    reference,
    numero,
  }: Parameters<PaymentProvider['verser']>[0]): Promise<ResultatTransfert> {
    return numero.endsWith('00')
      ? { etat: 'ECHOUE', raison: 'Compte destinataire refusé' }
      : { etat: 'EFFECTUE', referenceExterne: `MOCK.VRS.${empreinte(reference)}` };
  }

  lireWebhook(corps: Buffer, entetes: IncomingHttpHeaders): WebhookPaiement {
    const [horodatage = '', signature = ''] = String(entetes[EN_TETE_SIGNATURE] ?? '').split('.');
    const recue = Buffer.from(signature, 'base64url');
    const attendue = this.calculerSignature(horodatage, corps);
    const ageSecondes = Math.abs(Date.now() / 1000 - Number(horodatage));
    if (
      recue.length !== attendue.length ||
      !timingSafeEqual(recue, attendue) ||
      !(ageSecondes <= TOLERANCE_SECONDES)
    ) {
      throw new SignatureInvalide();
    }
    return schemaWebhook.parse(JSON.parse(corps.toString('utf8')));
  }

  /** En-tête qu'enverrait un vrai prestataire : horodatage et HMAC du corps. */
  signer(corps: string, horodatage = Math.floor(Date.now() / 1000)): string {
    const signature = this.calculerSignature(String(horodatage), Buffer.from(corps));
    return `${horodatage}.${signature.toString('base64url')}`;
  }

  onApplicationShutdown(): void {
    this.envois.forEach(clearTimeout);
  }

  private calculerSignature(horodatage: string, corps: Buffer): Buffer {
    return createHmac('sha256', this.env.PAIEMENT_WEBHOOK_SECRET)
      .update(`${horodatage}.`)
      .update(corps)
      .digest();
  }

  /** Les tests envoient eux-mêmes leurs webhooks. */
  private programmer(operation: OperationPaiement): void {
    if (this.env.NODE_ENV === 'test') return;
    const envoi = setTimeout(() => {
      this.envois.delete(envoi);
      void this.envoyerWebhook(operation);
    }, DELAI_VALIDATION_MS + 500);
    this.envois.add(envoi);
  }

  private async envoyerWebhook(operation: OperationPaiement): Promise<void> {
    try {
      const { etat, montant, referenceExterne } = await this.verifier(operation);
      const corps = JSON.stringify({
        idEvenement: `evt-${empreinte(operation.reference)}`,
        reference: operation.reference,
        referenceExterne,
        etat,
        montant,
      });
      const url = `http://localhost:${this.env.API_PORT}${API_PREFIX}/webhooks/mock`;
      const reponse = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', [EN_TETE_SIGNATURE]: this.signer(corps) },
        body: corps,
      });
      if (!reponse.ok) throw new Error(`HTTP ${reponse.status}`);
    } catch (erreur) {
      // Comme avec un vrai prestataire : la vérification périodique prendra le relais.
      this.logger.warn(`Webhook non remis : ${String(erreur)}`);
    }
  }
}
