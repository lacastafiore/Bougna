import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NotificationsService } from '../src/notifications/notifications.service';
import { type Contexte, demarrer, MOT_DE_PASSE } from './outils';

let c: Contexte;
beforeAll(async () => {
  c = await demarrer();
});
afterAll(() => c.app.close());

const publier = (id: string) =>
  c.app.get(NotificationsService).notifier(id, 'ANNONCE_PUBLIEE', { vehicule: 'Toyota RAV4' });
const nouvelleAdresse = () => `n${randomUUID()}@bougna.test`;

describe('préférences de notification (section 16)', () => {
  const choisir = (jeton: string, choix: object) =>
    c.appeler('patch', '/me/notification-preferences', jeton).send(choix);

  it('coupe le push et les emails facultatifs, garde les obligatoires et la cloche', async () => {
    const { id, email, jeton } = await c.creerCompte('LOUEUR');
    const pushToken = randomUUID();
    await c
      .appeler('post', '/me/devices', jeton)
      .send({ plateforme: 'ANDROID', pushToken })
      .expect(204);
    const depart = await c.appeler('get', '/me', jeton).expect(200);
    expect(depart.body.preferences).toEqual({ push: true, emails: true });

    const { body } = await choisir(jeton, { push: false }).expect(200);
    expect(body.preferences).toEqual({ push: false, emails: true });
    await choisir(jeton, { emails: false }).expect(200);
    await publier(id);
    await c.app.get(NotificationsService).notifier(id, 'KYC_SUSPENDU', { motif: 'essai' });
    expect(await c.recus(pushToken)).toHaveLength(0);
    expect(await c.recus(email, 'RAV4')).toHaveLength(0);
    expect(await c.recus(email, 'suspendu')).toHaveLength(1);
    const cloche = await c.appeler('get', '/notifications', jeton).expect(200);
    expect(cloche.body.meta.total).toBe(2);

    await choisir(jeton, { push: true, emails: true }).expect(200);
    await publier(id);
    expect(await c.recus(pushToken)).toHaveLength(1);
    expect(await c.recus(email, 'RAV4')).toHaveLength(1);
  });

  it('refuse un choix vide ou inconnu', async () => {
    const { jeton } = await c.creerCompte('CLIENT');
    await choisir(jeton, {}).expect(422);
    await choisir(jeton, { sms: false }).expect(422);
    await choisir(jeton, { push: 'non' }).expect(422);
  });
});

describe("changement d'adresse email", () => {
  /** Le code d'inscription vient de partir : on passe le délai de renvoi. */
  const creer = async (role: 'CLIENT' | 'LOUEUR' = 'CLIENT') => {
    const compte = await c.creerCompte(role);
    await c.prisma.codeOtp.deleteMany({ where: { telephone: compte.telephone } });
    return compte;
  };
  const demander = (jeton: string, email: string, motDePasse = MOT_DE_PASSE) =>
    c.appeler('post', '/me/email', jeton).send({ email, motDePasse });
  const confirmer = (jeton: string, email: string, code: string) =>
    c.appeler('post', '/me/email/verify', jeton).send({ email, code });
  const connecter = (identifiant: string) =>
    c.appeler('post', '/auth/login').send({ identifiant, motDePasse: MOT_DE_PASSE });

  it('change après le code, prévient l’ancienne adresse et repart de zéro', async () => {
    const compte = await creer();
    const email = nouvelleAdresse();
    await demander(compte.jeton, email).expect(204);
    // Rien ne change avant le code, et l'ancienne adresse n'en reçoit aucun nouveau.
    await connecter(compte.email).expect(200);
    const code = c.messager.code(email);
    const { body } = await confirmer(compte.jeton, email, code).expect(200);
    expect(body).toMatchObject({ email, emailRefuse: false });

    await connecter(email).expect(200);
    await connecter(compte.email).expect(401);
    const avis = await c.recus(compte.email, 'n•••@bougna.test');
    expect(avis).toHaveLength(1);
    expect(avis[0]?.contenu).not.toContain(email);
    expect(await c.recus(email, 'n•••@bougna.test')).toHaveLength(0);
    // Le code ne sert qu'une fois.
    await confirmer(compte.jeton, email, code).expect(422);

    await publier(compte.id);
    expect(await c.recus(email, 'RAV4')).toHaveLength(1);
    expect(await c.recus(compte.email, 'RAV4')).toHaveLength(0);
    const journal = await c.prisma.journalAudit.findFirstOrThrow({
      where: { entiteId: compte.id, action: 'EMAIL_MODIFIE' },
    });
    expect(JSON.stringify(journal)).not.toContain(email);
  });

  it('remet en service un compte dont l’adresse était refusée', async () => {
    const compte = await creer();
    await c.prisma.utilisateur.update({
      where: { id: compte.id },
      data: { emailRefuseLe: new Date() },
    });
    const email = nouvelleAdresse();
    await demander(compte.jeton, email).expect(204);
    await confirmer(compte.jeton, email, c.messager.code(email)).expect(200);
    expect(await c.recus(email, 'n•••@bougna.test')).toHaveLength(1);
    expect(await c.recus(compte.email, 'n•••@bougna.test')).toHaveLength(0);
  });

  it('refuse un mauvais mot de passe, la même adresse et une adresse prise', async () => {
    const [compte, autre] = [await creer(), await creer()];
    const refus = async (email: string, statut: number, motDePasse?: string) =>
      (await demander(compte.jeton, email, motDePasse).expect(statut)).body.code;
    expect(await refus(nouvelleAdresse(), 422, 'faux')).toBe('MOT_DE_PASSE_INCORRECT');
    expect(await refus(compte.email, 422)).toBe('EMAIL_IDENTIQUE');
    expect(await refus(autre.email, 409)).toBe('EMAIL_DEJA_UTILISE');
    await c.appeler('post', '/me/email').send({}).expect(401);
  });

  it('ne vaut que pour l’adresse qui a reçu le code', async () => {
    const compte = await creer();
    const email = nouvelleAdresse();
    await demander(compte.jeton, email).expect(204);
    const code = c.messager.code(email);
    await confirmer(compte.jeton, nouvelleAdresse(), code).expect(422);
    await confirmer(compte.jeton, email, code).expect(200);
  });

  it('refuse une adresse prise entre la demande et le code', async () => {
    const [compte, autre] = [await creer(), await creer()];
    const email = nouvelleAdresse();
    await demander(compte.jeton, email).expect(204);
    const code = c.messager.code(email);
    await c.prisma.utilisateur.update({ where: { id: autre.id }, data: { email } });
    expect((await confirmer(compte.jeton, email, code).expect(409)).body.code).toBe(
      'EMAIL_DEJA_UTILISE',
    );
    const moi = await c.appeler('get', '/me', compte.jeton).expect(200);
    expect(moi.body.email).toBe(compte.email);
  });

  it('retrouve les sanctions d’un compte supprimé qui avait cette adresse', async () => {
    const ancien = await creer('LOUEUR');
    await c.prisma.loueurProfil.upsert({
      where: { utilisateurId: ancien.id },
      create: { utilisateurId: ancien.id, nbAnnulations: 2 },
      update: { nbAnnulations: 2 },
    });
    await c
      .appeler('post', '/me/delete', ancien.jeton)
      .send({ motDePasse: MOT_DE_PASSE })
      .expect(204);
    const nouveau = await creer('LOUEUR');
    await demander(nouveau.jeton, ancien.email).expect(204);
    await confirmer(nouveau.jeton, ancien.email, c.messager.code(ancien.email)).expect(200);
    const profil = await c.prisma.loueurProfil.findUniqueOrThrow({
      where: { utilisateurId: nouveau.id },
    });
    expect(profil.nbAnnulations).toBe(2);
  });
});

describe('modèles de messages au back-office', () => {
  const chemin = '/admin/message-templates';
  // Un événement que les autres fichiers de test n'envoient pas : la base est partagée.
  const modele = `${chemin}/IDENTITE_RENOUVELEE/EMAIL`;
  const texte = { titre: 'Pièce à jour', contenu: 'Merci {prenom}.\nÀ bientôt <b>ici</b>.' };

  it('modifie le texte des prochains messages, avec un aperçu qui n’enregistre rien', async () => {
    const admin = await c.creerCompte('ADMIN');
    const { body: apercu } = await c
      .appeler('post', `${modele}/preview`, admin.jeton)
      .send(texte)
      .expect(200);
    expect(apercu).toMatchObject({ titre: 'Pièce à jour' });
    expect(apercu.html).toContain('Merci Awa.');
    expect(apercu.html).toContain('data:image/png;base64,');
    expect(apercu.html).toContain('&lt;b&gt;ici&lt;/b&gt;');
    const lire = async () => {
      const { body } = await c.appeler('get', chemin, admin.jeton).expect(200);
      return body.find(
        (m: { evenement: string; canal: string }) =>
          m.evenement === 'IDENTITE_RENOUVELEE' && m.canal === 'EMAIL',
      );
    };
    const avant = await lire();
    expect(avant).toMatchObject({ titre: avant.origine.titre, variables: ['prenom'] });

    await c.appeler('patch', modele, admin.jeton).send(texte).expect(200);
    expect(await lire()).toMatchObject({ ...texte, origine: avant.origine });
    const { id, email } = await c.creerCompte('LOUEUR');
    await c.app.get(NotificationsService).notifier(id, 'IDENTITE_RENOUVELEE', {});
    expect(await c.recus(email, 'Merci Awa.')).toHaveLength(1);
    await c.appeler('patch', modele, admin.jeton).send(avant.origine).expect(200);
    const journal = await c.prisma.journalAudit.count({
      where: { acteurId: admin.id, action: 'MODELE_MODIFIE' },
    });
    expect(journal).toBe(2);
  });

  it('refuse les mots inconnus, les textes vides ou trop longs, et les autres agents', async () => {
    const admin = await c.creerCompte('ADMIN');
    const essayer = (corps: object, route = modele) =>
      c.appeler('patch', route, admin.jeton).send(corps);
    const inconnu = await essayer({ ...texte, contenu: 'Motif : {motif}' }).expect(422);
    expect(inconnu.body).toMatchObject({
      code: 'MODELE_VARIABLE_INCONNUE',
      details: { inconnus: ['{motif}'] },
    });
    await essayer({ ...texte, titre: ' ' }).expect(422);
    await essayer({ ...texte, titre: 'deux\nlignes' }).expect(422);
    const long = { ...texte, contenu: 'a'.repeat(501) };
    await essayer(long, `${chemin}/IDENTITE_RENOUVELEE/PUSH`).expect(422);
    await essayer(texte, `${chemin}/toString/EMAIL`).expect(404);
    await essayer(texte, `${chemin}/IDENTITE_RENOUVELEE/SMS`).expect(422);

    const agent = await c.creerCompte('MODERATEUR', 'FINANCE');
    await c.appeler('get', chemin, agent.jeton).expect(403);
    await c.appeler('patch', modele, agent.jeton).send(texte).expect(403);
  });
});
