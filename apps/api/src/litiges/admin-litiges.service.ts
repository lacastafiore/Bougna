import { Injectable } from '@nestjs/common';
import {
  type ClotureLitige,
  type FiltreLitiges,
  type ReponseDetailLitige,
  type ReponseLitigeAdmin,
  type ReponsePaginee,
  type SanctionSaisie,
  StatutLitige,
  TypeSanction,
} from '@bougna/shared';
import { conflit, interdit, introuvable } from '../commun/erreurs';
import { formaterInstant } from '../commun/format';
import type { Agent } from '../commun/requete';
import { historiserStatut, journaliser, verrouillerUtilisateur } from '../commun/tracabilite';
import { ajouterMinutes } from '../domaine/temps';
import { TRANSITIONS_LITIGE, verifierTransition } from '../domaine/transitions';
import type { Prisma } from '../generated/prisma/client';
import type { Evenement, Message } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { PresentationReservationService } from '../reservations/presentation-reservation.service';
import {
  inclusReservation,
  type Reservation,
  variablesReservation,
} from '../reservations/reservation';
import { ReservationsService } from '../reservations/reservations.service';
import { nomVehicule } from '../vehicules/annonce';
import { exigerOuvert, trouverLitige } from './litiges.service';
import { estActive } from './sanctions';

const JOUR_MINUTES = 24 * 60;

/** Réservé à l'administrateur : médiation, clôture et sanctions. Aucun effet sur l'argent. */
@Injectable()
export class AdminLitigesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reservations: ReservationsService,
    private readonly presentation: PresentationReservationService,
  ) {}

  /** Les plus anciens d'abord tant qu'ils sont ouverts, les plus récents ensuite. */
  async lister({
    statut,
    page,
    limit,
  }: FiltreLitiges): Promise<ReponsePaginee<ReponseLitigeAdmin>> {
    const where = { statut, deletedAt: null };
    const [litiges, total] = await this.prisma.$transaction([
      this.prisma.litige.findMany({
        where,
        include: { reservation: { include: inclusReservation } },
        orderBy: statut === StatutLitige.OUVERT ? { createdAt: 'asc' } : { closLe: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.litige.count({ where }),
    ]);
    return {
      data: litiges.map(({ id, motif, auteurId, createdAt, reservation }) => ({
        id,
        reference: reservation.reference,
        vehicule: nomVehicule(reservation.vehicule),
        motif,
        statut,
        auteur: auteurId === reservation.loueurId ? 'loueur' : 'client',
        client: `${reservation.client.prenom} ${reservation.client.nom}`,
        loueur: this.presentation.nomLoueur(reservation),
        ouvertLe: createdAt.toISOString(),
      })),
      meta: { page, limit, total },
    };
  }

  async consulter(id: string): Promise<ReponseDetailLitige> {
    const litige = await this.prisma.litige.findFirst({
      where: { id, deletedAt: null },
      include: { reservation: { include: inclusReservation } },
    });
    if (!litige) throw introuvable('Litige introuvable.');
    const { reservation } = litige;
    const { client, loueur } = reservation;
    return {
      ...(await this.presentation.litige(reservation, trouverLitige(reservation, id))),
      reservation: {
        id: reservation.id,
        reference: reservation.reference,
        statut: reservation.statut,
        vehicule: nomVehicule(reservation.vehicule),
        debut: reservation.dateDebut.toISOString(),
        fin: reservation.dateFin.toISOString(),
        caution: reservation.caution,
      },
      client: await this.partie(client.id, `${client.prenom} ${client.nom}`, client.telephone),
      loueur: await this.partie(
        loueur.id,
        this.presentation.nomLoueur(reservation),
        loueur.telephone,
      ),
      etatsDesLieux: await this.presentation.etatsDesLieux(reservation),
    };
  }

  async ecrire(id: string, texte: string, agent: Agent): Promise<void> {
    await this.traiter(id, agent, async (tx, reservation, litige) => {
      exigerOuvert(litige);
      await tx.litigeMessage.create({ data: { litigeId: id, auteurId: agent.id, texte } });
      return this.prevenirLesDeux(reservation, 'LITIGE_MESSAGE_BOUGNA');
    });
  }

  async clore(id: string, { issue, conclusion }: ClotureLitige, agent: Agent): Promise<void> {
    await this.traiter(id, agent, async (tx, reservation, { statut }) => {
      verifierTransition(TRANSITIONS_LITIGE, statut, StatutLitige.CLOS);
      await tx.litige.update({
        where: { id },
        data: { statut: StatutLitige.CLOS, issue, conclusion, closLe: new Date() },
      });
      await historiserStatut(tx, {
        entite: 'LITIGE',
        entiteId: id,
        ancienStatut: statut,
        nouveauStatut: StatutLitige.CLOS,
        auteurId: agent.id,
        commentaire: conclusion,
      });
      await journaliser(tx, {
        acteurId: agent.id,
        action: 'LITIGE_CLOS',
        entite: 'litige',
        entiteId: id,
        avant: { statut },
        apres: { statut: StatutLitige.CLOS, issue, conclusion },
        ip: agent.ip,
      });
      return this.prevenirLesDeux(reservation, 'LITIGE_CLOS', { conclusion });
    });
  }

  /** Possible aussi une fois le litige clos, si l'une des parties ne tient pas parole. */
  async sanctionner(
    id: string,
    { partie, type, jours, motif }: SanctionSaisie,
    agent: Agent,
  ): Promise<void> {
    await this.traiter(id, agent, async (tx, reservation) => {
      const utilisateurId = partie === 'client' ? reservation.clientId : reservation.loueurId;
      // Une réservation en cours de création attend la sanction, ou passe avant elle.
      await verrouillerUtilisateur(tx, utilisateurId);
      const finLe = jours === undefined ? null : ajouterMinutes(new Date(), jours * JOUR_MINUTES);
      const sanction = await tx.sanction.create({
        data: { litigeId: id, utilisateurId, type, motif, finLe, agentId: agent.id },
      });
      await journaliser(tx, {
        acteurId: agent.id,
        action: 'SANCTION_PRONONCEE',
        entite: 'utilisateur',
        entiteId: utilisateurId,
        apres: { sanctionId: sanction.id, litigeId: id, type, motif, jours: jours ?? null },
        ip: agent.ip,
      });
      const evenement: Evenement = {
        [TypeSanction.AVERTISSEMENT]: 'SANCTION_AVERTISSEMENT' as const,
        [TypeSanction.SUSPENSION]: 'SANCTION_SUSPENSION' as const,
        [TypeSanction.EXCLUSION]: 'SANCTION_EXCLUSION' as const,
      }[type];
      const variables = {
        ...variablesReservation(reservation),
        motif,
        date: finLe ? formaterInstant(finLe) : '',
      };
      return [[utilisateurId, evenement, variables]];
    });
  }

  async lever(id: string, sanctionId: string, motif: string, agent: Agent): Promise<void> {
    await this.traiter(id, agent, async (tx) => {
      const sanction = await tx.sanction.findFirst({ where: { id: sanctionId, litigeId: id } });
      if (!sanction) throw introuvable('Sanction introuvable.');
      const { utilisateurId, leveeLe, type } = sanction;
      if (leveeLe) throw conflit('SANCTION_DEJA_LEVEE', 'Cette sanction est déjà levée.');
      await tx.sanction.update({
        where: { id: sanctionId },
        data: { leveeLe: new Date(), leveeParId: agent.id, motifLevee: motif },
      });
      await journaliser(tx, {
        acteurId: agent.id,
        action: 'SANCTION_LEVEE',
        entite: 'utilisateur',
        entiteId: utilisateurId,
        apres: { sanctionId, type, motif },
        ip: agent.ip,
      });
      return [[utilisateurId, 'SANCTION_LEVEE', {}]];
    });
  }

  /** Verrouille la location du litige. Un agent ne juge pas sa propre affaire. */
  private async traiter(
    id: string,
    agent: Agent,
    action: (
      tx: Prisma.TransactionClient,
      reservation: Reservation,
      litige: Reservation['litiges'][number],
    ) => Promise<Message[]>,
  ): Promise<void> {
    const trouve = await this.prisma.litige.findFirst({
      where: { id, deletedAt: null },
      select: { reservationId: true },
    });
    if (!trouve) throw introuvable('Litige introuvable.');
    await this.reservations.agir(trouve.reservationId, {}, async (tx, reservation) => {
      if (agent.id === reservation.clientId || agent.id === reservation.loueurId) {
        throw interdit('PROPRE_DOSSIER', 'Un agent ne peut pas traiter son propre litige.');
      }
      return { messages: await action(tx, reservation, trouverLitige(reservation, id)) };
    });
  }

  private prevenirLesDeux(
    reservation: Reservation,
    evenement: Evenement,
    ajouts: Record<string, string> = {},
  ): Message[] {
    const variables = { ...variablesReservation(reservation), ...ajouts };
    return [
      [reservation.clientId, evenement, variables],
      [reservation.loueurId, evenement, variables],
    ];
  }

  /** Tous les litiges et sanctions de la personne, quel que soit son rôle dans la location. */
  private async partie(id: string, nom: string, telephone: string) {
    const [nbLitiges, sanctions] = await this.prisma.$transaction([
      this.prisma.litige.count({
        where: { deletedAt: null, reservation: { OR: [{ clientId: id }, { loueurId: id }] } },
      }),
      this.prisma.sanction.findMany({
        where: { utilisateurId: id },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    const maintenant = new Date();
    return {
      id,
      nom,
      telephone,
      nbLitiges,
      sanctions: sanctions.map((sanction) => ({
        id: sanction.id,
        litigeId: sanction.litigeId,
        type: sanction.type,
        motif: sanction.motif,
        creeeLe: sanction.createdAt.toISOString(),
        finLe: sanction.finLe?.toISOString() ?? null,
        leveeLe: sanction.leveeLe?.toISOString() ?? null,
        active: estActive(sanction, maintenant),
      })),
    };
  }
}
