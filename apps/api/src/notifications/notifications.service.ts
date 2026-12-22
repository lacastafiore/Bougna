import { Injectable, Logger } from '@nestjs/common';
import {
  CanalNotification,
  type Pagination,
  type ReponseNotifications,
  Role,
  StatutEnvoi,
} from '@bougna/shared';
import { introuvable } from '../commun/erreurs';
import { PrismaService } from '../prisma/prisma.service';
import { Messager } from './messager';

export type Evenement =
  | 'KYC_VALIDE'
  | 'ETAT_DES_LIEUX_PRET'
  | 'ETAT_DES_LIEUX_A_CORRIGER'
  | 'KYC_REJETE'
  | 'KYC_SUSPENDU'
  | 'KYC_RETABLI'
  | 'IDENTITE_RENOUVELEE'
  | 'IDENTITE_BIENTOT_EXPIREE'
  | 'IDENTITE_EXPIREE'
  | 'ANNONCE_PUBLIEE'
  | 'ANNONCE_REFUSEE'
  | 'ANNONCE_SUSPENDUE'
  | 'ANNONCE_RETABLIE'
  | 'DOCUMENT_VEHICULE_VALIDE'
  | 'DOCUMENT_VEHICULE_REJETE'
  | 'DOCUMENT_VEHICULE_BIENTOT_EXPIRE'
  | 'DOCUMENT_VEHICULE_EXPIRE'
  | 'NOUVELLE_DEMANDE'
  | 'RAPPEL_DEMANDE'
  | 'RESERVATION_RECUE'
  | 'RESERVATION_CONFIRMEE'
  | 'RESERVATION_REFUSEE'
  | 'RESERVATION_EXPIREE'
  | 'DEMANDE_EXPIREE'
  | 'DEMANDE_EXPIREE_LOUEUR'
  | 'PAIEMENT_REUSSI'
  | 'PAIEMENT_ECHOUE'
  | 'PAIEMENT_TARDIF'
  | 'ANNULATION_ENREGISTREE'
  | 'ANNULATION_PAR_CLIENT'
  | 'ANNULATION_PAR_LOUEUR'
  | 'ANNULATION_PAR_BOUGNA'
  | 'ANNULATION_PAR_BOUGNA_LOUEUR'
  | 'AVERTISSEMENT_ANNULATION'
  | 'VERSEMENT_EFFECTUE'
  | 'VERSEMENT_ECHOUE'
  | 'MOYEN_ENCAISSEMENT_MODIFIE'
  | 'ALERTE_FINANCE'
  | 'RETOUR_CONFIRME'
  | 'LITIGE_OUVERT'
  | 'LITIGE_MESSAGE'
  | 'LITIGE_MESSAGE_BOUGNA'
  | 'LITIGE_CLOS'
  | 'LITIGE_A_TRAITER'
  | 'SANCTION_AVERTISSEMENT'
  | 'SANCTION_SUSPENSION'
  | 'SANCTION_SUSPENSION_AUTO'
  | 'SANCTION_EXCLUSION'
  | 'AVERTISSEMENT_RETIRE'
  | 'SANCTION_LEVEE';

/** Arguments de notifier(), à garder jusqu'à la fin de la transaction. */
export type Message = [
  utilisateurId: string,
  evenement: Evenement,
  variables: Record<string, string>,
];

/** Remplace {variable} ; une variable inconnue reste visible pour être repérée. */
export function remplirModele(modele: string, variables: Record<string, string>): string {
  return modele.replace(/\{(\w+)\}/g, (texte, nom: string) => variables[nom] ?? texte);
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger('Notifications');

  constructor(
    private readonly prisma: PrismaService,
    private readonly messager: Messager,
  ) {}

  /**
   * Envoie un événement sur chaque canal qui a un modèle actif, et trace le
   * résultat (US-SYS-03). À appeler après la transaction métier : un échec
   * d'envoi ne doit jamais annuler l'opération.
   */
  async notifier(
    utilisateurId: string,
    evenement: Evenement,
    variables: Record<string, string> = {},
  ): Promise<void> {
    try {
      const utilisateur = await this.prisma.utilisateur.findFirst({
        where: { id: utilisateurId, deletedAt: null },
        include: { appareils: { where: { deletedAt: null } } },
      });
      if (!utilisateur) return;
      const modeles = await this.prisma.modeleNotification.findMany({
        where: { evenement, langue: utilisateur.langue, actif: true, deletedAt: null },
      });
      if (modeles.length === 0) this.logger.warn(`Aucun modèle pour ${evenement}`);

      const valeurs = { prenom: utilisateur.prenom, ...variables };
      for (const modele of modeles) {
        const titre = remplirModele(modele.titre, valeurs);
        const contenu = remplirModele(modele.contenu, valeurs);
        const notification = await this.prisma.notification.create({
          data: { utilisateurId, evenement, canal: modele.canal, titre, contenu },
        });
        const destinataires = {
          [CanalNotification.EMAIL]: [utilisateur.email],
          [CanalNotification.SMS]: [utilisateur.telephone],
          [CanalNotification.PUSH]: utilisateur.appareils.map((a) => a.pushToken),
        }[modele.canal];
        await this.envoyer(notification.id, modele.canal, destinataires, titre, contenu);
      }
    } catch (erreur) {
      this.logger.error(`Notification ${evenement} non envoyée : ${String(erreur)}`);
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

  private async alerter(
    roles: Role[],
    evenement: Evenement,
    variables: Record<string, string>,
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
      data: notifications.map(({ id, evenement, titre, contenu, lu, createdAt }) => ({
        id,
        evenement,
        titre,
        contenu,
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

  private async envoyer(
    id: string,
    canal: CanalNotification,
    destinataires: string[],
    titre: string,
    contenu: string,
  ): Promise<void> {
    const resultats = await Promise.allSettled(
      destinataires.map((destinataire) =>
        this.messager.envoyer({ canal, destinataire, titre, contenu }),
      ),
    );
    const envoye = resultats.some((r) => r.status === 'fulfilled');
    const echec = resultats.find((r) => r.status === 'rejected');
    await this.prisma.notification.update({
      where: { id },
      data: envoye
        ? { statutEnvoi: StatutEnvoi.ENVOYE, envoyeLe: new Date() }
        : {
            statutEnvoi: StatutEnvoi.ECHOUE,
            erreur: echec ? String(echec.reason) : 'Aucun destinataire pour ce canal',
          },
    });
  }
}
