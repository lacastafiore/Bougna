import { CanalNotification } from '@bougna/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../config/env';
import { MessagerExpo } from './expo-push';
import { EchecDefinitif, type Message, type Messager, TelephoneInconnu } from './messager';

const JETON = 'ExponentPushToken[essai]';
const MESSAGE: Message = {
  canal: CanalNotification.PUSH,
  destinataire: JETON,
  titre: 'Départ demain',
  contenu: 'Votre location commence demain.',
  lien: '/reservations/1',
  notificationId: 'n1',
};

const appels = vi.fn<typeof fetch>();
const suivant = { envoyer: vi.fn(async () => {}) };
const creer = (env: Partial<Env> = {}) =>
  new MessagerExpo({ NODE_ENV: 'production', ...env } as Env, suivant as unknown as Messager);
const repondre = (corps: unknown, status = 200) =>
  appels.mockResolvedValueOnce(new Response(JSON.stringify(corps), { status }));

beforeEach(() => {
  vi.stubGlobal('fetch', appels);
  vi.clearAllMocks();
});
afterEach(() => vi.unstubAllGlobals());

describe('push par Expo', () => {
  it('envoie le texte et la page à ouvrir, et rend le reçu', async () => {
    repondre({ data: { status: 'ok', id: 'recu-1' } });
    await expect(creer({ EXPO_ACCESS_TOKEN: 'cle' }).envoyer(MESSAGE)).resolves.toBe('recu-1');
    const [adresse, options] = appels.mock.calls[0]!;
    expect(adresse).toBe('https://exp.host/--/api/v2/push/send');
    expect(options?.headers).toMatchObject({ Authorization: 'Bearer cle' });
    expect(JSON.parse(String(options?.body))).toMatchObject({
      to: JETON,
      title: MESSAGE.titre,
      body: MESSAGE.contenu,
      data: { lien: '/reservations/1', notificationId: 'n1' },
      channelId: 'default',
    });
  });

  it('laisse les autres canaux et les faux jetons au messager suivant', async () => {
    await creer().envoyer({ ...MESSAGE, canal: CanalNotification.EMAIL });
    await creer().envoyer({ ...MESSAGE, destinataire: 'essai' });
    expect(suivant.envoyer).toHaveBeenCalledTimes(2);
    expect(appels).not.toHaveBeenCalled();
  });

  it("reconnaît un téléphone qui n'a plus l'application", async () => {
    repondre({
      data: { status: 'error', message: 'x', details: { error: 'DeviceNotRegistered' } },
    });
    await expect(creer().envoyer(MESSAGE)).rejects.toBeInstanceOf(TelephoneInconnu);
  });

  it('réessaie après une panne ou un quota', async () => {
    repondre({ errors: [{ code: 'TOO_MANY_REQUESTS', message: 'x' }] }, 429);
    const echec = await creer()
      .envoyer(MESSAGE)
      .catch((erreur: unknown) => erreur);
    expect(echec).toBeInstanceOf(Error);
    expect(echec).not.toBeInstanceOf(EchecDefinitif);
    expect(String(echec)).toContain('TOO_MANY_REQUESTS');
  });

  it('lit les reçus, sans ceux qui ne sont pas prêts', async () => {
    repondre({
      data: {
        a: { status: 'ok' },
        b: { status: 'error', details: { error: 'DeviceNotRegistered' } },
        c: { status: 'error', message: 'x', details: { error: 'InvalidCredentials' } },
      },
    });
    const etats = await creer().lireRecus(['a', 'b', 'c', 'd']);
    expect(Object.fromEntries(etats)).toEqual({
      a: 'REMIS',
      b: 'TELEPHONE_INCONNU',
      c: 'ECHOUE',
    });
  });
});
