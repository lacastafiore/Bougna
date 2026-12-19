import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { CanalNotification, type ObjetOtp } from '@bougna/shared';
import { invalide, tropDeRequetes } from '../commun/erreurs';
import { ENV, type Env } from '../config/env';
import { ajouterMinutes, HEURE_MS } from '../domaine/temps';
import { Messager } from '../notifications/messager';
import { ParametresService } from '../parametres/parametres.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class OtpService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly parametres: ParametresService,
    private readonly messager: Messager,
  ) {}

  /** Envoie un code par SMS ; le précédent ne fonctionne plus. */
  async envoyer(telephone: string, objet: ObjetOtp): Promise<void> {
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
          codeHash: this.hacher(telephone, objet, code).toString('hex'),
          createdAt: maintenant,
          expireLe: ajouterMinutes(maintenant, duree),
        },
      });
    });

    await this.messager.envoyer({
      canal: CanalNotification.SMS,
      destinataire: telephone,
      titre: 'Code Bougna',
      contenu: `Bougna : votre code est ${code}. Il expire dans ${duree} min. Ne le communiquez à personne.`,
    });
  }

  /** Consomme le code. Chaque essai est compté, même en cas d'appels simultanés. */
  async verifier(telephone: string, objet: ObjetOtp, code: string): Promise<void> {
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
      this.hacher(telephone, objet, code),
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
  private hacher(telephone: string, objet: ObjetOtp, code: string): Buffer {
    return createHmac('sha256', this.env.OTP_SECRET)
      .update(`${telephone}:${objet}:${code}`)
      .digest();
  }
}
