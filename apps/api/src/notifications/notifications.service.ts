import { Injectable, Logger } from '@nestjs/common';
import { CanalNotification, StatutEnvoi } from '@bougna/shared';
import { PrismaService } from '../prisma/prisma.service';
import { Messager } from './messager';

export type Evenement =
  | 'KYC_VALIDE'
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
  | 'DOCUMENT_VEHICULE_EXPIRE';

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
      const utilisateur = await this.prisma.utilisateur.findUniqueOrThrow({
        where: { id: utilisateurId },
        include: { appareils: { where: { deletedAt: null } } },
      });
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
