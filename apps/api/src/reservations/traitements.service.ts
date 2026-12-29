import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { StatutRemplacement, StatutReservation } from '@bougna/shared';
import { formaterInstant } from '../commun/format';
import { rappelDu } from '../domaine/rappel';
import { ajouterMinutes } from '../domaine/temps';
import { NotificationsService } from '../notifications/notifications.service';
import { PaiementsService } from '../paiements/paiements.service';
import { RemboursementsService } from '../paiements/remboursements.service';
import { ParametresService } from '../parametres/parametres.service';
import { PrismaService } from '../prisma/prisma.service';
import { VersementsService } from '../versements/versements.service';
import { AbsencesService } from './absences.service';
import { RemplacementsService } from './remplacements.service';
import { variablesReservation } from './reservation';
import { ReservationsService } from './reservations.service';

/** Les tests lancent eux-mêmes les traitements. */
const disabled = process.env.NODE_ENV === 'test';
const PAR_LOT = 200;

/**
 * Traitements automatiques (US-SYS-01, US-SYS-02, 15.1 et relances). Chacun relit
 * l'état sous verrou : plusieurs instances de l'API peuvent les lancer ensemble.
 */
@Injectable()
export class TraitementsService {
  private readonly logger = new Logger('Traitements');
  private enCours = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly parametres: ParametresService,
    private readonly reservations: ReservationsService,
    private readonly paiements: PaiementsService,
    private readonly remboursements: RemboursementsService,
    private readonly versements: VersementsService,
    private readonly notifications: NotificationsService,
    private readonly absences: AbsencesService,
    private readonly remplacements: RemplacementsService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE, { disabled })
  async executer(): Promise<void> {
    if (this.enCours) return;
    this.enCours = true;
    try {
      // Vérifier avant d'expirer : un paiement réussi mais non signalé est retenu.
      await this.tenter('paiements', () => this.paiements.verifierEnAttente());
      await this.tenter('expirations', () => this.expirerNonPayees());
      await this.tenter('demandes', () => this.expirerDemandes());
      await this.tenter('remplacements', () => this.expirerRemplacements());
      await this.tenter('rappels', () => this.rappelerLoueurs());
      await this.tenter('rappels de départ', () => this.rappelerDeparts());
      await this.tenter('rappels de retour', () => this.rappelerRetours());
      await this.tenter('absences', () => this.absences.signalerEcheances());
      await this.tenter('remboursements', () => this.remboursements.reprendre());
      await this.tenter('versements', () => this.versements.reprendre());
    } finally {
      this.enCours = false;
    }
  }

  /** Les clés d'idempotence ne servent que 24 h. */
  @Cron('30 3 * * *', { disabled })
  async nettoyer(): Promise<void> {
    await this.prisma.cleIdempotence.deleteMany({ where: { expireLe: { lte: new Date() } } });
  }

  private async expirerNonPayees(): Promise<void> {
    const echues = await this.prisma.reservation.findMany({
      where: { statut: StatutReservation.EN_ATTENTE_PAIEMENT, expireLe: { lte: new Date() } },
      select: { id: true },
      orderBy: { expireLe: 'asc' },
      take: PAR_LOT,
    });
    for (const { id } of echues) {
      await this.tenter(`réservation ${id}`, () => this.reservations.expirerNonPayee(id));
    }
  }

  private async expirerDemandes(): Promise<void> {
    const echues = await this.prisma.reservation.findMany({
      where: {
        statut: StatutReservation.EN_ATTENTE_LOUEUR,
        reponseLoueurAvant: { lte: new Date() },
      },
      select: { id: true },
      orderBy: { reponseLoueurAvant: 'asc' },
      take: PAR_LOT,
    });
    for (const { id } of echues) {
      await this.tenter(`demande ${id}`, () => this.reservations.expirerDemande(id));
    }
  }

  /** Le client n'a pas choisi d'autre véhicule : il est remboursé. */
  private async expirerRemplacements(): Promise<void> {
    const echus = await this.prisma.remplacement.findMany({
      where: { statut: StatutRemplacement.OUVERT, expireLe: { lte: new Date() } },
      select: { reservationId: true },
      orderBy: { expireLe: 'asc' },
      take: PAR_LOT,
    });
    for (const { reservationId } of echus) {
      await this.tenter(`remplacement ${reservationId}`, () =>
        this.remplacements.expirer(reservationId),
      );
    }
  }

  /** Un seul rappel par demande, 2 h avant l'échéance (US-SYS-02). */
  private async rappelerLoueurs(): Promise<void> {
    const maintenant = new Date();
    const avance = (await this.parametres.lire())['reservation.rappel_loueur_minutes'];
    const aRappeler = {
      statut: StatutReservation.EN_ATTENTE_LOUEUR,
      rappelLoueurLe: null,
      reponseLoueurAvant: { gt: maintenant, lte: ajouterMinutes(maintenant, avance) },
    };
    const demandes = await this.prisma.reservation.findMany({
      where: aRappeler,
      include: { vehicule: true },
      take: PAR_LOT,
    });
    for (const demande of demandes) {
      const { count } = await this.prisma.reservation.updateMany({
        where: { id: demande.id, ...aRappeler },
        data: { rappelLoueurLe: maintenant },
      });
      if (count === 0 || !demande.reponseLoueurAvant) continue;
      await this.notifications.notifier(demande.loueurId, 'RAPPEL_DEMANDE', {
        ...variablesReservation(demande),
        echeance: formaterInstant(demande.reponseLoueurAvant),
      });
    }
  }

  /** Client et loueur, avant la remise du véhicule (section 16). */
  private async rappelerDeparts(): Promise<void> {
    const maintenant = new Date();
    const avances = (await this.parametres.lire())['rappel.depart_minutes'];
    const statut = StatutReservation.CONFIRMEE;
    const reservations = await this.prisma.reservation.findMany({
      where: {
        statut,
        deletedAt: null,
        dateDebut: { gt: maintenant, lte: ajouterMinutes(maintenant, Math.max(0, ...avances)) },
      },
      include: {
        vehicule: true,
        historique: { where: { nouveauStatut: statut }, orderBy: { date: 'desc' }, take: 1 },
      },
      orderBy: { dateDebut: 'asc' },
    });
    for (const reservation of reservations) {
      const { id, dateDebut: echeance, rappelDepartLe, historique } = reservation;
      const situation = {
        echeance,
        dernierRappelLe: rappelDepartLe,
        connuLe: historique[0]?.date ?? null,
      };
      if (!rappelDu(situation, avances, maintenant)) continue;
      const { count } = await this.prisma.reservation.updateMany({
        where: { id, statut, rappelDepartLe },
        data: { rappelDepartLe: maintenant },
      });
      if (count === 0) continue;
      const variables = variablesReservation(reservation);
      await this.notifications.notifier(reservation.clientId, 'RAPPEL_DEPART', variables);
      await this.notifications.notifier(reservation.loueurId, 'RAPPEL_DEPART_LOUEUR', variables);
    }
  }

  /** Client et loueur, avant la restitution (section 16). */
  private async rappelerRetours(): Promise<void> {
    const maintenant = new Date();
    const avances = (await this.parametres.lire())['rappel.retour_minutes'];
    const statut = StatutReservation.EN_COURS;
    const reservations = await this.prisma.reservation.findMany({
      where: {
        statut,
        deletedAt: null,
        dateFin: { gt: maintenant, lte: ajouterMinutes(maintenant, Math.max(0, ...avances)) },
      },
      include: { vehicule: true },
      orderBy: { dateFin: 'asc' },
    });
    for (const reservation of reservations) {
      const { id, dateFin: echeance, rappelRetourLe } = reservation;
      const situation = { echeance, dernierRappelLe: rappelRetourLe, connuLe: null };
      if (!rappelDu(situation, avances, maintenant)) continue;
      const { count } = await this.prisma.reservation.updateMany({
        where: { id, statut, rappelRetourLe },
        data: { rappelRetourLe: maintenant },
      });
      if (count === 0) continue;
      const variables = variablesReservation(reservation);
      await this.notifications.notifier(reservation.clientId, 'RAPPEL_RETOUR', variables);
      await this.notifications.notifier(reservation.loueurId, 'RAPPEL_RETOUR_LOUEUR', variables);
    }
  }

  /** Une erreur ne bloque ni les autres lignes, ni les autres traitements. */
  private async tenter(nom: string, action: () => Promise<void>): Promise<void> {
    try {
      await action();
    } catch (erreur) {
      this.logger.error(`${nom} : ${String(erreur)}`);
    }
  }
}
