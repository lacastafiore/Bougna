import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type Contexte, demarrer, MOT_DE_PASSE, nouvelleIp } from './outils';

let c: Contexte;
beforeAll(async () => {
  c = await demarrer();
});
afterAll(() => c.app.close());

const inscrire = async (modif: object = {}) => {
  const saisie = c.inscription(modif);
  const { body } = await c.appeler('post', '/auth/register').send(saisie).expect(201);
  return { ...saisie, inscriptionId: body.inscriptionId as string };
};
const verifier = (inscriptionId: string, code: string) =>
  c.appeler('post', '/auth/otp/verify').send({ inscriptionId, code });
const connecter = (identifiant: string, motDePasse = MOT_DE_PASSE) =>
  c.appeler('post', '/auth/login').send({ identifiant, motDePasse });
const rafraichir = (refreshToken: string) =>
  c.appeler('post', '/auth/refresh').send({ refreshToken });
const autreCode = (code: string) => (code === '000000' ? '111111' : '000000');
/** Vieillit les codes d'un numéro de deux minutes, pour passer le délai de renvoi. */
const vieillirCodes = (telephone: string) =>
  c.prisma
    .$executeRaw`UPDATE code_otp SET created_at = created_at - interval '2 minutes' WHERE telephone = ${telephone}`;

describe('inscription (US-GEN-01)', () => {
  it('active le compte seulement après le code', async () => {
    const compte = await inscrire({ profil: 'LOUEUR' });
    const refus = await connecter(compte.telephone).expect(403);
    expect(refus.body).toMatchObject({
      code: 'TELEPHONE_NON_VERIFIE',
      details: {
        inscriptionId: compte.inscriptionId,
        canal: 'EMAIL',
        destination: compte.email,
      },
    });

    const code = c.messager.code(compte.email);
    const { body } = await verifier(compte.inscriptionId, code).expect(200);
    expect(body.utilisateur).toMatchObject({ roles: ['LOUEUR'], statutKyc: 'NON_SOUMIS' });
    await c.appeler('get', '/me', body.accessToken).expect(200);
    const enBase = await c.prisma.utilisateur.findUniqueOrThrow({
      where: { id: compte.inscriptionId },
      include: { loueurProfil: true },
    });
    expect(enBase).toMatchObject({
      cguVersion: '1.0',
      cguAccepteesLe: expect.any(Date),
      // Le code est parti par email : on saura plus tard quels numéros restent à vérifier.
      emailVerifieLe: expect.any(Date),
    });
    expect(enBase.loueurProfil).not.toBeNull();
  });

  it("dit quand le renvoi du code n'est pas parti", async () => {
    const compte = await inscrire();
    await vieillirCodes(compte.telephone);
    c.messager.enPanne.add(compte.email);
    const { body } = await c
      .appeler('post', '/auth/otp/send')
      .send({ telephone: compte.telephone })
      .expect(503);
    expect(body.code).toBe('CODE_NON_ENVOYE');
  });

  it('refuse un téléphone ou un email déjà utilisé', async () => {
    const compte = await c.creerCompte('CLIENT');
    const essayer = (modif: object) =>
      c.appeler('post', '/auth/register').send(c.inscription(modif)).expect(409);
    const { body: telephone } = await essayer({ telephone: compte.telephone });
    expect(telephone.code).toBe('TELEPHONE_DEJA_UTILISE');
    const { body: email } = await essayer({ email: compte.email });
    expect(email.code).toBe('EMAIL_DEJA_UTILISE');
  });

  it("n'active jamais le compte d'une autre personne sur le même numéro", async () => {
    const intrus = await inscrire({ motDePasse: 'mot-de-passe-intrus' });
    await vieillirCodes(intrus.telephone);
    const titulaire = await inscrire({ telephone: intrus.telephone });
    const code = c.messager.code(titulaire.email);
    await verifier(intrus.inscriptionId, code).expect(422);
    await verifier(titulaire.inscriptionId, code).expect(200);
    await connecter(titulaire.telephone, 'mot-de-passe-intrus').expect(401);
  });

  it('refuse un code trop essayé ou expiré', async () => {
    const compte = await inscrire();
    const code = c.messager.code(compte.email);
    for (let i = 0; i < 5; i++) {
      await verifier(compte.inscriptionId, autreCode(code)).expect(422);
    }
    await verifier(compte.inscriptionId, code).expect(422);

    const tardif = await inscrire();
    await c.prisma.codeOtp.updateMany({
      where: { telephone: tardif.telephone },
      data: { expireLe: new Date(Date.now() - 1000) },
    });
    await verifier(tardif.inscriptionId, c.messager.code(tardif.email)).expect(422);
  });

  it('limite les renvois de code', async () => {
    const { telephone } = await inscrire();
    const renvoyer = () => c.appeler('post', '/auth/otp/send').send({ telephone });
    const trop = await renvoyer().expect(429);
    expect(trop.body.code).toBe('OTP_RENVOI_LIMITE');
    expect(Number(trop.headers['retry-after'])).toBeGreaterThan(50);

    for (let envois = 2; envois <= 5; envois++) {
      await vieillirCodes(telephone);
      await renvoyer().expect(204);
    }
    await vieillirCodes(telephone);
    await renvoyer().expect(429);
  });

  it('ne stocke pas le code en clair', async () => {
    const { telephone } = await inscrire();
    const otp = await c.prisma.codeOtp.findFirstOrThrow({ where: { telephone } });
    expect(otp.codeHash).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('connexion (US-GEN-02)', () => {
  it("accepte le téléphone ou l'email, avec le même refus dans tous les cas", async () => {
    const compte = await c.creerCompte('CLIENT');
    await connecter(compte.email).expect(200);
    await connecter(`0${compte.telephone.slice(4)}`).expect(200);
    const mauvais = await connecter(compte.email, 'faux').expect(401);
    const inconnu = await connecter('inconnu@bougna.test').expect(401);
    expect({ ...mauvais.body, traceId: '' }).toEqual({ ...inconnu.body, traceId: '' });
  });

  it('bloque un compte attaqué depuis plusieurs adresses', async () => {
    const compte = await c.creerCompte('CLIENT');
    for (let i = 0; i < 10; i++) await connecter(compte.email, 'faux').expect(401);
    await connecter(compte.email).expect(429);
  });

  it('limite les demandes par adresse IP', async () => {
    const ip = nouvelleIp();
    const envoyer = () =>
      c
        .appeler('post', '/auth/password/forgot')
        .set('X-Forwarded-For', ip)
        .send({ telephone: '066000000' });
    for (let i = 0; i < 30; i++) await envoyer().expect(204);
    await envoyer().expect(429);
  });
});

describe('sessions', () => {
  it('renouvelle le jeton et déconnecte tout si un ancien jeton est rejoué', async () => {
    const compte = await c.creerCompte('CLIENT');
    const { body } = await rafraichir(compte.refreshToken).expect(200);
    expect(body.refreshToken).not.toBe(compte.refreshToken);

    // Rejeu immédiat : toléré (réponse perdue, deux onglets).
    await rafraichir(compte.refreshToken).expect(200);
    await c.prisma
      .$executeRaw`UPDATE session_rafraichissement SET revoque_le = revoque_le - interval '1 minute' WHERE utilisateur_id = ${compte.id}::uuid`;
    await rafraichir(compte.refreshToken).expect(401);
    await rafraichir(body.refreshToken).expect(401);
  });

  it('donne deux sessions valides à deux renouvellements simultanés', async () => {
    const { refreshToken } = await c.creerCompte('CLIENT');
    const reponses = await Promise.all([rafraichir(refreshToken), rafraichir(refreshToken)]);
    expect(reponses.map((r) => r.status)).toEqual([200, 200]);
  });

  it('refuse un jeton après déconnexion', async () => {
    const { refreshToken } = await c.creerCompte('CLIENT');
    await c.appeler('post', '/auth/logout').send({ refreshToken }).expect(204);
    await rafraichir(refreshToken).expect(401);
  });

  it('utilise un cookie httpOnly sur le web, sans jeton dans la réponse', async () => {
    const compte = await c.creerCompte('CLIENT');
    const reponse = await connecter(compte.email).set('X-Bougna-Client', 'admin').expect(200);
    expect(reponse.body.refreshToken).toBeUndefined();
    const cookie = (reponse.headers['set-cookie'] as unknown as string[])[0]!;
    expect(cookie).toMatch(/^bougna_refresh_admin=.*HttpOnly; SameSite=Strict$/);

    const avecCookie = () =>
      c.appeler('post', '/auth/refresh').set('Cookie', cookie.split(';')[0]!);
    await avecCookie().expect(401);
    await avecCookie().set('X-Bougna-Client', 'web').expect(401);
    await avecCookie().set('X-Bougna-Client', 'admin').expect(200);
  });
});

describe('mot de passe oublié', () => {
  it('change le mot de passe et ferme les sessions', async () => {
    const { id, jeton, telephone, email, refreshToken } = await c.creerCompte('CLIENT');
    await vieillirCodes(telephone);
    const recus = () => c.messager.messages.filter((m) => m.destinataire === email).length;
    await c.appeler('post', '/auth/password/forgot').send({ telephone }).expect(204);
    await expect.poll(recus).toBe(2);

    const corps = {
      telephone,
      code: c.messager.code(email),
      nouveauMotDePasse: 'nouveau-mot-de-passe',
    };
    await c
      .appeler('post', '/me/devices', jeton)
      .send({ plateforme: 'ANDROID', pushToken: `essai-${telephone}` })
      .expect(204);
    await c.appeler('post', '/auth/password/reset').send(corps).expect(204);
    expect(await c.prisma.appareil.count({ where: { utilisateurId: id } })).toBe(0);
    await c.appeler('post', '/auth/password/reset').send(corps).expect(422);
    await rafraichir(refreshToken).expect(401);
    await connecter(email).expect(401);
    await connecter(email, 'nouveau-mot-de-passe').expect(200);
  });
});

describe('erreurs et documentation', () => {
  it('donne toujours { code, message, details, traceId }', async () => {
    const vide = await c.appeler('post', '/auth/register').send({}).expect(422);
    expect(vide.body).toMatchObject({
      code: 'DONNEES_INVALIDES',
      traceId: vide.headers['x-trace-id'],
    });
    expect(vide.body.details.map((d: { champ: string }) => d.champ)).toContain('telephone');

    const illisible = await c
      .appeler('post', '/auth/login')
      .set('Content-Type', 'application/json')
      .send('{')
      .expect(400);
    expect(illisible.body).toMatchObject({
      code: 'REQUETE_INVALIDE',
      traceId: expect.any(String),
    });
    const inconnue = await c.appeler('get', '/inconnu').expect(404);
    expect(inconnue.body.code).toBe('INTROUVABLE');
  });

  it('publie le contrat OpenAPI et la configuration publique', async () => {
    const { body } = await request(c.app.getHttpServer()).get('/api/docs-json').expect(200);
    const connexion = body.paths['/api/v1/auth/login'].post;
    expect(connexion.requestBody.content['application/json'].schema).toMatchObject({
      required: ['identifiant', 'motDePasse'],
    });
    const config = await c.appeler('get', '/config').expect(200);
    expect(config.body).toEqual({
      cguVersion: '1.0',
      documentTailleMaxMo: 10,
      codesCanal: 'EMAIL',
      paiementSimule: true,
      otpDelaiRenvoiSecondes: 60,
      rechercheRayonKm: 10,
      dureeMinHeures: 24,
      dureeMaxJours: 30,
      prevenanceMinutes: 180,
      photosMin: 5,
      photosMax: 10,
      conducteurAgeMin: 21,
      annulationsAvantSuspension: 3,
      avertissementsAvantSuspension: 3,
      etatPhotosMax: 12,
      alerteVidangeKm: 1000,
      avisDelaiJours: 14,
      avisModificationMinutes: 5,
      contactTelephone: null,
      contactEmail: null,
    });
  });
});
