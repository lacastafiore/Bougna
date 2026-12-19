import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Contexte, demarrer, MOT_DE_PASSE } from './outils';
import { type Compte, type Parcours, preparerParcours } from './parcours';

let c: Contexte;
let p: Parcours;
beforeAll(async () => {
  c = await demarrer();
  p = await preparerParcours(c);
});
afterAll(() => c.app.close());

const supprimer = (compte: Compte, motDePasse = MOT_DE_PASSE) =>
  c.appeler('post', '/me/delete', compte.jeton).send({ motDePasse });
const enBase = (id: string) => c.prisma.utilisateur.findUniqueOrThrow({ where: { id } });

describe('suppression du compte', () => {
  it('efface les données personnelles et libère le numéro', async () => {
    const client = await p.creerClient();
    await c.deposer(client.jeton, 'PERMIS_CONDUIRE').expect(201);
    const cles = () => [...c.stockage.fichiers.keys()].filter((cle) => cle.includes(client.id));
    expect(cles()).toHaveLength(1);

    const refus = await supprimer(client, 'mauvais').expect(422);
    expect(refus.body.code).toBe('MOT_DE_PASSE_INCORRECT');
    await supprimer(client).expect(204);

    expect(await enBase(client.id)).toMatchObject({
      prenom: 'Compte',
      nom: 'supprimé',
      telephone: `supprime-${client.id}`,
      dateNaissance: null,
      datePermis: null,
    });
    expect(cles()).toEqual([]);
    expect(await c.prisma.codeOtp.count({ where: { telephone: client.telephone } })).toBe(0);
    const traces = {
      utilisateurId: client.id,
      OR: [{ ip: { not: null } }, { userAgent: { not: null } }],
    };
    expect(await c.prisma.sessionRafraichissement.count({ where: traces })).toBe(0);
    await c.appeler('get', '/me', client.jeton).expect(401);
    await c
      .appeler('post', '/auth/refresh')
      .send({ refreshToken: client.refreshToken })
      .expect(401);
    const connexion = { identifiant: client.telephone, motDePasse: MOT_DE_PASSE };
    await c.appeler('post', '/auth/login').send(connexion).expect(401);
    const { telephone, email } = client;
    await c.appeler('post', '/auth/register').send(c.inscription({ telephone, email })).expect(201);
  });

  it("refuse tant qu'une location ou de l'argent est en cours, puis archive les annonces", async () => {
    const location = await p.louer();
    const { client, loueur, vehicule, id } = location;
    for (const compte of [client, loueur]) {
      const { body } = await supprimer(compte).expect(409);
      expect(body).toMatchObject({
        code: 'SUPPRESSION_IMPOSSIBLE',
        details: { motifs: ['RESERVATION_EN_COURS'] },
      });
    }
    await p.demarrerLocation(location);
    await c.appeler('post', `/bookings/${id}/checkout`, loueur.jeton).send({}).expect(200);
    const du = await supprimer(loueur).expect(409);
    expect(du.body.details.motifs).toEqual(['VERSEMENT_EN_COURS']);

    const finance = await c.creerCompte('FINANCE');
    await c
      .appeler('post', '/owner/payout-methods', loueur.jeton)
      .send({ type: 'AIRTEL', titulaire: 'Awa Ndong', numero: '077123456' })
      .expect(201);
    await p
      .envoyer(finance.jeton, '/admin/payouts', { loueurId: loueur.id, montantAttendu: 76_500 })
      .expect(201);
    await supprimer(loueur).expect(204);

    const annonce = await c.prisma.vehicule.findUniqueOrThrow({ where: { id: vehicule.id } });
    expect(annonce).toMatchObject({ statut: 'ARCHIVEE', adresse: null });
    const moyen = await c.prisma.moyenEncaissement.findFirstOrThrow({
      where: { loueurId: loueur.id },
    });
    expect(moyen).toMatchObject({ titulaire: '', numeroChiffre: '', numeroMasque: '•••• 3456' });
    // Le client garde son historique, sans les coordonnées du loueur.
    const { body } = await c.appeler('get', `/bookings/${id}`, client.jeton).expect(200);
    expect(body.contact).toEqual({ nom: 'Compte supprimé', telephone: null });
  });

  it('ne laisse pas une réservation au nom du compte supprimé', async () => {
    const client = await p.creerClient();
    const vehicule = await p.creerVehicule((await p.creerLoueur()).id);
    const [reservation, suppression] = await Promise.all([
      p.reserver(client, vehicule.id),
      supprimer(client),
    ]);
    expect([reservation.status === 201, suppression.status === 204].filter(Boolean)).toHaveLength(
      1,
    );
  });

  it("ne supprime pas un compte d'agent", async () => {
    const { body } = await supprimer(await c.creerCompte('ADMIN', 'CLIENT')).expect(403);
    expect(body.code).toBe('COMPTE_AGENT');
  });
});
