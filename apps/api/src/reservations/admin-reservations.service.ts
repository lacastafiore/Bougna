import { Injectable } from '@nestjs/common';
import {
  type AnnulationAdmin,
  type CriteresReservations,
  type FiltreReservationsAdmin,
  type ReponseDetailReservationAdmin,
  type ReponsePaginee,
  type ReponseReservationAdmin,
  type ReponseTotaux,
  StatutAbsence,
  StatutReservation,
  StatutVersement,
} from '@bougna/shared';
import { conflit, interdit, introuvable, invalide } from '../commun/erreurs';
import { dateTableur, EXPORT_MAX, versCsv } from '../commun/format';
import type { Agent } from '../commun/requete';
import { journaliser } from '../commun/tracabilite';
import { absenceDecidable } from '../domaine/absence';
import { annulationAdmin, commissionReelle } from '../domaine/annulation';
import type { Prisma } from '../generated/prisma/client';
import { presenterRemboursement } from '../paiements/remboursements.service';
import { PrismaService } from '../prisma/prisma.service';
import { DUE_AU_LOUEUR } from '../versements/versements.service';
import { nomVehicule } from '../vehicules/annonce';
import { AutresVehiculesService } from './autres-vehicules.service';
import { PresentationReservationService } from './presentation-reservation.service';
import { inclusReservation, type Reservation } from './reservation';
import { ReservationsService } from './reservations.service';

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

/** Payées et acceptées : l'argent est acquis, sauf annulation. */
const ACQUISES = [
  StatutReservation.CONFIRMEE,
  StatutReservation.EN_COURS,
  StatutReservation.TERMINEE,
];

/** Libellés de l'export, les mêmes que dans le back-office. */
const LIBELLES_STATUT: Record<StatutReservation, string> = {
  EN_ATTENTE_PAIEMENT: 'À payer',
  EN_ATTENTE_LOUEUR: 'En attente du loueur',
  CONFIRMEE: 'Confirmée',
  EN_COURS: 'En cours',
  TERMINEE: 'Terminée',
  ANNULEE_CLIENT: 'Annulée par le client',
  ANNULEE_LOUEUR: 'Annulée par le loueur',
  ANNULEE_ADMIN: 'Annulée par Bougna',
  REFUSEE: 'Refusée',
  EXPIREE: 'Expirée',
  EN_LITIGE: 'En litige',
};

/** Le reste après remboursement se partage entre Bougna et le loueur. */
const ANNULEES = [StatutReservation.ANNULEE_CLIENT, StatutReservation.ANNULEE_ADMIN];

/** Chaque mot doit se trouver dans la référence, ou dans le nom ou le téléphone d'une partie. */
function motsCherches(recherche = ''): Prisma.ReservationWhereInput[] {
  // « 077 00 00 01 » est un seul numéro, enregistré sous la forme +24177000001.
  const numero = /^[+\d\s.-]+$/.test(recherche) && recherche.replace(/\D/g, '');
  const mots = numero && numero.length >= 6 ? [numero] : recherche.split(/\s+/).filter(Boolean);
  return mots.map((mot) => {
    const contient = { contains: mot, mode: 'insensitive' as const };
    const chiffres = mot.replace(/^(00241|0)/, '');
    const personne = {
      OR: [
        { prenom: contient },
        { nom: contient },
        ...(/^\d{6,}$/.test(chiffres) ? [{ telephone: { contains: chiffres } }] : []),
      ],
    };
    return {
      OR: [
        { reference: contient },
        { client: personne },
        { loueur: personne },
        { loueur: { loueurProfil: { raisonSociale: contient } } },
      ],
    };
  });
}

/** La même règle que `absenceDecidable`, pour la base. */
const filtrerAbsence = (
  absence: NonNullable<CriteresReservations['absence']>,
  maintenant: Date,
): Prisma.AbsenceWhereInput => ({
  statut: StatutAbsence.DECLAREE,
  ...(absence === 'A_DECIDER'
    ? { OR: [{ repondueLe: { not: null } }, { repondreAvant: { lte: maintenant } }] }
    : { repondueLe: null, repondreAvant: { gt: maintenant } }),
});

/** US-ADM-03 : suivi, export et annulation exceptionnelle. */
@Injectable()
export class AdminReservationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reservations: ReservationsService,
    private readonly autres: AutresVehiculesService,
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

  async totaliser(criteres: CriteresReservations): Promise<ReponseTotaux> {
    const where = this.filtrer(criteres);
    const sommer = (autre: Prisma.ReservationWhereInput) =>
      this.prisma.reservation.aggregate({
        where: { AND: [where, autre] },
        _sum: {
          montantTotal: true,
          montantLoueur: true,
          montantRembourse: true,
          partLoueurAnnulation: true,
        },
      });
    const nonVersees: Prisma.ReservationWhereInput = {
      ...DUE_AU_LOUEUR,
      NOT: { versement: { versement: { statut: StatutVersement.EFFECTUE } } },
    };
    const [acquises, annulees, duesAcquises, duesAnnulees] = await this.prisma.$transaction([
      sommer({ statut: { in: ACQUISES } }),
      // Sans décompte, l'argent attend le choix du client ou a suivi sa nouvelle réservation.
      sommer({ statut: { in: ANNULEES }, montantRembourse: { not: null } }),
      sommer({ AND: [nonVersees, { statut: { in: ACQUISES } }] }),
      sommer({ AND: [nonVersees, { statut: { in: ANNULEES } }] }),
    ]);
    const volume =
      (acquises._sum.montantTotal ?? 0) +
      (annulees._sum.montantTotal ?? 0) -
      (annulees._sum.montantRembourse ?? 0);
    const partLoueurs =
      (acquises._sum.montantLoueur ?? 0) + (annulees._sum.partLoueurAnnulation ?? 0);
    return {
      volume,
      commission: volume - partLoueurs,
      partLoueurs,
      resteAVerser:
        (duesAcquises._sum.montantLoueur ?? 0) + (duesAnnulees._sum.partLoueurAnnulation ?? 0),
    };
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
      ...this.presentation.remplacement(reservation),
      decompteAbsence: this.decompterAbsence(reservation),
      etatsDesLieux: await this.presentation.etatsDesLieux(reservation),
      litiges: reservation.litiges.map((litige) => ({
        id: litige.id,
        motif: litige.motif,
        statut: litige.statut,
        ouvertLe: litige.createdAt.toISOString(),
      })),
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
      'Départ',
      'Retour',
      'Jours facturés',
      'Véhicule',
      'Client',
      'Loueur',
      'Montant total (XAF)',
      'Taux de commission (%)',
      'Commission prévue (XAF)',
      'Net prévu pour le loueur (XAF)',
      'Remboursé au client (XAF)',
      'Part du loueur après annulation (XAF)',
      'Commission réelle (XAF)',
    ];
    const lignes = reservations.map((r) => [
      r.reference,
      LIBELLES_STATUT[r.statut],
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
      commissionReelle(r),
    ]);
    return versCsv([entetes, ...lignes]);
  }

  /**
   * L'absence signalée par le loueur se décide dans AbsencesService, où la somme
   * retenue est calculée : ici, l'administrateur choisit le pourcentage.
   */
  async annuler(id: string, { motif, remboursementPct }: AnnulationAdmin, agent: Agent) {
    // Une part retenue suppose que la fin vient du client : rien ne lui est proposé.
    const ouverture =
      remboursementPct === 100
        ? await this.autres.preparer(id, {}, StatutReservation.ANNULEE_ADMIN)
        : null;
    await this.reservations.agir(id, {}, async (tx, reservation) => {
      const { statut, montantTotal, tauxCommission, clientId, loueurId } = reservation;
      if (agent.id === clientId || agent.id === loueurId) {
        throw interdit('PROPRE_DOSSIER', 'Un agent ne peut pas traiter sa propre réservation.');
      }
      if (reservation.absences[0]?.statut === StatutAbsence.DECLAREE) {
        throw conflit(
          'ABSENCE_A_DECIDER',
          "Le client est signalé absent : décidez d'abord de cette absence.",
        );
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
        { auteurId: agent.id, motif, ouverture },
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
          autreVehiculePropose: ouverture !== null,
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
          this.reservations.messageRemplacement(reservation, ouverture, motif) ?? [
            clientId,
            'ANNULATION_PAR_BOUGNA',
            variables,
          ],
          [loueurId, 'ANNULATION_PAR_BOUGNA_LOUEUR', variables],
        ],
      };
    });
  }

  private decompterAbsence(reservation: Reservation) {
    const [absence] = reservation.absences;
    if (absence?.statut !== StatutAbsence.DECLAREE) return null;
    const { montantRembourse, montantLoueur, montantCommission } =
      this.reservations.decompterClient(reservation);
    const montantRetenu = montantLoueur + montantCommission;
    const { montantTotal, nbJours } = reservation;
    return {
      decidable: absenceDecidable(absence, new Date()),
      joursRetenus: Math.round((montantRetenu * nbJours * 10) / montantTotal) / 10,
      montantRetenu,
      montantRembourse,
      montantLoueur,
      montantCommission,
    };
  }

  private filtrer(criteres: CriteresReservations): Prisma.ReservationWhereInput {
    const { statut, du, au, loueurId, clientId, reference, recherche, absence } = criteres;
    return {
      AND: motsCherches(recherche),
      deletedAt: null,
      statut,
      loueurId,
      clientId,
      ...(reference ? { reference: { contains: reference, mode: 'insensitive' } } : {}),
      dateDebut: { gte: du, lte: au },
      ...(absence ? { absences: { some: filtrerAbsence(absence, new Date()) } } : {}),
    };
  }

  private presenter(reservation: Reservation): ReponseReservationAdmin {
    const { client, loueur } = reservation;
    return {
      ...this.presentation.base(reservation),
      absence: this.presentation.absence(reservation),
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
      commissionReelle: commissionReelle(reservation),
    };
  }
}
