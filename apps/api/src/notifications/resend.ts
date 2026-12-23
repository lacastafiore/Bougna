import { Logger } from '@nestjs/common';
import { CanalNotification } from '@bougna/shared';
import type { Env } from '../config/env';
import { composerEmail, ID_LOGO } from './email';
import { LOGO_EMAIL } from './logo-email';
import { EchecDefinitif, EchecReporte, type EtatRecu, type Message, Messager } from './messager';

const ADRESSE = 'https://api.resend.com/emails';
const DELAI_MAX_MS = 10_000;

/** Les quotas de Resend se renouvellent à minuit UTC. */
function lendemainUtc(maintenant: Date): Date {
  return new Date(
    Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth(), maintenant.getUTCDate() + 1),
  );
}

/**
 * Emails réels par Resend. Les autres canaux vont au messager suivant, comme les emails
 * hors production vers une adresse absente de EMAIL_ESSAIS_AUTORISES : la base
 * de développement peut contenir les adresses de vraies personnes.
 */
export class MessagerResend extends Messager {
  private readonly logger = new Logger('Resend');

  constructor(
    private readonly env: Env,
    private readonly suivant: Messager,
    /** Contact de Bougna réglé dans le back-office, qui reçoit les réponses. */
    private readonly lireAdresseReponse: () => Promise<string>,
  ) {
    super();
  }

  async envoyer(message: Message): Promise<string | void> {
    const { canal, destinataire, titre, contenu, code, lien, notificationId } = message;
    if (canal !== CanalNotification.EMAIL || !this.estAutorise(destinataire)) {
      return this.suivant.envoyer(message);
    }
    const contact = await this.lireAdresseReponse();
    const { APPLICATION_URL } = this.env;
    const { html, text } = composerEmail({
      titre,
      contenu,
      code,
      url: APPLICATION_URL && lien ? new URL(lien, APPLICATION_URL).href : undefined,
      contact,
    });
    const retour = await fetch(ADRESSE, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
        ...(notificationId ? { 'Idempotency-Key': `notification/${notificationId}` } : {}),
      },
      body: JSON.stringify({
        from: this.env.EMAIL_EXPEDITEUR,
        to: destinataire,
        ...(contact ? { reply_to: contact } : {}),
        // Un retour à la ligne est interdit dans l'objet.
        subject: titre.replace(/\s+/g, ' ').trim(),
        html,
        text,
        attachments: [
          {
            content: LOGO_EMAIL.base64,
            filename: 'bougna.png',
            content_type: 'image/png',
            content_id: ID_LOGO,
          },
        ],
        ...(notificationId ? { tags: [{ name: 'notification_id', value: notificationId }] } : {}),
      }),
      signal: AbortSignal.timeout(DELAI_MAX_MS),
    });
    if (!retour.ok) throw await this.echec(retour);
    if (this.env.NODE_ENV === 'development') {
      this.logger.log(`EMAIL → ${destinataire} | ${titre} | envoyé pour de vrai`);
    }
  }

  override lireRecus(ids: string[]): Promise<Map<string, EtatRecu>> {
    return this.suivant.lireRecus(ids);
  }

  private estAutorise(destinataire: string): boolean {
    return (
      this.env.NODE_ENV === 'production' ||
      this.env.EMAIL_ESSAIS_AUTORISES.includes(destinataire.toLowerCase())
    );
  }

  private async echec(retour: Response): Promise<Error> {
    const corps = (await retour.json().catch(() => null)) as {
      name?: string;
      message?: string;
    } | null;
    const nom = corps?.name ?? '';
    const texte = `Resend ${retour.status} ${nom} : ${corps?.message ?? 'réponse illisible'}`;
    if (nom === 'daily_quota_exceeded' || nom === 'monthly_quota_exceeded') {
      this.logger.error(texte);
      return new EchecReporte(texte, lendemainUtc(new Date()));
    }
    // Clé refusée ou domaine non vérifié : une fois le réglage corrigé, le message doit partir.
    if (retour.status === 401 || retour.status === 403) {
      this.logger.error(texte);
      return new Error(texte);
    }
    const reessayer =
      retour.status === 429 ||
      retour.status >= 500 ||
      (retour.status === 409 && nom !== 'invalid_idempotent_request');
    return reessayer ? new Error(texte) : new EchecDefinitif(texte);
  }
}
