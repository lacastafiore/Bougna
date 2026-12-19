import { Inject, Injectable, Logger } from '@nestjs/common';
import type { CanalNotification } from '@bougna/shared';
import { ENV, type Env } from '../config/env';

export interface Message {
  canal: CanalNotification;
  /** Numéro, email ou jeton d'appareil selon le canal. */
  destinataire: string;
  titre: string;
  contenu: string;
}

/** Point d'entrée des prestataires SMS, email et push, à brancher plus tard. */
export abstract class Messager {
  abstract envoyer(message: Message): Promise<void>;
}

/**
 * Adaptateur simulé : rien n'est envoyé, les messages sont écrits dans la
 * console en développement. En production, leur contenu (dont les codes OTP)
 * n'est jamais journalisé.
 */
@Injectable()
export class MessagerSimule extends Messager {
  private readonly logger = new Logger('MessageSimulé');

  constructor(@Inject(ENV) private readonly env: Env) {
    super();
    if (env.NODE_ENV === 'production') {
      this.logger.warn('Aucun prestataire SMS, email ou push : les messages ne partent pas.');
    }
  }

  async envoyer({ canal, destinataire, titre, contenu }: Message): Promise<void> {
    if (this.env.NODE_ENV === 'development') {
      this.logger.log(`${canal} → ${destinataire} | ${titre} | ${contenu}`);
    }
  }
}
