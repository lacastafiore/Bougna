import { Injectable } from '@nestjs/common';
import {
  type FiltreSignalements,
  type Pagination,
  type ReponseConversationAdmin,
  type ReponsePaginee,
  type ReponseSignalement,
} from '@bougna/shared';
import { conflit, interdit, introuvable } from '../commun/erreurs';
import type { Agent } from '../commun/requete';
import { journaliser } from '../commun/tracabilite';
import type { MessageReservation, Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { PresentationReservationService } from '../reservations/presentation-reservation.service';
import { inclusReservation, type Reservation } from '../reservations/reservation';
import { nomVehicule } from '../vehicules/annonce';

/** Une conversation est privée : il faut un litige, ou un message signalé, pour la lire. */
const LISIBLE = {
  OR: [
    { litiges: { some: { deletedAt: null } } },
    { messages: { some: { signaleLe: { not: null } } } },
  ],
} satisfies Prisma.ReservationWhereInput;

function exigerTiers({ clientId, loueurId }: Reservation, agent: Agent): void {
  if (agent.id === clientId || agent.id === loueurId) {
    throw interdit('PROPRE_DOSSIER', 'Un agent ne peut pas traiter un dossier qui le concerne.');
  }
}

/** Réservé à l'administrateur. Une sanction se décide dans un litige, jamais ici. */
@Injectable()
export class SignalementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presentation: PresentationReservationService,
  ) {}

  async lister({
    statut,
    page,
    limit,
  }: FiltreSignalements): Promise<ReponsePaginee<ReponseSignalement>> {
    const aTraiter = statut === 'A_TRAITER';
    const where: Prisma.MessageReservationWhereInput = {
      signaleLe: { not: null },
      traiteLe: aTraiter ? null : { not: null },
    };
    const [messages, total] = await this.prisma.$transaction([
      this.prisma.messageReservation.findMany({
        where,
        include: { reservation: { include: inclusReservation } },
        orderBy: aTraiter ? { signaleLe: 'asc' } : { traiteLe: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.messageReservation.count({ where }),
    ]);
    return {
      data: messages.flatMap(({ reservation, ...message }) => {
        const signalement = this.versSignalement(message);
        if (!signalement) return [];
        const parLoueur = message.auteurId === reservation.loueurId;
        const nom = (loueur: boolean) =>
          this.presentation.nomContact(reservation, loueur ? 'client' : 'loueur');
        return {
          ...signalement,
          id: message.id,
          reservationId: reservation.id,
          reference: reservation.reference,
          vehicule: nomVehicule(reservation.vehicule),
          auteur: nom(parLoueur),
          signalePar: nom(!parLoueur),
        };
      }),
      meta: { page, limit, total },
    };
  }

  /** Chaque lecture laisse une trace dans le journal. */
  async lireConversation(
    reservationId: string,
    { page, limit }: Pagination,
    agent: Agent,
  ): Promise<ReponseConversationAdmin> {
    const reservation = await this.prisma.reservation.findFirst({
      where: { id: reservationId, deletedAt: null, ...LISIBLE },
      include: inclusReservation,
    });
    if (!reservation) throw introuvable('Conversation introuvable.');
    exigerTiers(reservation, agent);
    const where = { reservationId };
    const [messages, total] = await this.prisma.$transaction([
      this.prisma.messageReservation.findMany({
        where,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.messageReservation.count({ where }),
    ]);
    await journaliser(this.prisma, {
      acteurId: agent.id,
      action: 'CONVERSATION_LUE',
      entite: 'reservation',
      entiteId: reservationId,
      apres: { page },
      ip: agent.ip,
    });
    const { id, reference, statut, debut, fin } = this.presentation.base(reservation);
    return {
      data: messages.map((message) => ({
        id: message.id,
        auteur: message.auteurId === reservation.loueurId ? 'loueur' : 'client',
        texte: message.texte,
        masque: message.masque,
        date: message.createdAt.toISOString(),
        luLe: message.luLe?.toISOString() ?? null,
        signalement: this.versSignalement(message),
      })),
      meta: { page, limit, total },
      reservation: {
        id,
        reference,
        statut,
        vehicule: nomVehicule(reservation.vehicule),
        debut,
        fin,
        client: this.presentation.nomContact(reservation, 'loueur'),
        loueur: this.presentation.nomContact(reservation, 'client'),
      },
    };
  }

  async traiter(id: string, suite: string, agent: Agent): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const message = await tx.messageReservation.findFirst({
        where: { id, signaleLe: { not: null } },
        include: { reservation: { include: inclusReservation } },
      });
      if (!message) throw introuvable('Signalement introuvable.');
      exigerTiers(message.reservation, agent);
      const { count } = await tx.messageReservation.updateMany({
        where: { id, traiteLe: null },
        data: { traiteLe: new Date(), traiteParId: agent.id, suite },
      });
      if (count === 0) throw conflit('SIGNALEMENT_TRAITE', 'Ce signalement est déjà traité.');
      await journaliser(tx, {
        acteurId: agent.id,
        action: 'SIGNALEMENT_TRAITE',
        entite: 'message',
        entiteId: id,
        apres: { suite },
        ip: agent.ip,
      });
    });
  }

  private versSignalement({ motifSignalement, signaleLe, suite, traiteLe }: MessageReservation) {
    if (motifSignalement === null || !signaleLe) return null;
    return {
      motif: motifSignalement,
      signaleLe: signaleLe.toISOString(),
      suite,
      traiteLe: traiteLe?.toISOString() ?? null,
    };
  }
}
