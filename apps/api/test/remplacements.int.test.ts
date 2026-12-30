import type { UUID } from 'node:crypto';
import type { ReponseRemplacement, ReponseReservation, ReponseResultat } from '@bougna/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { RemplacementsService } from '../src/reservations/remplacements.service';
import { type Contexte, demarrer, MOT_DE_PASSE } from './outils';
import { type Compte, dans, ilYA, type Parcours, preparerParcours } from './parcours';

const PRIX = 90_000;
const REFUS = { motif: 'Véhicule en panne' };

let c: Contexte;
let p: Parcours;
beforeAll(async () => {
  c = await demarrer();
  p = await preparerParcours(c);
});
afterAll(() => c.app.close());

const lire = async (compte: Compte, id: string) =>
  (await c.appeler('get', `/bookings/${id}`, compte.jeton).expect(200)).body as ReponseReservation;
const choix = async (compte: Compte, id: string) =>
  (await c.appeler('get', `/bookings/${id}/replacement`, compte.jeton).expect(200))
    .body as ReponseRemplacement;
const choisir = (compte: Compte, id: string, vehiculeId: string, cle?: UUID) =>
  p.envoyer(compte.jeton, `/bookings/${id}/replacement`, { vehiculeId }, cle);
const refuser = (loueur: Compte, id: string, corps: object = REFUS) =>
  c.appeler('post', `/owner/bookings/${id}/refuse`, loueur.jeton).send(corps);
const remboursements = (paiementId: string) =>
  c.prisma.remboursement.findMany({ where: { paiementId } });

/** Une demande payée, et un autre véhicule au même prix dans la même ville. */
async function preparer(periode?: [number, number]) {
  const ville = await p.creerVille();
  const demande = await p.louer({ mode: 'SUR_DEMANDE', villeId: ville.id, periode });
  const autreLoueur = await p.creerLoueur();
  const similaire = await p.creerVehicule(autreLoueur.id, 'INSTANTANEE', 45_000, ville.id);
  return { ...demande, ville, autreLoueur, similaire };
}

describe('refus du loueur', () => {
  it("garde l'argent et confirme le véhicule d'un autre loueur, avec le même paiement", async () => {
    const { id, client, loueur, autreLoueur, similaire, paiementId, ville } = await preparer();
    // Ni plus cher, ni sur demande.
    await p.creerVehicule(autreLoueur.id, 'INSTANTANEE', 46_000, ville.id);
    await p.creerVehicule(autreLoueur.id, 'SUR_DEMANDE', 45_000, ville.id);
    await refuser(loueur, id).expect(204);

    const refusee = await lire(client, id);
    expect(refusee).toMatchObject({
      statut: 'REFUSEE',
      montantRembourse: null,
      remplacement: { statut: 'OUVERT', propose: null, nouvelle: null },
    });
    const reste = Date.parse(refusee.remplacement?.expireLe ?? '') - Date.now();
    expect(Math.round(reste / 60_000)).toBe(180);
    const onglet = async (etat: string) =>
      (await c.appeler('get', `/bookings?etat=${etat}`, client.jeton).expect(200)).body.data.map(
        (r: ReponseReservation) => r.id,
      );
    expect(await onglet('a_traiter')).toEqual([id]);
    expect(await onglet('annulees')).toEqual([]);
    expect(await remboursements(paiementId)).toHaveLength(0);
    expect(await p.evenements(client.id)).toContain('REMPLACEMENT_PROPOSE');
    expect(await p.evenements(client.id)).not.toContain('RESERVATION_REFUSEE');

    const offre = await choix(client, id);
    expect(offre).toMatchObject({ montantTotal: PRIX, propose: null });
    expect(offre.similaires.map((v) => v.id)).toEqual([similaire.id]);

    const { body } = await choisir(client, id, similaire.id).expect(201);
    const nouvelle = body as ReponseReservation;
    expect(nouvelle).toMatchObject({
      statut: 'CONFIRMEE',
      montantTotal: PRIX,
      vehicule: { id: similaire.id },
      paiement: { id: paiementId, statut: 'REUSSI' },
      remplace: { id },
    });
    expect((await lire(client, id)).remplacement).toMatchObject({
      statut: 'CHOISI',
      nouvelle: { id: nouvelle.id },
    });
    // Le nouveau loueur ignore l'ancienne réservation, l'ancien ignore la nouvelle.
    expect((await lire(autreLoueur, nouvelle.id)).remplace).toBeNull();
    expect((await lire(loueur, id)).remplacement).toBeNull();
    expect(await p.evenements(autreLoueur.id)).toContain('RESERVATION_RECUE');
    expect(await remboursements(paiementId)).toHaveLength(0);

    const enBase = await c.prisma.reservation.findUniqueOrThrow({ where: { id: nouvelle.id } });
    expect(enBase.montantCommission + enBase.montantLoueur).toBe(PRIX);
    expect(enBase.loueurId).toBe(autreLoueur.id);
    expect(await onglet('annulees')).toEqual([id]);
    await choisir(client, id, similaire.id).expect(409);
    await c.appeler('post', `/bookings/${id}/replacement/refund`, client.jeton).expect(409);
  });

  it('rejoue la même réponse pour la même clé', async () => {
    const { id, client, loueur, similaire } = await preparer();
    await refuser(loueur, id).expect(204);
    const cle = 'c1f8f5a0-3c0e-4a55-9d3e-0f0c4d0f1a11';
    const premiere = await choisir(client, id, similaire.id, cle).expect(201);
    const seconde = await choisir(client, id, similaire.id, cle).expect(201);
    expect(seconde.body.id).toBe(premiere.body.id);
  });

  it('propose un véhicule du loueur, même sur demande, mais au même prix seulement', async () => {
    const { id, client, loueur, ville, paiementId } = await preparer();
    const ailleurs = await p.creerVehicule(loueur.id);
    const sien = await p.creerVehicule(loueur.id, 'SUR_DEMANDE', 45_000, ville.id);
    const cher = await p.creerVehicule(loueur.id, 'SUR_DEMANDE', 60_000, ville.id);
    const { body: proposables } = await c
      .appeler('get', `/owner/bookings/${id}/alternatives`, loueur.jeton)
      .expect(200);
    // Ceux de la même ville d'abord, même si un autre a été ajouté avant.
    expect((proposables as ReponseResultat[]).map((v) => v.id)).toEqual([sien.id, ailleurs.id]);

    await refuser(loueur, id, { ...REFUS, vehiculeProposeId: cher.id }).expect(409);

    await refuser(loueur, id, { ...REFUS, vehiculeProposeId: sien.id }).expect(204);
    // Augmenter son tarif après coup ne retire pas la proposition.
    await c.prisma.tarif.updateMany({
      where: { vehiculeId: sien.id },
      data: { prixJour: 50_000 },
    });
    const offre = await choix(client, id);
    expect(offre.propose).toMatchObject({ id: sien.id, montantTotal: PRIX });
    expect(offre.similaires).toHaveLength(1);
    expect((await lire(loueur, id)).remplacement).toMatchObject({
      statut: 'OUVERT',
      propose: { id: sien.id },
    });

    const { body } = await choisir(client, id, sien.id).expect(201);
    expect(body).toMatchObject({
      statut: 'CONFIRMEE',
      montantTotal: PRIX,
      paiement: { id: paiementId },
    });
    expect((await lire(loueur, id)).remplacement?.nouvelle?.id).toBe(body.id);
    expect(await p.evenements(loueur.id)).not.toContain('PROPOSITION_SANS_SUITE');
  });

  it('prévient le loueur quand le client préfère un autre véhicule que le sien', async () => {
    const { id, client, loueur, similaire, ville } = await preparer();
    const sien = await p.creerVehicule(loueur.id, 'SUR_DEMANDE', 45_000, ville.id);
    await refuser(loueur, id, { ...REFUS, vehiculeProposeId: sien.id }).expect(204);
    await choisir(client, id, similaire.id).expect(201);
    expect(await p.evenements(loueur.id)).toContain('PROPOSITION_SANS_SUITE');
  });

  it("refuse de proposer le véhicule d'un autre, ou un véhicule déjà pris", async () => {
    const { id, loueur, similaire } = await preparer();
    const { body } = await refuser(loueur, id, {
      ...REFUS,
      vehiculeProposeId: similaire.id,
    }).expect(409);
    expect(body.code).toBe('PROPOSITION_IMPOSSIBLE');
    const pris = await p.louer({ loueur });
    await refuser(loueur, id, { ...REFUS, vehiculeProposeId: pris.vehicule.id }).expect(409);
    expect(await p.statut(id)).toBe('EN_ATTENTE_LOUEUR');
  });

  it('refuse un véhicule plus cher, sur demande, ou réservé entre-temps', async () => {
    const { id, client, loueur, autreLoueur, similaire, ville } = await preparer();
    const cher = await p.creerVehicule(autreLoueur.id, 'INSTANTANEE', 50_000, ville.id);
    const surDemande = await p.creerVehicule(autreLoueur.id, 'SUR_DEMANDE', 45_000, ville.id);
    await refuser(loueur, id).expect(204);
    for (const { id: vehiculeId } of [cher, surDemande]) {
      const { body } = await choisir(client, id, vehiculeId).expect(409);
      expect(body.code).toBe('REMPLACEMENT_IMPOSSIBLE');
    }
    await p.reserver(await p.creerClient(), similaire.id).expect(201);
    const { body } = await choisir(client, id, similaire.id).expect(409);
    expect(body.code).toBe('VEHICULE_INDISPONIBLE');
    expect((await choix(client, id)).similaires).toEqual([]);
  });

  it('donne le véhicule à un seul des deux clients qui le choisissent ensemble', async () => {
    const a = await preparer();
    const b = await p.louer({ mode: 'SUR_DEMANDE', villeId: a.ville.id });
    await refuser(a.loueur, a.id).expect(204);
    await refuser(b.loueur, b.id).expect(204);
    const reponses = await Promise.all([
      choisir(a.client, a.id, a.similaire.id),
      choisir(b.client, b.id, a.similaire.id),
    ]);
    expect(reponses.map(({ status }) => status).sort()).toEqual([201, 409]);
  });

  it('rembourse tout de suite sans autre véhicule au même prix', async () => {
    const { id, client, loueur, paiementId } = await p.louer({ mode: 'SUR_DEMANDE' });
    await refuser(loueur, id).expect(204);
    expect(await lire(client, id)).toMatchObject({ montantRembourse: PRIX, remplacement: null });
    expect(await remboursements(paiementId)).toHaveLength(1);
    await c.appeler('get', `/bookings/${id}/replacement`, client.jeton).expect(409);
  });
});

describe('remboursement', () => {
  it('se demande sans attendre', async () => {
    const { id, client, loueur, paiementId, similaire } = await preparer();
    await refuser(loueur, id).expect(204);
    await c.appeler('post', `/bookings/${id}/replacement/refund`, client.jeton).expect(204);
    expect(await lire(client, id)).toMatchObject({
      montantRembourse: PRIX,
      remplacement: { statut: 'REMBOURSE' },
      paiement: { statut: 'REMBOURSE' },
    });
    expect(await remboursements(paiementId)).toMatchObject([{ montant: PRIX }]);
    expect(await p.evenements(client.id)).toContain('REMPLACEMENT_REMBOURSE');
    await choisir(client, id, similaire.id).expect(409);
  });

  it('part seul une fois le délai écoulé, et une seule fois', async () => {
    const { id, client, loueur, paiementId, similaire } = await preparer();
    await refuser(loueur, id).expect(204);
    const remplacements = c.app.get(RemplacementsService);
    await remplacements.expirer(id);
    expect(await remboursements(paiementId)).toHaveLength(0);

    await c.prisma.remplacement.update({
      where: { reservationId: id },
      data: { expireLe: ilYA(1) },
    });
    await choisir(client, id, similaire.id).expect(409);
    await remplacements.expirer(id);
    await remplacements.expirer(id);
    expect(await remboursements(paiementId)).toMatchObject([{ montant: PRIX }]);
  });

  it('un choix et un remboursement simultanés ne passent pas tous les deux', async () => {
    const { id, client, loueur, paiementId, similaire } = await preparer();
    await refuser(loueur, id).expect(204);
    const [choisi, rembourse] = await Promise.all([
      choisir(client, id, similaire.id),
      c.appeler('post', `/bookings/${id}/replacement/refund`, client.jeton),
    ]);
    expect([choisi.status === 201, rembourse.status === 204].filter(Boolean)).toHaveLength(1);
    expect(await remboursements(paiementId)).toHaveLength(choisi.status === 201 ? 0 : 1);
  });

  it('empêche de supprimer le compte tant que le client peut choisir', async () => {
    const { id, client, loueur } = await preparer();
    await refuser(loueur, id).expect(204);
    const { body } = await c
      .appeler('post', '/me/delete', client.jeton)
      .send({ motDePasse: MOT_DE_PASSE })
      .expect(409);
    expect(body.details.motifs).toContain('REMBOURSEMENT_EN_COURS');
  });
});

describe('annulation', () => {
  it('par le loueur : il propose un véhicule, et la pénalité reste', async () => {
    const location = await p.louer();
    const { id, client, loueur } = location;
    const sien = await p.creerVehicule(loueur.id);
    await c
      .appeler('post', `/owner/bookings/${id}/cancel`, loueur.jeton)
      .send({ ...REFUS, vehiculeProposeId: sien.id })
      .expect(204);
    expect((await choix(client, id)).propose?.id).toBe(sien.id);
    const profil = await c.prisma.loueurProfil.findUniqueOrThrow({
      where: { utilisateurId: loueur.id },
    });
    expect(profil.nbAnnulations).toBe(1);
  });

  it('qui suspend le loueur : ses véhicules ne sont plus proposables', async () => {
    const { id, client, loueur } = await p.louer();
    const sien = await p.creerVehicule(loueur.id);
    await c.prisma.loueurProfil.update({
      where: { utilisateurId: loueur.id },
      data: { nbAnnulations: 2 },
    });
    const { body } = await c
      .appeler('get', `/owner/bookings/${id}/alternatives`, loueur.jeton)
      .expect(200);
    expect(body).toEqual([]);
    const annuler = (corps: object) =>
      c.appeler('post', `/owner/bookings/${id}/cancel`, loueur.jeton).send(corps);
    await annuler({ ...REFUS, vehiculeProposeId: sien.id }).expect(409);
    await annuler(REFUS).expect(204);
    expect((await lire(client, id)).montantRembourse).toBe(PRIX);
  });

  it("par Bougna : l'argent n'est gardé que si tout doit être rendu", async () => {
    const admin = await c.creerCompte('ADMIN');
    const annuler = (id: string, remboursementPct: number) =>
      p
        .envoyer(admin.jeton, `/admin/bookings/${id}/cancel`, { ...REFUS, remboursementPct })
        .expect((r) => expect(r.status).toBeLessThan(300));
    const ville = await p.creerVille();
    const intacte = await p.louer({ villeId: ville.id });
    const partielle = await p.louer({ villeId: ville.id });
    await p.creerVehicule((await p.creerLoueur()).id, 'INSTANTANEE', 45_000, ville.id);

    await annuler(intacte.id, 100);
    expect((await lire(intacte.client, intacte.id)).remplacement?.statut).toBe('OUVERT');
    await annuler(partielle.id, 50);
    expect(await lire(partielle.client, partielle.id)).toMatchObject({
      montantRembourse: PRIX / 2,
      remplacement: null,
    });

    const { body: dossier } = await c
      .appeler('get', `/admin/bookings/${intacte.id}`, admin.jeton)
      .expect(200);
    expect(dossier).toMatchObject({ commissionReelle: 0, remplacement: { statut: 'OUVERT' } });
    // Une somme qui attend le client n'est ni un volume, ni une commission.
    const { body: totaux } = await c
      .appeler('get', `/admin/bookings/totals?clientId=${intacte.client.id}`, admin.jeton)
      .expect(200);
    expect(totaux).toMatchObject({ volume: 0, commission: 0 });
  });
});

describe('véhicules similaires (page publique)', () => {
  const similaires = (id: string, debut = 10, fin = 12) =>
    c.appeler(
      'get',
      `/vehicles/${id}/similar?debut=${dans(debut).toISOString()}&fin=${dans(fin).toISOString()}`,
    );

  it('donne les plus proches en prix, sur demande compris, sans les écarts trop grands', async () => {
    const loueur = await p.creerLoueur();
    const ville = await p.creerVille();
    const creer = (prix: number, mode?: 'SUR_DEMANDE') =>
      p.creerVehicule(loueur.id, mode, prix, ville.id);
    const vehicule = await creer(45_000);
    const loin = await creer(58_000);
    const proche = await creer(47_000, 'SUR_DEMANDE');
    await creer(59_000);
    await creer(31_000);
    const { body } = await similaires(vehicule.id).expect(200);
    expect((body as ReponseResultat[]).map((v) => v.id)).toEqual([proche.id, loin.id]);
    expect(JSON.stringify(body)).not.toContain('Manguiers');
  });

  it('en montre 5 au plus, la même catégorie en premier', async () => {
    const loueur = await p.creerLoueur();
    const ville = await p.creerVille();
    const vehicule = await p.creerVehicule(loueur.id, undefined, 45_000, ville.id);
    const autres = [];
    for (let i = 0; i < 6; i++) {
      autres.push(await p.creerVehicule(loueur.id, undefined, 50_000, ville.id));
    }
    const categorie = await c.prisma.categorie.create({
      data: { code: `A${ville.id}`, libelle: 'Berline' },
    });
    const [grande, petite] = autres;
    // Plus proche en prix, mais d'une autre catégorie ; l'autre a moins de places.
    await c.prisma.vehicule.update({
      where: { id: grande?.id },
      data: {
        categorieId: categorie.id,
        tarifs: { updateMany: { where: {}, data: { prixJour: 45_000 } } },
      },
    });
    await c.prisma.vehicule.update({
      where: { id: petite?.id },
      data: { categorieId: categorie.id, nbPlaces: 2 },
    });
    const ids = ((await similaires(vehicule.id).expect(200)).body as ReponseResultat[]).map(
      (v) => v.id,
    );
    expect(ids).toHaveLength(5);
    expect(ids.at(-1)).toBe(grande?.id);
    expect(ids).not.toContain(petite?.id);
  });

  it('refuse des dates impossibles', async () => {
    const vehicule = await p.creerVehicule((await p.creerLoueur()).id);
    await similaires(vehicule.id, 1, 200).expect(422);
  });
});
