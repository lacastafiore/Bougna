import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import {
  DOCUMENTS_A_EXPIRATION,
  FUSEAU_HORAIRE,
  OrigineSuspension,
  StatutAnnonce,
  StatutDocument,
  type TypeDocument,
} from '@bougna/shared';
import { depuisJour, versJour } from '../commun/dates';
import { formaterJours } from '../commun/format';
import { historiserStatut, tracerAlerte, verrouillerVehicule } from '../commun/tracabilite';
import { controlerEcheance } from '../domaine/eligibilite';
import { jourLocal } from '../domaine/temps';
import { NotificationsService } from '../notifications/notifications.service';
import { ParametresService } from '../parametres/parametres.service';
import { PrismaService } from '../prisma/prisma.service';
import { changerStatutAnnonce, nomVehicule } from './annonce';

const LIBELLES: Partial<Record<TypeDocument, string>> = {
  ASSURANCE: "l'assurance",
  VISITE_TECHNIQUE: 'la visite technique',
  CARTE_EXTINCTEUR: "la carte d'extincteur",
};

interface DocumentSuivi {
  id: string;
  type: TypeDocument;
  vehicule: { id: string; loueurId: string; marque: string; modele: string };
}

/**
 * US-SYS-04, chaque jour : alertes à J-30, J-15, J-7 et J-1, puis suspension de l'annonce à
 * l'expiration de l'assurance, de la visite technique ou de la carte d'extincteur.
 */
@Injectable()
export class EcheancesVehiculesService {
  private readonly logger = new Logger('EcheancesVehicules');

  constructor(
    private readonly prisma: PrismaService,
    private readonly parametres: ParametresService,
    private readonly notifications: NotificationsService,
  ) {}

  @Cron('15 6 * * *', { timeZone: FUSEAU_HORAIRE })
  async controler(): Promise<void> {
    const maintenant = new Date();
    const alertes = (await this.parametres.lire())['kyc.alertes_expiration_jours'];
    const documents = await this.prisma.documentKyc.findMany({
      where: {
        type: { in: [...DOCUMENTS_A_EXPIRATION] },
        statut: StatutDocument.VALIDE,
        deletedAt: null,
        vehicule: { deletedAt: null, statut: { not: StatutAnnonce.ARCHIVEE } },
      },
      select: {
        id: true,
        type: true,
        dateExpiration: true,
        vehicule: { select: { id: true, loueurId: true, marque: true, modele: true } },
      },
    });

    for (const { id, type, dateExpiration, vehicule } of documents) {
      const expiration = versJour(dateExpiration);
      if (!expiration || !vehicule) continue;
      const echeance = controlerEcheance(expiration, maintenant, alertes);
      const document = { id, type, vehicule };
      try {
        if (echeance.etat === 'EXPIRE') await this.expirer(document, jourLocal(maintenant));
        if (echeance.etat === 'ALERTE') await this.alerter(document, echeance.joursRestants);
      } catch (erreur) {
        // Un document en erreur ne doit pas bloquer les suivants.
        this.logger.error(`Échéance du document ${id} : ${String(erreur)}`);
      }
    }
  }

  private async expirer(document: DocumentSuivi, aujourdhui: string): Promise<void> {
    const { id, type, vehicule } = document;
    const suspendue = await this.prisma.$transaction(async (tx) => {
      await verrouillerVehicule(tx, vehicule.id);
      // Condition relue sous verrou : le document a pu être remplacé, ou traité
      // par une autre instance de l'API.
      const { count } = await tx.documentKyc.updateMany({
        where: {
          id,
          statut: StatutDocument.VALIDE,
          deletedAt: null,
          dateExpiration: { lt: depuisJour(aujourdhui) },
        },
        data: { statut: StatutDocument.EXPIRE },
      });
      if (count === 0) return false;
      await historiserStatut(tx, {
        entite: 'DOCUMENT_KYC',
        entiteId: id,
        ancienStatut: StatutDocument.VALIDE,
        nouveauStatut: StatutDocument.EXPIRE,
      });

      const annonce = await tx.vehicule.findUniqueOrThrow({ where: { id: vehicule.id } });
      // En pause ou déjà suspendue : elle ne pourra pas être republiée sans document valable.
      if (annonce.statut !== StatutAnnonce.PUBLIEE) return false;
      await changerStatutAnnonce(tx, annonce, StatutAnnonce.SUSPENDUE, {
        origine: OrigineSuspension.SYSTEME,
        motif: `Document expiré : ${LIBELLES[type]}`,
      });
      return true;
    });
    if (suspendue)
      await this.notifications.notifier(
        vehicule.loueurId,
        'DOCUMENT_VEHICULE_EXPIRE',
        variablesDocument(document),
      );
  }

  private async alerter(document: DocumentSuivi, jours: number): Promise<void> {
    const { id, type, vehicule } = document;
    const aEnvoyer = await this.prisma.$transaction(async (tx) => {
      await verrouillerVehicule(tx, vehicule.id);
      const renouvellement = await tx.documentKyc.count({
        where: {
          vehiculeId: vehicule.id,
          type,
          statut: StatutDocument.EN_ATTENTE,
          deletedAt: null,
        },
      });
      return renouvellement === 0 && (await tracerAlerte(tx, id, jours));
    });
    if (aEnvoyer) {
      await this.notifications.notifier(vehicule.loueurId, 'DOCUMENT_VEHICULE_BIENTOT_EXPIRE', {
        ...variablesDocument(document),
        jours: String(jours),
        delai: formaterJours(jours),
      });
    }
  }
}

/** L'identifiant sert au lien de la notification. */
const variablesDocument = ({ type, vehicule }: DocumentSuivi) => ({
  vehicule_id: vehicule.id,
  vehicule: nomVehicule(vehicule),
  document: LIBELLES[type] ?? 'un document',
});
