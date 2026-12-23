import { Logger } from '@nestjs/common';
import { CanalNotification } from '@bougna/shared';
import type { Env } from '../config/env';
import { type EtatRecu, type Message, Messager, TelephoneInconnu } from './messager';

const ADRESSE = 'https://exp.host/--/api/v2/push';
const DELAI_MAX_MS = 10_000;
/** Passé un jour, un rappel ou une demande n'a plus d'intérêt sur l'écran du téléphone. */
const VALIDITE_SECONDES = 24 * 60 * 60;
/** Canal Android créé par l'application (outils/push.ts) : un autre nom n'afficherait rien. */
const CANAL_ANDROID = 'default';

interface Ticket {
  status: 'ok' | 'error';
  id?: string;
  message?: string;
  details?: { error?: string };
}
interface Retour<T> {
  data?: T;
  errors?: { code?: string; message?: string }[];
}

/**
 * Push réel par le service d'Expo, qui passe ensuite par Firebase (Android) ou
 * Apple. Les autres canaux, et les jetons qui ne viennent pas d'Expo, vont au
 * messager suivant.
 */
export class MessagerExpo extends Messager {
  private readonly logger = new Logger('Push');

  constructor(
    private readonly env: Env,
    private readonly suivant: Messager,
  ) {
    super();
  }

  async envoyer(message: Message): Promise<string | void> {
    const { canal, destinataire, titre, contenu, lien, notificationId } = message;
    if (canal !== CanalNotification.PUSH || !/^Expo(nent)?PushToken\[/.test(destinataire)) {
      return this.suivant.envoyer(message);
    }
    const ticket = await this.appeler<Ticket>('send', {
      to: destinataire,
      title: titre,
      body: contenu,
      data: { lien: lien ?? null, notificationId },
      channelId: CANAL_ANDROID,
      priority: 'high',
      sound: 'default',
      ttl: VALIDITE_SECONDES,
      // Un nouvel essai remplace la notification au lieu de l'afficher deux fois.
      ...(notificationId ? { tag: notificationId } : {}),
    });
    if (ticket.status === 'ok') {
      if (this.env.NODE_ENV === 'development') this.logger.log(`PUSH | ${titre} | remis à Expo`);
      return ticket.id;
    }
    const erreur = `Expo ${ticket.details?.error ?? ''} : ${ticket.message ?? 'refus'}`;
    if (ticket.details?.error === 'DeviceNotRegistered') throw new TelephoneInconnu(erreur);
    throw new Error(erreur);
  }

  /** Un reçu absent n'est pas encore prêt. */
  override async lireRecus(ids: string[]): Promise<Map<string, EtatRecu>> {
    const recus = await this.appeler<Record<string, Ticket>>('getReceipts', { ids });
    return new Map(
      Object.entries(recus).map(([id, { status, details, message }]) => {
        if (status === 'ok') return [id, 'REMIS'];
        if (details?.error === 'DeviceNotRegistered') return [id, 'TELEPHONE_INCONNU'];
        // Clé Firebase absente ou d'un autre projet : aucun push ne part, il faut le voir.
        this.logger.error(`Push non remis, ${details?.error ?? 'erreur'} : ${message ?? ''}`);
        return [id, 'ECHOUE'];
      }),
    );
  }

  private async appeler<T>(chemin: string, corps: object): Promise<T> {
    const reponse = await fetch(`${ADRESSE}/${chemin}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(this.env.EXPO_ACCESS_TOKEN
          ? { Authorization: `Bearer ${this.env.EXPO_ACCESS_TOKEN}` }
          : {}),
      },
      body: JSON.stringify(corps),
      signal: AbortSignal.timeout(DELAI_MAX_MS),
    });
    const retour = (await reponse.json().catch(() => null)) as Retour<T> | null;
    if (!reponse.ok || !retour?.data) {
      const erreur = retour?.errors?.[0];
      throw new Error(`Expo ${reponse.status} ${erreur?.code ?? ''} : ${erreur?.message ?? ''}`);
    }
    return retour.data;
  }
}
