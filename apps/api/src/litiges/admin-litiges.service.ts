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
import { penaliteLoueur } from '../domaine/annulation';
import { ajouterMinutes } from '../domaine/temps';
import { TRANSITIONS_LITIGE, verifierTransition } from '../domaine/transitions';
import type { Prisma } from '../generated/prisma/client';
import type { Evenement, Message } from '../notifications/notifications.service';
import { ParametresService } from '../parametres/parametres.service';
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
import {
  AVERTISSEMENTS_EN_COURS,
  estActive,
  locationsRestantes,
  retirerAvertissements,
  sanctionsActives,
} from './sanctions';

const JOUR_MINUTES = 24 * 60;

/** Réservé à l'administrateur : médiation, clôture et sanctions. Aucun effet sur l'argent. */
@Injectable()
export class AdminLitigesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly parametres: ParametresService,
    private readonly reservations: ReservationsService,
    private readonly presentation: PresentationReservationService,
  ) {}

  /** Les plus anciens d'abord tant qu'ils sont ouverts, les plus récents ensuite. */
  async lister({
    statut: filtre,
    page,
    limit,
  }: FiltreLitiges): Promise<ReponsePaginee<ReponseLitigeAdmin>> {
    const where: Prisma.LitigeWhereInput = {
      ...(filtre === 'SANCTIONNES'
        ? { sanctions: { some: sanctionsActives(new Date()) } }
        : { statut: filtre }),
      deletedAt: null,
    };
    const [litiges, total] = await this.prisma.$transaction([
      this.prisma.litige.findMany({
        where,
        include: { reservation: { include: inclusReservation } },
        orderBy:
          filtre === StatutLitige.CLOS
            ? { closLe: 'desc' }
            : { createdAt: filtre === StatutLitige.OUVERT ? 'asc' : 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.litige.count({ where }),
    ]);
    return {
      data: litiges.map(({ id, motif, statut, auteurId, createdAt, reservation }) => ({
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
    const parametres = await this.parametres.lire();
    const seuil = parametres['sanction.avertissements_avant_suspension'];
    await this.traiter(id, agent, async (tx, reservation) => {
      const compteId = partie === 'client' ? reservation.clientId : reservation.loueurId;
      const { compteSuivantId } = await tx.utilisateur.findUniqueOrThrow({
        where: { id: compteId },
      });
      // Supprimé puis recréé : la sanction vise le nouveau compte.
      const utilisateurId = compteSuivantId ?? compteId;
      // Une réservation en cours de création attend la sanction, ou passe avant elle.
      await verrouillerUtilisateur(tx, utilisateurId);
      const { deletedAt } = await tx.utilisateur.findUniqueOrThrow({
        where: { id: utilisateurId },
      });
      if (deletedAt) {
        throw conflit(
          'COMPTE_SUPPRIME',
          'Ce compte est supprimé : il ne peut plus être sanctionné.',
        );
      }
      // Un avertissement déjà racheté ne compte plus.
      const retraits =
        type === TypeSanction.AVERTISSEMENT
          ? await retirerAvertissements(
              tx,
              utilisateurId,
              parametres['sanction.locations_pour_retrait'],
            )
          : [];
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
      if (type !== TypeSanction.AVERTISSEMENT) return [[utilisateurId, evenement, variables]];

      const nombre = await tx.sanction.count({
        where: { utilisateurId, ...AVERTISSEMENTS_EN_COURS },
      });
      const compte = { ...variables, nombre: String(nombre), seuil: String(seuil) };
      const suspendu =
        penaliteLoueur(nombre, seuil) === 'SUSPENSION' &&
        (await this.suspendre(tx, { litigeId: id, utilisateurId, nombre, agent }));
      return [
        ...retraits,
        [utilisateurId, suspendu ? 'SANCTION_SUSPENSION_AUTO' : evenement, compte],
      ];
    });
  }

  /**
   * Trop d'avertissements : suspension sans date de fin, que seul un administrateur
   * lève. Rien à ajouter si le compte est déjà bloqué sans limite de durée.
   */
  private async suspendre(
    tx: Prisma.TransactionClient,
    {
      litigeId,
      utilisateurId,
      nombre,
      agent,
    }: { litigeId: string; utilisateurId: string; nombre: number; agent: Agent },
  ): Promise<boolean> {
    const bloque = await tx.sanction.count({
      where: { utilisateurId, ...sanctionsActives(new Date()), finLe: null },
    });
    if (bloque > 0) return false;
    const type = TypeSanction.SUSPENSION;
    const motif = `${nombre} avertissements reçus`;
    const { id: sanctionId } = await tx.sanction.create({
      data: { litigeId, utilisateurId, type, motif, agentId: agent.id },
    });
    await journaliser(tx, {
      acteurId: null,
      action: 'SANCTION_PRONONCEE',
      entite: 'utilisateur',
      entiteId: utilisateurId,
      apres: { sanctionId, litigeId, type, motif, jours: null },
    });
    return true;
  }

  async lever(id: string, sanctionId: string, motif: string, agent: Agent): Promise<void> {
    await this.traiter(id, agent, async (tx) => {
      const sanction = await tx.sanction.findFirst({ where: { id: sanctionId, litigeId: id } });
      if (!sanction) throw introuvable('Sanction introuvable.');
      const { utilisateurId, type, finLe } = sanction;
      await verrouillerUtilisateur(tx, utilisateurId);
      const levee = { leveeLe: new Date(), leveeParId: agent.id, motifLevee: motif };
      // Relu sous verrou : le retrait automatique a pu passer avant.
      const { count } = await tx.sanction.updateMany({
        where: { id: sanctionId, leveeLe: null },
        data: levee,
      });
      if (count === 0) throw conflit('SANCTION_DEJA_LEVEE', 'Cette sanction est déjà levée.');
      // Le compte rétabli repart de zéro, comme après des annulations (ÉTAPE 4).
      if (type === TypeSanction.SUSPENSION && !finLe) {
        await tx.sanction.updateMany({
          where: { utilisateurId, ...AVERTISSEMENTS_EN_COURS },
          data: levee,
        });
      }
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

  /**
   * Tous les litiges et sanctions de la personne, quel que soit son rôle dans la
   * location. Revenue après une suppression, elle apparaît avec son nouveau compte.
   */
  private async partie(
    compteId: string,
    ancienNom: string,
    ancienTelephone: string,
  ): Promise<ReponseDetailLitige['client']> {
    const { compteSuivant } = await this.prisma.utilisateur.findUniqueOrThrow({
      where: { id: compteId },
      select: { compteSuivant: true },
    });
    const id = compteSuivant?.id ?? compteId;
    const nom = compteSuivant ? `${compteSuivant.prenom} ${compteSuivant.nom}` : ancienNom;
    const telephone = compteSuivant?.telephone ?? ancienTelephone;
    const compte = { OR: [{ id }, { compteSuivantId: id }] };
    const [nbLitiges, sanctions] = await this.prisma.$transaction([
      this.prisma.litige.count({
        where: { deletedAt: null, reservation: { OR: [{ client: compte }, { loueur: compte }] } },
      }),
      this.prisma.sanction.findMany({
        where: { utilisateurId: id },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    const maintenant = new Date();
    const parametres = await this.parametres.lire();
    const actives = sanctions.filter((sanction) => estActive(sanction, maintenant));
    const restantes = new Map(
      await Promise.all(
        actives.map(
          async (sanction) =>
            [
              sanction.id,
              await locationsRestantes(
                this.prisma,
                sanction,
                parametres['sanction.locations_pour_retrait'],
              ),
            ] as const,
        ),
      ),
    );
    return {
      id,
      nom,
      telephone,
      nbLitiges,
      avertissements: actives.filter(
        ({ id, type }) => type === TypeSanction.AVERTISSEMENT && restantes.get(id) !== 0,
      ).length,
      avertissementsMax: parametres['sanction.avertissements_avant_suspension'],
      sanctions: sanctions.map((sanction) => ({
        id: sanction.id,
        litigeId: sanction.litigeId,
        type: sanction.type,
        motif: sanction.motif,
        creeeLe: sanction.createdAt.toISOString(),
        finLe: sanction.finLe?.toISOString() ?? null,
        leveeLe: sanction.leveeLe?.toISOString() ?? null,
        active: estActive(sanction, maintenant),
        locationsRestantes: restantes.get(sanction.id) ?? null,
      })),
    };
  }
}
