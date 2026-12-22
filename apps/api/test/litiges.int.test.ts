import { randomUUID } from 'node:crypto';
import type { ReponseReservation } from '@bougna/shared';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { JetonsService } from '../src/auth/jetons.service';
import { AvertissementsService } from '../src/litiges/avertissements.service';
import { type Contexte, demarrer, MOT_DE_PASSE } from './outils';
import { type Compte, dans, ilYA, type Parcours, preparerParcours } from './parcours';

let c: Contexte;
let p: Parcours;
let admin: Compte;

beforeAll(async () => {
  c = await demarrer();
  p = await preparerParcours(c);
  admin = await c.creerCompte('ADMIN');
});
afterAll(() => c.app.close());

const PROBLEME = { motif: 'DEGAT', description: 'Rayure sur la portière droite.' };

const ouvrir = (jeton: string, id: string, saisie: object = PROBLEME) =>
  c.appeler('post', `/bookings/${id}/disputes`, jeton).send(saisie);
const administrer = (litigeId: string, action: string, corps: object, jeton = admin.jeton) =>
  c.appeler('post', `/admin/disputes/${litigeId}/${action}`, jeton).send(corps);

/** Location commencée, avec un litige ouvert par le client. */
const preparerLitige = async (options: Parameters<Parcours['louer']>[0] = {}) => {
  const location = await p.louer({ periode: [2, 4], ...options });
  await p.demarrerLocation(location);
  const { body } = await ouvrir(location.client.jeton, location.id).expect(201);
  return { ...location, litigeId: (body as ReponseReservation).litiges[0]!.id };
};

describe('litiges', () => {
  it("s'ouvre à partir du jour du départ, une fois à la fois, par une partie seulement", async () => {
    const location = await p.louer({ periode: [2, 4] });
    const { id, client, loueur } = location;
    expect((await ouvrir(client.jeton, id).expect(409)).body.code).toBe('LITIGE_HORS_DELAI');

    await c.prisma.reservation.update({ where: { id }, data: { dateDebut: ilYA(5) } });
    await ouvrir((await p.creerClient()).jeton, id).expect(404);
    await ouvrir(client.jeton, id, { ...PROBLEME, description: 'non' }).expect(422);
    const { body } = await ouvrir(loueur.jeton, id).expect(201);
    expect(body).toMatchObject({
      litigeOuvert: true,
      litigePossible: false,
      litiges: [{ motif: 'DEGAT', statut: 'OUVERT', auteur: 'loueur', issue: null }],
    });
    expect(body.litiges[0].messages).toMatchObject([
      { auteur: 'loueur', texte: PROBLEME.description },
    ]);
    expect(await p.evenements(client.id)).toContain('LITIGE_OUVERT');
    expect(await p.evenements(admin.id)).toContain('LITIGE_A_TRAITER');
    expect((await ouvrir(client.jeton, id).expect(409)).body.code).toBe('LITIGE_DEJA_OUVERT');
  });

  it("n'accepte qu'une ouverture sur deux simultanées", async () => {
    const location = await p.louer({ periode: [2, 4] });
    await p.demarrerLocation(location);
    const reponses = await Promise.all([
      ouvrir(location.client.jeton, location.id),
      ouvrir(location.loueur.jeton, location.id),
    ]);
    expect(reponses.map(({ status }) => status).sort()).toEqual([201, 409]);
  });

  it("reste possible le jour du retour, puis c'est trop tard", async () => {
    const location = await p.louer({ periode: [2, 4] });
    const { id, client, loueur } = location;
    await p.demarrerLocation(location);
    await c.appeler('post', `/bookings/${id}/checkout`, loueur.jeton).send({}).expect(200);
    expect(await p.evenements(client.id)).toContain('RETOUR_CONFIRME');
    const lire = async () =>
      (await c.appeler('get', `/bookings/${id}`, client.jeton).expect(200)).body;
    expect((await lire()).litigePossible).toBe(true);

    await c.prisma.etatDesLieux.updateMany({
      where: { reservationId: id, type: 'RETOUR' },
      data: { confirmeLoueurLe: dans(-1) },
    });
    expect((await lire()).litigePossible).toBe(false);
    await ouvrir(client.jeton, id).expect(409);
  });

  it("garde les échanges et les photos, sans toucher à la location ni à l'argent", async () => {
    const { id, client, loueur, litigeId } = await preparerLitige();
    const argent = () =>
      c.prisma.reservation.findUniqueOrThrow({
        where: { id },
        include: { paiements: { include: { remboursements: true } }, versement: true },
      });
    const avant = await argent();
    const chemin = `/bookings/${id}/disputes/${litigeId}`;
    await c
      .appeler('post', `${chemin}/messages`, loueur.jeton)
      .send({ texte: 'Elle était déjà là.' })
      .expect(201);
    await c
      .appeler('post', `${chemin}/messages`, (await p.creerClient()).jeton)
      .send({ texte: 'x' })
      .expect(404);
    const image = await sharp({
      create: { width: 60, height: 40, channels: 3, background: '#888' },
    })
      .png()
      .toBuffer();
    await c
      .appeler('post', `${chemin}/photos`, client.jeton)
      .field({ legende: 'Portière' })
      .attach('fichier', image, 'photo.png')
      .expect(201);

    await administrer(litigeId, 'messages', { texte: 'Pouvez-vous vous accorder ?' }).expect(204);
    await administrer(litigeId, 'close', {
      issue: 'SANS_ACCORD',
      conclusion: 'Désaccord constaté',
    }).expect(204);

    const { body } = await c.appeler('get', `/bookings/${id}`, client.jeton).expect(200);
    expect(body.litiges[0]).toMatchObject({
      statut: 'CLOS',
      issue: 'SANS_ACCORD',
      conclusion: 'Désaccord constaté',
      messages: [{ auteur: 'client' }, { auteur: 'loueur' }, { auteur: 'bougna' }],
      photos: [{ auteur: 'client', legende: 'Portière' }],
    });
    expect(await argent()).toEqual(avant);
    expect(await p.evenements(loueur.id)).toEqual(
      expect.arrayContaining(['LITIGE_OUVERT', 'LITIGE_MESSAGE_BOUGNA', 'LITIGE_CLOS']),
    );
    const historique = await c.prisma.historiqueStatut.findMany({
      where: { entite: 'LITIGE', entiteId: litigeId },
      orderBy: { date: 'asc' },
    });
    expect(historique.map(({ nouveauStatut }) => nouveauStatut)).toEqual(['OUVERT', 'CLOS']);

    await c.appeler('post', `${chemin}/messages`, client.jeton).send({ texte: 'Non' }).expect(409);
    await c
      .appeler('post', `${chemin}/photos`, client.jeton)
      .attach('fichier', image, 'photo.png')
      .expect(409);
    await administrer(litigeId, 'close', { issue: 'ACCORD', conclusion: 'Encore' }).expect(409);
  });

  it("est réservé à l'administrateur, qui voit les deux parties et l'état des lieux", async () => {
    const { client, loueur, litigeId } = await preparerLitige();
    for (const role of ['MODERATEUR', 'FINANCE'] as const) {
      const { jeton } = await c.creerCompte(role);
      await c.appeler('get', '/admin/disputes', jeton).expect(403);
      await administrer(
        litigeId,
        'sanctions',
        { partie: 'client', type: 'EXCLUSION', motif: 'Abus' },
        jeton,
      ).expect(403);
    }
    const { body } = await c.appeler('get', `/admin/disputes/${litigeId}`, admin.jeton).expect(200);
    expect(body).toMatchObject({
      client: { id: client.id, telephone: client.telephone, nbLitiges: 1, sanctions: [] },
      loueur: { id: loueur.id },
      etatsDesLieux: [{ type: 'DEPART' }],
    });
    const liste = await c.appeler('get', '/admin/disputes?limit=50', admin.jeton).expect(200);
    expect(liste.body.data.map(({ id }: { id: string }) => id)).toContain(litigeId);
  });

  it('ne laisse pas un agent juger sa propre affaire', async () => {
    const { litigeId, client } = await preparerLitige();
    await c.prisma.utilisateurRole.create({ data: { utilisateurId: client.id, role: 'ADMIN' } });
    const { accessToken } = await c.app
      .get(JetonsService)
      .ouvrirSession(client.id, { ip: '10.0.0.1' }, { doubleAuthentification: true });
    const { body } = await administrer(
      litigeId,
      'close',
      { issue: 'ACCORD', conclusion: 'Tout va bien' },
      accessToken,
    ).expect(403);
    expect(body.code).toBe('PROPRE_DOSSIER');
  });
});

describe('sanctions', () => {
  it('suspend un client : il finit sa location, sans en prendre de nouvelle', async () => {
    const { id, client, loueur, litigeId } = await preparerLitige();
    const autre = await p.creerVehicule((await p.creerLoueur()).id);
    const moi = async () => (await c.appeler('get', '/me', client.jeton).expect(200)).body;
    const sanction = { partie: 'client', type: 'SUSPENSION', motif: 'Dégâts non réglés' };
    await administrer(litigeId, 'sanctions', sanction).expect(422);
    await administrer(litigeId, 'sanctions', { ...sanction, jours: 30 }).expect(204);
    const refus = await p.reserver(client, autre.id).expect(403);
    expect(refus.body.code).toBe('COMPTE_SANCTIONNE');
    const [active] = (await moi()).sanctions;
    expect(active).toMatchObject({ type: 'SUSPENSION', motif: sanction.motif });
    expect(await p.evenements(client.id)).toContain('SANCTION_SUSPENSION');
    // L'autre partie n'en sait rien.
    const vue = await c.appeler('get', `/bookings/${id}`, loueur.jeton).expect(200);
    expect(JSON.stringify(vue.body)).not.toContain(sanction.motif);
    await c.appeler('post', `/bookings/${id}/checkout`, loueur.jeton).send({}).expect(200);

    // Une suspension se termine seule.
    await c.prisma.sanction.update({ where: { id: active.id }, data: { finLe: ilYA(1) } });
    expect((await moi()).sanctions).toEqual([]);
    await p.reserver(client, autre.id).expect(201);
  });

  it("exclut un loueur : ses annonces disparaissent jusqu'à la levée", async () => {
    const location = await preparerLitige();
    const { loueur, litigeId } = location;
    const vehicule = await p.creerVehicule(loueur.id);
    const recherche = async () => {
      const criteres = new URLSearchParams({
        villeId: vehicule.villeId,
        debut: dans(20).toISOString(),
        fin: dans(22).toISOString(),
        limit: '50',
      });
      const { body } = await c.appeler('get', `/vehicles/search?${criteres}`).expect(200);
      return body.data.some(({ id }: { id: string }) => id === vehicule.id);
    };
    expect(await recherche()).toBe(true);

    const demande = await p.louer({ mode: 'SUR_DEMANDE', loueur, periode: [30, 32] });
    await administrer(litigeId, 'sanctions', {
      partie: 'loueur',
      type: 'EXCLUSION',
      motif: 'Tromperie',
    }).expect(204);
    expect(await recherche()).toBe(false);
    await c.appeler('get', `/vehicles/${vehicule.id}`).expect(404);
    await p.reserver(await p.creerClient(), vehicule.id).expect(404);
    await c.appeler('post', `/owner/bookings/${demande.id}/accept`, loueur.jeton).expect(403);

    const { body } = await c.appeler('get', `/admin/disputes/${litigeId}`, admin.jeton).expect(200);
    const [sanction] = body.loueur.sanctions;
    expect(sanction).toMatchObject({ type: 'EXCLUSION', active: true, litigeId });
    const lever = () =>
      administrer(litigeId, `sanctions/${sanction.id}/lift`, { motif: 'Tout est réglé' });
    await administrer(litigeId, `sanctions/${randomUUID()}/lift`, { motif: 'Erreur' }).expect(404);
    await lever().expect(204);
    await lever().expect(409);
    expect(await recherche()).toBe(true);
    expect(await c.prisma.journalAudit.count({ where: { entiteId: loueur.id } })).toBe(2);
  });

  it('avertit sans rien bloquer, même une fois le litige clos', async () => {
    const { client, litigeId } = await preparerLitige();
    await administrer(litigeId, 'close', { issue: 'ACCORD', conclusion: 'Réglé' }).expect(204);
    await administrer(litigeId, 'sanctions', {
      partie: 'client',
      type: 'AVERTISSEMENT',
      motif: 'Retard répété',
    }).expect(204);
    const { body } = await c.appeler('get', '/me', client.jeton).expect(200);
    expect(body.sanctions).toMatchObject([{ type: 'AVERTISSEMENT', finLe: null }]);
    const autre = await p.creerVehicule((await p.creerLoueur()).id);
    await p.reserver(client, autre.id).expect(201);
  });

  const avertir = (litigeId: string, motif = 'Retard répété') =>
    administrer(litigeId, 'sanctions', { partie: 'client', type: 'AVERTISSEMENT', motif });
  const moi = async ({ jeton }: Compte) =>
    (await c.appeler('get', '/me', jeton).expect(200)).body.sanctions;

  it("suspend au 3e avertissement, jusqu'à la levée par l'administrateur", async () => {
    const { client, litigeId } = await preparerLitige();
    const autre = await p.creerVehicule((await p.creerLoueur()).id);
    await avertir(litigeId, 'Premier').expect(204);
    await avertir(litigeId, 'Deuxième').expect(204);
    expect(await moi(client)).toHaveLength(2);
    await avertir(litigeId, 'Troisième').expect(204);
    expect(await moi(client)).toMatchObject([
      { type: 'SUSPENSION', finLe: null, motif: '3 avertissements reçus' },
      { type: 'AVERTISSEMENT' },
      { type: 'AVERTISSEMENT' },
      { type: 'AVERTISSEMENT' },
    ]);
    expect(await p.evenements(client.id)).toContain('SANCTION_SUSPENSION_AUTO');
    await p.reserver(client, autre.id).expect(403);

    // Un avertissement de plus n'ajoute pas de seconde suspension.
    await avertir(litigeId, 'Quatrième').expect(204);
    const lire = async () =>
      (await c.appeler('get', `/admin/disputes/${litigeId}`, admin.jeton).expect(200)).body.client;
    const dossier = await lire();
    expect(dossier).toMatchObject({ avertissements: 4, avertissementsMax: 3 });
    const suspensions = dossier.sanctions.filter(
      ({ type }: { type: string }) => type === 'SUSPENSION',
    );
    expect(suspensions).toHaveLength(1);
    const bloques = async () =>
      (
        await c
          .appeler('get', '/admin/disputes?statut=SANCTIONNES&limit=50', admin.jeton)
          .expect(200)
      ).body.data.map(({ id }: { id: string }) => id);
    expect(await bloques()).toContain(litigeId);

    await administrer(litigeId, `sanctions/${suspensions[0].id}/lift`, {
      motif: 'Explications reçues',
    }).expect(204);
    // Le compte repart de zéro.
    expect(await moi(client)).toEqual([]);
    expect(await lire()).toMatchObject({ avertissements: 0 });
    expect(await bloques()).not.toContain(litigeId);
    await p.reserver(client, autre.id).expect(201);
  });

  it('retire un avertissement après 3 locations sans litige, le lendemain du retour', async () => {
    const { client, litigeId } = await preparerLitige();
    await avertir(litigeId).expect(204);
    await c.prisma.sanction.updateMany({
      where: { utilisateurId: client.id },
      data: { createdAt: dans(-10) },
    });
    const rendre = async (retour: Date) => {
      const location = await p.louer({ client, periode: [2, 4] });
      await p.demarrerLocation(location);
      const { id, loueur } = location;
      await c.appeler('post', `/bookings/${id}/checkout`, loueur.jeton).send({}).expect(200);
      await c.prisma.etatDesLieux.updateMany({
        where: { reservationId: id, type: 'RETOUR' },
        data: { confirmeLoueurLe: retour },
      });
      return id;
    };
    const restantes = async () => (await moi(client))[0]?.locationsRestantes;
    const retirer = () => c.app.get(AvertissementsService).retirer();

    await rendre(dans(-20)); // avant l'avertissement
    await rendre(new Date()); // un problème peut encore être signalé aujourd'hui
    expect(await restantes()).toBe(3);
    await rendre(dans(-5));
    await rendre(dans(-4));
    const troisieme = await rendre(dans(-3));
    await c.prisma.litige.create({
      data: { reservationId: troisieme, auteurId: client.id, motif: 'PANNE' },
    });
    await retirer();
    expect(await restantes()).toBe(1);

    await rendre(dans(-2));
    await retirer();
    expect(await moi(client)).toEqual([]);
    expect(await p.evenements(client.id)).toContain('AVERTISSEMENT_RETIRE');
    const sanction = await c.prisma.sanction.findFirstOrThrow({
      where: { utilisateurId: client.id },
    });
    expect(sanction).toMatchObject({ leveeParId: null, leveeLe: expect.any(Date) });
  });

  it('retient la suppression du compte', async () => {
    const { client, litigeId } = await preparerLitige();
    await administrer(litigeId, 'sanctions', {
      partie: 'client',
      type: 'EXCLUSION',
      motif: 'Vol',
    }).expect(204);
    const { body } = await c
      .appeler('post', '/me/delete', client.jeton)
      .send({ motDePasse: MOT_DE_PASSE })
      .expect(409);
    expect(body.details.motifs).toEqual(
      expect.arrayContaining(['LITIGE_OUVERT', 'COMPTE_SANCTIONNE']),
    );
  });
});
