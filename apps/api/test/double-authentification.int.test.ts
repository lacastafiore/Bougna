import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { codeTotp } from '../src/domaine/totp';
import { type Contexte, demarrer, MOT_DE_PASSE } from './outils';
import type { Compte } from './parcours';

let c: Contexte;
let admin: Compte;

beforeAll(async () => {
  c = await demarrer();
  admin = await c.creerCompte('ADMIN');
});
afterAll(() => c.app.close());

const connecter = async (email: string) =>
  (
    await c
      .appeler('post', '/auth/login')
      .send({ identifiant: email, motDePasse: MOT_DE_PASSE })
      .expect(200)
  ).body;
const verifier = (jeton: string, code: string) =>
  c.appeler('post', '/auth/2fa/verify', jeton).send({ code });
/** Code de l'application dans `pas` × 30 s : un code ne sert qu'une fois. */
const code = (secret: string, pas = 0) => codeTotp(secret, new Date(Date.now() + pas * 30_000));
const faux = (secret: string) =>
  ['000000', '111111', '222222', '333333'].find(
    (essai) => ![-2, -1, 0, 1, 2].some((pas) => code(secret, pas) === essai),
  )!;

async function agentActif(...roles: Parameters<Contexte['creerCompte']>) {
  const agent = await c.creerCompte(...roles);
  const { accessToken } = await connecter(agent.email);
  const activation = await c.activerDoubleAuthentification(accessToken);
  return { ...agent, ...activation };
}

describe('double authentification des agents', () => {
  it('ne donne aucun droit d’agent au mot de passe seul', async () => {
    const agent = await c.creerCompte('MODERATEUR', 'CLIENT');
    const session = await connecter(agent.email);
    expect(session.doubleAuthentification).toBe('A_ACTIVER');
    const refus = await c.appeler('get', '/admin/kyc', session.accessToken).expect(403);
    expect(refus.body.code).toBe('DOUBLE_AUTHENTIFICATION_REQUISE');
    // Ses droits de client ne changent pas, et un écran d'un autre rôle reste interdit.
    await c.appeler('get', '/bookings', session.accessToken).expect(200);
    const autre = await c.appeler('get', '/admin/agents', session.accessToken).expect(403);
    expect(autre.body.code).toBe('ACCES_INTERDIT');

    const refresh = await c
      .appeler('post', '/auth/refresh')
      .send({ refreshToken: session.refreshToken })
      .expect(200);
    expect(refresh.body.doubleAuthentification).toBe('A_ACTIVER');
    await c.appeler('get', '/admin/kyc', refresh.body.accessToken).expect(403);
  });

  it('active, demande un code à la connexion suivante et le garde au renouvellement', async () => {
    const agent = await agentActif('MODERATEUR');
    expect(agent).toMatchObject({ doubleAuthentification: 'VALIDEE' });
    expect(new Set(agent.codesSecours).size).toBe(10);
    await c.appeler('get', '/admin/kyc', agent.accessToken).expect(200);

    const session = await connecter(agent.email);
    expect(session.doubleAuthentification).toBe('CODE_REQUIS');
    await c.appeler('get', '/admin/kyc', session.accessToken).expect(403);
    const suivant = code(agent.secret, 1);
    const { body } = await verifier(session.accessToken, suivant).expect(200);
    expect(body.doubleAuthentification).toBe('VALIDEE');
    await c.appeler('get', '/admin/kyc', body.accessToken).expect(200);
    const refresh = await c
      .appeler('post', '/auth/refresh')
      .send({ refreshToken: body.refreshToken })
      .expect(200);
    expect(refresh.body.doubleAuthentification).toBe('VALIDEE');
    await c.appeler('get', '/admin/kyc', refresh.body.accessToken).expect(200);

    // Un code déjà utilisé est refusé, même encore valable.
    expect((await verifier(session.accessToken, suivant).expect(422)).body.code).toBe(
      'CODE_INCORRECT',
    );
  });

  it('remplace le cookie de session du back-office', async () => {
    const agent = await agentActif('FINANCE');
    const web = (requete: ReturnType<Contexte['appeler']>) =>
      requete.set('X-Bougna-Client', 'admin');
    const connexion = await web(c.appeler('post', '/auth/login'))
      .send({ identifiant: agent.email, motDePasse: MOT_DE_PASSE })
      .expect(200);
    const cookie = (reponse: { headers: Record<string, unknown> }) =>
      (reponse.headers['set-cookie'] as string[])[0]!.split(';')[0]!;
    const ancien = cookie(connexion);
    const complete = await web(c.appeler('post', '/auth/2fa/verify', connexion.body.accessToken))
      .set('Cookie', ancien)
      .send({ code: code(agent.secret, 1) })
      .expect(200);
    expect(complete.body.refreshToken).toBeUndefined();
    const renouveler = (valeur: string) =>
      web(c.appeler('post', '/auth/refresh')).set('Cookie', valeur).send({});
    await renouveler(ancien).expect(401);
    const { body } = await renouveler(cookie(complete)).expect(200);
    expect(body.doubleAuthentification).toBe('VALIDEE');
  });

  it('accepte un code de secours une seule fois', async () => {
    const agent = await agentActif('MODERATEUR');
    const { accessToken } = await connecter(agent.email);
    const [secours = ''] = agent.codesSecours;
    await verifier(accessToken, secours.toLowerCase()).expect(200);
    await verifier(accessToken, secours).expect(422);
    const reglage = await c.prisma.doubleAuthentification.findUniqueOrThrow({
      where: { utilisateurId: agent.id },
    });
    expect(reglage.codesSecours).toHaveLength(9);
    // Ni le secret ni les codes ne sont lisibles en base.
    const enBase = JSON.stringify(reglage);
    expect(enBase).not.toContain(agent.secret);
    expect(enBase).not.toContain(secours.replace('-', ''));
  });

  it('bloque après cinq codes faux, même en parallèle', async () => {
    const agent = await agentActif('MODERATEUR');
    const { accessToken } = await connecter(agent.email);
    const mauvais = faux(agent.secret);
    const essais = await Promise.all(
      Array.from({ length: 6 }, () => verifier(accessToken, mauvais)),
    );
    expect(essais.map(({ status }) => status).sort()).toEqual([422, 422, 422, 422, 422, 429]);
    const bloque = await verifier(accessToken, code(agent.secret, 1)).expect(429);
    expect(bloque.body.details.attendreSecondes).toBeGreaterThan(800);
    await c.prisma.doubleAuthentification.update({
      where: { utilisateurId: agent.id },
      data: { bloqueJusqua: new Date(Date.now() - 1000) },
    });
    await verifier(accessToken, code(agent.secret, 1)).expect(200);
  });

  it('ne change de téléphone qu’avec une session complète', async () => {
    const agent = await agentActif('MODERATEUR');
    const simple = await connecter(agent.email);
    for (const [chemin, corps] of [
      ['setup', {}],
      ['enable', { code: '123456' }],
    ] as const) {
      const refus = await c.appeler('post', `/auth/2fa/${chemin}`, simple.accessToken).send(corps);
      expect(refus).toMatchObject({
        status: 403,
        body: { code: 'DOUBLE_AUTHENTIFICATION_REQUISE' },
      });
    }
    const nouveau = await c.activerDoubleAuthentification(agent.accessToken);
    // L'ancien téléphone, les anciens codes de secours et les autres sessions ne valent plus rien.
    await verifier(simple.accessToken, code(agent.secret, 1)).expect(422);
    await verifier(simple.accessToken, agent.codesSecours[0]!).expect(422);
    await c.appeler('post', '/auth/refresh').send({ refreshToken: agent.refreshToken }).expect(401);
    await verifier(simple.accessToken, code(nouveau.secret, 1)).expect(200);
  });

  it('refuse une activation sans le bon code, et un compte qui n’est pas agent', async () => {
    const agent = await c.creerCompte('FINANCE');
    const { accessToken } = await connecter(agent.email);
    const activer = (valeur: string) =>
      c.appeler('post', '/auth/2fa/enable', accessToken).send({ code: valeur });
    expect((await activer('123456').expect(409)).body.code).toBe('ACTIVATION_CADUQUE');
    const { body } = await c.appeler('post', '/auth/2fa/setup', accessToken).expect(200);
    await activer(faux(body.secret)).expect(422);
    await activer('12').expect(422);
    await verifier(accessToken, code(body.secret)).expect(409);

    const client = await c.creerCompte('CLIENT');
    await c.appeler('post', '/auth/2fa/setup', client.jeton).expect(403);
    expect((await connecter(client.email)).doubleAuthentification).toBeNull();
  });

  it('se réinitialise par un autre administrateur', async () => {
    const agent = await agentActif('MODERATEUR');
    const effacer = (id: string, jeton = admin.jeton) =>
      c.appeler('post', `/admin/agents/${id}/reset-2fa`, jeton);
    await effacer(agent.id, agent.accessToken).expect(403);
    expect((await effacer(admin.id).expect(403)).body.code).toBe('PROPRE_COMPTE');
    await effacer((await c.creerCompte('CLIENT')).id).expect(404);
    const actif = async () =>
      (await c.appeler('get', '/admin/agents', admin.jeton).expect(200)).body.find(
        ({ id }: { id: string }) => id === agent.id,
      ).doubleAuthentification;
    expect(await actif()).toBe(true);
    await effacer(agent.id).expect(204);
    expect(await actif()).toBe(false);
    await c.appeler('post', '/auth/refresh').send({ refreshToken: agent.refreshToken }).expect(401);
    expect((await connecter(agent.email)).doubleAuthentification).toBe('A_ACTIVER');
    const journal = await c.prisma.journalAudit.findFirst({
      where: { entiteId: agent.id, action: 'DOUBLE_AUTHENTIFICATION_EFFACEE' },
    });
    expect(journal?.acteurId).toBe(admin.id);
  });
});
