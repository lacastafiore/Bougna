import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { FUSEAU_HORAIRE, StatutDocument, StatutKyc, TypeDocument } from '@bougna/shared';
import { depuisJour, versJour } from '../commun/dates';
import { historiserStatut, journaliser, verrouillerUtilisateur } from '../commun/tracabilite';
import { controlerEcheance } from '../domaine/eligibilite';
import { ecartEnJours, jourLocal } from '../domaine/temps';
import { TRANSITIONS_KYC, verifierTransition } from '../domaine/transitions';
import type { Evenement } from '../notifications/notifications.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ParametresService } from '../parametres/parametres.service';
import { PrismaService } from '../prisma/prisma.service';

const ALERTE = 'ALERTE_EXPIRATION';

/**
 * Contrôle quotidien des pièces d'identité validées : alertes à J-30 et J-15,
 * puis suspension du loueur à l'expiration (sections 10.6 et 11).
 */
@Injectable()
export class EcheancesService {
  private readonly logger = new Logger('Echeances');

  constructor(
    private readonly prisma: PrismaService,
    private readonly parametres: ParametresService,
    private readonly notifications: NotificationsService,
  ) {}

  @Cron('0 6 * * *', { timeZone: FUSEAU_HORAIRE })
  async controler(): Promise<void> {
    const maintenant = new Date();
    const alertes = (await this.parametres.lire())['kyc.alertes_expiration_jours'];
    const aujourdhui = jourLocal(maintenant);
    const documents = await this.prisma.documentKyc.findMany({
      where: {
        type: TypeDocument.PIECE_IDENTITE,
        statut: StatutDocument.VALIDE,
        deletedAt: null,
        utilisateur: { deletedAt: null },
      },
      select: { id: true, utilisateurId: true, dateExpiration: true },
    });

    for (const { id, utilisateurId, dateExpiration } of documents) {
      const expiration = versJour(dateExpiration);
      if (!expiration) continue;
      const echeance = controlerEcheance(expiration, maintenant, alertes);
      try {
        if (echeance.etat === 'EXPIRE') await this.expirer(id, utilisateurId, aujourdhui);
        if (echeance.etat === 'ALERTE') {
          await this.alerter(id, utilisateurId, ecartEnJours(aujourdhui, expiration));
        }
      } catch (erreur) {
        // Un dossier en erreur ne doit pas bloquer les suivants.
        this.logger.error(`Échéance du document ${id} : ${String(erreur)}`);
      }
    }
  }

  private async expirer(
    documentId: string,
    utilisateurId: string,
    aujourdhui: string,
  ): Promise<void> {
    const evenement = await this.prisma.$transaction(async (tx): Promise<Evenement | null> => {
      await verrouillerUtilisateur(tx, utilisateurId);
      // Condition relue sous verrou : le document a pu être remplacé, ou traité
      // par une autre instance de l'API.
      const { count } = await tx.documentKyc.updateMany({
        where: {
          id: documentId,
          statut: StatutDocument.VALIDE,
          deletedAt: null,
          dateExpiration: { lt: depuisJour(aujourdhui) },
        },
        data: { statut: StatutDocument.EXPIRE },
      });
      if (count === 0) return null;
      await historiserStatut(tx, {
        entite: 'DOCUMENT_KYC',
        entiteId: documentId,
        ancienStatut: StatutDocument.VALIDE,
        nouveauStatut: StatutDocument.EXPIRE,
      });

      const { statutKyc } = await tx.utilisateur.findUniqueOrThrow({
        where: { id: utilisateurId },
      });
      if (statutKyc !== StatutKyc.VALIDE) return null;
      verifierTransition(TRANSITIONS_KYC, statutKyc, StatutKyc.SUSPENDU);
      await tx.utilisateur.update({
        where: { id: utilisateurId },
        data: { statutKyc: StatutKyc.SUSPENDU },
      });
      await historiserStatut(tx, {
        entite: 'UTILISATEUR_KYC',
        entiteId: utilisateurId,
        ancienStatut: statutKyc,
        nouveauStatut: StatutKyc.SUSPENDU,
        commentaire: "Pièce d'identité expirée",
      });
      return 'IDENTITE_EXPIREE';
    });
    if (evenement) await this.notifications.notifier(utilisateurId, evenement);
  }

  /** Une seule alerte par échéance, même si le contrôle est relancé. */
  private async alerter(documentId: string, utilisateurId: string, jours: number): Promise<void> {
    const aEnvoyer = await this.prisma.$transaction(async (tx) => {
      await verrouillerUtilisateur(tx, utilisateurId);
      const renouvellement = await tx.documentKyc.count({
        where: {
          utilisateurId,
          type: TypeDocument.PIECE_IDENTITE,
          statut: StatutDocument.EN_ATTENTE,
          deletedAt: null,
        },
      });
      const dejaEnvoyee = await tx.journalAudit.count({
        where: {
          entite: 'document_kyc',
          entiteId: documentId,
          action: ALERTE,
          apres: { path: ['jours'], equals: jours },
        },
      });
      if (renouvellement > 0 || dejaEnvoyee > 0) return false;
      await journaliser(tx, {
        acteurId: null,
        action: ALERTE,
        entite: 'document_kyc',
        entiteId: documentId,
        apres: { jours },
      });
      return true;
    });
    if (aEnvoyer) {
      await this.notifications.notifier(utilisateurId, 'IDENTITE_BIENTOT_EXPIREE', {
        jours: String(jours),
      });
    }
  }
}
