import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { estChevauchement } from '../src/prisma/prisma.service';
import { type Contexte, demarrer } from './outils';
import { type Compte, dans, ETAT_DEPART, ilYA, type Parcours, preparerParcours } from './parcours';

let c: Contexte;
let p: Parcours;
let admin: Compte;
beforeAll(async () => {
  c = await demarrer();
  p = await preparerParcours(c);
  admin = await c.creerCompte('ADMIN');
});
afterAll(() => c.app.close());

const lire = async (compte: Compte, id: string) =>
  (await c.appeler('get', `/bookings/${id}`, compte.jeton).expect(200)).body;
const agirLoueur = (loueur: Compte, id: string, action: string, corps: object = {}) =>
  c.appeler('post', `/owner/bookings/${id}/${action}`, loueur.jeton).send(corps);
const annuler = (client: Compte, id: string, montantRembourseAttendu: number) =>
  c.appeler('post', `/bookings/${id}/cancel`, client.jeton).send({ montantRembourseAttendu });
const annulerAdmin = (id: string, corps: object, compte = admin) =>
  p.envoyer(compte.jeton, `/admin/bookings/${id}/cancel`, corps);
const remboursements = (reservationId: string) =>
  c.prisma.remboursement.findMany({ where: { paiement: { reservationId } } });
const enBase = (id: string) => c.prisma.reservation.findUniqueOrThrow({ where: { id } });

describe('création', () => {
  it('fige le prix du serveur, la commission et les conditions', async () => {
    const loueur = await p.creerLoueur();
    await c.prisma.loueurProfil.update({
      where: { utilisateurId: loueur.id },
      data: { tauxCommissionSpecifique: 10 },
    });
    const vehicule = await p.creerVehicule(loueur.id);
    const client = await p.creerClient();
    const { body } = await p.reserver(client, vehicule.id, [10, 12.1]).expect(201);
    expect(body).toMatchObject({
      statut: 'EN_ATTENTE_PAIEMENT',
      nbJours: 3,
      montantTotal: 135_000,
      caution: 150_000,
      vuePar: 'client',
      montantLoueur: null,
      contact: { nom: 'Awa Ndong', telephone: null },
      immatriculation: null,
      adresse: null,
      position: null,
    });
    expect(body.reference).toMatch(/^BGN-\d{4}-\d{6}$/);
    expect(new Date(body.expireLe).getTime() - Date.now()).toBeGreaterThan(14 * 60_000);
    expect(await enBase(body.id)).toMatchObject({
      montantCommission: 13_500,
      montantLoueur: 121_500,
    });

    const avecMontant = p.saisie(vehicule.id, [20, 22], { montantTotal: 1 });
    await p.envoyer(client.jeton, '/bookings', avecMontant).expect(422);
  });

  it("n'accepte qu'une réservation sur le même créneau", async () => {
    const vehicule = await p.creerVehicule((await p.creerLoueur()).id);
    const clients = await Promise.all(Array.from({ length: 5 }, () => p.creerClient()));
    const reponses = await Promise.all(clients.map((client) => p.reserver(client, vehicule.id)));
    expect(reponses.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409]);
    const refus = reponses.find((r) => r.status === 409);
    expect(refus?.body).toMatchObject({ code: 'VEHICULE_INDISPONIBLE' });
    // Le tampon de 2 h compte aussi (RG-02).
    await p.reserver(clients[0]!, vehicule.id, [12.05, 14]).expect(409);
    await p.reserver(clients[0]!, vehicule.id, [12.1, 14]).expect(201);
  });

  it("reste protégée par la contrainte d'exclusion", async () => {
    const { id } = await p.louer();
    const { politiqueAnnulation, ...reste } = await enBase(id);
    const copie = {
      ...reste,
      politiqueAnnulation: politiqueAnnulation as object[],
      id: randomUUID(),
      reference: randomUUID(),
    };
    const erreur: unknown = await c.prisma.reservation.create({ data: copie }).catch((e) => e);
    expect(estChevauchement(erreur)).toBe(true);
    expect(estChevauchement(new Error('autre'))).toBe(false);
  });

  it('répond la même chose à une requête renvoyée', async () => {
    const vehicule = await p.creerVehicule((await p.creerLoueur()).id);
    const client = await p.creerClient();
    const corps = p.saisie(vehicule.id, [10, 12]);
    const cle = randomUUID();
    const creer = (envoi: object) => p.envoyer(client.jeton, '/bookings', envoi, cle);
    const premiere = await creer(corps).expect(201);
    const seconde = await creer(corps).expect(201);
    expect(seconde.body).toEqual(premiere.body);
    const autre = await creer({ ...corps, lieuPrise: 'Louis' }).expect(422);
    expect(autre.body.code).toBe('CLE_IDEMPOTENCE_REUTILISEE');
    const sansCle = await c.appeler('post', '/bookings', client.jeton).send(corps).expect(422);
    expect(sansCle.body.code).toBe('CLE_IDEMPOTENCE_REQUISE');
  });

  it('libère la clé après une erreur, et ne traite pas deux envois simultanés', async () => {
    const vehicule = await p.creerVehicule((await p.creerLoueur()).id);
    const client = await p.creerClient({ datePermis: null });
    const corps = p.saisie(vehicule.id, [10, 12]);
    const cle = randomUUID();
    const creer = () => p.envoyer(client.jeton, '/bookings', corps, cle);
    await creer().expect(422);
    await c.prisma.utilisateur.update({
      where: { id: client.id },
      data: { datePermis: new Date('2015-01-01') },
    });
    const reponses = await Promise.all([creer(), creer(), creer()]);
    expect(reponses.filter((r) => r.status === 201).length).toBeGreaterThan(0);
    expect(await c.prisma.reservation.count({ where: { clientId: client.id } })).toBe(1);
  });

  it("refuse un retour après l'expiration d'un papier du véhicule", async () => {
    const vehicule = await p.creerVehicule((await p.creerLoueur()).id);
    const client = await p.creerClient();
    await c.prisma.documentKyc.updateMany({
      where: { vehiculeId: vehicule.id, type: 'ASSURANCE' },
      data: { dateExpiration: dans(12) },
    });
    const refus = await p.reserver(client, vehicule.id, [10, 13.1]).expect(409);
    expect(refus.body.code).toBe('PAPIERS_EXPIRENT');
    const trouver = async (fin: number) => {
      const periode = `debut=${dans(10).toISOString()}&fin=${dans(fin).toISOString()}`;
      const { body } = await c
        .appeler('get', `/vehicles/search?${periode}&villeId=${vehicule.villeId}&limit=50`)
        .expect(200);
      return body.data.some(({ id }: { id: string }) => id === vehicule.id);
    };
    expect(await trouver(13.1)).toBe(false);
    expect(await trouver(12)).toBe(true);
    const calendrier = await c
      .appeler(
        'get',
        `/vehicles/${vehicule.id}/availability?debut=${dans(9).toISOString()}&fin=${dans(20).toISOString()}`,
      )
      .expect(200);
    expect(calendrier.body).toHaveLength(1);
    // Le jour même de l'expiration, le retour reste possible.
    await p.reserver(client, vehicule.id, [10, 12]).expect(201);
  });

  it('contrôle le conducteur, les dates et le véhicule', async () => {
    const loueur = await p.creerLoueur();
    const vehicule = await p.creerVehicule(loueur.id);
    const jeune = await p.creerClient({
      dateNaissance: dans(-19 * 365),
      datePermis: dans(-365),
      documents: undefined,
    });
    const refus = await p.reserver(jeune, vehicule.id).expect(422);
    expect(refus.body).toMatchObject({
      code: 'CONDUCTEUR_NON_ELIGIBLE',
      details: {
        motifs: ['AGE_INSUFFISANT', 'PERMIS_TROP_RECENT', 'PHOTO_PERMIS_MANQUANTE'],
        ageMin: 21,
      },
    });
    const client = await p.creerClient();
    await p.reserver(client, vehicule.id, [0.05, 2]).expect(422);
    await p.reserver(client, randomUUID()).expect(404);
    await p.reserver(loueur, vehicule.id).expect(403);

    await c.prisma.utilisateurRole.create({ data: { utilisateurId: loueur.id, role: 'CLIENT' } });
    const sienne = await p.reserver(loueur, vehicule.id).expect(403);
    expect(sienne.body.code).toBe('PROPRE_VEHICULE');
  });

  it('libère aussitôt un créneau dont le paiement est échu', async () => {
    const vehicule = await p.creerVehicule((await p.creerLoueur()).id);
    const { body } = await p.reserver(await p.creerClient(), vehicule.id).expect(201);
    await c.prisma.reservation.update({
      where: { id: body.id },
      data: { expireLe: ilYA(1) },
    });
    await p.reserver(await p.creerClient(), vehicule.id).expect(201);
    expect(await p.statut(body.id)).toBe('EXPIREE');
    const historique = await c.prisma.reservationHistorique.findMany({
      where: { reservationId: body.id },
      orderBy: { date: 'asc' },
    });
    expect(historique.map((h) => h.nouveauStatut)).toEqual(['EN_ATTENTE_PAIEMENT', 'EXPIREE']);
  });
});

describe('consultation', () => {
  it('donne les coordonnées seulement après confirmation, et à personne d’autre', async () => {
    const { id, client, loueur } = await p.louer({ mode: 'SUR_DEMANDE' });
    expect(await lire(client, id)).toMatchObject({
      statut: 'EN_ATTENTE_LOUEUR',
      contact: { telephone: null },
      immatriculation: null,
    });
    expect(await lire(loueur, id)).toMatchObject({
      vuePar: 'loueur',
      contact: { telephone: null },
      montantLoueur: 76_500,
    });
    await agirLoueur(loueur, id, 'accept').expect(204);
    expect(await lire(client, id)).toMatchObject({
      statut: 'CONFIRMEE',
      contact: { telephone: loueur.telephone },
      adresse: '12 rue des Manguiers',
      position: { latitude: 0.41234, longitude: 9.44321 },
      paiement: { statut: 'REUSSI' },
    });
    expect((await lire(loueur, id)).contact.telephone).toBe(client.telephone);

    const intrus = await p.creerClient();
    await c.appeler('get', `/bookings/${id}`, intrus.jeton).expect(404);
    await annuler(intrus, id, 0).expect(404);
    await agirLoueur(await p.creerLoueur(), id, 'cancel', { motif: 'Panne' }).expect(404);
    await c.appeler('get', `/bookings/${id}`).expect(401);
  });

  it('classe les réservations par onglet, et cache au loueur celles non payées', async () => {
    const loueur = await p.creerLoueur();
    const client = await p.creerClient();
    const vehicule = await p.creerVehicule(loueur.id);
    const impayee = (await p.reserver(client, vehicule.id).expect(201)).body.id as string;
    const demande = await p.louer({ mode: 'SUR_DEMANDE', loueur, client });
    const lister = async (chemin: string, compte: Compte) =>
      (await c.appeler('get', chemin, compte.jeton).expect(200)).body.data.map(
        (r: { id: string }) => r.id,
      );
    expect(await lister('/bookings?etat=a_traiter', client)).toEqual([impayee]);
    expect(await lister('/bookings?etat=a_venir', client)).toEqual([demande.id]);
    expect(await lister('/owner/bookings?etat=a_traiter', loueur)).toEqual([demande.id]);
    expect(await lister('/owner/bookings', loueur)).toEqual([demande.id]);
    await c.appeler('get', `/bookings/${impayee}`, loueur.jeton).expect(404);
  });

  it('montre au client les locations de la période, sans celles annulées', async () => {
    const client = await p.creerClient();
    const louee = await p.louer({ client });
    const annulee = await p.louer({ client });
    await c.prisma.reservation.update({
      where: { id: annulee.id },
      data: { statut: 'ANNULEE_CLIENT' },
    });
    const { dateDebut, dateFin } = await enBase(louee.id);
    const lister = async (debut: Date, fin: Date, jeton = client.jeton) =>
      (
        await c
          .appeler('get', '/bookings/calendar', jeton)
          .query({ debut: debut.toISOString(), fin: fin.toISOString() })
          .expect(200)
      ).body.map((r: { id: string }) => r.id);
    const plusTard = new Date(dateFin.getTime() + 86_400_000);
    expect(await lister(dateDebut, dateFin)).toEqual([louee.id]);
    // Une location qui commence avant la période et finit pendant y figure.
    expect(await lister(new Date(dateFin.getTime() - 1), plusTard)).toEqual([louee.id]);
    expect(await lister(dateFin, plusTard)).toEqual([]);
    expect(await lister(dateDebut, dateFin, (await p.creerClient()).jeton)).toEqual([]);
    await c.appeler('get', '/bookings/calendar', client.jeton).expect(422);
  });
});

describe('réponse du loueur', () => {
  it('refuse avec un motif et rembourse tout', async () => {
    const { id, client, loueur, paiementId } = await p.louer({ mode: 'SUR_DEMANDE' });
    await agirLoueur(loueur, id, 'refuse').expect(422);
    await agirLoueur(loueur, id, 'refuse', { motif: 'Véhicule en panne' }).expect(204);
    expect(await enBase(id)).toMatchObject({ statut: 'REFUSEE', montantRembourse: 90_000 });
    expect(await remboursements(id)).toMatchObject([
      { montant: 90_000, statut: 'EFFECTUE', tentatives: 1 },
    ]);
    const paiement = await c.prisma.paiement.findUniqueOrThrow({ where: { id: paiementId } });
    expect(paiement.statut).toBe('REMBOURSE');
    await agirLoueur(loueur, id, 'accept').expect(409);
    expect(await p.evenements(client.id)).toEqual(['PAIEMENT_REUSSI', 'RESERVATION_REFUSEE']);
    const message = (await c.recus(client.email)).at(-1);
    expect(message?.contenu).toContain('Vous êtes remboursé de 90 000 FCFA');
  });

  it('répond au plus tard au début de la location', async () => {
    const { id, reservation } = await p.louer({ mode: 'SUR_DEMANDE', periode: [0.2, 2] });
    expect((await enBase(id)).reponseLoueurAvant?.toISOString()).toBe(reservation.debut);
  });
});

describe('annulation', () => {
  const placer = (id: string, debut: Date) =>
    c.prisma.reservation.update({ where: { id }, data: { dateDebut: debut } });

  it.each([
    [10, 100, 90_000, 0],
    [1.5, 50, 45_000, 38_250],
    // 2 jours : un seul est retenu, même à la dernière minute.
    [0.5, 50, 45_000, 38_250],
  ])('par le client à %s jours : %s %%', async (jours, pct, rembourse, loueurRecoit) => {
    const { id, client } = await p.louer();
    await placer(id, dans(jours));
    const { body } = await c
      .appeler('get', `/bookings/${id}/cancellation`, client.jeton)
      .expect(200);
    expect(body).toEqual({ remboursementPct: pct, montantRembourse: rembourse });
    const refus = await annuler(client, id, rembourse + 1).expect(409);
    expect(refus.body.code).toBe('REMBOURSEMENT_MODIFIE');
    await annuler(client, id, rembourse).expect(204);
    expect(await enBase(id)).toMatchObject({
      statut: 'ANNULEE_CLIENT',
      montantRembourse: rembourse,
      partLoueurAnnulation: loueurRecoit,
    });
    expect((await remboursements(id)).map((r) => r.montant)).toEqual(rembourse ? [rembourse] : []);
    await annuler(client, id, rembourse).expect(409);
  });

  it('rembourse tout avant la réponse du loueur, même à moins de 24 h', async () => {
    const { id, client } = await p.louer({ mode: 'SUR_DEMANDE' });
    await placer(id, dans(0.3));
    await annuler(client, id, 90_000).expect(204);
    expect(await enBase(id)).toMatchObject({ montantRembourse: 90_000, partLoueurAnnulation: 0 });
  });

  it('applique les conditions acceptées à la réservation, pas les réglages actuels', async () => {
    const { id, client } = await p.louer();
    await c.prisma.reservation.update({
      where: { id },
      data: { politiqueAnnulation: [{ delaiMinHeures: 0, remboursementPct: 80 }] },
    });
    await annuler(client, id, 72_000).expect(204);
  });

  it('avant le paiement : libère le créneau, et rembourse un débit arrivé après', async () => {
    const vehicule = await p.creerVehicule((await p.creerLoueur()).id);
    const client = await p.creerClient();
    const { id } = (await p.reserver(client, vehicule.id).expect(201)).body;
    const paiement = (await p.payer(client, id).expect(201)).body;
    const { body } = await c
      .appeler('get', `/bookings/${id}/cancellation`, client.jeton)
      .expect(200);
    expect(body.montantRembourse).toBe(0);
    await annuler(client, id, 0).expect(204);
    expect(await p.statut(id)).toBe('EXPIREE');
    await p.reserver(await p.creerClient(), vehicule.id).expect(201);

    expect((await p.notifier(paiement.id)).status).toBe(204);
    expect(await p.statut(id)).toBe('EXPIREE');
    expect(await remboursements(id)).toMatchObject([{ montant: 90_000, statut: 'EFFECTUE' }]);
  });

  it('par le loueur : tout est remboursé, puis suspension à la troisième', async () => {
    const loueur = await p.creerLoueur();
    for (const attendu of ['VALIDE', 'VALIDE', 'SUSPENDU']) {
      const { id, client } = await p.louer({ loueur });
      await agirLoueur(loueur, id, 'cancel', { motif: 'Panne moteur' }).expect(204);
      expect(await remboursements(id)).toMatchObject([{ montant: 90_000, statut: 'EFFECTUE' }]);
      expect((await p.evenements(client.id)).at(-1)).toBe('ANNULATION_PAR_LOUEUR');
      const { statutKyc } = await c.prisma.utilisateur.findUniqueOrThrow({
        where: { id: loueur.id },
      });
      expect(statutKyc).toBe(attendu);
    }
    const recus = await p.evenements(loueur.id);
    expect(recus.filter((e) => e === 'AVERTISSEMENT_ANNULATION')).toHaveLength(2);
    expect(recus.at(-1)).toBe('KYC_SUSPENDU');
    // Distincte d'une pièce expirée : seul un administrateur la lève.
    const derniere = await c.prisma.historiqueStatut.findFirst({
      where: { entite: 'UTILISATEUR_KYC', entiteId: loueur.id },
      orderBy: { date: 'desc' },
    });
    expect(derniere?.auteurId).not.toBeNull();

    // Rétabli, il repart avec un compteur neuf.
    await c.prisma.documentKyc.create({
      data: {
        utilisateurId: loueur.id,
        type: 'PIECE_IDENTITE',
        fichierCle: 'identite.png',
        statut: 'VALIDE',
      },
    });
    await c
      .appeler('post', `/admin/kyc/${loueur.id}/reinstate`, admin.jeton)
      .send({ motif: 'Engagement pris' })
      .expect(204);
    const profil = await c.prisma.loueurProfil.findUniqueOrThrow({
      where: { utilisateurId: loueur.id },
    });
    expect(profil.nbAnnulations).toBe(0);
  });

  it("par l'administrateur, avec la part remboursée choisie", async () => {
    const { id, loueur } = await p.louer();
    const finance = await c.creerCompte('FINANCE');
    await annulerAdmin(id, { motif: 'Client absent' }, finance).expect(403);
    await annulerAdmin(id, { remboursementPct: 0 }).expect(422);
    await annulerAdmin(id, { motif: 'Client absent', remboursementPct: 0 }).expect(204);
    expect(await enBase(id)).toMatchObject({
      statut: 'ANNULEE_ADMIN',
      montantRembourse: 0,
      partLoueurAnnulation: 76_500,
      motifAnnulation: 'Client absent',
    });
    expect(await remboursements(id)).toEqual([]);
    const profil = await c.prisma.loueurProfil.findUniqueOrThrow({
      where: { utilisateurId: loueur.id },
    });
    expect(profil.nbAnnulations).toBe(0);

    const partage = await p.louer();
    await annulerAdmin(partage.id, { motif: 'Faute partagée', remboursementPct: 30 }).expect(204);
    const paiement = await c.prisma.paiement.findUniqueOrThrow({
      where: { id: partage.paiementId },
    });
    expect(paiement.statut).toBe('REMBOURSE_PARTIEL');

    const demande = await p.louer({ mode: 'SUR_DEMANDE' });
    await annulerAdmin(demande.id, { motif: 'Fraude', remboursementPct: 50 }).expect(422);
    await annulerAdmin(demande.id, { motif: 'Fraude' }).expect(204);
    expect((await enBase(demande.id)).montantRembourse).toBe(90_000);
  });
});

describe('prise en charge et restitution', () => {
  const agir = (compte: Compte, chemin: string, corps: object) =>
    c.appeler('post', chemin, compte.jeton).send(corps);
  const photographier = (compte: Compte, id: string, champs: object = { type: 'DEPART' }) =>
    c
      .appeler('post', `/bookings/${id}/photos`, compte.jeton)
      .field(champs as Record<string, string>)
      .attach('fichier', image, 'photo.png');
  let image: Buffer;
  beforeAll(async () => {
    image = await sharp({ create: { width: 900, height: 600, channels: 3, background: 'navy' } })
      .png()
      .toBuffer();
  });
  const auDepart = async () => {
    const location = await p.louer();
    await c.prisma.reservation.update({
      where: { id: location.id },
      data: { dateDebut: ilYA(5) },
    });
    return location;
  };

  it('démarre quand le client accepte l’état des lieux, puis se termine', async () => {
    const { id, client, loueur, vehicule } = await p.louer();
    const equipement = await c.prisma.equipement.create({
      data: { libelle: `Sièges enfant ${id}`, vehicules: { create: { vehiculeId: vehicule.id } } },
    });
    const remettre = (corps: object = ETAT_DEPART) =>
      agir(loueur, `/owner/bookings/${id}/checkin`, corps);
    const accepter = (etatVuLe: string, corps: object = {}) =>
      agir(client, `/bookings/${id}/checkin`, { etatVuLe, ...corps });
    expect((await remettre().expect(409)).body.code).toBe('TROP_TOT');

    await c.prisma.reservation.update({ where: { id }, data: { dateDebut: ilYA(5) } });
    expect((await accepter(new Date().toISOString()).expect(409)).body.code).toBe('ETAT_ATTENDU');
    await remettre({ ...ETAT_DEPART, papiers: ['CARTE_GRISE'] }).expect(422);
    await remettre({ ...ETAT_DEPART, prochaineVidangeKm: undefined }).expect(422);
    await agir(client, `/owner/bookings/${id}/checkin`, ETAT_DEPART).expect(403);

    const etat = { ...ETAT_DEPART, accessoires: ['CRIC'], equipements: [equipement.id] };
    const { body } = await remettre(etat).expect(200);
    expect(body.statut).toBe('CONFIRMEE');
    const [depart] = body.etatsDesLieux;
    expect(depart).toMatchObject({ kilometrage: 42_000, prochaineVidangeKm: 45_000 });
    expect(depart.controles).toContainEqual({
      groupe: 'EQUIPEMENTS',
      code: equipement.id,
      libelle: equipement.libelle,
      present: true,
    });
    expect(depart.controles).toContainEqual({
      groupe: 'SECURITE',
      code: 'TRIANGLE',
      libelle: null,
      present: false,
    });
    expect(await p.evenements(client.id)).toContain('ETAT_DES_LIEUX_PRET');

    // Refait entre-temps : le client n'accepte que ce qu'il a lu.
    const refait = (await remettre().expect(200)).body.etatsDesLieux[0].confirmeLoueurLe;
    const ancien = await accepter(depart.confirmeLoueurLe).expect(409);
    expect(ancien.body.code).toBe('ETAT_MODIFIE');
    const accord = await accepter(refait, { remarques: 'Pneu usé' }).expect(200);
    expect(accord.body).toMatchObject({
      statut: 'EN_COURS',
      etatsDesLieux: [{ type: 'DEPART', remarquesClient: 'Pneu usé' }],
    });
    await annuler(client, id, 0).expect(409);
    await remettre().expect(409);

    const rendre = (compte: Compte) =>
      agir(compte, `/bookings/${id}/checkout`, { kilometrage: 42_300 });
    await photographier(client, id, { type: 'RETOUR' }).expect(409);
    await photographier(loueur, id, { type: 'RETOUR' }).expect(201);
    await rendre(client).expect(403);
    expect((await rendre(loueur).expect(200)).body).toMatchObject({
      statut: 'TERMINEE',
      etatsDesLieux: [{ type: 'DEPART' }, { type: 'RETOUR', kilometrage: 42_300, photos: [{}] }],
    });
    await rendre(loueur).expect(409);
    const historique = await c.prisma.reservationHistorique.findMany({
      where: { reservationId: id },
      orderBy: { date: 'asc' },
    });
    expect(historique.map((h) => h.nouveauStatut)).toEqual([
      'EN_ATTENTE_PAIEMENT',
      'CONFIRMEE',
      'EN_COURS',
      'TERMINEE',
    ]);
  });

  it('exige une photo des défauts, et garde les preuves de chacun', async () => {
    const { id, client, loueur } = await auDepart();
    const remettre = () =>
      agir(loueur, `/owner/bookings/${id}/checkin`, { ...ETAT_DEPART, defauts: true });
    expect((await remettre().expect(409)).body.code).toBe('PHOTO_MANQUANTE');
    await photographier(client, id).expect(409);
    await photographier(await p.creerClient(), id).expect(404);

    const legende = 'Aile avant droite';
    const ajout = await photographier(loueur, id, { type: 'DEPART', legende }).expect(201);
    const [photo] = ajout.body.etatsDesLieux[0].photos;
    expect(photo).toMatchObject({ auteur: 'loueur', legende });
    // Bucket privé : l'adresse est un lien signé.
    expect(photo.url).toContain('https://stockage.test/etats-des-lieux/');
    await remettre().expect(200);

    const duClient = await photographier(client, id).expect(201);
    const [depart] = duClient.body.etatsDesLieux;
    expect(depart.photos.map(({ auteur }: { auteur: string }) => auteur)).toEqual([
      'loueur',
      'client',
    ]);
    expect(depart.confirmeLoueurLe).not.toBeNull();
    const retirer = (compte: Compte, photoId: string) =>
      c.appeler('delete', `/bookings/${id}/photos/${photoId}`, compte.jeton);
    await retirer(client, photo.id).expect(404);

    // Une photo du loueur change l'état des lieux : il doit le confirmer à nouveau.
    const retrait = await retirer(loueur, photo.id).expect(200);
    expect(retrait.body.etatsDesLieux[0].confirmeLoueurLe).toBeNull();
    expect([...c.stockage.fichiers.keys()].some((cle) => photo.url.includes(cle))).toBe(false);
    expect((await remettre().expect(409)).body.code).toBe('PHOTO_MANQUANTE');

    const finance = await c.creerCompte('FINANCE');
    const dossier = await c.appeler('get', `/admin/bookings/${id}`, finance.jeton).expect(200);
    expect(dossier.body.etatsDesLieux[0].photos).toHaveLength(1);
  });

  it('revient au loueur quand le client demande une correction', async () => {
    const { id, client, loueur } = await auDepart();
    const corriger = () =>
      agir(client, `/bookings/${id}/checkin/correction`, { motif: 'Triangle absent' });
    await corriger().expect(409);
    const remettre = () => agir(loueur, `/owner/bookings/${id}/checkin`, ETAT_DEPART).expect(200);
    const { confirmeLoueurLe: etatVuLe } = (await remettre()).body.etatsDesLieux[0];
    expect((await corriger().expect(200)).body.etatsDesLieux[0]).toMatchObject({
      demandeCorrection: 'Triangle absent',
      confirmeLoueurLe: null,
    });
    expect(await p.evenements(loueur.id)).toContain('ETAT_DES_LIEUX_A_CORRIGER');
    await agir(client, `/bookings/${id}/checkin`, { etatVuLe }).expect(409);
    expect((await remettre()).body.etatsDesLieux[0].demandeCorrection).toBeNull();
    expect(await p.statut(id)).toBe('CONFIRMEE');
  });
});

describe('back-office', () => {
  it('filtre, détaille et exporte les réservations', async () => {
    const { id, reservation, client } = await p.louer();
    await c.prisma.utilisateur.update({
      where: { id: client.id },
      data: { prenom: '=HYPERLINK("x")' },
    });
    const finance = await c.creerCompte('FINANCE');
    const liste = await c
      .appeler('get', `/admin/bookings?clientId=${client.id}&statut=CONFIRMEE`, finance.jeton)
      .expect(200);
    expect(liste.body).toMatchObject({
      meta: { total: 1 },
      data: [{ id, montantTotal: 90_000, montantCommission: 13_500, montantLoueur: 76_500 }],
    });
    const { body } = await c.appeler('get', `/admin/bookings/${id}`, finance.jeton).expect(200);
    expect(body).toMatchObject({
      historique: [{ nouveauStatut: 'EN_ATTENTE_PAIEMENT' }, { nouveauStatut: 'CONFIRMEE' }],
      paiements: [{ statut: 'REUSSI', remboursements: [] }],
      versement: null,
    });

    const csv = await c
      .appeler('get', `/admin/bookings/export?clientId=${client.id}`, finance.jeton)
      .expect(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.text).toContain(reservation.reference);
    expect(csv.text).toContain('"Taux de commission (%)"');
    // Les statuts sont écrits en français, jamais sous forme de code.
    expect(csv.text).not.toMatch(/"[A-Z]+_[A-Z_]+"/);
    expect(csv.text).toContain('"Confirmée"');
    expect(csv.text).toContain(`"'=HYPERLINK(""x"") Ndong"`);
    for (const compte of [client, await c.creerCompte('MODERATEUR')]) {
      await c.appeler('get', '/admin/bookings', compte.jeton).expect(403);
    }
  });

  it('cherche par nom, téléphone ou référence, et totalise', async () => {
    const { id, reservation, client, loueur } = await p.louer();
    const nom = `N${id.slice(-12)}`;
    await c.prisma.utilisateur.update({ where: { id: client.id }, data: { nom } });
    const finance = await c.creerCompte('FINANCE');
    const lire = async (chemin: string, filtre: Record<string, string>) =>
      (
        await c
          .appeler('get', `/admin/bookings${chemin}?${new URLSearchParams(filtre)}`, finance.jeton)
          .expect(200)
      ).body;
    const telephone = loueur.telephone.replace('+241', '0').replace(/(\d{3})(?=\d)/g, '$1 ');
    for (const recherche of [`awa ${nom.toLowerCase()}`, telephone, reservation.reference]) {
      expect((await lire('', { recherche })).data).toMatchObject([{ id }]);
    }
    expect((await lire('', { recherche: `${nom} inconnu` })).data).toEqual([]);

    const totaux = (filtre: object = {}) => lire('/totals', { loueurId: loueur.id, ...filtre });
    const entier = { volume: 90_000, commission: 13_500, partLoueurs: 76_500 };
    // Rien n'est dû avant la remise du véhicule.
    expect(await totaux()).toEqual({ ...entier, resteAVerser: 0 });
    expect(await totaux({ au: new Date().toISOString() })).toMatchObject({ volume: 0 });

    await p.demarrerLocation({ id, client, loueur });
    expect(await totaux()).toEqual({ ...entier, resteAVerser: 76_500 });

    // Une annulation ne compte que pour la part gardée ; une réservation impayée, pour rien.
    const annulee = await p.louer({ loueur });
    await p
      .envoyer(admin.jeton, `/admin/bookings/${annulee.id}/cancel`, {
        motif: 'Client absent',
        remboursementPct: 50,
      })
      .expect((reponse) => expect(reponse.status).toBeLessThan(300));
    expect(await lire(`/${annulee.id}`, {})).toMatchObject({
      montantCommission: 13_500,
      commissionReelle: 6_750,
    });
    await p.reserver(await p.creerClient(), (await p.creerVehicule(loueur.id)).id).expect(201);
    expect(await totaux()).toEqual({
      volume: 135_000,
      commission: 20_250,
      partLoueurs: 114_750,
      resteAVerser: 114_750,
    });
    // La colonne « Commission réelle » de l'export donne le même total que l'écran.
    const { text } = await c
      .appeler('get', `/admin/bookings/export?loueurId=${loueur.id}`, finance.jeton)
      .expect(200);
    const [entetes, ...lignes] = text.trim().split('\r\n');
    expect(entetes).toMatch(/"Commission réelle \(XAF\)"$/);
    const reelles = lignes.map((ligne) => ligne.split(';').at(-1) ?? '');
    expect(reelles.sort()).toEqual(['', '13500', '6750']);
    await c
      .appeler('post', '/owner/payout-methods', loueur.jeton)
      .send({ type: 'AIRTEL', titulaire: 'Awa', numero: '077123456' })
      .expect(201);
    await p
      .envoyer(finance.jeton, '/admin/payouts', { loueurId: loueur.id, montantAttendu: 114_750 })
      .expect(201);
    expect(await totaux()).toMatchObject({ partLoueurs: 114_750, resteAVerser: 0 });
    await c.appeler('get', '/admin/bookings/totals', client.jeton).expect(403);
  });

  it('modifie un paramètre valide et journalise', async () => {
    const regler = (cle: string, valeur: string, compte = admin) =>
      c.appeler('patch', `/admin/settings/${cle}`, compte.jeton).send({ valeur });
    const cle = 'reservation.tolerance_retour_minutes';
    const { body } = await regler(cle, '90').expect(200);
    expect(body).toMatchObject({ cle, valeur: '90' });
    for (const [autre, valeur] of [
      ['commission.taux', '150'],
      ['commission.taux', ''],
      ['annulation.politique', '[]'],
      ['annonce.photos_min', '99'],
      ['contact.telephone', '12'],
      ['contact.email', 'bougna'],
    ] as const) {
      await regler(autre, valeur).expect(422);
    }
    await regler('inconnu', '1').expect(404);
    await regler(cle, '60', await c.creerCompte('FINANCE')).expect(403);
    await regler(cle, '60').expect(200);
    const journal = await c.prisma.journalAudit.findFirst({
      where: { action: 'PARAMETRE_MODIFIE', entiteId: cle },
      orderBy: { date: 'asc' },
    });
    expect(journal).toMatchObject({
      acteurId: admin.id,
      avant: { valeur: '60' },
      apres: { valeur: '90' },
    });
  });
});

describe('notifications', () => {
  it('liste celles du compte et les marque comme lues', async () => {
    const { client, loueur } = await p.louer();
    const lister = async (compte: Compte) =>
      (await c.appeler('get', '/notifications', compte.jeton).expect(200)).body;
    const avant = await lister(client);
    expect(avant).toMatchObject({
      nonLues: 1,
      meta: { total: 1 },
      data: [{ evenement: 'RESERVATION_CONFIRMEE', lu: false }],
    });
    const chemin = `/notifications/${avant.data[0].id}/read`;
    await c.appeler('patch', chemin, loueur.jeton).expect(404);
    await c.appeler('patch', chemin, client.jeton).expect(204);
    expect((await lister(client)).nonLues).toBe(0);
  });
});

describe('client absent au départ', () => {
  const signaler = (loueur: Compte, id: string) => agirLoueur(loueur, id, 'no-show');
  const repondre = (client: Compte, id: string, corps: object) =>
    c.appeler('post', `/bookings/${id}/no-show/answer`, client.jeton).send(corps);
  const decider = (id: string, action: string, corps: object, compte = admin) =>
    p.envoyer(compte.jeton, `/admin/bookings/${id}/no-show/${action}`, corps);
  const dossier = async (id: string) =>
    (await c.appeler('get', `/admin/bookings/${id}`, admin.jeton).expect(200)).body;
  /** Départ prévu il y a 3 h, pour 7 jours à 40 000. */
  const attendre = async () => {
    const location = await p.louer({ periode: [10, 17], prixJour: 40_000 });
    await c.prisma.reservation.update({
      where: { id: location.id },
      data: { dateDebut: ilYA(180), dateFin: dans(7), finBloquee: dans(7.1) },
    });
    return location;
  };
  const echoir = (reservationId: string) =>
    c.prisma.absence.updateMany({ where: { reservationId }, data: { repondreAvant: ilYA(1) } });

  it('rembourse le client au-delà de 2 jours et libère le véhicule', async () => {
    const { id, client, loueur, vehicule } = await attendre();
    const { body } = await signaler(loueur, id).expect(200);
    expect(body).toMatchObject({
      absence: { statut: 'DECLAREE', reponse: null },
      absenceDes: null,
    });
    expect((await signaler(loueur, id).expect(409)).body.code).toBe('ABSENCE_DEJA_SIGNALEE');
    expect(await p.evenements(client.id)).toContain('ABSENCE_SIGNALEE');

    const tropTot = await decider(id, 'confirm', { reponseVueLe: null }).expect(409);
    expect(tropTot.body.code).toBe('ABSENCE_EN_ATTENTE');
    // Ni pourcentage libre, ni alerte, tant que le client peut répondre.
    const libre = await p.envoyer(admin.jeton, `/admin/bookings/${id}/cancel`, {
      motif: 'Client absent',
      remboursementPct: 50,
    });
    expect(libre).toMatchObject({ status: 409, body: { code: 'ABSENCE_A_DECIDER' } });
    const filtrer = async (absence: string) =>
      (
        await c
          .appeler('get', `/admin/bookings?absence=${absence}&loueurId=${loueur.id}`, admin.jeton)
          .expect(200)
      ).body.meta.total;
    expect([await filtrer('A_DECIDER'), await filtrer('EN_ATTENTE')]).toEqual([0, 1]);
    await echoir(id);
    expect([await filtrer('A_DECIDER'), await filtrer('EN_ATTENTE')]).toEqual([1, 0]);
    expect(await dossier(id)).toMatchObject({
      decompteAbsence: {
        decidable: true,
        joursRetenus: 2,
        montantRetenu: 80_000,
        montantRembourse: 200_000,
        montantLoueur: 68_000,
        montantCommission: 12_000,
      },
    });
    const finance = await c.creerCompte('FINANCE');
    await decider(id, 'confirm', { reponseVueLe: null }, finance).expect(403);
    await decider(id, 'confirm', { reponseVueLe: null }).expect(204);

    expect(await enBase(id)).toMatchObject({
      statut: 'ANNULEE_ADMIN',
      montantRembourse: 200_000,
      partLoueurAnnulation: 68_000,
    });
    expect(await remboursements(id)).toMatchObject([{ montant: 200_000 }]);
    expect(await dossier(id)).toMatchObject({
      absence: { statut: 'CONFIRMEE' },
      decompteAbsence: null,
    });
    expect(await p.evenements(client.id)).toContain('ABSENCE_CONFIRMEE');
    expect(await p.evenements(loueur.id)).toContain('ABSENCE_CONFIRMEE_LOUEUR');
    const profil = await c.prisma.loueurProfil.findUnique({ where: { utilisateurId: loueur.id } });
    expect(profil?.nbAnnulations).toBe(0);
    await p.reserver(await p.creerClient(), vehicule.id, [1, 3]).expect(201);
  });

  it('laisse le client répondre, et Bougna refuser', async () => {
    const { id, client, loueur } = await attendre();
    const vide = { reponse: 'CONTESTE' };
    await repondre(client, id, { reponse: 'ARRIVE' }).expect(409);
    await signaler(loueur, id).expect(200);
    await repondre(client, id, vide).expect(422);
    await repondre(client, id, { reponse: 'ARRIVE' }).expect(200);
    const conteste = { ...vide, texte: 'Je suis devant chez le loueur.' };
    const { body } = await repondre(client, id, conteste).expect(200);
    expect(await p.evenements(loueur.id)).toEqual(
      expect.arrayContaining(['ABSENCE_CLIENT_ARRIVE', 'ABSENCE_CONTESTEE']),
    );
    expect(await p.evenements(admin.id)).toContain('ABSENCE_A_TRAITER');

    const perime = await decider(id, 'reject', { reponseVueLe: null, motif: 'À revoir' });
    expect(perime).toMatchObject({ status: 409, body: { code: 'ABSENCE_MODIFIEE' } });
    const { repondueLe: reponseVueLe } = body.absence;
    await decider(id, 'reject', { reponseVueLe, motif: 'Le client est sur place.' }).expect(204);
    expect(await lire(client, id)).toMatchObject({
      statut: 'CONFIRMEE',
      absence: { statut: 'REFUSEE', motif: 'Le client est sur place.' },
    });
  });

  it('se retire, ou se classe quand la location commence ou est annulée', async () => {
    const retiree = await attendre();
    await signaler(retiree.loueur, retiree.id).expect(200);
    const { body } = await c
      .appeler('delete', `/owner/bookings/${retiree.id}/no-show`, retiree.loueur.jeton)
      .expect(200);
    expect(body.absence.statut).toBe('RETIREE');

    await signaler(retiree.loueur, retiree.id).expect(200);
    await p.demarrerLocation(retiree);
    expect((await lire(retiree.client, retiree.id)).absence.statut).toBe('SANS_SUITE');

    const annulee = await attendre();
    await signaler(annulee.loueur, annulee.id).expect(200);
    await annuler(annulee.client, annulee.id, 200_000).expect(204);
    expect((await lire(annulee.client, annulee.id)).absence.statut).toBe('SANS_SUITE');
  });

  it('attend 2 h après le départ, et reste réservé au loueur', async () => {
    const { id, client, loueur } = await p.louer();
    expect((await signaler(loueur, id).expect(409)).body.code).toBe('ABSENCE_TROP_TOT');
    await signaler(await p.creerLoueur(), id).expect(404);
    await signaler(client, id).expect(403);
    expect((await lire(client, id)).absenceDes).toBeNull();
    expect((await lire(loueur, id)).absenceDes).not.toBeNull();
  });

  it('garde les conditions des réservations déjà faites', async () => {
    const { id, client } = await attendre();
    await c.prisma.reservation.update({ where: { id }, data: { plafondRetenue: null } });
    const { conditionsAnnulation } = await lire(client, id);
    expect(conditionsAnnulation.at(-1).montantRetenu).toBe(280_000);
    await annuler(client, id, 0).expect(204);
  });
});
