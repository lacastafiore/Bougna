import { Injectable } from '@nestjs/common';
import {
  type AnnulationAdmin,
  type CriteresReservations,
  type FiltreReservationsAdmin,
  FUSEAU_HORAIRE,
  type ReponseDetailReservationAdmin,
  type ReponsePaginee,
  type ReponseReservationAdmin,
  StatutReservation,
} from '@bougna/shared';
import { interdit, introuvable, invalide } from '../commun/erreurs';
import { versCsv } from '../commun/format';
import type { Agent } from '../commun/requete';
import { journaliser } from '../commun/tracabilite';
import { annulationAdmin } from '../domaine/annulation';
import type { Prisma } from '../generated/prisma/client';
import { presenterRemboursement } from '../paiements/remboursements.service';
import { PrismaService } from '../prisma/prisma.service';
import { nomVehicule } from '../vehicules/annonce';
import { PresentationReservationService } from './presentation-reservation.service';
import { inclusReservation, type Reservation } from './reservation';
import { ReservationsService } from './reservations.service';

const EXPORT_MAX = 10_000;

const inclusDetail = {
  ...inclusReservation,
  historique: {
    include: { auteur: { select: { prenom: true, nom: true } } },
    orderBy: [{ date: 'asc' }, { id: 'asc' }],
  },
  paiements: {
    where: { deletedAt: null },
    include: { remboursements: { orderBy: { createdAt: 'asc' } } },
    orderBy: { date: 'desc' },
  },
  versement: { include: { versement: true } },
} satisfies Prisma.ReservationInclude;

/** Date lisible par un tableur, à l'heure de Libreville. */
const dateTableur = new Intl.DateTimeFormat('sv-SE', {
  timeZone: FUSEAU_HORAIRE,
  dateStyle: 'short',
  timeStyle: 'short',
});

/** US-ADM-03 : suivi, export et annulation exceptionnelle. */
@Injectable()
export class AdminReservationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reservations: ReservationsService,
    private readonly presentation: PresentationReservationService,
  ) {}

  async lister(filtre: FiltreReservationsAdmin): Promise<ReponsePaginee<ReponseReservationAdmin>> {
    const { page, limit, ...criteres } = filtre;
    const where = this.filtrer(criteres);
    const [reservations, total] = await this.prisma.$transaction([
      this.prisma.reservation.findMany({
        where,
        include: inclusReservation,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.reservation.count({ where }),
    ]);
    return { data: reservations.map((r) => this.presenter(r)), meta: { page, limit, total } };
  }

  async consulter(id: string): Promise<ReponseDetailReservationAdmin> {
    const reservation = await this.prisma.reservation.findFirst({
      where: { id, deletedAt: null },
      include: inclusDetail,
    });
    if (!reservation) throw introuvable('Réservation introuvable.');
    const versement = reservation.versement?.versement;
    return {
      ...this.presenter(reservation),
      lieuPrise: reservation.lieuPrise,
      lieuRetour: reservation.lieuRetour,
      caution: reservation.caution,
      motifAnnulation: reservation.motifAnnulation,
      historique: reservation.historique.map((h) => ({
        ancienStatut: h.ancienStatut,
        nouveauStatut: h.nouveauStatut,
        auteur: h.auteur && `${h.auteur.prenom} ${h.auteur.nom}`,
        commentaire: h.commentaire,
        date: h.date.toISOString(),
      })),
      paiements: reservation.paiements.map((p) => ({
        id: p.id,
        moyen: p.moyen,
        telephonePayeur: p.telephonePayeur,
        referenceExterne: p.referenceExterne,
        montant: p.montant,
        statut: p.statut,
        date: p.date.toISOString(),
        remboursements: p.remboursements.map(presenterRemboursement),
      })),
      versement: versement ? { id: versement.id, statut: versement.statut } : null,
    };
  }

  /** L'export contient des données personnelles : il est journalisé. */
  async exporter(criteres: CriteresReservations, agent: Agent): Promise<string> {
    const where = this.filtrer(criteres);
    const total = await this.prisma.reservation.count({ where });
    if (total > EXPORT_MAX) {
      throw invalide('EXPORT_TROP_VOLUMINEUX', 'Réduisez la période à exporter.', {
        total,
        maximum: EXPORT_MAX,
      });
    }
    const reservations = await this.prisma.reservation.findMany({
      where,
      include: inclusReservation,
      orderBy: [{ dateDebut: 'asc' }, { id: 'asc' }],
      take: EXPORT_MAX,
    });
    await journaliser(this.prisma, {
      acteurId: agent.id,
      action: 'RESERVATIONS_EXPORTEES',
      entite: 'reservation',
      entiteId: 'export',
      apres: { lignes: reservations.length },
      ip: agent.ip,
    });
    const entetes = [
      'Référence',
      'Statut',
      'Créée le',
      'Début',
      'Fin',
      'Jours',
      'Véhicule',
      'Client',
      'Loueur',
      'Montant total (XAF)',
      'Taux commission (%)',
      'Commission (XAF)',
      'Net loueur (XAF)',
      'Remboursé (XAF)',
      'Part loueur après annulation (XAF)',
    ];
    const lignes = reservations.map((r) => [
      r.reference,
      r.statut,
      dateTableur.format(r.createdAt),
      dateTableur.format(r.dateDebut),
      dateTableur.format(r.dateFin),
      r.nbJours,
      nomVehicule(r.vehicule),
      `${r.client.prenom} ${r.client.nom}`,
      this.presentation.nomLoueur(r),
      r.montantTotal,
      r.tauxCommission.toString().replace('.', ','),
      r.montantCommission,
      r.montantLoueur,
      r.montantRembourse,
      r.partLoueurAnnulation,
    ]);
    return versCsv([entetes, ...lignes]);
  }

  /** Sert aussi à constater l'absence du client, avec 0 % remboursé (arbitrage ÉTAPE 4). */
  async annuler(id: string, { motif, remboursementPct }: AnnulationAdmin, agent: Agent) {
    await this.reservations.agir(id, {}, async (tx, reservation) => {
      const { statut, montantTotal, tauxCommission, clientId, loueurId } = reservation;
      if (agent.id === clientId || agent.id === loueurId) {
        throw interdit('PROPRE_DOSSIER', 'Un agent ne peut pas traiter sa propre réservation.');
      }
      if (statut === StatutReservation.EN_ATTENTE_LOUEUR && remboursementPct < 100) {
        throw invalide(
          'REMBOURSEMENT_INTEGRAL_REQUIS',
          "Le loueur n'a pas encore accepté : le client doit être remboursé à 100 %.",
        );
      }
      const decompte = annulationAdmin({
        montantTotal,
        tauxCommission: tauxCommission.toNumber(),
        remboursementPct,
      });
      const suites = await this.reservations.clore(
        tx,
        reservation,
        StatutReservation.ANNULEE_ADMIN,
        decompte,
        { auteurId: agent.id, motif },
      );
      await journaliser(tx, {
        acteurId: agent.id,
        action: 'RESERVATION_ANNULEE',
        entite: 'reservation',
        entiteId: id,
        avant: { statut },
        apres: {
          motif,
          remboursementPct,
          montantRembourse: decompte.montantRembourse,
          montantLoueur: decompte.montantLoueur,
        },
        ip: agent.ip,
      });
      const variables = {
        ...this.reservations.variablesRemboursement(reservation, decompte),
        motif,
      };
      return {
        ...suites,
        messages: [
          [clientId, 'ANNULATION_PAR_BOUGNA', variables],
          [loueurId, 'ANNULATION_PAR_BOUGNA_LOUEUR', variables],
        ],
      };
    });
  }

  private filtrer(criteres: CriteresReservations): Prisma.ReservationWhereInput {
    const { statut, du, au, loueurId, clientId, reference } = criteres;
    return {
      deletedAt: null,
      statut,
      loueurId,
      clientId,
      ...(reference ? { reference: { contains: reference, mode: 'insensitive' } } : {}),
      dateDebut: { gte: du, lte: au },
    };
  }

  private presenter(reservation: Reservation): ReponseReservationAdmin {
    const { client, loueur } = reservation;
    return {
      ...this.presentation.base(reservation),
      client: {
        id: client.id,
        nom: `${client.prenom} ${client.nom}`,
        telephone: client.telephone,
      },
      loueur: {
        id: loueur.id,
        nom: this.presentation.nomLoueur(reservation),
        telephone: loueur.telephone,
      },
      tauxCommission: reservation.tauxCommission.toNumber(),
      montantCommission: reservation.montantCommission,
      montantLoueur: reservation.montantLoueur,
      montantRembourse: reservation.montantRembourse,
      partLoueurAnnulation: reservation.partLoueurAnnulation,
    };
  }
}
