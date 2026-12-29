import type { ReponseAvisAdmin, ReponseReservation } from '@bougna/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AvisService } from '../src/avis/avis.service';
import { type Contexte, demarrer } from './outils';
import { type Compte, dans, ilYA, type Parcours, preparerParcours } from './parcours';

let c: Contexte;
let p: Parcours;
let moderateur: Compte;
let service: AvisService;

beforeAll(async () => {
  c = await demarrer();
  p = await preparerParcours(c);
  moderateur = await c.creerCompte('MODERATEUR');
  service = c.app.get(AvisService);
});
afterAll(() => c.app.close());

type Location = Awaited<ReturnType<Parcours['louer']>>;
const DU_CLIENT = { note: 4, noteVehicule: 5 };
const JOUR = 24 * 60;

const fixerRetour = (reservationId: string, confirmeLoueurLe: Date) =>
  c.prisma.etatDesLieux.updateMany({
    where: { reservationId, type: 'RETOUR' },
    data: { confirmeLoueurLe },
  });

/** Location rendue il y a une heure. */
const rendre = async (options: Parameters<Parcours['louer']>[0] = {}): Promise<Location> => {
  const location = await p.louer({ periode: [2, 4], ...options });
  await p.demarrerLocation(location);
  await c
    .appeler('post', `/bookings/${location.id}/checkout`, location.loueur.jeton)
    .send({})
    .expect(200);
  await fixerRetour(location.id, ilYA(60));
  return location;
};
const donner = ({ id }: { id: string }, { jeton }: Compte, saisie: object) =>
  c.appeler('post', `/bookings/${id}/reviews`, jeton).send(saisie);
const modifier = ({ id }: { id: string }, { jeton }: Compte, saisie: object) =>
  c.appeler('patch', `/bookings/${id}/reviews`, jeton).send(saisie);
const lire = async ({ id }: { id: string }, { jeton }: Compte) =>
  (await c.appeler('get', `/bookings/${id}`, jeton).expect(200)).body as ReponseReservation;
/** Fait passer les 5 minutes de modification. */
const figer = ({ id }: { id: string }) =>
  c.prisma.avis.updateMany({ where: { reservationId: id }, data: { createdAt: ilYA(6) } });
const publics = async (vehiculeId: string) =>
  (await c.appeler('get', `/vehicles/${vehiculeId}/reviews`).expect(200)).body;
const examiner = async (id: string) =>
  (await c.appeler('get', `/admin/reviews/${id}`, moderateur.jeton).expect(200))
    .body as ReponseAvisAdmin;
const decider = (id: string, action: 'approve' | 'reject', corps: object, jeton?: string) =>
  c.appeler('post', `/admin/reviews/${id}/${action}`, jeton ?? moderateur.jeton).send(corps);

describe('donner un avis', () => {
  it('garde les avis cachés jusqu’à ce que les deux soient donnés et figés', async () => {
    const location = await rendre();
    const { client, loueur, vehicule } = location;
    const { body } = await donner(location, client, DU_CLIENT).expect(201);
    expect(body).toMatchObject({
      avisPossible: false,
      avis: {
        autreDonne: false,
        recu: null,
        donne: { ...DU_CLIENT, commentaire: null, visible: false },
      },
    });
    expect((await donner(location, client, DU_CLIENT).expect(409)).body.code).toBe(
      'AVIS_DEJA_DONNE',
    );
    const vuDuLoueur = await lire(location, loueur);
    expect(vuDuLoueur).toMatchObject({
      avisPossible: true,
      avis: { autreDonne: true, donne: null, recu: null },
    });

    await donner(location, loueur, { note: 2 }).expect(201);
    await service.decouvrir();
    expect((await lire(location, client)).avis.recu).toBeNull();
    expect((await publics(vehicule.id)).data).toEqual([]);

    await figer(location);
    await service.decouvrir();
    await service.decouvrir();
    expect((await lire(location, client)).avis).toMatchObject({
      recu: { note: 2, noteVehicule: null },
      donne: { visible: true, modifiableJusquAu: null },
    });
    expect((await lire(location, loueur)).avis.recu).toMatchObject(DU_CLIENT);
    const recus = async (id: string) =>
      (await p.evenements(id)).filter((evenement) => evenement === 'AVIS_RECU');
    expect(await recus(client.id)).toHaveLength(1);
    expect(await recus(loueur.id)).toHaveLength(1);
  });

  it('découvre un avis seul à la fin des 14 jours, puis refuse celui de l’autre', async () => {
    const location = await rendre();
    const { client, loueur, vehicule } = location;
    await donner(location, client, { note: 1, noteVehicule: 2 }).expect(201);
    await figer(location);
    await service.decouvrir();
    expect((await lire(location, loueur)).avis.recu).toBeNull();

    await fixerRetour(location.id, ilYA(14 * JOUR + 1));
    await service.decouvrir();
    expect((await publics(vehicule.id)).note).toBe(2);
    expect((await donner(location, loueur, { note: 1 }).expect(409)).body.code).toBe(
      'AVIS_HORS_DELAI',
    );
    // Un retour confirmé très tard ne permet pas de répliquer par une note.
    await fixerRetour(location.id, ilYA(60));
    await donner(location, loueur, { note: 1 }).expect(409);
    expect((await lire(location, loueur)).avisPossible).toBe(false);
  });

  it('s’ouvre 24 h après la fin prévue si le loueur ne confirme pas le retour', async () => {
    const location = await p.louer({ periode: [2, 4] });
    await donner(location, location.client, DU_CLIENT).expect(409);
    await p.demarrerLocation(location);
    const finir = (minutes: number) =>
      c.prisma.reservation.update({
        where: { id: location.id },
        data: {
          dateDebut: ilYA(5 * JOUR),
          dateFin: ilYA(minutes),
          finBloquee: ilYA(minutes - 120),
        },
      });
    await finir(23 * 60);
    await donner(location, location.client, DU_CLIENT).expect(409);
    await finir(25 * 60);
    await donner(location, location.client, DU_CLIENT).expect(201);
    expect(await p.statut(location.id)).toBe('EN_COURS');
  });

  it('demande la note du véhicule au client seul, et refuse les tiers', async () => {
    const location = await rendre();
    await donner(location, location.client, { note: 4 }).expect(422);
    await donner(location, location.loueur, DU_CLIENT).expect(422);
    for (const note of [0, 6, 3.5]) {
      await donner(location, location.loueur, { note }).expect(422);
    }
    await donner(location, await p.creerClient(), DU_CLIENT).expect(404);
  });
});

describe('modifier un avis', () => {
  it('est possible 5 minutes', async () => {
    const location = await rendre();
    const { client } = location;
    await modifier(location, client, DU_CLIENT).expect(404);
    await donner(location, client, { ...DU_CLIENT, commentaire: 'Bien' }).expect(201);
    const { body } = await modifier(location, client, { note: 3, noteVehicule: 3 }).expect(200);
    expect(body.avis.donne).toMatchObject({ note: 3, noteVehicule: 3, commentaire: null });
    await figer(location);
    expect((await modifier(location, client, DU_CLIENT).expect(409)).body.code).toBe('AVIS_FIGE');
    expect((await lire(location, client)).avis.donne?.modifiableJusquAu).toBeNull();
  });

  it('ne l’est plus après la décision de Bougna, prise sur le texte relu', async () => {
    const location = await rendre();
    const { client } = location;
    const { body } = await donner(location, client, {
      ...DU_CLIENT,
      commentaire: 'Super',
    }).expect(201);
    const { id } = body.avis.donne;
    const vu = (await examiner(id)).commentaire!;
    await modifier(location, client, { ...DU_CLIENT, commentaire: 'Super voiture' }).expect(200);
    expect(
      (await decider(id, 'approve', { objet: 'commentaire', vuLe: vu.date }).expect(409)).body.code,
    ).toBe('AVIS_MODIFIE');
    const { commentaire } = await examiner(id);
    await decider(id, 'approve', { objet: 'commentaire', vuLe: commentaire!.date }).expect(204);
    await modifier(location, client, DU_CLIENT).expect(409);
  });
});

describe('modération', () => {
  /** Deux avis figés ; celui du client a un texte à relire. */
  const preparer = async () => {
    const location = await rendre();
    const { body } = await donner(location, location.client, {
      ...DU_CLIENT,
      commentaire: 'Voiture impeccable',
    }).expect(201);
    await donner(location, location.loueur, { note: 5 }).expect(201);
    await figer(location);
    await service.decouvrir();
    return { ...location, avisId: body.avis.donne.id as string };
  };

  it('publie un commentaire relu, sous le prénom et l’initiale', async () => {
    const { avisId, vehicule, client } = await preparer();
    expect((await publics(vehicule.id)).data).toEqual([]);
    const { body: file } = await c
      .appeler('get', '/admin/reviews?limit=50', moderateur.jeton)
      .expect(200);
    expect(file.data.map(({ id }: { id: string }) => id)).toContain(avisId);

    const { commentaire } = await examiner(avisId);
    const decision = { objet: 'commentaire', vuLe: commentaire!.date };
    await decider(avisId, 'approve', decision, client.jeton).expect(403);
    await decider(avisId, 'approve', decision).expect(204);
    expect(await publics(vehicule.id)).toMatchObject({
      note: 5,
      data: [{ auteur: 'Awa N.', ...DU_CLIENT, commentaire: 'Voiture impeccable', reponse: null }],
    });
    const { body: fiche } = await c.appeler('get', `/vehicles/${vehicule.id}`).expect(200);
    expect(fiche).toMatchObject({ note: 5, nbAvis: 1, loueur: { note: 4, nbAvis: 1 } });

    await c.prisma.utilisateur.update({
      where: { id: client.id },
      data: { deletedAt: new Date() },
    });
    expect((await publics(vehicule.id)).data[0].auteur).toBeNull();
  });

  it('cache un texte rejeté mais compte ses notes', async () => {
    const { avisId, vehicule, client } = await preparer();
    const vuLe = (await examiner(avisId)).commentaire!.date;
    await decider(avisId, 'reject', { objet: 'commentaire', vuLe }).expect(422);
    await decider(avisId, 'reject', { objet: 'commentaire', vuLe, motif: 'Insultes' }).expect(204);
    expect(await publics(vehicule.id)).toMatchObject({
      note: 5,
      data: [{ ...DU_CLIENT, commentaire: null }],
    });
    expect(await p.evenements(client.id)).toContain('AVIS_REJETE');
    // Une erreur se corrige, et un texte publié se retire.
    await decider(avisId, 'approve', { objet: 'commentaire', vuLe }).expect(204);
    expect((await publics(vehicule.id)).data[0].commentaire).toBe('Voiture impeccable');
    await decider(avisId, 'approve', { objet: 'commentaire', vuLe }).expect(409);
  });

  it('relit la réponse, unique, de la personne notée', async () => {
    const location = await preparer();
    const { avisId, vehicule, loueur, client } = location;
    const repondre = (jeton: string, texte = 'Merci à vous') =>
      c.appeler('post', `/reviews/${avisId}/reply`, jeton).send({ texte });
    await repondre(loueur.jeton).expect(404); // pas encore visible
    const vuLe = (await examiner(avisId)).commentaire!.date;
    await decider(avisId, 'approve', { objet: 'commentaire', vuLe }).expect(204);
    await repondre(client.jeton).expect(404);
    await repondre(loueur.jeton).expect(204);
    await repondre(loueur.jeton).expect(409);
    expect((await publics(vehicule.id)).data[0].reponse).toBeNull();
    expect((await lire(location, client)).avis.donne?.reponse).toBeNull();
    expect((await lire(location, loueur)).avis.recu?.reponse).toMatchObject({
      statut: 'EN_ATTENTE',
    });

    const { reponse } = await examiner(avisId);
    await decider(avisId, 'approve', { objet: 'reponse', vuLe: reponse!.date }).expect(204);
    expect((await publics(vehicule.id)).data[0].reponse).toBe('Merci à vous');
    expect(await p.evenements(client.id)).toContain('AVIS_REPONSE');
  });
});

describe('notes', () => {
  it('fait les moyennes, filtre le catalogue et garde la note du client entre loueurs', async () => {
    const client = await p.creerClient();
    const loueur = await p.creerLoueur();
    const { id: ville } = await p.creerVille();
    const noter = async (note: number, noteVehicule: number) => {
      const location = await rendre({ client, loueur, villeId: ville });
      await donner(location, client, { note, noteVehicule }).expect(201);
      await donner(location, loueur, { note }).expect(201);
      await figer(location);
      return location;
    };
    const premiere = await noter(5, 4);
    const seconde = await noter(2, 5);
    await service.decouvrir();
    const { body: fiche } = await c.appeler('get', `/vehicles/${premiere.vehicule.id}`).expect(200);
    expect(fiche).toMatchObject({ note: 4, nbAvis: 1, loueur: { note: 3.5, nbAvis: 2 } });

    const chercher = async (noteMin: number) => {
      const { villeId } = premiere.vehicule;
      const periode = `debut=${dans(20).toISOString()}&fin=${dans(21).toISOString()}`;
      const { body } = await c
        .appeler(
          'get',
          `/vehicles/search?villeId=${villeId}&${periode}&noteMin=${noteMin}&limit=50`,
        )
        .expect(200);
      return body.data.map(({ id }: { id: string }) => id) as string[];
    };
    expect(await chercher(4)).toEqual(
      expect.arrayContaining([premiere.vehicule.id, seconde.vehicule.id]),
    );
    expect(await chercher(4.5)).not.toContain(premiere.vehicule.id);

    // Un autre loueur, qui reçoit une réservation de ce client.
    const autre = await p.louer({ client, periode: [30, 32] });
    expect((await lire(autre, autre.loueur)).noteClient).toEqual({ note: 3.5, nbAvis: 2 });
    expect((await lire(autre, client)).noteClient).toBeNull();
    const chemin = `/owner/bookings/${autre.id}/client-reviews`;
    const { body } = await c.appeler('get', chemin, autre.loueur.jeton).expect(200);
    expect(body).toMatchObject({ note: 3.5, meta: { total: 2 } });
    await c.appeler('get', chemin, loueur.jeton).expect(404);
    await c.appeler('get', chemin, client.jeton).expect(403);

    const recus = (await c.appeler('get', '/me/reviews?vue=client', client.jeton).expect(200)).body;
    expect(recus).toMatchObject({ note: 3.5, meta: { total: 2 } });
    expect(recus.data[0]).toMatchObject({ vehicule: 'Toyota RAV4', reservationId: seconde.id });
  });
});

describe('invitations', () => {
  it('invite une fois, le lendemain du retour, ceux qui n’ont rien donné', async () => {
    const location = await rendre();
    const { client, loueur } = location;
    const invitations = async (id: string) =>
      (await p.evenements(id)).filter((evenement) => evenement === 'AVIS_INVITATION').length;
    await service.inviter();
    expect(await invitations(client.id)).toBe(0);

    await donner(location, loueur, { note: 5 }).expect(201);
    await fixerRetour(location.id, ilYA(25 * 60));
    await service.inviter();
    await service.inviter();
    expect(await invitations(client.id)).toBe(1);
    expect(await invitations(loueur.id)).toBe(0);
  });
});
