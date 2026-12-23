import { Injectable, Logger } from '@nestjs/common';
import type { CanalNotification } from '@bougna/shared';
import type { Env } from '../config/env';

export interface Message {
  canal: CanalNotification;
  /** Numéro, email ou jeton d'appareil selon le canal. */
  destinataire: string;
  titre: string;
  contenu: string;
  /** Code à mettre en évidence. Un SMS le porte aussi dans son contenu. */
  code?: string;
  /** Chemin de la page de l'application où agir. */
  lien?: string | null;
  /** Notification d'origine : un nouvel essai avec le même identifiant ne part pas deux fois. */
  notificationId?: string;
}

/** Réessayer ne servirait à rien : adresse invalide, message refusé. */
export class EchecDefinitif extends Error {}

/** L'application n'est plus sur ce téléphone, ou n'y a plus le droit de notifier. */
export class TelephoneInconnu extends EchecDefinitif {}

/** Quota du prestataire atteint : inutile de réessayer avant cette date. */
export class EchecReporte extends Error {
  constructor(
    message: string,
    readonly reprendreLe: Date,
  ) {
    super(message);
  }
}

export type EtatRecu = 'REMIS' | 'TELEPHONE_INCONNU' | 'ECHOUE';

/** Point d'entrée des prestataires SMS, email et push. */
export abstract class Messager {
  /**
   * Une exception = message non parti. Rend un numéro de reçu quand le prestataire
   * ne connaît le sort du message que plus tard.
   */
  abstract envoyer(message: Message): Promise<string | void>;

  /** Sort des messages déjà connu, par numéro de reçu. */
  async lireRecus(_ids: string[]): Promise<Map<string, EtatRecu>> {
    return new Map();
  }
}

/**
 * Adaptateur simulé : rien n'est envoyé, les messages sont écrits dans la
 * console en développement. En production, leur contenu (dont les codes OTP)
 * n'est jamais journalisé.
 */
@Injectable()
export class MessagerSimule extends Messager {
  private readonly logger = new Logger('MessageSimulé');

  constructor(private readonly env: Env) {
    super();
    if (env.NODE_ENV === 'production') {
      this.logger.warn('Aucun prestataire SMS ou push : ces messages ne partent pas.');
    }
  }

  async envoyer({ canal, destinataire, titre, contenu, code }: Message): Promise<void> {
    if (this.env.NODE_ENV === 'development') {
      this.logger.log(
        [`${canal} → ${destinataire}`, titre, code, contenu].filter(Boolean).join(' | '),
      );
    }
  }
}
