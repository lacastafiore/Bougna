import { Injectable, Logger } from '@nestjs/common';
import {
  CanalNotification,
  type Pagination,
  type ReponseNotifications,
  Role,
} from '@bougna/shared';
import { introuvable } from '../commun/erreurs';
import { PrismaService } from '../prisma/prisma.service';
import { EnvoisService } from './envois.service';
import type { Evenement, VariablesDe } from './evenements';
import { lienNotification } from './liens';

/** Arguments de notifier(), à garder jusqu'à la fin de la transaction. */
export type Message = {
  [E in Evenement]: [utilisateurId: string, evenement: E, variables: VariablesDe<E>];
}[Evenement];

/** Remplace {variable} ; une variable inconnue reste visible pour être repérée. */
export function remplirModele(modele: string, variables: Record<string, string>): string {
  return modele.replace(/\{(\w+)\}/g, (texte, nom: string) => variables[nom] ?? texte);
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger('Notifications');

  constructor(
    private readonly prisma: PrismaService,
    private readonly envois: EnvoisService,
  ) {}

  /**
   * Enregistre un événement pour chaque canal qui a un modèle actif, puis l'envoie
   * en arrière-plan (US-SYS-03). À appeler après la transaction métier : un échec
   * ne doit jamais annuler l'opération.
   */
  notifier<E extends Evenement>(
    utilisateurId: string,
    evenement: E,
    variables: VariablesDe<E>,
  ): Promise<void> {
    return this.enregistrer(utilisateurId, evenement, variables);
  }

  /** Message préparé pendant une transaction, à envoyer une fois celle-ci validée. */
  transmettre([utilisateurId, evenement, variables]: Message): Promise<void> {
    return this.enregistrer(utilisateurId, evenement, variables);
  }

  /** Prévient aussi l'ancienne adresse : c'est elle que lit le vrai titulaire du compte. */
  prevenirAncienneAdresse(
    utilisateurId: string,
    ancienne: string | undefined,
    variables: VariablesDe<'EMAIL_MODIFIE'>,
  ): Promise<void> {
    return this.enregistrer(utilisateurId, 'EMAIL_MODIFIE', variables, ancienne);
  }

  private async enregistrer(
    utilisateurId: string,
    evenement: Evenement,
    variables: { reservation_id?: string; vehicule_id?: string; mois_releve?: string },
    adresse?: string,
  ): Promise<void> {
    try {
      const utilisateur = await this.prisma.utilisateur.findFirst({
        where: { id: utilisateurId, deletedAt: null },
        select: { prenom: true, langue: true },
      });
      if (!utilisateur) return;
      const modeles = await this.prisma.modeleNotification.findMany({
        where: { evenement, langue: utilisateur.langue, actif: true, deletedAt: null },
      });
      if (modeles.length === 0) this.logger.warn(`Aucun modèle pour ${evenement}`);

      const valeurs = { prenom: utilisateur.prenom, ...variables };
      const lien = lienNotification(evenement, variables);
      const notifications = await this.prisma.notification.createManyAndReturn({
        data: modeles.map(({ canal, titre, contenu }) => ({
          utilisateurId,
          evenement,
          canal,
          titre: remplirModele(titre, valeurs),
          contenu: remplirModele(contenu, valeurs),
          lien,
          adresse: canal === CanalNotification.EMAIL ? adresse : undefined,
          prochainEssaiLe: new Date(),
        })),
        select: { id: true },
      });
      this.envois.lancer(notifications.map(({ id }) => id));
    } catch (erreur) {
      this.logger.error(`Notification ${evenement} non enregistrée : ${String(erreur)}`);
    }
  }

  /** Prévient l'équipe finance et les administrateurs qu'une opération est à reprendre. */
  alerterFinance(variables: { operation: string; identifiant: string }): Promise<void> {
    return this.alerter([Role.FINANCE, Role.ADMIN], 'ALERTE_FINANCE', variables);
  }

  /** Un litige attend un médiateur. */
  alerterAdministrateurs(variables: { reference: string }): Promise<void> {
    return this.alerter([Role.ADMIN], 'LITIGE_A_TRAITER', variables);
  }

  /** Un client signalé absent a répondu, ou son temps est écoulé. */
  alerterAbsence(variables: { reference: string }): Promise<void> {
    return this.alerter([Role.ADMIN], 'ABSENCE_A_TRAITER', variables);
  }

  /** Un message entre deux personnes est signalé. */
  alerterSignalement(variables: { reference: string }): Promise<void> {
    return this.alerter([Role.ADMIN], 'MESSAGE_SIGNALE', variables);
  }

  private async alerter<E extends Evenement>(
    roles: Role[],
    evenement: E,
    variables: VariablesDe<E>,
  ): Promise<void> {
    const agents = await this.prisma.utilisateur.findMany({
      where: { deletedAt: null, roles: { some: { role: { in: roles } } } },
      select: { id: true },
    });
    for (const { id } of agents) await this.notifier(id, evenement, variables);
  }

  /** Chaque événement est enregistré une fois par canal : la liste suit le canal push. */
  async lister(utilisateurId: string, { page, limit }: Pagination): Promise<ReponseNotifications> {
    const where = { utilisateurId, canal: CanalNotification.PUSH, deletedAt: null };
    const [notifications, total, nonLues] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { ...where, lu: false } }),
    ]);
    return {
      data: notifications.map(({ id, evenement, titre, contenu, lien, lu, createdAt }) => ({
        id,
        evenement,
        titre,
        contenu,
        lien,
        lu,
        date: createdAt.toISOString(),
      })),
      meta: { page, limit, total },
      nonLues,
    };
  }

  async marquerLue(utilisateurId: string, id: string): Promise<void> {
    const { count } = await this.prisma.notification.updateMany({
      where: { id, utilisateurId, deletedAt: null },
      data: { lu: true },
    });
    if (count === 0) throw introuvable('Notification introuvable.');
  }

  async marquerToutLu(utilisateurId: string): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { utilisateurId, lu: false, deletedAt: null },
      data: { lu: true },
    });
  }
}
