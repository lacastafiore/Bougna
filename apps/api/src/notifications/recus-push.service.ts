import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ajouterMinutes } from '../domaine/temps';
import { PrismaService } from '../prisma/prisma.service';
import { Messager } from './messager';

/** Conseil d'Expo : le reçu est prêt au bout d'un quart d'heure, et effacé après un jour. */
const ATTENTE_MINUTES = 15;
const CONSERVATION_MINUTES = 24 * 60;
const PAR_LOT = 1000;

/**
 * Relit le sort des push : Firebase ne dit qu'après coup qu'une application a été
 * désinstallée. Le téléphone est alors oublié.
 */
@Injectable()
export class RecusPushService {
  private readonly logger = new Logger('ReçusPush');

  constructor(
    private readonly prisma: PrismaService,
    private readonly messager: Messager,
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES, { disabled: process.env.NODE_ENV === 'test' })
  async verifier(): Promise<void> {
    const maintenant = new Date();
    try {
      await this.prisma.recuPush.deleteMany({
        where: { createdAt: { lt: ajouterMinutes(maintenant, -CONSERVATION_MINUTES) } },
      });
      const attendus = await this.prisma.recuPush.findMany({
        where: { createdAt: { lte: ajouterMinutes(maintenant, -ATTENTE_MINUTES) } },
        orderBy: { createdAt: 'asc' },
        take: PAR_LOT,
      });
      if (attendus.length === 0) return;
      const etats = await this.messager.lireRecus(attendus.map(({ id }) => id));
      const lus = attendus.filter(({ id }) => etats.has(id));
      const inconnus = lus.filter(({ id }) => etats.get(id) === 'TELEPHONE_INCONNU');
      await this.prisma.$transaction([
        this.prisma.recuPush.deleteMany({ where: { id: { in: lus.map(({ id }) => id) } } }),
        this.prisma.appareil.deleteMany({
          where: { id: { in: inconnus.map(({ appareilId }) => appareilId) } },
        }),
      ]);
    } catch (erreur) {
      // Le prochain passage réessaie : les reçus restent un jour chez Expo.
      this.logger.warn(`Reçus non lus : ${String(erreur)}`);
    }
  }
}
