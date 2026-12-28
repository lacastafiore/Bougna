import type { ReponseTableauDeBord } from '@bougna/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bornesMois, decalerMois, moisLocal } from '../src/domaine/statistiques';
import { JOUR_MS } from '../src/domaine/temps';
import { RelevesService } from '../src/statistiques/releves.service';
import { type Contexte, demarrer } from './outils';
import { type Compte, type Parcours, preparerParcours } from './parcours';

let c: Contexte;
let p: Parcours;
let releves: RelevesService;

const ACTUEL = moisLocal(new Date());
const DERNIER = decalerMois(ACTUEL, -1);
const AVANT = decalerMois(ACTUEL, -2);
/** Jour `n` d'un mois, à minuit (Libreville). */
const le = (mois: string, n: number) =>
  new Date(bornesMois(mois).debut.getTime() + (n - 1) * JOUR_MS);

beforeAll(async () => {
  c = await demarrer();
  p = await preparerParcours(c);
  releves = c.app.get(RelevesService);
});
afterAll(() => c.app.close());

const lire = async ({ jeton }: Compte, mois?: string) =>
  (await c.appeler('get', `/owner/dashboard${mois ? `?mois=${mois}` : ''}`, jeton).expect(200))
    .body as ReponseTableauDeBord;

/** Location déjà passée, écrite directement en base. */
const louer = async (
  vehicule: { id: string; loueurId: string },
  mois: string,
  [debut, fin]: [number, number],
  modif: object = {},
) => {
  const client = await p.creerClient();
  const modele = await p.louer({ client });
  return c.prisma.reservation.update({
    where: { id: modele.id },
    data: {
      loueurId: vehicule.loueurId,
      vehiculeId: vehicule.id,
      dateDebut: le(mois, debut),
      dateFin: le(mois, fin),
      finBloquee: le(mois, fin),
      statut: 'TERMINEE',
      montantTotal: 100_000,
      montantCommission: 15_000,
      montantLoueur: 85_000,
      ...modif,
    },
  });
};

/** Véhicule publié depuis longtemps. */
const creerVehicule = async (loueur: Compte) => {
  const vehicule = await p.creerVehicule(loueur.id);
  await c.prisma.vehicule.update({
    where: { id: vehicule.id },
    data: { createdAt: le(AVANT, 1) },
  });
  return vehicule;
};

describe('tableau de bord', () => {
  it('compte les revenus au mois du départ, par véhicule', async () => {
    const loueur = await p.creerLoueur();
    const rentable = await creerVehicule(loueur);
    const calme = await creerVehicule(loueur);
    await louer(rentable, DERNIER, [2, 5]);
    await louer(rentable, DERNIER, [10, 13]);
    // Annulée tard : le loueur garde une part, sans jour loué.
    await louer(calme, DERNIER, [20, 22], {
      statut: 'ANNULEE_CLIENT',
      montantRembourse: 50_000,
      partLoueurAnnulation: 42_500,
    });
    await louer(calme, AVANT, [3, 4]);
    // Confirmée mais jamais commencée : rien n'est encore gagné.
    await louer(calme, DERNIER, [25, 26], { statut: 'CONFIRMEE' });

    const tableau = await lire(loueur, DERNIER);
    expect(tableau).toMatchObject({
      mois: DERNIER,
      termine: true,
      premierMois: AVANT,
      revenus: { montant: 212_500, nbLocations: 2, moisPrecedent: 85_000, evolution: 150 },
      occupation: { joursLoues: 6 },
      actuel: { vehiculesPublies: 2, vehiculesEnLocation: 0, note: null, nbAvis: 0 },
      releve: true,
    });
    expect(tableau.graphique.map((g) => g.montant)).toEqual([0, 0, 0, 0, 85_000, 212_500]);
    expect(tableau.vehicules).toMatchObject([
      { id: rentable.id, revenus: 170_000, nbLocations: 2, joursLoues: 6 },
      { id: calme.id, revenus: 42_500, nbLocations: 0, joursLoues: 0, taux: 0 },
    ]);
  });

  it("retire les jours bloqués et les pauses du taux d'occupation", async () => {
    const loueur = await p.creerLoueur();
    const vehicule = await creerVehicule(loueur);
    await louer(vehicule, DERNIER, [1, 6]);
    await c.prisma.indisponibilite.create({
      data: { vehiculeId: vehicule.id, dateDebut: le(DERNIER, 6), dateFin: le(DERNIER, 11) },
    });
    await c.prisma.historiqueStatut.create({
      data: {
        entite: 'VEHICULE',
        entiteId: vehicule.id,
        ancienStatut: 'PUBLIEE',
        nouveauStatut: 'SUSPENDUE',
        date: le(DERNIER, 16),
      },
    });
    expect((await lire(loueur, DERNIER)).occupation).toEqual({
      taux: 50,
      joursLoues: 5,
      joursLouables: 10,
    });
  });

  it('ne compare pas un mois en cours, et refuse un mois à venir', async () => {
    const loueur = await p.creerLoueur();
    const vehicule = await creerVehicule(loueur);
    await louer(vehicule, DERNIER, [2, 5]);
    expect(await lire(loueur)).toMatchObject({
      mois: ACTUEL,
      termine: false,
      revenus: { montant: 0, moisPrecedent: 85_000, evolution: null },
      releve: false,
    });
    for (const mois of [decalerMois(ACTUEL, 1), '2026-13', 'x']) {
      await c.appeler('get', `/owner/dashboard?mois=${mois}`, loueur.jeton).expect(422);
    }
  });

  it('liste ce qui reste à faire', async () => {
    const loueur = await p.creerLoueur();
    expect((await lire(loueur)).aFaire).toEqual({
      demandes: 0,
      papiers: [],
      moyenEncaissementManquant: true,
    });
    const { vehicule } = await p.louer({ loueur, mode: 'SUR_DEMANDE' });
    const dans = (jours: number) => new Date(Date.now() + jours * JOUR_MS);
    const document = { utilisateurId: loueur.id, fichierCle: 'x.png', statut: 'VALIDE' as const };
    await c.prisma.documentKyc.createMany({
      data: [
        { ...document, type: 'PIECE_IDENTITE', dateExpiration: dans(20) },
        { ...document, vehiculeId: vehicule.id, type: 'ASSURANCE', dateExpiration: dans(5) },
        {
          ...document,
          vehiculeId: vehicule.id,
          type: 'VISITE_TECHNIQUE',
          dateExpiration: dans(90),
        },
      ],
    });
    const { aFaire } = await lire(loueur);
    expect(aFaire.demandes).toBe(1);
    expect(aFaire.papiers).toMatchObject([
      { type: 'ASSURANCE', vehicule: { id: vehicule.id, nom: 'Toyota RAV4' }, expire: false },
      { type: 'PIECE_IDENTITE', vehicule: null, expire: false },
    ]);
  });

  it('est réservé aux loueurs', async () => {
    const client = await c.creerCompte('CLIENT');
    await c.appeler('get', '/owner/dashboard', client.jeton).expect(403);
    await c.appeler('get', `/owner/statements/${DERNIER}.pdf`, client.jeton).expect(403);
    await c.appeler('get', '/owner/dashboard').expect(401);
  });
});

describe('relevé mensuel', () => {
  it('donne un PDF au loueur, pour un mois terminé où il a eu une activité', async () => {
    const loueur = await p.creerLoueur();
    await louer(await creerVehicule(loueur), DERNIER, [2, 5]);
    const reponse = await c
      .appeler('get', `/owner/statements/${DERNIER}.pdf`, loueur.jeton)
      .buffer(true)
      .expect(200);
    expect(reponse.headers).toMatchObject({
      'content-type': 'application/pdf',
      'cache-control': 'no-store',
      'content-disposition': `attachment; filename="releve-bougna-${DERNIER}.pdf"`,
    });
    expect((reponse.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');

    const refuser = (mois: string, statut: number) =>
      c.appeler('get', `/owner/statements/${mois}.pdf`, loueur.jeton).expect(statut);
    await refuser(ACTUEL, 422);
    await refuser('2026-13', 422);
    await refuser(AVANT, 404);
    // Le relevé d'un autre loueur reste invisible.
    const autre = await p.creerLoueur();
    await c.appeler('get', `/owner/statements/${DERNIER}.pdf`, autre.jeton).expect(404);
  });

  it('contient les locations, les annulations et les versements, sans nom de client', async () => {
    const loueur = await p.creerLoueur();
    const vehicule = await creerVehicule(loueur);
    const location = await louer(vehicule, DERNIER, [2, 5]);
    const annulee = await louer(vehicule, DERNIER, [8, 9], {
      statut: 'ANNULEE_CLIENT',
      montantRembourse: 50_000,
      partLoueurAnnulation: 42_500,
    });
    const { body: moyen } = await c
      .appeler('post', '/owner/payout-methods', loueur.jeton)
      .send({ type: 'AIRTEL', titulaire: 'Awa Ndong', numero: '+24177004567' })
      .expect(201);
    await c.prisma.versement.create({
      data: {
        loueurId: loueur.id,
        moyenEncaissementId: moyen.id,
        montant: 85_000,
        statut: 'EFFECTUE',
        datePrevue: le(DERNIER, 6),
        dateEffective: le(DERNIER, 6),
        reservations: { create: { reservationId: location.id, montant: 85_000 } },
      },
    });
    const releve = await releves.preparer(loueur.id, DERNIER);
    expect(releve).toMatchObject({
      loueur: 'Awa Ndong',
      locations: [
        { reference: location.reference, montant: 100_000, commission: 15_000, net: 85_000 },
        {
          reference: annulee.reference,
          annulation: 'Annulation par le client',
          montant: 50_000,
          commission: 7_500,
          net: 42_500,
        },
      ],
      versements: [{ references: [location.reference], montant: 85_000 }],
    });
    expect(Object.keys(releve.locations[0]!)).not.toContain('client');
  });

  it('est annoncé une seule fois, sans email', async () => {
    const loueur = await p.creerLoueur();
    const sansActivite = await p.creerLoueur();
    await louer(await creerVehicule(loueur), DERNIER, [2, 5]);
    const actifs = await releves.loueursActifs(DERNIER);
    expect(actifs.filter((id) => id === loueur.id)).toHaveLength(1);
    expect(actifs).not.toContain(sansActivite.id);

    await Promise.all([releves.prevenir(loueur.id, DERNIER), releves.prevenir(loueur.id, DERNIER)]);
    const annonces = await c.prisma.notification.findMany({
      where: { utilisateurId: loueur.id, evenement: 'RELEVE_PRET' },
    });
    expect(annonces).toMatchObject([{ canal: 'PUSH', lien: `/revenus/?mois=${DERNIER}` }]);
  });
});
