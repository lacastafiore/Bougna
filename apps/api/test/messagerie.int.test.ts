import type { UUID } from 'node:crypto';
import type { ReponseConversations, ReponseEchanges, ReponseMessage } from '@bougna/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Contexte, demarrer } from './outils';
import { type Compte, ilYA, type Parcours, preparerParcours } from './parcours';

let c: Contexte;
let p: Parcours;
let admin: Compte;

beforeAll(async () => {
  c = await demarrer();
  p = await preparerParcours(c);
  admin = await c.creerCompte('ADMIN');
});
afterAll(() => c.app.close());

const JOUR = 24 * 60;
const ecrire = ({ jeton }: Compte, id: string, texte: string, cle?: UUID) =>
  p.envoyer(jeton, `/bookings/${id}/messages`, { texte }, cle);
const envoyer = async (auteur: Compte, id: string, texte = 'Bonjour') =>
  (await ecrire(auteur, id, texte).expect(201)).body as ReponseMessage;
const lire = async ({ jeton }: Compte, id: string, page = '') =>
  (await c.appeler('get', `/bookings/${id}/messages${page}`, jeton).expect(200))
    .body as ReponseEchanges;
const lister = async ({ jeton }: Compte, vue: 'client' | 'loueur') =>
  (await c.appeler('get', `/conversations?vue=${vue}`, jeton).expect(200))
    .body as ReponseConversations;
const marquerLus = ({ jeton }: Compte, id: string, jusquA: string) =>
  c.appeler('post', `/bookings/${id}/messages/read`, jeton).send({ jusquA });
const signaler = ({ jeton }: Compte, messageId: string, motif = 'Propos insultants') =>
  c.appeler('post', `/messages/${messageId}/report`, jeton).send({ motif });
const messagerie = async ({ jeton }: Compte, id: string) =>
  (await c.appeler('get', `/bookings/${id}`, jeton).expect(200)).body.messagerie;

describe('échanges', () => {
  it('garde l’ordre, les messages lus et le nombre de non lus', async () => {
    const { id, client, loueur } = await p.louer();
    expect((await lister(client, 'client')).data).toEqual([]);
    const premier = await envoyer(client, id, 'La voiture a-t-elle un GPS ?');
    expect(premier).toMatchObject({ deMoi: true, lu: false, masque: false, signale: false });
    const second = await envoyer(client, id, 'Et un siège enfant ?');

    const recues = await lister(loueur, 'loueur');
    expect(recues).toMatchObject({
      nonLus: 2,
      data: [
        {
          id,
          nonLus: 2,
          vuePar: 'loueur',
          dernierMessage: { texte: 'Et un siège enfant ?', deMoi: false },
        },
      ],
    });
    expect(await messagerie(loueur, id)).toEqual({ accessible: true, nonLus: 2 });
    expect(await messagerie(client, id)).toEqual({ accessible: true, nonLus: 0 });

    // Lire la conversation ne suffit pas : l'application dit jusqu'où.
    expect((await lire(loueur, id)).data.map((m) => m.id)).toEqual([second.id, premier.id]);
    await marquerLus(loueur, id, premier.id).expect(204);
    expect((await lister(loueur, 'loueur')).nonLus).toBe(1);
    expect((await lire(client, id)).data.map((m) => m.lu)).toEqual([false, true]);
    // L'auteur ne peut pas marquer ses propres messages comme lus.
    await marquerLus(client, id, second.id).expect(204);
    expect((await lister(loueur, 'loueur')).nonLus).toBe(1);

    await envoyer(loueur, id, 'Oui, les deux.');
    expect(await lister(client, 'client')).toMatchObject({ nonLus: 1 });
    const page = await lire(client, id, '?page=2&limit=2');
    expect(page.data.map((m) => m.id)).toEqual([premier.id]);
    expect(page.meta).toEqual({ page: 2, limit: 2, total: 3 });
  });

  it('range la conversation la plus récente en premier', async () => {
    const client = await p.creerClient();
    const a = await p.louer({ client, periode: [2, 4] });
    const b = await p.louer({ client, periode: [6, 8] });
    await envoyer(client, a.id);
    await envoyer(client, b.id);
    await envoyer(a.loueur, a.id);
    expect((await lister(client, 'client')).data.map(({ id }) => id)).toEqual([a.id, b.id]);
  });

  it('n’enregistre qu’une fois un message renvoyé avec la même clé', async () => {
    const { id, client } = await p.louer();
    const cle = crypto.randomUUID();
    const { body } = await ecrire(client, id, 'Bonjour', cle).expect(201);
    expect((await ecrire(client, id, 'Bonjour', cle).expect(201)).body.id).toBe(body.id);
    expect((await lire(client, id)).meta.total).toBe(1);
  });

  it('refuse les tiers, les textes vides et trop longs', async () => {
    const { id, client } = await p.louer();
    const { id: messageId } = await envoyer(client, id);
    const tiers = await p.creerClient();
    await ecrire(tiers, id, 'Bonjour').expect(404);
    await c.appeler('get', `/bookings/${id}/messages`, tiers.jeton).expect(404);
    await marquerLus(tiers, id, messageId).expect(404);
    await signaler(tiers, messageId).expect(404);
    await c.appeler('get', `/bookings/${id}/messages`).expect(401);
    await ecrire(client, id, '   ').expect(422);
    await ecrire(client, id, 'a'.repeat(1001)).expect(422);
  });
});

describe('période', () => {
  it('attend le paiement', async () => {
    const loueur = await p.creerLoueur();
    const client = await p.creerClient();
    const vehicule = await p.creerVehicule(loueur.id);
    const { id } = (await p.reserver(client, vehicule.id).expect(201)).body as { id: string };
    expect(await messagerie(client, id)).toEqual({ accessible: false, nonLus: 0 });
    expect((await lire(client, id)).conversation.ouverte).toBe(false);
    expect((await ecrire(client, id, 'Bonjour').expect(409)).body.code).toBe('CONVERSATION_FERMEE');
    await ecrire(loueur, id, 'Bonjour').expect(404);
  });

  it('se ferme 48 h après une annulation, et reste lisible', async () => {
    const { id, client, loueur } = await p.louer({ mode: 'SUR_DEMANDE' });
    await envoyer(client, id);
    await c
      .appeler('post', `/owner/bookings/${id}/refuse`, loueur.jeton)
      .send({ motif: 'Véhicule en panne' })
      .expect(204);
    expect((await lire(client, id)).conversation).toMatchObject({
      ouverte: true,
      fermeLe: expect.any(String),
    });
    await envoyer(loueur, id, 'Désolé');
    await c.prisma.reservationHistorique.updateMany({
      where: { reservationId: id },
      data: { date: ilYA(2 * JOUR + 1) },
    });
    await ecrire(client, id, 'Dommage').expect(409);
    const fermee = await lire(client, id);
    expect(fermee.conversation.ouverte).toBe(false);
    expect(fermee.data).toHaveLength(2);
    expect((await messagerie(client, id)).accessible).toBe(true);
  });

  it('se ferme 48 h après le retour réel', async () => {
    const location = await p.louer({ periode: [2, 4] });
    const { id, client, loueur } = location;
    await p.demarrerLocation(location);
    await c.appeler('post', `/bookings/${id}/checkout`, loueur.jeton).send({});
    expect(await p.statut(id)).toBe('TERMINEE');
    await envoyer(client, id, 'Merci !');
    await c.prisma.etatDesLieux.updateMany({
      where: { reservationId: id, type: 'RETOUR' },
      data: { confirmeLoueurLe: ilYA(2 * JOUR + 1) },
    });
    await ecrire(client, id, 'Encore merci').expect(409);
  });
});

describe('coordonnées', () => {
  it('masque numéros et emails avant l’accord, plus après', async () => {
    const { id, client, loueur } = await p.louer({ mode: 'SUR_DEMANDE' });
    const texte = 'Mon numéro : 077 12 34 56';
    expect(await envoyer(client, id, texte)).toMatchObject({
      texte: 'Mon numéro : [masqué]',
      masque: true,
    });
    expect((await lire(client, id)).conversation.filtree).toBe(true);
    await c.appeler('post', `/owner/bookings/${id}/accept`, loueur.jeton).expect(204);
    expect(await envoyer(client, id, texte)).toMatchObject({ texte, masque: false });
    const { data, conversation } = await lire(loueur, id);
    expect(conversation.filtree).toBe(false);
    // Ce qui a été masqué le reste, y compris en base.
    expect(data[1]?.texte).toBe('Mon numéro : [masqué]');
  });
});

describe('notification', () => {
  it('prévient une fois pour des messages à la suite, sans email', async () => {
    const { id, client, loueur } = await p.louer();
    const recues = async () =>
      (await p.evenements(loueur.id)).filter((e) => e === 'NOUVEAU_MESSAGE').length;
    await envoyer(client, id, 'Un');
    const deux = await envoyer(client, id, 'Deux');
    expect(await recues()).toBe(1);
    const notifications = await c.prisma.notification.findMany({
      where: { utilisateurId: loueur.id, evenement: 'NOUVEAU_MESSAGE' },
    });
    expect(notifications).toMatchObject([
      { canal: 'PUSH', lien: `/reservations/${id}?vue=messages`, lu: false },
    ]);

    // Lire la conversation éteint aussi la cloche, et le message suivant prévient à nouveau.
    await marquerLus(loueur, id, deux.id).expect(204);
    expect(
      await c.prisma.notification.count({
        where: { utilisateurId: loueur.id, evenement: 'NOUVEAU_MESSAGE', lu: false },
      }),
    ).toBe(0);
    await envoyer(client, id, 'Trois');
    expect(await recues()).toBe(2);
  });
});

describe('signalements', () => {
  const consulter = (id: string, jeton = admin.jeton) =>
    c.appeler('get', `/admin/conversations/${id}`, jeton);
  const traiter = (id: string, jeton = admin.jeton) =>
    c.appeler('post', `/admin/reports/${id}/handle`, jeton).send({ suite: 'Rappel des règles' });
  const signalements = async (statut = 'A_TRAITER') =>
    (await c.appeler('get', `/admin/reports?statut=${statut}&limit=50`, admin.jeton).expect(200))
      .body.data as { id: string; motif: string }[];

  it('ouvre la conversation à l’administrateur seul, et le note au journal', async () => {
    const { id, client, loueur } = await p.louer();
    const message = await envoyer(loueur, id, 'Message déplacé');
    await consulter(id).expect(404);
    await signaler(loueur, message.id).expect(404);
    await signaler(client, message.id, 'x').expect(422);
    await signaler(client, message.id).expect(204);
    expect((await signaler(client, message.id).expect(409)).body.code).toBe('MESSAGE_DEJA_SIGNALE');
    expect((await lire(client, id)).data[0]?.signale).toBe(true);
    expect((await lire(loueur, id)).data[0]?.signale).toBe(false);
    expect(await p.evenements(admin.id)).toContain('MESSAGE_SIGNALE');

    const trouve = (await signalements()).find((s) => s.id === message.id);
    expect(trouve).toMatchObject({ motif: 'Propos insultants', reservationId: id });
    expect(JSON.stringify(trouve)).not.toContain('Message déplacé');

    const moderateur = await c.creerCompte('MODERATEUR');
    await consulter(id, moderateur.jeton).expect(403);
    await consulter(id, client.jeton).expect(403);
    const { body } = await consulter(id).expect(200);
    expect(body.data).toMatchObject([
      { auteur: 'loueur', texte: 'Message déplacé', signalement: { traiteLe: null } },
    ]);
    const lectures = { action: 'CONVERSATION_LUE', entiteId: id, acteurId: admin.id };
    expect(await c.prisma.journalAudit.count({ where: lectures })).toBe(1);

    await traiter(message.id, moderateur.jeton).expect(403);
    await traiter(message.id).expect(204);
    expect((await traiter(message.id).expect(409)).body.code).toBe('SIGNALEMENT_TRAITE');
    expect((await signalements()).some((s) => s.id === message.id)).toBe(false);
    expect((await signalements('TRAITES')).some((s) => s.id === message.id)).toBe(true);
  });

  it('s’ouvre aussi avec un litige', async () => {
    const location = await p.louer({ periode: [2, 4] });
    await envoyer(location.client, location.id);
    await consulter(location.id).expect(404);
    await c.prisma.litige.create({
      data: { reservationId: location.id, auteurId: location.client.id, motif: 'PANNE' },
    });
    await consulter(location.id).expect(200);
  });
});

it('garde les messages d’un compte supprimé, sans son nom', async () => {
  const { id, client, loueur } = await p.louer();
  await envoyer(client, id, 'À bientôt');
  await c.prisma.utilisateur.update({ where: { id: client.id }, data: { deletedAt: new Date() } });
  const { data, conversation } = await lire(loueur, id);
  expect(data[0]?.texte).toBe('À bientôt');
  expect(conversation).toMatchObject({ contact: null, ouverte: false });
  await ecrire(loueur, id, 'Bonjour').expect(409);
});
