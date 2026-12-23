import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { CanalNotification, StatutEnvoi } from '@bougna/shared';
import { ajouterMinutes } from '../domaine/temps';
import { PrismaService } from '../prisma/prisma.service';
import { trouverEvenement } from './evenements';
import { EchecDefinitif, EchecReporte, Messager, TelephoneInconnu } from './messager';

/** Attente avant chaque nouvel essai. Après le dernier, l'échec est définitif. */
const NOUVEAUX_ESSAIS_MINUTES = [1, 5, 30, 120];
/** Un envoi interrompu (arrêt de l'API) est repris passé ce délai. */
const RESERVE_MINUTES = 5;
/** Un message tout juste créé part déjà : la reprise lui laisse le temps. */
const DELAI_REPRISE_MINUTES = 1;
const PAR_LOT = 200;

/** Préférences de la personne (section 16), relues à chaque envoi, et adresse hors service. */
export function raisonDeNePasEnvoyer({
  canal,
  evenement,
  adresse,
  utilisateur,
}: {
  canal: CanalNotification;
  evenement: string;
  adresse: string | null;
  utilisateur: { acceptePush: boolean; accepteEmails: boolean; emailRefuseLe: Date | null };
}): string | null {
  if (canal === CanalNotification.PUSH) {
    return utilisateur.acceptePush ? null : "Push coupé par l'utilisateur";
  }
  if (canal !== CanalNotification.EMAIL) return null;
  if (utilisateur.emailRefuseLe && !adresse) return 'Adresse refusée par la messagerie';
  const obligatoire = trouverEvenement(evenement)?.emailObligatoire ?? true;
  return utilisateur.accepteEmails || obligatoire ? null : "Emails coupés par l'utilisateur";
}

/**
 * File d'envoi des notifications, tenue en base : rien ne se perd si l'API
 * s'arrête. Une notification est à envoyer tant que « prochainEssaiLe » est rempli.
 */
@Injectable()
export class EnvoisService implements OnModuleDestroy {
  private readonly logger = new Logger('Envois');
  private file: Promise<void> = Promise.resolve();

  constructor(
    private readonly prisma: PrismaService,
    private readonly messager: Messager,
  ) {}

  /** Envoie en arrière-plan : l'appelant répond sans attendre le prestataire. */
  lancer(ids: readonly string[]): void {
    this.file = this.file.then(async () => {
      for (const id of ids) {
        try {
          await this.traiter(id);
        } catch (erreur) {
          this.logger.error(`Notification ${id} : ${String(erreur)}`);
        }
      }
    });
  }

  /** Attend la fin des envois déjà lancés. */
  terminer(): Promise<void> {
    return this.file;
  }

  onModuleDestroy(): Promise<void> {
    return this.terminer();
  }

  /** Nouveaux essais et envois interrompus. Plusieurs instances peuvent la lancer ensemble. */
  @Cron(CronExpression.EVERY_MINUTE, { disabled: process.env.NODE_ENV === 'test' })
  async reprendre(): Promise<void> {
    const enRetard = await this.prisma.notification.findMany({
      where: {
        statutEnvoi: StatutEnvoi.EN_ATTENTE,
        prochainEssaiLe: { lte: ajouterMinutes(new Date(), -DELAI_REPRISE_MINUTES) },
      },
      select: { id: true },
      orderBy: { prochainEssaiLe: 'asc' },
      take: PAR_LOT,
    });
    this.lancer(enRetard.map(({ id }) => id));
    await this.terminer();
  }

  private async traiter(id: string): Promise<void> {
    const maintenant = new Date();
    // Prise en charge exclusive : une autre instance qui arrive ensuite ne trouve rien.
    const { count } = await this.prisma.notification.updateMany({
      where: { id, statutEnvoi: StatutEnvoi.EN_ATTENTE, prochainEssaiLe: { lte: maintenant } },
      data: {
        tentatives: { increment: 1 },
        prochainEssaiLe: ajouterMinutes(maintenant, RESERVE_MINUTES),
      },
    });
    if (count === 0) return;
    const notification = await this.prisma.notification.findUnique({
      where: { id },
      include: {
        utilisateur: { include: { appareils: { where: { deletedAt: null } } } },
      },
    });
    // Compte supprimé entre-temps : ses notifications ont disparu avec lui.
    if (!notification || notification.utilisateur.deletedAt) return;
    const { canal, titre, contenu, lien, adresse, utilisateur, tentatives } = notification;
    const destinataires = {
      [CanalNotification.EMAIL]: [adresse ?? utilisateur.email],
      [CanalNotification.SMS]: [utilisateur.telephone],
      [CanalNotification.PUSH]: utilisateur.appareils.map((a) => a.pushToken),
    }[canal];
    const empechement =
      raisonDeNePasEnvoyer(notification) ??
      (destinataires.length === 0 ? 'Aucun destinataire pour ce canal' : null);
    if (empechement) {
      return this.noter(id, {
        statutEnvoi: StatutEnvoi.ECHOUE,
        prochainEssaiLe: null,
        erreur: empechement,
      });
    }

    const resultats = await Promise.allSettled(
      destinataires.map((destinataire) =>
        this.messager.envoyer({ canal, destinataire, titre, contenu, lien, notificationId: id }),
      ),
    );
    if (canal === CanalNotification.PUSH) await this.suivre(utilisateur.appareils, resultats);
    if (resultats.some((r) => r.status === 'fulfilled')) {
      return this.noter(id, {
        statutEnvoi: StatutEnvoi.ENVOYE,
        envoyeLe: new Date(),
        prochainEssaiLe: null,
        erreur: null,
      });
    }
    const echecs = resultats.flatMap((r) => (r.status === 'rejected' ? [r.reason as unknown] : []));
    const prochainEssaiLe = this.prochainEssai(echecs, tentatives);
    const erreur = String(echecs[0]);
    if (!prochainEssaiLe) this.logger.warn(`Notification ${id} abandonnée : ${erreur}`);
    return this.noter(id, {
      statutEnvoi: prochainEssaiLe ? StatutEnvoi.EN_ATTENTE : StatutEnvoi.ECHOUE,
      prochainEssaiLe,
      erreur,
    });
  }

  /** Garde les reçus à relire, et oublie les téléphones qui n'ont plus l'application. */
  private async suivre(
    appareils: { id: string }[],
    resultats: PromiseSettledResult<string | void>[],
  ): Promise<void> {
    const inconnus: string[] = [];
    for (const [rang, { id }] of appareils.entries()) {
      const resultat = resultats[rang];
      if (resultat?.status === 'rejected' && resultat.reason instanceof TelephoneInconnu) {
        inconnus.push(id);
      }
      if (resultat?.status !== 'fulfilled' || !resultat.value) continue;
      // Le téléphone a pu être retiré pendant l'envoi : son reçu n'intéresse plus personne.
      await this.prisma.$executeRaw`
        INSERT INTO recu_push (id, appareil_id)
        SELECT ${resultat.value}, id FROM appareil WHERE id = ${id}::uuid
        ON CONFLICT DO NOTHING`;
    }
    if (inconnus.length > 0) {
      await this.prisma.appareil.deleteMany({ where: { id: { in: inconnus } } });
    }
  }

  /** Null : abandonner. */
  private prochainEssai(echecs: unknown[], tentatives: number): Date | null {
    const attente = NOUVEAUX_ESSAIS_MINUTES[tentatives - 1];
    if (attente === undefined || echecs.every((echec) => echec instanceof EchecDefinitif)) {
      return null;
    }
    const reporte = echecs.find((echec) => echec instanceof EchecReporte);
    return reporte?.reprendreLe ?? ajouterMinutes(new Date(), attente);
  }

  /** updateMany : le compte a pu être supprimé pendant l'envoi. */
  private async noter(
    id: string,
    data: {
      statutEnvoi: StatutEnvoi;
      prochainEssaiLe: Date | null;
      envoyeLe?: Date;
      erreur: string | null;
    },
  ): Promise<void> {
    await this.prisma.notification.updateMany({ where: { id }, data });
  }
}
