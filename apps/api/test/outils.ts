import { randomInt } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { type ReponseSession, type Role, ROLES_AGENT } from '@bougna/shared';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configurer } from '../src/application';
import type { ReponseActivation } from '@bougna/shared';
import { JetonsService } from '../src/auth/jetons.service';
import { EnvoisService } from '../src/notifications/envois.service';
import {
  EchecDefinitif,
  type EtatRecu,
  type Message,
  Messager,
  TelephoneInconnu,
} from '../src/notifications/messager';
import { codeTotp } from '../src/domaine/totp';
import { PrismaService } from '../src/prisma/prisma.service';
import { StockageService } from '../src/stockage/stockage.service';

export const MOT_DE_PASSE = 'motdepasse-de-test';
export const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

export class MessagerTest extends Messager {
  readonly messages: Message[] = [];
  /** Destinataires pour lesquels le prestataire est en panne. */
  readonly enPanne = new Set<string>();
  /** Destinataires refusés pour de bon par le prestataire. */
  readonly refuses = new Set<string>();
  /** Téléphones sans l'application : connus dès l'envoi, ou plus tard par leur reçu. */
  readonly desinstalles = new Set<string>();
  readonly recusPush = new Map<string, EtatRecu>();
  async envoyer(message: Message): Promise<string | void> {
    if (this.enPanne.has(message.destinataire)) throw new Error('Prestataire indisponible');
    if (this.refuses.has(message.destinataire)) throw new EchecDefinitif('Adresse invalide');
    if (this.desinstalles.has(message.destinataire)) throw new TelephoneInconnu('Désinstallée');
    this.messages.push(message);
    if (message.canal === 'PUSH') return `recu-${message.destinataire}`;
  }
  override async lireRecus(ids: string[]): Promise<Map<string, EtatRecu>> {
    return new Map([...this.recusPush].filter(([id]) => ids.includes(id)));
  }
  /** Dernier code reçu par email. */
  code(email: string): string {
    const code = this.messages.findLast((m) => m.destinataire === email && m.code)?.code;
    if (!code) throw new Error(`Aucun code envoyé à ${email}`);
    return code;
  }
}

export class StockageTest {
  readonly fichiers = new Map<string, Buffer>();
  async deposerPrive(cle: string, contenu: Buffer): Promise<void> {
    this.fichiers.set(cle, contenu);
  }
  async supprimerPrive(cle: string): Promise<void> {
    this.fichiers.delete(cle);
  }
  async deposerPublic(cle: string, contenu: Buffer): Promise<void> {
    this.fichiers.set(cle, contenu);
  }
  async supprimerPublic(cle: string): Promise<void> {
    this.fichiers.delete(cle);
  }
  lienPublic(cle: string): string {
    return `https://photos.test/${cle}`;
  }
  async lienPrive(cle: string): Promise<string> {
    return `https://stockage.test/${cle}?signature=x`;
  }
}

const octet = () => randomInt(1, 255);
export const nouvelleIp = () => `10.${octet()}.${octet()}.${octet()}`;
/** Jamais deux fois le même : chaque fichier de test a ses numéros, pris à la suite. */
const FICHIER = String(Number(process.env.VITEST_WORKER_ID ?? 0) % 100).padStart(2, '0');
let dernierNumero = randomInt(10_000);
const nouveauTelephone = () => {
  dernierNumero = (dernierNumero + 1) % 10_000;
  return `+24166${FICHIER}${String(dernierNumero).padStart(4, '0')}`;
};

/** Démarre l'API complète ; seuls les messages et le stockage de fichiers sont simulés. */
export async function demarrer() {
  const messager = new MessagerTest();
  const stockage = new StockageTest();
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(Messager)
    .useValue(messager)
    .overrideProvider(StockageService)
    .useValue(stockage)
    .compile();
  const app = module.createNestApplication<NestExpressApplication>({
    logger: ['error'],
    rawBody: true,
  });
  configurer(app);
  await app.init();
  const prisma = app.get(PrismaService);
  const envois = app.get(EnvoisService);

  /** Messages reçus par une adresse, une fois les envois en arrière-plan terminés. */
  const recus = async (destinataire: string, texte = '') => {
    await envois.terminer();
    return messager.messages.filter(
      (m) => m.destinataire === destinataire && m.contenu.includes(texte),
    );
  };

  const appeler = (
    methode: 'get' | 'post' | 'patch' | 'delete',
    chemin: string,
    jeton?: string,
  ) => {
    const requete = request(app.getHttpServer())
      [methode](`/api/v1${chemin}`)
      .set('X-Forwarded-For', nouvelleIp());
    return jeton ? requete.set('Authorization', `Bearer ${jeton}`) : requete;
  };

  const inscription = (modif: object = {}) => {
    const telephone = nouveauTelephone();
    return {
      prenom: 'Awa',
      nom: 'Ndong',
      telephone,
      email: `t${telephone.slice(1)}@bougna.test`,
      motDePasse: MOT_DE_PASSE,
      profil: 'CLIENT',
      cguAcceptees: true,
      cguVersion: '1.0',
      ...modif,
    };
  };

  /** Compte actif et connecté, avec les rôles demandés. */
  const creerCompte = async (...roles: Role[]) => {
    const saisie = inscription();
    const { body } = await appeler('post', '/auth/register').send(saisie).expect(201);
    const reponse = await appeler('post', '/auth/otp/verify')
      .send({ inscriptionId: body.inscriptionId, code: messager.code(saisie.email) })
      .expect(200);
    const session = reponse.body as ReponseSession;
    const { id } = session.utilisateur;
    await prisma.utilisateurRole.deleteMany({ where: { utilisateurId: id } });
    await prisma.utilisateurRole.createMany({
      data: roles.map((role) => ({ utilisateurId: id, role })),
    });
    const compte = { ...saisie, id };
    if (!roles.some((role) => (ROLES_AGENT as readonly Role[]).includes(role))) {
      return { ...compte, jeton: session.accessToken, refreshToken: session.refreshToken! };
    }
    // Comme après la double authentification, qui a ses propres tests.
    const { accessToken, refreshToken } = await app
      .get(JetonsService)
      .ouvrirSession(id, { ip: nouvelleIp() }, { doubleAuthentification: true });
    return { ...compte, jeton: accessToken, refreshToken };
  };

  /** Associe un téléphone, et rend la session complète avec le secret. */
  const activerDoubleAuthentification = async (jeton: string) => {
    const { secret } = (await appeler('post', '/auth/2fa/setup', jeton).expect(200)).body;
    const reponse = await appeler('post', '/auth/2fa/enable', jeton)
      .send({ code: codeTotp(secret, new Date()) })
      .expect(200);
    return { ...(reponse.body as ReponseActivation), secret: secret as string };
  };

  const deposer = (jeton: string, type: string, fichier = PNG, champs: object = {}) =>
    appeler('post', '/me/documents', jeton)
      .field({
        type,
        ...(type === 'PIECE_IDENTITE' ? { dateExpiration: '2035-01-01' } : {}),
        ...champs,
      })
      .attach('fichier', fichier, 'photo.png');

  return {
    app,
    prisma,
    messager,
    envois,
    recus,
    stockage,
    appeler,
    inscription,
    creerCompte,
    activerDoubleAuthentification,
    deposer,
  };
}

export type Contexte = Awaited<ReturnType<typeof demarrer>>;
