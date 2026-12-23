import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { verrouillerUtilisateur } from '../commun/tracabilite';
import { NotificationsService } from '../notifications/notifications.service';
import { ParametresService } from '../parametres/parametres.service';
import { PrismaService } from '../prisma/prisma.service';
import { AVERTISSEMENTS_EN_COURS, retirerAvertissements } from './sanctions';

@Injectable()
export class AvertissementsService {
  private readonly logger = new Logger('Avertissements');

  constructor(
    private readonly prisma: PrismaService,
    private readonly parametres: ParametresService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Une location devient « bonne » à minuit : une vérification par heure suffit. */
  @Cron(CronExpression.EVERY_HOUR, { disabled: process.env.NODE_ENV === 'test' })
  async retirer(): Promise<void> {
    const seuil = (await this.parametres.lire())['sanction.locations_pour_retrait'];
    const avertis = await this.prisma.sanction.findMany({
      where: AVERTISSEMENTS_EN_COURS,
      select: { utilisateurId: true },
      distinct: ['utilisateurId'],
    });
    for (const { utilisateurId } of avertis) {
      try {
        const messages = await this.prisma.$transaction(async (tx) => {
          await verrouillerUtilisateur(tx, utilisateurId);
          return retirerAvertissements(tx, utilisateurId, seuil);
        });
        for (const message of messages) await this.notifications.transmettre(message);
      } catch (erreur) {
        this.logger.error(`Avertissements de ${utilisateurId} : ${String(erreur)}`);
      }
    }
  }
}
