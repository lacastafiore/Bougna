import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../config/env';
import { EchecDefinitif, EchecReporte, type Message, Messager } from './messager';
import { MessagerResend } from './resend';

const simules: Message[] = [];
class Simule extends Messager {
  async envoyer(message: Message): Promise<void> {
    simules.push(message);
  }
}
const appel = vi.fn<typeof fetch>();
const messager = (modif: Partial<Env> = {}) =>
  new MessagerResend(
    {
      NODE_ENV: 'development',
      RESEND_API_KEY: 'cle-de-test',
      EMAIL_EXPEDITEUR: 'Bougna <notifications@bougna.test>',
      EMAIL_ESSAIS_AUTORISES: ['essai@bougna.test'],
      APPLICATION_URL: 'https://app.bougna.test',
      ...modif,
    } as Env,
    new Simule(),
    async () => 'contact@bougna.test',
  );
const message: Message = {
  canal: 'EMAIL',
  destinataire: 'essai@bougna.test',
  titre: 'Paiement\nreçu',
  contenu: 'Bonjour.',
  lien: '/reservations/1',
  notificationId: 'n1',
};
const repondre = (status: number, corps: object = {}) =>
  appel.mockResolvedValue(new Response(JSON.stringify(corps), { status }));

beforeEach(() => {
  simules.length = 0;
  appel.mockReset();
  vi.stubGlobal('fetch', appel);
  Logger.overrideLogger(false);
});
afterEach(() => vi.unstubAllGlobals());

describe('MessagerResend', () => {
  it('envoie un email mis en page, une seule fois par notification', async () => {
    repondre(200, { id: 'x' });
    await messager().envoyer(message);
    const [adresse, requete] = appel.mock.calls[0]!;
    expect(adresse).toBe('https://api.resend.com/emails');
    expect(requete!.headers).toMatchObject({
      Authorization: 'Bearer cle-de-test',
      'Idempotency-Key': 'notification/n1',
    });
    const corps = JSON.parse(requete!.body as string);
    expect(corps).toMatchObject({
      to: 'essai@bougna.test',
      reply_to: 'contact@bougna.test',
      subject: 'Paiement reçu',
      tags: [{ name: 'notification_id', value: 'n1' }],
    });
    const [logo] = corps.attachments;
    expect(corps.html).toContain(`src="cid:${logo.content_id}"`);
    expect(Buffer.from(logo.content, 'base64').subarray(1, 4).toString()).toBe('PNG');
    expect(corps.html).toContain('https://app.bougna.test/reservations/1');
  });

  it("n'écrit hors production qu'aux adresses autorisées, et ne simule pas en production", async () => {
    repondre(200);
    const vraiePersonne = { ...message, destinataire: 'personne@exemple.test' };
    await messager().envoyer(vraiePersonne);
    await messager({ NODE_ENV: 'test' }).envoyer(vraiePersonne);
    await messager().envoyer({ ...message, canal: 'SMS' });
    expect(appel).not.toHaveBeenCalled();
    expect(simules).toHaveLength(3);
    await messager({ NODE_ENV: 'production' }).envoyer(vraiePersonne);
    expect(appel).toHaveBeenCalledOnce();
  });

  it.each([
    [422, 'invalid_parameter', EchecDefinitif],
    [409, 'invalid_idempotent_request', EchecDefinitif],
    [429, 'daily_quota_exceeded', EchecReporte],
  ])('ne réessaie pas tout de suite : %i %s', async (status, name, type) => {
    repondre(status, { name });
    await expect(messager().envoyer(message)).rejects.toBeInstanceOf(type);
  });

  it.each([
    [429, 'rate_limit_exceeded'],
    [409, 'concurrent_idempotent_requests'],
    [500, 'application_error'],
    [401, 'validation_error'],
  ])('permet un nouvel essai : %i %s', async (status, name) => {
    repondre(status, { name });
    const erreur = await messager()
      .envoyer(message)
      .catch((e: unknown) => e);
    expect(erreur).toBeInstanceOf(Error);
    expect(erreur).not.toBeInstanceOf(EchecDefinitif);
    expect(erreur).not.toBeInstanceOf(EchecReporte);
  });
});
