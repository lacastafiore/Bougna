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

const revenir = async (coordonnees: object) => {
  const saisie = c.inscription(coordonnees);
  const { body } = await c.appeler('post', '/auth/register').send(saisie).expect(201);
  const code = c.messager.code(saisie.telephone);
  const session = await c
    .appeler('post', '/auth/otp/verify')
    .send({ inscriptionId: body.inscriptionId, code })
    .expect(200);
  const { accessToken: jeton, refreshToken, utilisateur } = session.body;
  return { ...saisie, id: utilisateur.id, jeton, refreshToken } as Compte;
};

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

  it('rend ses avertissements à la personne qui revient', async () => {
    const admin = await c.creerCompte('ADMIN');
    const location = await p.louer({ periode: [2, 4] });
    const { client, loueur, id } = location;
    await p.demarrerLocation(location);
    const { body: reservation } = await c
      .appeler('post', `/bookings/${id}/disputes`, loueur.jeton)
      .send({ motif: 'RETARD', description: 'Le client est arrivé très en retard.' })
      .expect(201);
    const litigeId = reservation.litiges[0].id as string;
    const administrer = (action: string, corps: object) =>
      c.appeler('post', `/admin/disputes/${litigeId}/${action}`, admin.jeton).send(corps);
    const avertir = (motif: string) =>
      administrer('sanctions', { partie: 'client', type: 'AVERTISSEMENT', motif });
    await avertir('Premier').expect(204);
    await avertir('Deuxième').expect(204);
    await administrer('close', { issue: 'SANS_ACCORD', conclusion: 'Désaccord' }).expect(204);
    await c.appeler('post', `/bookings/${id}/checkout`, loueur.jeton).send({}).expect(200);

    const avertissements = async ({ jeton }: { jeton: string }) =>
      (await c.appeler('get', '/me', jeton).expect(200)).body.sanctions.length;

    await supprimer(client).expect(204);
    // Rien de lisible n'est gardé, et un compte supprimé ne se sanctionne plus.
    const { empreinteTelephone, empreinteEmail } = await enBase(client.id);
    expect(empreinteTelephone).toHaveLength(43);
    expect(empreinteEmail).toHaveLength(43);
    expect((await avertir('Trop tard').expect(409)).body.code).toBe('COMPTE_SUPPRIME');

    expect(await avertissements(await revenir({}))).toBe(0);
    const memeNumero = await revenir({ telephone: client.telephone });
    expect(await avertissements(memeNumero)).toBe(2);
    await supprimer(memeNumero).expect(204);
    const memeEmail = await revenir({ email: memeNumero.email });
    expect(await avertissements(memeEmail)).toBe(2);

    // Le dossier d'origine montre le compte actuel, et l'avertissement suivant le suspend.
    const { body: dossier } = await c
      .appeler('get', `/admin/disputes/${litigeId}`, admin.jeton)
      .expect(200);
    expect(dossier.client).toMatchObject({
      id: memeEmail.id,
      telephone: memeEmail.telephone,
      nbLitiges: 1,
      avertissements: 2,
    });
    await avertir('Troisième').expect(204);
    await p.reserver(memeEmail, location.vehicule.id, [20, 22]).expect(403);
    await supprimer(memeEmail).expect(409);
  });

  it('rend au loueur ses annulations et sa suspension', async () => {
    const admin = await c.creerCompte('ADMIN');
    const agir = (id: string, action: string, corps: object) =>
      c.appeler('post', `/admin/kyc/${id}/${action}`, admin.jeton).send(corps);
    const annulations = async ({ id }: Compte) =>
      (await c.prisma.loueurProfil.findUnique({ where: { utilisateurId: id } }))?.nbAnnulations;
    const compter = (id: string, nbAnnulations: number) =>
      c.prisma.loueurProfil.upsert({
        where: { utilisateurId: id },
        create: { utilisateurId: id, nbAnnulations },
        update: { nbAnnulations },
      });

    // Compteur gardé, même en revenant comme client avant de redevenir loueur.
    const loueur = await p.creerLoueur();
    await compter(loueur.id, 2);
    await supprimer(loueur).expect(204);
    const client = await revenir({ telephone: loueur.telephone });
    await c.appeler('post', '/me/roles', client.jeton).send({ role: 'LOUEUR' }).expect(200);
    expect(await annulations(client)).toBe(2);
    expect((await enBase(client.id)).statutKyc).toBe('NON_SOUMIS');

    // Suspension gardée : une nouvelle pièce ne la lève pas, l'administrateur seul le peut.
    const suspendu = await p.creerLoueur();
    await compter(suspendu.id, 3);
    await agir(suspendu.id, 'suspend', { motif: 'Annulations répétées' }).expect(204);
    await supprimer(suspendu).expect(204);
    const revenu = await revenir({ email: suspendu.email, profil: 'LOUEUR' });
    expect((await enBase(revenu.id)).statutKyc).toBe('SUSPENDU');
    expect(await annulations(revenu)).toBe(3);
    await agir(revenu.id, 'reinstate', { motif: 'Trop tôt' }).expect(409);
    const { body: piece } = await c.deposer(revenu.jeton, 'PIECE_IDENTITE').expect(201);
    await agir(revenu.id, 'approve', { documentId: piece.id }).expect(204);
    expect((await enBase(revenu.id)).statutKyc).toBe('SUSPENDU');
    const { body: dossier } = await c
      .appeler('get', `/admin/kyc/${revenu.id}`, admin.jeton)
      .expect(200);
    expect(dossier.historique[0]).toMatchObject({
      nouveauStatut: 'SUSPENDU',
      commentaire: 'Annulations répétées',
    });
    await agir(revenu.id, 'reinstate', { motif: 'Explications reçues' }).expect(204);
    expect((await enBase(revenu.id)).statutKyc).toBe('VALIDE');
    expect(await annulations(revenu)).toBe(0);
  });

  it("ne garde rien d'un compte sans sanction, même si sa pièce a expiré", async () => {
    const loueur = await p.creerLoueur();
    await c.prisma.utilisateur.update({
      where: { id: loueur.id },
      data: { statutKyc: 'SUSPENDU' },
    });
    await c.prisma.historiqueStatut.create({
      data: {
        entite: 'UTILISATEUR_KYC',
        entiteId: loueur.id,
        ancienStatut: 'VALIDE',
        nouveauStatut: 'SUSPENDU',
      },
    });
    await supprimer(loueur).expect(204);
    expect(await enBase(loueur.id)).toMatchObject({
      empreinteTelephone: null,
      empreinteEmail: null,
    });
    const revenu = await revenir({ telephone: loueur.telephone, profil: 'LOUEUR' });
    expect((await enBase(revenu.id)).statutKyc).toBe('NON_SOUMIS');
  });

  it("ne supprime pas un compte d'agent", async () => {
    const { body } = await supprimer(await c.creerCompte('ADMIN', 'CLIENT')).expect(403);
    expect(body.code).toBe('COMPTE_AGENT');
  });
});
