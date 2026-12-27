import { Injectable } from '@nestjs/common';
import {
  type FiltreConversations,
  type Pagination,
  type Parametres,
  type ReponseConversations,
  type ReponseEchanges,
  type ReponseMessage,
} from '@bougna/shared';
import { conflit, introuvable } from '../commun/erreurs';
import { LimiteurService } from '../commun/limiteur';
import { finEchanges, masquerCoordonnees, peutEcrire } from '../domaine/messagerie';
import { ajouterMinutes } from '../domaine/temps';
import type { MessageReservation, Prisma } from '../generated/prisma/client';
import { lienNotification } from '../notifications/liens';
import { NotificationsService } from '../notifications/notifications.service';
import { ParametresService } from '../parametres/parametres.service';
import { PrismaService } from '../prisma/prisma.service';
import { PresentationReservationService } from '../reservations/presentation-reservation.service';
import {
  accesLoueur,
  accesPartie,
  inclusReservation,
  locationDiscutee,
  type Reservation,
  STATUTS_CONFIRMES,
  trouverReservation,
  variablesReservation,
} from '../reservations/reservation';
import { ReservationsService } from '../reservations/reservations.service';

const ENVOIS = { nom: 'message', max: 100, fenetreSecondes: 60 * 60 };
/** Plusieurs messages écrits à la suite ne font sonner le téléphone qu'une fois. */
const SILENCE_MINUTES = 10;

/** Avant l'accord, et après une annulation, le numéro n'est pas donné : il reste masqué. */
const estFiltree = ({ statut }: Reservation) => !STATUTS_CONFIRMES.includes(statut);

const vuePar = ({ clientId }: Reservation, utilisateurId: string) =>
  utilisateurId === clientId ? 'client' : 'loueur';

/** Échanges entre le client et le loueur, une conversation par réservation payée. */
@Injectable()
export class MessagerieService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly parametres: ParametresService,
    private readonly reservations: ReservationsService,
    private readonly presentation: PresentationReservationService,
    private readonly notifications: NotificationsService,
    private readonly limiteur: LimiteurService,
  ) {}

  /** Conversations commencées, la plus récente d'abord. */
  async lister(
    utilisateurId: string,
    { vue, page, limit }: FiltreConversations,
  ): Promise<ReponseConversations> {
    const partie = vue === 'client' ? { clientId: utilisateurId } : accesLoueur(utilisateurId);
    const where: Prisma.ReservationWhereInput = {
      AND: [partie, { deletedAt: null, dernierMessageLe: { not: null } }],
    };
    const [reservations, total, nonLus] = await this.prisma.$transaction([
      this.prisma.reservation.findMany({
        where,
        include: inclusReservation,
        orderBy: [{ dernierMessageLe: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.reservation.count({ where }),
      this.prisma.messageReservation.count({
        where: { luLe: null, auteurId: { not: utilisateurId }, reservation: where },
      }),
    ]);
    const derniers = await this.prisma.messageReservation.findMany({
      where: { reservationId: { in: reservations.map(({ id }) => id) } },
      distinct: ['reservationId'],
      orderBy: [{ reservationId: 'asc' }, { createdAt: 'desc' }, { id: 'desc' }],
    });
    const parReservation = new Map(derniers.map((m) => [m.reservationId, m]));
    return {
      data: reservations.map((reservation) => {
        const dernier = parReservation.get(reservation.id);
        return {
          ...this.presenter(reservation, vue),
          dernierMessage: dernier
            ? {
                texte: dernier.texte,
                deMoi: dernier.auteurId === utilisateurId,
                date: dernier.createdAt.toISOString(),
              }
            : null,
        };
      }),
      meta: { page, limit, total },
      nonLus,
    };
  }

  async lire(
    utilisateurId: string,
    reservationId: string,
    { page, limit }: Pagination,
  ): Promise<ReponseEchanges> {
    const reservation = await trouverReservation(
      this.prisma,
      reservationId,
      accesPartie(utilisateurId),
    );
    const where = { reservationId };
    const [messages, total] = await this.prisma.$transaction([
      this.prisma.messageReservation.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.messageReservation.count({ where }),
    ]);
    const regles = await this.parametres.lire();
    return {
      data: messages.map((message) => this.versMessage(message, utilisateurId)),
      meta: { page, limit, total },
      conversation: {
        ...this.presenter(reservation, vuePar(reservation, utilisateurId)),
        ouverte: this.estOuverte(reservation, regles),
        fermeLe: finEchanges(locationDiscutee(reservation), regles)?.toISOString() ?? null,
        filtree: estFiltree(reservation),
      },
    };
  }

  /** Le texte est filtré avant d'être enregistré : ce qui est masqué est perdu. */
  async ecrire(
    utilisateurId: string,
    reservationId: string,
    saisi: string,
  ): Promise<ReponseMessage> {
    await this.limiteur.compter(ENVOIS, utilisateurId);
    const regles = await this.parametres.lire();
    let cree: MessageReservation | undefined;
    await this.reservations.agir(
      reservationId,
      accesPartie(utilisateurId),
      async (tx, reservation) => {
        if (!this.estOuverte(reservation, regles)) {
          throw conflit(
            'CONVERSATION_FERMEE',
            'Vous ne pouvez plus écrire dans cette conversation.',
          );
        }
        // Après le verrou : les messages d'une conversation se suivent sans se croiser.
        const maintenant = new Date();
        const { texte, masque } = estFiltree(reservation)
          ? masquerCoordonnees(saisi)
          : { texte: saisi, masque: false };
        const recents = await tx.messageReservation.count({
          where: {
            reservationId,
            auteurId: utilisateurId,
            luLe: null,
            createdAt: { gt: ajouterMinutes(maintenant, -SILENCE_MINUTES) },
          },
        });
        cree = await tx.messageReservation.create({
          data: { reservationId, auteurId: utilisateurId, texte, masque, createdAt: maintenant },
        });
        await tx.reservation.update({
          where: { id: reservationId },
          data: { dernierMessageLe: maintenant },
        });
        if (recents > 0) return { messages: [] };
        const parClient = vuePar(reservation, utilisateurId) === 'client';
        const auteur = this.presentation.nomContact(reservation, parClient ? 'loueur' : 'client');
        const variables = { ...variablesReservation(reservation), auteur };
        const destinataire = parClient ? reservation.loueurId : reservation.clientId;
        return { messages: [[destinataire, 'NOUVEAU_MESSAGE', variables]] };
      },
    );
    if (!cree) throw new Error('Message non enregistré');
    return this.versMessage(cree, utilisateurId);
  }

  /** Marque aussi les notifications de cette conversation : elles n'ont plus rien à annoncer. */
  async marquerLus(utilisateurId: string, reservationId: string, jusquA: string): Promise<void> {
    await trouverReservation(this.prisma, reservationId, accesPartie(utilisateurId));
    const dernier = await this.prisma.messageReservation.findFirst({
      where: { id: jusquA, reservationId },
    });
    if (!dernier) throw introuvable('Message introuvable.');
    await this.prisma.$transaction([
      this.prisma.messageReservation.updateMany({
        where: {
          reservationId,
          auteurId: { not: utilisateurId },
          luLe: null,
          createdAt: { lte: dernier.createdAt },
        },
        data: { luLe: new Date() },
      }),
      this.prisma.notification.updateMany({
        where: {
          utilisateurId,
          evenement: 'NOUVEAU_MESSAGE',
          lien: lienNotification('NOUVEAU_MESSAGE', { reservation_id: reservationId }),
          lu: false,
        },
        data: { lu: true },
      }),
    ]);
  }

  /** Un message reçu se signale une fois ; son auteur n'en est pas informé. */
  async signaler(utilisateurId: string, id: string, motif: string): Promise<void> {
    const message = await this.prisma.messageReservation.findFirst({
      where: {
        id,
        auteurId: { not: utilisateurId },
        reservation: { AND: [accesPartie(utilisateurId), { deletedAt: null }] },
      },
      include: { reservation: { select: { reference: true } } },
    });
    if (!message) throw introuvable('Message introuvable.');
    const { count } = await this.prisma.messageReservation.updateMany({
      where: { id, signaleLe: null },
      data: { signaleLe: new Date(), motifSignalement: motif },
    });
    if (count === 0) throw conflit('MESSAGE_DEJA_SIGNALE', 'Vous avez déjà signalé ce message.');
    await this.notifications.alerterSignalement({ reference: message.reservation.reference });
  }

  /** Personne ne lirait un message envoyé à un compte supprimé. */
  private estOuverte(reservation: Reservation, regles: Parametres): boolean {
    return (
      !reservation.client.deletedAt &&
      !reservation.loueur.deletedAt &&
      peutEcrire(locationDiscutee(reservation), regles, new Date())
    );
  }

  private presenter(reservation: Reservation, vue: 'client' | 'loueur') {
    const autre = vue === 'client' ? reservation.loueur : reservation.client;
    const { id, reference, statut, vehicule, debut, fin } = this.presentation.base(reservation);
    const { marque, modele, annee, miniature } = vehicule;
    return {
      id,
      reference,
      statut,
      vuePar: vue,
      contact: autre.deletedAt ? null : this.presentation.nomContact(reservation, vue),
      vehicule: { marque, modele, annee, miniature },
      debut,
      fin,
      nonLus: this.presentation.nonLus(reservation, vue),
    };
  }

  private versMessage(message: MessageReservation, utilisateurId: string): ReponseMessage {
    const deMoi = message.auteurId === utilisateurId;
    return {
      id: message.id,
      deMoi,
      texte: message.texte,
      masque: message.masque,
      date: message.createdAt.toISOString(),
      lu: message.luLe !== null,
      signale: !deMoi && message.signaleLe !== null,
    };
  }
}
