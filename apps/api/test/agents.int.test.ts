import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hash } from '@node-rs/argon2';
import type { Prisma } from '../src/generated/prisma/client';
import { creerPremierAdministrateur } from '../src/utilisateurs/premier-administrateur';
import { type Contexte, demarrer, MOT_DE_PASSE } from './outils';
import type { Compte } from './parcours';

let c: Contexte;
let admin: Compte;

beforeAll(async () => {
  c = await demarrer();
  admin = await c.creerCompte('ADMIN');
});
afterAll(() => c.app.close());

const saisie = () => {
  const { prenom, nom, email, telephone } = c.inscription();
  return { prenom, nom, email, telephone, roles: ['MODERATEUR'] };
};
const ajouter = (corps: object, jeton = admin.jeton) =>
  c.appeler('post', '/admin/agents', jeton).send(corps);
const modifier = (id: string, roles: string[], jeton = admin.jeton) =>
  c.appeler('patch', `/admin/agents/${id}`, jeton).send({ roles });

describe('agents du back-office', () => {
  it('crée un compte dont l’agent choisit le mot de passe par SMS', async () => {
    const corps = saisie();
    const { body } = await ajouter(corps).expect(201);
    expect(body).toEqual({
      ...corps,
      id: body.id,
      derniereConnexion: null,
      doubleAuthentification: false,
    });
    const { telephone } = corps;
    await c.appeler('post', '/auth/password/forgot').send({ telephone }).expect(204);
    await expect
      .poll(() => c.messager.messages.some((m) => m.destinataire === telephone))
      .toBe(true);
    const code = c.messager.code(telephone);
    await c
      .appeler('post', '/auth/password/reset')
      .send({ telephone, code, nouveauMotDePasse: MOT_DE_PASSE })
      .expect(204);
    const session = await c
      .appeler('post', '/auth/login')
      .send({ identifiant: corps.email, motDePasse: MOT_DE_PASSE })
      .expect(200);
    // Le mot de passe seul ne suffit pas : l'agent associe d'abord son téléphone.
    expect(session.body.doubleAuthentification).toBe('A_ACTIVER');
    const { accessToken } = await c.activerDoubleAuthentification(session.body.accessToken);
    await c.appeler('get', '/admin/kyc', accessToken).expect(200);
    await c.appeler('get', '/admin/agents', accessToken).expect(403);

    // Le retrait vaut aussitôt, même avec un jeton encore valable.
    await modifier(body.id, ['FINANCE']).expect(200);
    await c.appeler('get', '/admin/kyc', accessToken).expect(403);
    await c.appeler('get', '/admin/payouts/due', accessToken).expect(200);
    expect((await modifier(body.id, []).expect(200)).body.roles).toEqual([]);
    await c.appeler('get', '/admin/payouts/due', accessToken).expect(403);
    await modifier(body.id, ['ADMIN']).expect(404);
    const journal = await c.prisma.journalAudit.findMany({
      where: { entiteId: body.id, acteurId: admin.id },
      orderBy: { date: 'asc' },
    });
    expect(journal.map(({ action }) => action)).toEqual([
      'AGENT_AJOUTE',
      'AGENT_MODIFIE',
      'AGENT_MODIFIE',
    ]);
  });

  it('reprend le compte d’un client sans toucher à son profil, si c’est la même personne', async () => {
    const client = await c.creerCompte('CLIENT');
    const autre = await c.creerCompte('CLIENT');
    const corps = { ...saisie(), email: client.email, telephone: client.telephone };
    const refus = await ajouter({ ...corps, email: autre.email }).expect(409);
    expect(refus.body.code).toBe('COMPTE_DIFFERENT');
    await ajouter({ ...corps, telephone: saisie().telephone }).expect(409);
    const { body } = await ajouter({ ...corps, nom: 'Autre' }).expect(201);
    expect(body).toMatchObject({ id: client.id, nom: 'Ndong', roles: ['MODERATEUR'] });
    expect((await ajouter(corps).expect(409)).body.code).toBe('AGENT_EXISTANT');
    await modifier(client.id, []).expect(200);
    const moi = await c.appeler('get', '/me', client.jeton).expect(200);
    expect(moi.body.roles).toEqual(['CLIENT']);
  });

  it('garde toujours un administrateur', async () => {
    expect((await modifier(admin.id, []).expect(403)).body.code).toBe('PROPRE_COMPTE');
    const [a, b] = [await c.creerCompte('ADMIN'), await c.creerCompte('ADMIN')];
    const reponses = await Promise.all([modifier(a.id, [], b.jeton), modifier(b.id, [], a.jeton)]);
    expect(reponses.map(({ status }) => status).sort()).toEqual([200, 403]);
  });

  describe('premier administrateur, en ligne de commande', () => {
    const identite = () => {
      const { prenom, nom, email, telephone } = c.inscription();
      return { prenom, nom, email, telephone };
    };

    /** La base est partagée avec les autres tests : tout est annulé à la fin. */
    async function sansAdministrateur(essai: (tx: Prisma.TransactionClient) => Promise<void>) {
      const annulation = new Error('annulation voulue');
      const transaction = c.prisma.$transaction(
        async (tx) => {
          await tx.utilisateurRole.deleteMany({ where: { role: 'ADMIN' } });
          await essai(tx);
          throw annulation;
        },
        { isolationLevel: 'RepeatableRead' },
      );
      await expect(transaction).rejects.toBe(annulation);
    }
    const lire = (tx: Prisma.TransactionClient, email: string) =>
      tx.utilisateur.findUniqueOrThrow({ where: { email }, include: { roles: true } });

    it('est refusé dès qu’un administrateur existe', async () => {
      const corps = identite();
      await expect(
        c.prisma.$transaction((tx) => creerPremierAdministrateur(tx, corps, 'inutile')),
      ).rejects.toMatchObject({ code: 'ADMINISTRATEUR_EXISTANT' });
      expect(await c.prisma.utilisateur.count({ where: { email: corps.email } })).toBe(0);
    });

    it('crée un compte prêt à se connecter, une seule fois', async () => {
      const motDePasseHash = await hash(MOT_DE_PASSE);
      await sansAdministrateur(async (tx) => {
        const corps = identite();
        await creerPremierAdministrateur(tx, corps, motDePasseHash);
        const compte = await lire(tx, corps.email);
        expect(compte).toMatchObject({ ...corps, motDePasseHash });
        expect(compte.telephoneVerifieLe).not.toBeNull();
        expect(compte.roles.map(({ role }) => role)).toEqual(['ADMIN']);
        const journal = await tx.journalAudit.findFirst({ where: { entiteId: compte.id } });
        expect(journal).toMatchObject({ acteurId: null, action: 'PREMIER_ADMINISTRATEUR' });
        await expect(
          creerPremierAdministrateur(tx, identite(), motDePasseHash),
        ).rejects.toMatchObject({ code: 'ADMINISTRATEUR_EXISTANT' });
      });
    });

    it('reprend un compte existant sans changer son mot de passe ni ses rôles', async () => {
      const client = await c.creerCompte('CLIENT');
      await sansAdministrateur(async (tx) => {
        const avant = await lire(tx, client.email);
        const corps = { ...identite(), email: client.email, telephone: client.telephone };
        await creerPremierAdministrateur(tx, corps, 'autre');
        const apres = await lire(tx, client.email);
        expect(apres).toMatchObject({ nom: avant.nom, motDePasseHash: avant.motDePasseHash });
        expect(apres.roles.map(({ role }) => role).sort()).toEqual(['ADMIN', 'CLIENT']);
      });
    });
  });

  it('refuse un rôle de client ou aucun rôle', async () => {
    for (const roles of [[], ['CLIENT'], ['LOUEUR']]) {
      await ajouter({ ...saisie(), roles }).expect(422);
    }
    const finance = await c.creerCompte('FINANCE');
    await ajouter(saisie(), finance.jeton).expect(403);
  });
});
