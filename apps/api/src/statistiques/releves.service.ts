import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import {
  FUSEAU_HORAIRE,
  StatutReservation,
  StatutVersement,
  type TypeMoyenEncaissement,
} from '@bougna/shared';
import { introuvable, invalide } from '../commun/erreurs';
import { formaterMois } from '../commun/format';
import { journaliser, verrouillerUtilisateur } from '../commun/tracabilite';
import { bornesMois, decalerMois, moisLocal } from '../domaine/statistiques';
import type { Prisma } from '../generated/prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { nomVehicule } from '../vehicules/annonce';
import { presenterMoyen } from '../versements/moyens.service';
import { du, DUE_AU_LOUEUR, nature } from '../versements/versements.service';
import type { Releve } from './releve';
import { dessinerReleve } from './releve-pdf';

const MOYENS: Record<TypeMoyenEncaissement, string> = {
  AIRTEL: 'Airtel Money',
  MOOV: 'Moov Money',
  BANQUE: 'Compte bancaire',
};

const partiesEn = (mois: string) => {
  const { debut, fin } = bornesMois(mois);
  return {
    ...DUE_AU_LOUEUR,
    deletedAt: null,
    dateDebut: { gte: debut, lt: fin },
  } satisfies Prisma.ReservationWhereInput;
};

const recusEn = (mois: string) => {
  const { debut, fin } = bornesMois(mois);
  return {
    statut: StatutVersement.EFFECTUE,
    deletedAt: null,
    dateEffective: { gte: debut, lt: fin },
  } satisfies Prisma.VersementWhereInput;
};

/** Relevé mensuel du loueur, pour un mois terminé où il a eu une location ou un versement. */
@Injectable()
export class RelevesService {
  private readonly logger = new Logger('Releves');

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async pdf(loueurId: string, mois: string): Promise<Buffer> {
    return dessinerReleve(await this.preparer(loueurId, mois));
  }

  async preparer(loueurId: string, mois: string): Promise<Releve> {
    const etabliLe = new Date();
    if (mois >= moisLocal(etabliLe)) {
      throw invalide('MOIS_EN_COURS', 'Le relevé est disponible une fois le mois terminé.');
    }
    const [loueur, reservations, versements] = await Promise.all([
      this.prisma.utilisateur.findUniqueOrThrow({
        where: { id: loueurId },
        select: { prenom: true, nom: true, loueurProfil: { select: { raisonSociale: true } } },
      }),
      this.prisma.reservation.findMany({
        where: { ...partiesEn(mois), loueurId },
        include: { vehicule: true },
        orderBy: [{ dateDebut: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.versement.findMany({
        where: { ...recusEn(mois), loueurId },
        include: {
          moyenEncaissement: true,
          reservations: { include: { reservation: { select: { reference: true } } } },
        },
        orderBy: [{ dateEffective: 'asc' }, { id: 'asc' }],
      }),
    ]);
    if (reservations.length + versements.length === 0) {
      throw introuvable("Aucune location et aucun versement ce mois-ci : il n'y a pas de relevé.");
    }
    return {
      mois,
      loueur: loueur.loueurProfil?.raisonSociale ?? `${loueur.prenom} ${loueur.nom}`,
      etabliLe,
      locations: reservations.map((r) => {
        const net = du(r);
        const montant = r.montantTotal - (r.montantRembourse ?? 0);
        const annulee =
          r.statut === StatutReservation.ANNULEE_CLIENT ||
          r.statut === StatutReservation.ANNULEE_ADMIN;
        return {
          reference: r.reference,
          vehicule: nomVehicule(r.vehicule),
          debut: r.dateDebut,
          fin: r.dateFin,
          annulation: annulee ? nature(r.statut) : null,
          montant,
          commission: montant - net,
          net,
        };
      }),
      versements: versements.map((v) => {
        const { type, numeroMasque } = presenterMoyen(v.moyenEncaissement);
        return {
          date: v.dateEffective ?? v.createdAt,
          moyen: `${MOYENS[type]} ${numeroMasque}`,
          references: v.reservations.map(({ reservation }) => reservation.reference),
          montant: v.montant,
        };
      }),
    };
  }

  /**
   * Le 1er du mois à 8 h. Relancé les jours suivants, sans doublon, au cas où le
   * serveur était arrêté.
   */
  @Cron('0 8 1-5 * *', { timeZone: FUSEAU_HORAIRE, disabled: process.env.NODE_ENV === 'test' })
  async annoncer(): Promise<void> {
    const mois = decalerMois(moisLocal(new Date()), -1);
    for (const loueurId of await this.loueursActifs(mois)) {
      try {
        await this.prevenir(loueurId, mois);
      } catch (erreur) {
        // Un compte en erreur ne doit pas bloquer les suivants.
        this.logger.error(`Relevé de ${loueurId} : ${String(erreur)}`);
      }
    }
  }

  /** Loueurs qui ont un relevé pour ce mois. */
  async loueursActifs(mois: string): Promise<string[]> {
    const colonnes = { distinct: ['loueurId' as const], select: { loueurId: true } };
    const [reservations, versements] = await Promise.all([
      this.prisma.reservation.findMany({ where: partiesEn(mois), ...colonnes }),
      this.prisma.versement.findMany({ where: recusEn(mois), ...colonnes }),
    ]);
    return [...new Set([...reservations, ...versements].map(({ loueurId }) => loueurId))];
  }

  async prevenir(loueurId: string, mois: string): Promise<void> {
    const trace = { entite: 'utilisateur', entiteId: loueurId, action: 'RELEVE_ANNONCE' };
    const aEnvoyer = await this.prisma.$transaction(async (tx) => {
      await verrouillerUtilisateur(tx, loueurId);
      const dejaFait = await tx.journalAudit.count({
        where: { ...trace, apres: { path: ['mois'], equals: mois } },
      });
      if (dejaFait > 0) return false;
      await journaliser(tx, { ...trace, acteurId: null, apres: { mois } });
      return true;
    });
    if (!aEnvoyer) return;
    await this.notifications.notifier(loueurId, 'RELEVE_PRET', {
      mois: formaterMois(mois),
      mois_releve: mois,
    });
  }
}
