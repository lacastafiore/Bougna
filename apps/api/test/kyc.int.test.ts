import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { EcheancesService } from '../src/kyc/echeances.service';
import { type Contexte, demarrer, PNG } from './outils';

type Compte = Awaited<ReturnType<Contexte['creerCompte']>>;

let c: Contexte;
let moderateur: Compte;
let admin: Compte;
beforeAll(async () => {
  c = await demarrer();
  moderateur = await c.creerCompte('MODERATEUR');
  admin = await c.creerCompte('ADMIN');
});
afterAll(() => c.app.close());

const moi = async (jeton: string) => (await c.appeler('get', '/me', jeton).expect(200)).body;
const agir = (id: string, action: string, corps: object, jeton = moderateur.jeton) =>
  c.appeler('post', `/admin/kyc/${id}/${action}`, jeton).send(corps);

async function loueurEnAttente() {
  const loueur = await c.creerCompte('LOUEUR');
  const { body } = await c.deposer(loueur.jeton, 'PIECE_IDENTITE').expect(201);
  return { ...loueur, documentId: body.id as string };
}

describe('profil', () => {
  it('exige une connexion et relit le compte en base', async () => {
    await c.appeler('get', '/me').expect(401);
    await c.appeler('get', '/me', 'faux.jeton.ici').expect(401);
    const { id, jeton } = await c.creerCompte('CLIENT');
    await c.prisma.utilisateur.update({ where: { id }, data: { deletedAt: new Date() } });
    await c.appeler('get', '/me', jeton).expect(401);
  });

  it('enregistre les dates du conducteur et refuse les incohérences', async () => {
    const { jeton } = await c.creerCompte('CLIENT');
    const modifier = (corps: object) => c.appeler('patch', '/me', jeton).send(corps);
    const dates = { dateNaissance: '1992-05-14', datePermis: '2014-09-01' };
    expect((await modifier(dates).expect(200)).body).toMatchObject(dates);
    const { body } = await modifier({ datePermis: '1990-01-01' }).expect(422);
    expect(body.code).toBe('DATES_INCOHERENTES');
    await modifier({ dateNaissance: '2999-01-01' }).expect(422);
  });

  it('permet à un client de devenir loueur, mais pas administrateur', async () => {
    const { jeton, id } = await c.creerCompte('CLIENT');
    const ajouter = (role: string) => c.appeler('post', '/me/roles', jeton).send({ role });
    expect((await ajouter('LOUEUR').expect(200)).body.roles).toEqual(['CLIENT', 'LOUEUR']);
    await ajouter('LOUEUR').expect(200);
    await ajouter('ADMIN').expect(422);
    expect(await c.prisma.loueurProfil.count({ where: { utilisateurId: id } })).toBe(1);
  });

  it("rattache un appareil au dernier compte qui l'utilise", async () => {
    const corps = { plateforme: 'ANDROID', pushToken: 'jeton-partage' };
    const premier = await c.creerCompte('CLIENT');
    const second = await c.creerCompte('CLIENT');
    await c.appeler('post', '/me/devices', premier.jeton).send(corps).expect(204);
    await c.appeler('post', '/me/devices', second.jeton).send(corps).expect(204);
    const appareil = await c.prisma.appareil.findUniqueOrThrow({
      where: { pushToken: 'jeton-partage' },
    });
    expect(appareil.utilisateurId).toBe(second.id);
  });
});

describe('dépôt de documents (US-LOU-01, US-CLI-04)', () => {
  it('soumet le dossier KYC du loueur et fige son nom', async () => {
    const { jeton } = await loueurEnAttente();
    expect((await moi(jeton)).statutKyc).toBe('EN_ATTENTE');
    await c.appeler('patch', '/me', jeton).send({ nom: 'Autre' }).expect(409);

    // Un nouveau dépôt remplace le précédent.
    await c.deposer(jeton, 'PIECE_IDENTITE').expect(201);
    const { body } = await c.appeler('get', '/me/documents', jeton).expect(200);
    expect(body).toHaveLength(1);
    expect(body[0].url).toContain('signature=');
  });

  it('enregistre la photo du permis sans toucher au KYC', async () => {
    const { jeton } = await c.creerCompte('CLIENT');
    await c.deposer(jeton, 'PERMIS_CONDUIRE').expect(201);
    expect(await moi(jeton)).toMatchObject({ photoPermisDeposee: true, statutKyc: 'NON_SOUMIS' });
  });

  it('refuse un profil, un format, une taille ou une date inadaptés', async () => {
    const { jeton, id } = await c.creerCompte('CLIENT');
    const refus = async (statut: number, fichier?: typeof PNG, champs?: object) =>
      (await c.deposer(jeton, 'PERMIS_CONDUIRE', fichier, champs).expect(statut)).body.code;

    await c.deposer(jeton, 'PIECE_IDENTITE').expect(403);
    expect(await refus(422, Buffer.from('<script>alert(1)</script>'))).toBe('FORMAT_FICHIER');
    for (const taille of [10, 20]) {
      const tropGros = Buffer.concat([PNG, Buffer.alloc(taille * 1024 * 1024)]);
      expect(await refus(413, tropGros)).toBe('FICHIER_TROP_VOLUMINEUX');
    }
    expect(await refus(422, PNG, { dateExpiration: '2020-01-01' })).toBe('DOCUMENT_EXPIRE');
    const sansFichier = c.appeler('post', '/me/documents', jeton);
    await sansFichier.field({ type: 'PERMIS_CONDUIRE' }).expect(422);
    expect([...c.stockage.fichiers.keys()].filter((cle) => cle.includes(id))).toEqual([]);
  });

  it("supprime le fichier si l'enregistrement échoue", async () => {
    const { id, jeton } = await c.creerCompte('LOUEUR');
    vi.spyOn(c.prisma, '$transaction').mockRejectedValueOnce(new Error('panne simulée'));
    const { body } = await c.deposer(jeton, 'PIECE_IDENTITE').expect(500);
    expect(body.code).toBe('ERREUR_INTERNE');
    expect(JSON.stringify(body)).not.toContain('panne');
    expect([...c.stockage.fichiers.keys()].filter((cle) => cle.includes(id))).toEqual([]);
  });
});

describe('validation KYC (US-ADM-01)', () => {
  it('est réservée aux modérateurs et administrateurs', async () => {
    await c.appeler('get', '/admin/kyc').expect(401);
    for (const role of ['FINANCE', 'CLIENT', 'LOUEUR'] as const) {
      const { jeton } = await c.creerCompte(role);
      await c.appeler('get', '/admin/kyc', jeton).expect(403);
    }
  });

  it('valide un dossier, avec historique, journal et notifications', async () => {
    const { id, jeton, documentId } = await loueurEnAttente();
    const file = await c.appeler('get', '/admin/kyc?limit=50', moderateur.jeton).expect(200);
    const enFile = file.body.data.map((d: { utilisateurId: string }) => d.utilisateurId);
    expect(enFile).toContain(id);
    await agir(id, 'approve', { documentId }).expect(204);
    await agir(id, 'approve', { documentId }).expect(409);
    expect((await moi(jeton)).statutKyc).toBe('VALIDE');

    const { body } = await c.appeler('get', `/admin/kyc/${id}`, admin.jeton).expect(200);
    expect(body.documents[0].statut).toBe('VALIDE');
    const statuts = body.historique.map((h: { nouveauStatut: string }) => h.nouveauStatut);
    expect(statuts).toEqual(['VALIDE', 'EN_ATTENTE']);
    const journal = await c.prisma.journalAudit.findMany({
      where: { entiteId: id },
      orderBy: { date: 'asc' },
    });
    expect(journal.map((j) => [j.action, j.acteurId])).toEqual([
      ['KYC_VALIDE', moderateur.id],
      ['KYC_CONSULTE', admin.id],
    ]);
    await c.envois.terminer();
    const notifications = await c.prisma.notification.findMany({ where: { utilisateurId: id } });
    // Aucun téléphone enregistré : l'échec du push est tracé (US-SYS-03).
    expect(Object.fromEntries(notifications.map((n) => [n.canal, n.statutEnvoi]))).toEqual({
      PUSH: 'ECHOUE',
      EMAIL: 'ENVOYE',
    });
  });

  it('rejette avec un motif, puis accepte un nouveau dépôt', async () => {
    const { id, jeton, email, documentId } = await loueurEnAttente();
    await agir(id, 'reject', { documentId }).expect(422);
    await agir(id, 'reject', { documentId, motif: 'Photo illisible' }).expect(204);
    const { body } = await c.appeler('get', '/me/documents', jeton);
    expect(body[0]).toMatchObject({ statut: 'REJETE', motifRejet: 'Photo illisible' });
    const recu = (await c.recus(email)).at(-1);
    expect(recu?.contenu).toContain('Photo illisible');
    await c.deposer(jeton, 'PIECE_IDENTITE').expect(201);
    expect((await moi(jeton)).statutKyc).toBe('EN_ATTENTE');
  });

  it('refuse de valider un document remplacé entre-temps ou expiré', async () => {
    const loueur = await loueurEnAttente();
    const { body: nouveau } = await c.deposer(loueur.jeton, 'PIECE_IDENTITE').expect(201);
    const ancien = await agir(loueur.id, 'approve', { documentId: loueur.documentId }).expect(409);
    expect(ancien.body.code).toBe('DOCUMENT_REMPLACE');
    await c.prisma.documentKyc.update({
      where: { id: nouveau.id },
      data: { dateExpiration: new Date('2020-01-01') },
    });
    const expire = await agir(loueur.id, 'approve', { documentId: nouveau.id }).expect(409);
    expect(expire.body.code).toBe('DOCUMENT_EXPIRE');
  });

  it('ne retient qu’une décision parmi deux simultanées', async () => {
    const { id, documentId } = await loueurEnAttente();
    const reponses = await Promise.all([
      agir(id, 'approve', { documentId }),
      agir(id, 'reject', { documentId, motif: 'Photo illisible' }, admin.jeton),
    ]);
    expect(reponses.map((r) => r.status).sort()).toEqual([204, 409]);
  });

  it("suspend un loueur ; seul l'administrateur le rétablit", async () => {
    const { id, jeton, documentId } = await loueurEnAttente();
    const motif = 'Documents falsifiés';
    await agir(id, 'suspend', { motif }).expect(409);
    await agir(id, 'approve', { documentId }).expect(204);
    await agir(id, 'suspend', { motif }).expect(204);
    await agir(id, 'approve', { documentId }, admin.jeton).expect(409);
    await agir(id, 'reinstate', { motif: 'Erreur' }).expect(403);
    await agir(id, 'reinstate', { motif: 'Erreur' }, admin.jeton).expect(204);
    expect((await moi(jeton)).statutKyc).toBe('VALIDE');
  });

  it('interdit de traiter son propre dossier', async () => {
    const agent = await c.creerCompte('MODERATEUR', 'LOUEUR');
    const { body } = await c.deposer(agent.jeton, 'PIECE_IDENTITE').expect(201);
    await agir(agent.id, 'approve', { documentId: body.id }, agent.jeton).expect(403);
  });

  it('répond 404 pour un identifiant inconnu ou mal formé', async () => {
    for (const id of ['abc', '01a28a4f-2700-749e-9bf3-14b84c115b0c']) {
      await c.appeler('get', `/admin/kyc/${id}`, admin.jeton).expect(404);
    }
  });
});

describe("renouvellement et expiration de la pièce d'identité", () => {
  const dans = (jours: number) => new Date(Date.now() + jours * 24 * 60 * 60 * 1000);
  const controler = () => c.app.get(EcheancesService).controler();
  const deposerNouvelle = async (jeton: string) =>
    (await c.deposer(jeton, 'PIECE_IDENTITE').expect(201)).body.id as string;

  async function loueurValide() {
    const loueur = await loueurEnAttente();
    await agir(loueur.id, 'approve', { documentId: loueur.documentId }).expect(204);
    const expirerDans = (jours: number) =>
      c.prisma.documentKyc.update({
        where: { id: loueur.documentId },
        data: { dateExpiration: dans(jours) },
      });
    return { ...loueur, expirerDans };
  }

  it("garde l'ancienne pièce et le statut jusqu'à la décision", async () => {
    const { id, jeton, email, documentId } = await loueurValide();
    const rejetee = await deposerNouvelle(jeton);
    expect((await moi(jeton)).statutKyc).toBe('VALIDE');
    const file = await c.appeler('get', '/admin/kyc?limit=50', moderateur.jeton).expect(200);
    const enFile = file.body.data.map((d: { utilisateurId: string }) => d.utilisateurId);
    expect(enFile).toContain(id);

    await agir(id, 'reject', { documentId: rejetee, motif: 'Photo illisible' }).expect(204);
    expect((await moi(jeton)).statutKyc).toBe('VALIDE');

    const acceptee = await deposerNouvelle(jeton);
    await agir(id, 'approve', { documentId: acceptee }).expect(204);
    const { body } = await c.appeler('get', '/me/documents', jeton).expect(200);
    expect(body.map((d: { id: string }) => d.id)).toEqual([acceptee]);
    expect(acceptee).not.toBe(documentId);
    expect(await c.recus(email, 'nouvelle pièce')).toHaveLength(1);
  });

  it("suspend à l'expiration, puis rétablit avec la nouvelle pièce", async () => {
    const { id, jeton, email, expirerDans } = await loueurValide();
    await expirerDans(-2);
    await controler();
    await controler();
    expect((await moi(jeton)).statutKyc).toBe('SUSPENDU');
    expect(await c.recus(email, 'a expiré')).toHaveLength(1);
    await agir(id, 'reinstate', { motif: 'Erreur' }, admin.jeton).expect(409);

    await agir(id, 'approve', { documentId: await deposerNouvelle(jeton) }).expect(204);
    expect((await moi(jeton)).statutKyc).toBe('VALIDE');
  });

  it('ne lève pas une suspension décidée par un agent', async () => {
    const { id, jeton } = await loueurValide();
    await agir(id, 'suspend', { motif: 'Fraude signalée' }).expect(204);
    await agir(id, 'approve', { documentId: await deposerNouvelle(jeton) }).expect(204);
    expect((await moi(jeton)).statutKyc).toBe('SUSPENDU');
    await agir(id, 'reinstate', { motif: 'Vérifié' }, admin.jeton).expect(204);
  });

  it('alerte une seule fois à J-30, sauf si la nouvelle pièce est déposée', async () => {
    const prevenu = await loueurValide();
    const enRenouvellement = await loueurValide();
    await deposerNouvelle(enRenouvellement.jeton);
    await prevenu.expirerDans(30);
    await enRenouvellement.expirerDans(30);
    await Promise.all([controler(), controler()]);
    expect(await c.recus(prevenu.email, 'expire dans 30 jours')).toHaveLength(1);
    expect(await c.recus(enRenouvellement.email, 'expire dans 30')).toHaveLength(0);
    await prevenu.expirerDans(1);
    await controler();
    expect(await c.recus(prevenu.email, 'expire dans 1 jour.')).toHaveLength(1);
    expect((await moi(prevenu.jeton)).statutKyc).toBe('VALIDE');
  });
});
