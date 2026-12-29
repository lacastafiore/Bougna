import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { modelesNotification } from '../src/notifications/modeles';
import { RemboursementsService } from '../src/paiements/remboursements.service';
import { VersementsService } from '../src/versements/versements.service';
import { JetonsService } from '../src/auth/jetons.service';
import { type Contexte, demarrer } from './outils';
import { type Compte, ilYA, type Parcours, preparerParcours } from './parcours';

let c: Contexte;
let p: Parcours;
let finance: Compte;
beforeAll(async () => {
  c = await demarrer();
  p = await preparerParcours(c);
  finance = await c.creerCompte('FINANCE');
});
afterEach(() => vi.restoreAllMocks());
afterAll(() => c.app.close());

const paiement = (id: string) => c.prisma.paiement.findUniqueOrThrow({ where: { id } });
const vieillir = (id: string, minutes: number) =>
  c.prisma.paiement.update({ where: { id }, data: { date: ilYA(minutes) } });

/** Réservation en attente de paiement, avec une demande envoyée au téléphone. */
async function initier(telephone?: string) {
  const client = await p.creerClient();
  const vehicule = await p.creerVehicule((await p.creerLoueur()).id);
  const reservation = (await p.reserver(client, vehicule.id).expect(201)).body as { id: string };
  const { body } = await p.payer(client, reservation.id, telephone).expect(201);
  return {
    client,
    vehicule,
    reservationId: reservation.id,
    paiementId: body.id as string,
    corps: body,
  };
}
const echoir = (id: string) =>
  c.prisma.reservation.update({ where: { id }, data: { expireLe: ilYA(1) } });

describe('paiement', () => {
  it('attend le prestataire, puis confirme la réservation une seule fois', async () => {
    const { client, reservationId, paiementId, corps } = await initier();
    expect(corps).toMatchObject({
      statut: 'EN_ATTENTE_CONFIRMATION',
      montant: 90_000,
      statutReservation: 'EN_ATTENTE_PAIEMENT',
    });
    const idEvenement = randomUUID();
    const envois = await Promise.all([
      p.notifier(paiementId, { idEvenement }),
      p.notifier(paiementId, { idEvenement }),
      p.notifier(paiementId),
    ]);
    expect(envois.map((r) => r.status)).toEqual([204, 204, 204]);
    const { body } = await c
      .appeler('get', `/payments/${paiementId}/status`, client.jeton)
      .expect(200);
    expect(body).toMatchObject({ statut: 'REUSSI', statutReservation: 'CONFIRMEE' });
    expect(await p.evenements(client.id)).toEqual(['RESERVATION_CONFIRMEE']);
    expect(await c.prisma.webhookRecu.count({ where: { idEvenement } })).toBe(1);

    const intrus = await p.creerClient();
    await c.appeler('get', `/payments/${paiementId}/status`, intrus.jeton).expect(404);
    const encore = await p.payer(client, reservationId).expect(409);
    expect(encore.body.code).toBe('RESERVATION_NON_PAYABLE');
  });

  it('refuse une notification non signée, modifiée ou trop ancienne', async () => {
    const { reservationId, paiementId } = await initier();
    const signatures: ((corps: string) => string)[] = [
      () => '',
      () => p.mock.signer('{}'),
      (corps) => p.mock.signer(corps, Math.floor(Date.now() / 1000) - 600),
    ];
    for (const signature of signatures) {
      expect((await p.notifier(paiementId, {}, signature)).status).toBe(401);
    }
    expect((await p.notifier(paiementId, { etat: 'AUTRE' })).status).toBe(422);
    expect((await p.notifier(paiementId, { reference: randomUUID() })).status).toBe(404);
    await c.appeler('post', '/webhooks/inconnu').send({}).expect(404);
    expect(await p.statut(reservationId)).toBe('EN_ATTENTE_PAIEMENT');
  });

  it('ne confirme pas un montant différent et le signale', async () => {
    const { reservationId, paiementId } = await initier();
    expect((await p.notifier(paiementId, { montant: 100 })).status).toBe(204);
    expect(await p.statut(reservationId)).toBe('EN_ATTENTE_PAIEMENT');
    const alerte = await c.prisma.journalAudit.count({
      where: { entiteId: paiementId, action: 'PAIEMENT_INCOHERENT' },
    });
    expect(alerte).toBe(1);
    expect(await p.evenements(finance.id)).toEqual(['ALERTE_FINANCE']);
    const { reference } = await c.prisma.reservation.findUniqueOrThrow({
      where: { id: reservationId },
    });
    const message = (await c.recus(finance.email)).at(-1);
    expect(message?.contenu).toContain(reference);
  });

  it("n'envoie qu'une demande, même après un double clic", async () => {
    const client = await p.creerClient();
    const vehicule = await p.creerVehicule((await p.creerLoueur()).id);
    const { body } = await p.reserver(client, vehicule.id).expect(201);
    const initierMock = vi.spyOn(p.mock, 'initier');
    const cle = randomUUID();
    const reponses = await Promise.all([
      p.payer(client, body.id, undefined, cle),
      p.payer(client, body.id, undefined, cle),
      p.payer(client, body.id),
    ]);
    expect(reponses.filter((r) => r.status === 201).length).toBeGreaterThan(0);
    expect(initierMock).toHaveBeenCalledTimes(1);
    expect(await c.prisma.paiement.count({ where: { reservationId: body.id } })).toBe(1);
  });

  it('permet une nouvelle tentative après un échec', async () => {
    const { client, reservationId, paiementId } = await initier('+24177000100');
    const pendant = await p.payer(client, reservationId).expect(409);
    expect(pendant.body.code).toBe('PAIEMENT_EN_COURS');
    await p.notifier(paiementId, { etat: 'ECHOUE' });
    expect((await paiement(paiementId)).statut).toBe('ECHOUE');
    expect(await p.evenements(client.id)).toEqual(['PAIEMENT_ECHOUE']);
    const { body } = await p.payer(client, reservationId).expect(201);
    await p.notifier(body.id);
    expect(await p.statut(reservationId)).toBe('CONFIRMEE');
  });

  it('interroge le prestataire après 3 min sans notification', async () => {
    const { reservationId, paiementId } = await initier('+24177000198');
    const verifier = vi.spyOn(p.mock, 'verifier');
    await p.traitements.executer();
    expect(verifier.mock.calls.some(([o]) => o.reference === paiementId)).toBe(false);
    await vieillir(paiementId, 4);
    verifier.mockImplementation(async ({ reference, referenceExterne }) => ({
      etat: reference === paiementId ? 'REUSSI' : 'EN_ATTENTE',
      montant: 90_000,
      referenceExterne,
    }));
    await p.traitements.executer();
    expect(await p.statut(reservationId)).toBe('CONFIRMEE');
  });

  it('retrouve un paiement dont la demande a été coupée', async () => {
    vi.spyOn(p.mock, 'initier').mockRejectedValueOnce(new Error('délai dépassé'));
    const { client, reservationId, paiementId, corps } = await initier();
    expect(corps.statut).toBe('INITIE');
    await vieillir(paiementId, 4);
    await p.traitements.executer();
    // Le prestataire n'a jamais reçu la demande : le client peut réessayer.
    expect((await paiement(paiementId)).statut).toBe('ECHOUE');
    await p.payer(client, reservationId).expect(201);
  });

  it('expire après 15 min, puis rembourse un débit confirmé trop tard', async () => {
    const { client, reservationId, paiementId } = await initier('+24177000199');
    await echoir(reservationId);
    const refus = await p.payer(client, reservationId).expect(409);
    expect(refus.body.code).toBe('RESERVATION_EXPIREE');
    await p.traitements.executer();
    expect(await p.statut(reservationId)).toBe('EXPIREE');
    expect((await paiement(paiementId)).statut).toBe('EXPIRE');

    await p.notifier(paiementId);
    await p.notifier(paiementId);
    expect(await p.statut(reservationId)).toBe('EXPIREE');
    expect((await paiement(paiementId)).statut).toBe('REMBOURSE');
    const remboursements = await c.prisma.remboursement.findMany({ where: { paiementId } });
    expect(remboursements).toMatchObject([{ montant: 90_000, statut: 'EFFECTUE' }]);
    expect(await p.evenements(client.id)).toEqual(['RESERVATION_EXPIREE', 'PAIEMENT_TARDIF']);
  });
});

// Les traitements parcourent toute la base : ils ne sont lancés que dans ce fichier,
// pour ne pas agir sur les données des tests exécutés en parallèle.
describe('demande sans réponse', () => {
  it('rappelle une fois le loueur, puis expire et rembourse', async () => {
    const { id, client, loueur, paiementId } = await p.louer({ mode: 'SUR_DEMANDE' });
    const { reponseLoueurAvant } = await c.prisma.reservation.findUniqueOrThrow({ where: { id } });
    expect(reponseLoueurAvant!.getTime() - Date.now()).toBeGreaterThan(11.9 * 3_600_000);
    const fixer = (date: Date) =>
      c.prisma.reservation.update({ where: { id }, data: { reponseLoueurAvant: date } });
    await fixer(ilYA(-60));
    await p.traitements.executer();
    await p.traitements.executer();
    expect(await p.evenements(loueur.id)).toEqual(['NOUVELLE_DEMANDE', 'RAPPEL_DEMANDE']);

    await fixer(ilYA(1));
    const tard = await c.appeler('post', `/owner/bookings/${id}/accept`, loueur.jeton).expect(409);
    expect(tard.body.code).toBe('DEMANDE_EXPIREE');
    await p.traitements.executer();
    expect(await p.statut(id)).toBe('EXPIREE');
    expect(await c.prisma.remboursement.findMany({ where: { paiementId } })).toMatchObject([
      { montant: 90_000, statut: 'EFFECTUE' },
    ]);
    expect((await p.evenements(client.id)).at(-1)).toBe('DEMANDE_EXPIREE');
  });
});

describe('rappels', () => {
  const HEURE = 60;
  const fixer = (id: string, data: object) => c.prisma.reservation.update({ where: { id }, data });
  /** Réservation confirmée il y a trois jours. */
  const louerDepuisLongtemps = async () => {
    const location = await p.louer();
    await c.prisma.reservationHistorique.updateMany({
      where: { reservationId: location.id },
      data: { date: ilYA(72 * HEURE) },
    });
    return location;
  };
  const rappels = async ({ id }: { id: string }) =>
    (await p.evenements(id)).filter((evenement) => evenement.startsWith('RAPPEL'));

  it('prévient les deux parties la veille du départ, puis deux heures avant', async () => {
    const { id, client, loueur } = await louerDepuisLongtemps();
    await fixer(id, { dateDebut: ilYA(-25 * HEURE) });
    await p.traitements.executer();
    expect(await rappels(client)).toEqual([]);

    await fixer(id, { dateDebut: ilYA(-23 * HEURE) });
    await p.traitements.executer();
    await p.traitements.executer();
    expect(await rappels(client)).toEqual(['RAPPEL_DEPART']);
    expect(await rappels(loueur)).toEqual(['RAPPEL_DEPART_LOUEUR']);
    expect(await c.recus(client.email, 'commence le')).toHaveLength(1);

    await fixer(id, { dateDebut: ilYA(-1 * HEURE), rappelDepartLe: ilYA(22 * HEURE) });
    await p.traitements.executer();
    await p.traitements.executer();
    expect(await rappels(client)).toEqual(['RAPPEL_DEPART', 'RAPPEL_DEPART']);
  });

  it("ne rappelle ni une réservation qui vient d'être confirmée, ni une annulée", async () => {
    const recente = await p.louer();
    await fixer(recente.id, { dateDebut: ilYA(-1 * HEURE) });
    const annulee = await louerDepuisLongtemps();
    await fixer(annulee.id, { dateDebut: ilYA(-1 * HEURE), statut: 'ANNULEE_CLIENT' });
    await p.traitements.executer();
    expect(await rappels(recente.client)).toEqual([]);
    expect(await rappels(annulee.client)).toEqual([]);
  });

  it('prévient les deux parties deux heures avant le retour', async () => {
    const location = await p.louer();
    await p.demarrerLocation(location);
    await p.traitements.executer();
    expect(await rappels(location.client)).toEqual([]);
    await fixer(location.id, { dateFin: ilYA(-1 * HEURE) });
    await p.traitements.executer();
    await p.traitements.executer();
    expect(await rappels(location.client)).toEqual(['RAPPEL_RETOUR']);
    expect(await rappels(location.loueur)).toEqual(['RAPPEL_RETOUR_LOUEUR']);
  });
});

/** Nombres du menu « Versements » du back-office. */
const compter = async () =>
  (await c.appeler('get', '/admin/payouts/counts', finance.jeton).expect(200)).body;

describe('remboursement', () => {
  it('relance après un échec, puis alerte la finance qui peut relancer', async () => {
    const service = c.app.get(RemboursementsService);
    const rembourser = vi
      .spyOn(p.mock, 'rembourser')
      .mockResolvedValue({ etat: 'ECHOUE', raison: 'Compte fermé' });
    const { id, loueur, paiementId } = await p.louer({ mode: 'SUR_DEMANDE' });
    await c
      .appeler('post', `/owner/bookings/${id}/refuse`, loueur.jeton)
      .send({ motif: 'Panne' })
      .expect(204);
    const lire = () => c.prisma.remboursement.findFirstOrThrow({ where: { paiementId } });
    const { id: remboursementId } = await lire();
    const vieillirEchec = () =>
      c.prisma.remboursement.update({
        where: { id: remboursementId },
        data: { updatedAt: ilYA(11) },
      });
    await service.reprendre();
    expect((await lire()).tentatives).toBe(1);
    // Encore relancé tout seul : la finance n'a rien à faire.
    expect((await compter()).remboursementsEchoues).toBe(0);
    for (let i = 0; i < 4; i++) {
      await vieillirEchec();
      await service.reprendre();
    }
    // Une tentative et trois relances, chacune avec sa référence.
    expect(await lire()).toMatchObject({ statut: 'ECHOUE', tentatives: 4 });
    const references = rembourser.mock.calls.map(([demande]) => demande.reference);
    expect(new Set(references).size).toBe(4);
    expect((await compter()).remboursementsEchoues).toBe(1);
    expect(await p.evenements(finance.id)).toContain('ALERTE_FINANCE');

    rembourser.mockRestore();
    const chemin = `/admin/refunds/${remboursementId}/retry`;
    await p.envoyer(loueur.jeton, chemin).expect(403);
    await p.envoyer(finance.jeton, chemin).expect(204);
    expect((await lire()).statut).toBe('EFFECTUE');
    expect((await compter()).remboursementsEchoues).toBe(0);
    await p.envoyer(finance.jeton, chemin).expect(409);
    const liste = await c
      .appeler('get', '/admin/refunds?statut=EFFECTUE', finance.jeton)
      .expect(200);
    expect(liste.body.data.map((r: { id: string }) => r.id)).toContain(remboursementId);
  });

  it('garde la même référence si la réponse du prestataire est perdue', async () => {
    const service = c.app.get(RemboursementsService);
    const rembourser = vi
      .spyOn(p.mock, 'rembourser')
      .mockRejectedValueOnce(new Error('délai dépassé'));
    const { id, client, paiementId } = await p.louer();
    await c
      .appeler('post', `/bookings/${id}/cancel`, client.jeton)
      .send({ montantRembourseAttendu: 90_000 })
      .expect(204);
    const filtre = { where: { paiementId } };
    expect((await c.prisma.remboursement.findFirstOrThrow(filtre)).statut).toBe('EN_COURS');
    await c.prisma.remboursement.updateMany({ ...filtre, data: { updatedAt: ilYA(6) } });
    await service.reprendre();
    expect(await c.prisma.remboursement.findFirstOrThrow(filtre)).toMatchObject({
      statut: 'EFFECTUE',
      tentatives: 1,
    });
    const [premier, second] = rembourser.mock.calls.map(([demande]) => demande.reference);
    expect(second).toBe(premier);
  });
});

describe('versement', () => {
  const AIRTEL = { type: 'AIRTEL', titulaire: 'Awa Ndong', numero: '077123456' };
  const ajouterMoyen = (loueur: Compte, corps: object = AIRTEL) =>
    c.appeler('post', '/owner/payout-methods', loueur.jeton).send(corps);
  const dus = async (loueurId: string) =>
    (await c.appeler('get', '/admin/payouts/due', finance.jeton).expect(200)).body.find(
      (d: { loueur: { id: string } }) => d.loueur.id === loueurId,
    );
  const verser = (loueurId: string, montantAttendu: number, compte = finance) =>
    p.envoyer(compte.jeton, '/admin/payouts', { loueurId, montantAttendu });

  it("chiffre le numéro d'encaissement et prévient le loueur", async () => {
    const loueur = await p.creerLoueur();
    const { body } = await ajouterMoyen(loueur).expect(201);
    expect(body).toEqual({
      id: body.id,
      type: 'AIRTEL',
      titulaire: 'Awa Ndong',
      numeroMasque: '•••• 3456',
      estDefaut: true,
    });
    const { numeroChiffre } = await c.prisma.moyenEncaissement.findUniqueOrThrow({
      where: { id: body.id },
    });
    expect(numeroChiffre).toMatch(/^v1\./);
    expect(numeroChiffre).not.toContain('77123456');
    expect(await p.evenements(loueur.id)).toEqual(['MOYEN_ENCAISSEMENT_MODIFIE']);

    const iban = { type: 'BANQUE', titulaire: 'Awa', numero: 'GA21 4002 1010 0320 0189 0020 126' };
    const banque = (await ajouterMoyen(loueur, iban).expect(201)).body;
    expect(banque.estDefaut).toBe(false);
    const agir = (methode: 'post' | 'delete', chemin: string, compte = loueur) =>
      c.appeler(methode, `/owner/payout-methods/${chemin}`, compte.jeton);
    await agir('delete', banque.id, await p.creerLoueur()).expect(404);
    await agir('post', `${banque.id}/default`).expect(204);
    await agir('delete', banque.id).expect(204);
    const liste = await c.appeler('get', '/owner/payout-methods', loueur.jeton).expect(200);
    expect(liste.body).toEqual([{ ...body, estDefaut: true }]);
  });

  it('verse une seule fois ce qui est dû, après la prise en charge', async () => {
    const loueur = await p.creerLoueur();
    const enCours = await p.louer({ loueur });
    const aVenir = await p.louer({ loueur });
    expect(await dus(loueur.id)).toBeUndefined();
    await p.demarrerLocation(enCours);
    expect(await dus(loueur.id)).toMatchObject({ montant: 76_500, moyenEncaissement: false });

    const sansMoyen = await verser(loueur.id, 76_500).expect(409);
    expect(sansMoyen.body.code).toBe('MOYEN_ENCAISSEMENT_MANQUANT');
    await ajouterMoyen(loueur).expect(201);
    expect((await verser(loueur.id, 1).expect(409)).body.code).toBe('MONTANT_MODIFIE');
    await verser(loueur.id, 76_500, loueur).expect(403);

    const envois = await Promise.all([verser(loueur.id, 76_500), verser(loueur.id, 76_500)]);
    expect(envois.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(envois.find((r) => r.status === 201)?.body).toMatchObject({
      montant: 76_500,
      statut: 'EFFECTUE',
      reservations: [
        {
          id: enCours.id,
          statut: 'EN_COURS',
          remboursementPct: null,
          montantPrevu: 76_500,
          montant: 76_500,
        },
      ],
    });
    expect(await dus(loueur.id)).toBeUndefined();
    expect((await p.evenements(loueur.id)).at(-1)).toBe('VERSEMENT_EFFECTUE');
    const revenus = await c.appeler('get', '/owner/earnings', loueur.jeton).expect(200);
    expect(revenus.body).toEqual({
      totalVerse: 76_500,
      enAttente: 0,
      aVenir: 76_500,
      tauxCommission: 15,
    });
    const { body } = await c.appeler('get', '/owner/payouts', loueur.jeton).expect(200);
    expect(body).toMatchObject({ meta: { total: 1 }, data: [{ statut: 'EFFECTUE' }] });
    expect(body.data[0].loueur).toBeUndefined();

    const exporter = (compte: Compte) =>
      c.appeler('get', '/owner/payouts/export', compte.jeton).expect(200);
    const releve = await exporter(loueur);
    expect(releve.headers['content-type']).toBe('text/csv; charset=utf-8');
    const [entetes, ligne, ...reste] = releve.text.trim().split('\r\n');
    expect(entetes).toContain('"Montant net (XAF)"');
    expect(ligne).toMatch(/"Effectué";"AIRTEL";"•••• 3456".*;"Location";[^;]*;76500;76500$/);
    expect(reste).toEqual([]);
    expect((await exporter(await p.creerLoueur())).text.trim().split('\r\n')).toHaveLength(1);
    expect(await p.statut(aVenir.id)).toBe('CONFIRMEE');
  });

  it('verse la part du loueur après une annulation tardive', async () => {
    const loueur = await p.creerLoueur();
    const { id, client } = await p.louer({ loueur });
    await c.prisma.reservation.update({
      where: { id },
      data: { dateDebut: new Date(Date.now() + 36 * 3_600_000) },
    });
    await c
      .appeler('post', `/bookings/${id}/cancel`, client.jeton)
      .send({ montantRembourseAttendu: 45_000 })
      .expect(204);
    expect(await dus(loueur.id)).toMatchObject({ montant: 38_250 });

    // Le montant partiel se reconnaît dans le versement, le relevé et la réservation.
    await ajouterMoyen(loueur).expect(201);
    const { body } = await verser(loueur.id, 38_250).expect(201);
    expect(body.reservations).toMatchObject([
      { id, statut: 'ANNULEE_CLIENT', remboursementPct: 50, montantPrevu: 76_500, montant: 38_250 },
    ]);
    const releve = await c.appeler('get', '/owner/payouts/export', loueur.jeton).expect(200);
    expect(releve.text.trim()).toMatch(/;"Annulation par le client";50;76500;38250$/);
    const lire = async (compte: Compte) =>
      (await c.appeler('get', `/bookings/${id}`, compte.jeton).expect(200)).body;
    const decompte = { montantTotal: 90_000, montantRembourse: 45_000, remboursementPct: 50 };
    expect(await lire(loueur)).toMatchObject({
      ...decompte,
      montantCommission: 6_750,
      partLoueurAnnulation: 38_250,
    });
    expect(await lire(client)).toMatchObject({
      ...decompte,
      montantCommission: null,
      partLoueurAnnulation: null,
    });
  });

  it('relance trois fois, alerte, puis utilise le numéro corrigé', async () => {
    const loueur = await p.creerLoueur();
    await p.demarrerLocation(await p.louer({ loueur }));
    const faux = (await ajouterMoyen(loueur, { ...AIRTEL, numero: '077123400' }).expect(201)).body;
    // Les autres fichiers de tests créent aussi des montants dus : pas de nombre exact.
    expect((await compter()).aVerser).toBeGreaterThan(0);
    await c.appeler('get', '/admin/payouts/counts', loueur.jeton).expect(403);
    const { body } = await verser(loueur.id, 76_500).expect(201);
    expect(body).toMatchObject({ statut: 'ECHOUE', tentatives: 1 });
    expect((await compter()).versementsEchoues).toBe(0);
    const service = c.app.get(VersementsService);
    for (let i = 0; i < 4; i++) {
      await c.prisma.versement.update({
        where: { id: body.id },
        data: { updatedAt: ilYA(11) },
      });
      await service.reprendre();
    }
    const lire = () => c.prisma.versement.findUniqueOrThrow({ where: { id: body.id } });
    expect(await lire()).toMatchObject({ statut: 'ECHOUE', tentatives: 4 });
    expect((await compter()).versementsEchoues).toBe(1);
    const recus = await p.evenements(loueur.id);
    expect(recus.filter((e) => e === 'VERSEMENT_ECHOUE')).toHaveLength(1);

    await ajouterMoyen(loueur).expect(201);
    await c.appeler('delete', `/owner/payout-methods/${faux.id}`, loueur.jeton).expect(204);
    const relance = await p.envoyer(finance.jeton, `/admin/payouts/${body.id}/retry`).expect(200);
    expect(relance.body).toMatchObject({
      statut: 'EFFECTUE',
      moyen: { numeroMasque: '•••• 3456' },
    });
    expect((await compter()).versementsEchoues).toBe(0);
    const historique = await c.prisma.historiqueStatut.count({
      where: { entite: 'VERSEMENT', entiteId: body.id },
    });
    expect(historique).toBe(11);
  });

  it('interdit à un agent de se verser son propre argent', async () => {
    const agent = await p.creerLoueur();
    await c.prisma.utilisateurRole.create({ data: { utilisateurId: agent.id, role: 'FINANCE' } });
    const { accessToken: jeton } = await c.app
      .get(JetonsService)
      .ouvrirSession(agent.id, { ip: '10.0.0.1' }, { doubleAuthentification: true });
    const refus = await verser(agent.id, 1, { ...agent, jeton }).expect(403);
    expect(refus.body.code).toBe('PROPRE_DOSSIER');
  });
});

describe('modèles de messages', () => {
  it('aucun message envoyé ne garde une variable non remplie', async () => {
    await c.envois.terminer();
    const oublies = c.messager.messages.filter((m) => /\{\w+\}/.test(m.titre + m.contenu));
    expect(oublies).toEqual([]);
    expect(new Set(modelesNotification.map((m) => `${m.evenement}/${m.canal}`)).size).toBe(
      modelesNotification.length,
    );
  });
});
