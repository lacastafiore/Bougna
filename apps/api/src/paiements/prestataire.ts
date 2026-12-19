import type { IncomingHttpHeaders } from 'node:http';
import type { MoyenPaiement, PrestatairePaiement, TypeMoyenEncaissement } from '@bougna/shared';

/** INCONNU : le prestataire n'a jamais reçu l'opération. */
export type EtatOperation = 'EN_ATTENTE' | 'REUSSI' | 'ECHOUE' | 'INCONNU';

/** `reference` est toujours la nôtre, `referenceExterne` celle du prestataire. */
export interface OperationPaiement {
  reference: string;
  referenceExterne: string | null;
}

export interface ResultatPaiement {
  etat: EtatOperation;
  /** Montant réellement débité, à comparer au montant attendu. */
  montant: number;
  referenceExterne: string | null;
}

export interface WebhookPaiement extends ResultatPaiement {
  idEvenement: string;
  reference: string;
}

export type ResultatTransfert =
  { etat: 'EFFECTUE'; referenceExterne: string } | { etat: 'ECHOUE'; raison: string };

/** La signature du webhook est absente, fausse ou trop ancienne. */
export class SignatureInvalide extends Error {}

/**
 * Contrat commun aux prestataires (15.2). Changer de prestataire revient à
 * écrire un adaptateur.
 *
 * - Une exception signifie « résultat inconnu » : l'appelant vérifiera plus tard.
 *   Un refus du prestataire se renvoie avec l'état ECHOUE.
 * - `rembourser` et `verser` sont idempotents sur `reference` : rappelés après une
 *   coupure, ils renvoient le résultat du premier appel sans envoyer l'argent deux fois.
 */
export abstract class PaymentProvider {
  abstract readonly nom: PrestatairePaiement;

  abstract initier(demande: {
    reference: string;
    montant: number;
    moyen: MoyenPaiement;
    telephone: string;
  }): Promise<{ etat: 'EN_ATTENTE' | 'ECHOUE'; referenceExterne: string | null }>;

  abstract verifier(operation: OperationPaiement): Promise<ResultatPaiement>;

  abstract rembourser(demande: {
    reference: string;
    paiement: OperationPaiement;
    montant: number;
  }): Promise<ResultatTransfert>;

  abstract verser(demande: {
    reference: string;
    montant: number;
    type: TypeMoyenEncaissement;
    titulaire: string;
    numero: string;
  }): Promise<ResultatTransfert>;

  /** Contrôle la signature, puis lit la notification. Lève SignatureInvalide. */
  abstract lireWebhook(corps: Buffer, entetes: IncomingHttpHeaders): WebhookPaiement;
}
