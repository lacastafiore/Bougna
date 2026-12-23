import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { CanalNotification, ObjetOtp, type ReponseInscription } from '@bougna/shared';
import { indisponible, invalide, tropDeRequetes } from '../commun/erreurs';
import { ENV, type Env } from '../config/env';
import { ajouterMinutes, HEURE_MS } from '../domaine/temps';
import { Messager } from '../notifications/messager';
import { ParametresService } from '../parametres/parametres.service';
import { PrismaService } from '../prisma/prisma.service';

const USAGE: Record<ObjetOtp, string> = {
  INSCRIPTION: 'Saisissez ce code pour activer votre compte :',
  REINITIALISATION_MOT_DE_PASSE: 'Saisissez ce code pour choisir un nouveau mot de passe :',
  CHANGEMENT_EMAIL: 'Saisissez ce code pour utiliser cette adresse sur votre compte :',
};

type Coordonnees = { telephone: string; email: string };

@Injectable()
export class OtpService {
  private readonly logger = new Logger('Codes');

  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly parametres: ParametresService,
    private readonly messager: Messager,
  ) {}

  /** Où part le code d'un compte : son email tant que les SMS sont simulés. */
  destination({
    telephone,
    email,
  }: Coordonnees): Pick<ReponseInscription, 'canal' | 'destination'> {
    const canal = this.env.CODES_CANAL;
    return { canal, destination: canal === CanalNotification.EMAIL ? email : telephone };
  }

  /** Envoie un code ; le précédent ne fonctionne plus. */
  async envoyer(compte: Coordonnees, objet: ObjetOtp): Promise<void> {
    const { telephone } = compte;
    // Une adresse se prouve en y recevant le code, et ce code ne vaut que pour elle.
    const adresse = objet === ObjetOtp.CHANGEMENT_EMAIL ? compte.email : '';
    const regles = await this.parametres.lire();
    const code = String(randomInt(1_000_000)).padStart(6, '0');
    const duree = regles['otp.duree_minutes'];

    await this.prisma.$transaction(async (tx) => {
      // Verrou par numéro : deux demandes simultanées ne contournent pas la limite.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`otp:${telephone}`}, 0))`;
      const maintenant = new Date();
      const recents = await tx.codeOtp.findMany({
        where: { telephone, createdAt: { gt: new Date(maintenant.getTime() - HEURE_MS) } },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      });
      const dernier = recents[0];
      if (dernier) {
        // Maximum par heure atteint : attendre que le plus ancien envoi sorte de l'heure.
        const bloquant = recents[regles['otp.envois_max_par_heure'] - 1];
        const reprise = bloquant
          ? bloquant.createdAt.getTime() + HEURE_MS
          : dernier.createdAt.getTime() + regles['otp.delai_renvoi_secondes'] * 1000;
        const attendre = Math.ceil((reprise - maintenant.getTime()) / 1000);
        if (attendre > 0) {
          throw tropDeRequetes(
            'OTP_RENVOI_LIMITE',
            "Un code vient d'être envoyé. Patientez avant d'en demander un autre.",
            attendre,
          );
        }
      }
      await tx.codeOtp.updateMany({
        where: { telephone, objet, consommeLe: null },
        data: { consommeLe: maintenant },
      });
      await tx.codeOtp.create({
        data: {
          telephone,
          objet,
          codeHash: this.hacher(telephone, objet, code, adresse).toString('hex'),
          createdAt: maintenant,
          expireLe: ajouterMinutes(maintenant, duree),
        },
      });
    });

    const { canal, destination } = adresse
      ? { canal: CanalNotification.EMAIL, destination: adresse }
      : this.destination(compte);
    try {
      await this.messager.envoyer({
        canal,
        destinataire: destination,
        titre: 'Votre code de vérification',
        contenu:
          canal === CanalNotification.EMAIL
            ? `${USAGE[objet]}\nIl expire dans ${duree} minutes. Ne le communiquez à personne. Si vous n'avez rien demandé, ignorez ce message.`
            : `Bougna : votre code est ${code}. Il expire dans ${duree} min. Ne le communiquez à personne.`,
        code,
      });
    } catch (erreur) {
      this.logger.error(`Code non envoyé : ${String(erreur)}`);
      throw indisponible(
        'CODE_NON_ENVOYE',
        "Le code n'a pas pu être envoyé. Réessayez dans une minute.",
      );
    }
  }

  /** Consomme le code. Chaque essai est compté, même en cas d'appels simultanés. */
  async verifier(telephone: string, objet: ObjetOtp, code: string, adresse = ''): Promise<void> {
    const regles = await this.parametres.lire();
    const refus = () =>
      invalide('OTP_INVALIDE', 'Code incorrect ou expiré. Vous pouvez en demander un nouveau.');

    const dernier = await this.prisma.codeOtp.findFirst({
      where: { telephone, objet, consommeLe: null, expireLe: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    if (!dernier) throw refus();

    const { count: essai } = await this.prisma.codeOtp.updateMany({
      where: {
        id: dernier.id,
        consommeLe: null,
        tentatives: { lt: regles['otp.tentatives_max'] },
      },
      data: { tentatives: { increment: 1 } },
    });
    const correct = timingSafeEqual(
      this.hacher(telephone, objet, code, adresse),
      Buffer.from(dernier.codeHash, 'hex'),
    );
    if (essai === 0 || !correct) throw refus();

    const { count: consomme } = await this.prisma.codeOtp.updateMany({
      where: { id: dernier.id, consommeLe: null },
      data: { consommeLe: new Date() },
    });
    if (consomme === 0) throw refus();
  }

  /**
   * Empreinte avec secret : un code à 6 chiffres serait retrouvé en un instant
   * à partir d'une simple empreinte si la base fuitait.
   */
  private hacher(telephone: string, objet: ObjetOtp, code: string, adresse: string): Buffer {
    return createHmac('sha256', this.env.OTP_SECRET)
      .update(`${telephone}:${objet}:${code}${adresse && `:${adresse}`}`)
      .digest();
  }
}
