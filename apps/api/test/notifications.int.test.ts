import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NotificationsService } from '../src/notifications/notifications.service';
import { type Contexte, demarrer } from './outils';
import { ilYA } from './parcours';

let c: Contexte;
beforeAll(async () => {
  c = await demarrer();
});
afterAll(() => c.app.close());

const notifier = (id: string, variables: Record<string, string> = {}) =>
  c.app.get(NotificationsService).notifier(id, 'ANNONCE_PUBLIEE', {
    vehicule: 'Toyota RAV4',
    ...variables,
  });
const lire = (utilisateurId: string, canal: 'EMAIL' | 'PUSH' = 'EMAIL') =>
  c.prisma.notification.findFirstOrThrow({ where: { utilisateurId, canal } });

describe("file d'envoi", () => {
  it('réessaie plus tard quand le prestataire est en panne, sans rien envoyer en double', async () => {
    const { id, email } = await c.creerCompte('LOUEUR');
    c.messager.enPanne.add(email);
    await notifier(id);
    await c.envois.terminer();
    const enAttente = await lire(id);
    expect(enAttente).toMatchObject({ statutEnvoi: 'EN_ATTENTE', tentatives: 1 });
    expect(enAttente.erreur).toContain('Prestataire indisponible');
    expect(enAttente.prochainEssaiLe!.getTime()).toBeGreaterThan(Date.now());

    c.messager.enPanne.delete(email);
    await c.envois.reprendre();
    expect(await c.recus(email, 'RAV4')).toHaveLength(0);

    await c.prisma.notification.update({
      where: { id: enAttente.id },
      data: { prochainEssaiLe: ilYA(10) },
    });
    await Promise.all([c.envois.reprendre(), c.envois.reprendre()]);
    expect(await c.recus(email, 'RAV4')).toHaveLength(1);
    expect(await lire(id)).toMatchObject({
      statutEnvoi: 'ENVOYE',
      tentatives: 2,
      prochainEssaiLe: null,
      erreur: null,
    });
  });

  it('abandonne après le dernier essai et en garde la trace', async () => {
    const { id, email } = await c.creerCompte('LOUEUR');
    c.messager.enPanne.add(email);
    await notifier(id);
    await c.envois.terminer();
    await c.prisma.notification.updateMany({
      where: { utilisateurId: id, canal: 'EMAIL' },
      data: { tentatives: 4, prochainEssaiLe: ilYA(10) },
    });
    await c.envois.reprendre();
    expect(await lire(id)).toMatchObject({
      statutEnvoi: 'ECHOUE',
      tentatives: 5,
      prochainEssaiLe: null,
    });
  });

  it('envoie le push à chaque téléphone, sans essai inutile s’il n’y en a pas', async () => {
    const [avec, sans] = [await c.creerCompte('LOUEUR'), await c.creerCompte('LOUEUR')];
    const jetons = [randomUUID(), randomUUID()];
    for (const pushToken of jetons) {
      await c
        .appeler('post', '/me/devices', avec.jeton)
        .send({ plateforme: 'ANDROID', pushToken })
        .expect(204);
    }
    await notifier(avec.id);
    await notifier(sans.id);
    for (const jeton of jetons) expect(await c.recus(jeton)).toHaveLength(1);
    expect(await lire(avec.id, 'PUSH')).toMatchObject({ statutEnvoi: 'ENVOYE' });
    expect(await lire(sans.id, 'PUSH')).toMatchObject({
      statutEnvoi: 'ECHOUE',
      prochainEssaiLe: null,
    });
  });
});

describe('liste', () => {
  it('donne la page à ouvrir et marque tout comme lu, pour son compte seulement', async () => {
    const [un, autre] = [await c.creerCompte('LOUEUR'), await c.creerCompte('LOUEUR')];
    const vehiculeId = randomUUID();
    await notifier(un.id, { vehicule_id: vehiculeId });
    await notifier(un.id);
    await notifier(autre.id);
    const lister = async (jeton: string) =>
      (await c.appeler('get', '/notifications', jeton).expect(200)).body;
    const { data, nonLues } = await lister(un.jeton);
    expect(nonLues).toBe(2);
    expect(data.map((n: { lien: string | null }) => n.lien)).toEqual([
      null,
      `/annonces/${vehiculeId}`,
    ]);
    await c.appeler('post', '/notifications/read-all').expect(401);
    await c.appeler('post', '/notifications/read-all', un.jeton).expect(204);
    expect((await lister(un.jeton)).nonLues).toBe(0);
    expect((await lister(autre.jeton)).nonLues).toBe(1);
  });
});
