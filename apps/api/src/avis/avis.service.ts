import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  type AvisSaisi,
  type FiltreAvisRecus,
  type Pagination,
  type ReponseAvisPublics,
  type ReponseAvisRecus,
  type ReponseReservation,
  StatutAvis,
  StatutReservation,
} from '@bougna/shared';
import { conflit, introuvable, invalide } from '../commun/erreurs';
import { formaterInstant } from '../commun/format';
import {
  historiserStatut,
  verrouillerReservation,
  verrouillerUtilisateur,
  verrouillerVehicule,
} from '../commun/tracabilite';
import { dansPeriode, estDecouvert, finModification, periodeAvis } from '../domaine/avis';
import { ajouterMinutes } from '../domaine/temps';
import type { Avis, Prisma } from '../generated/prisma/client';
import { type Message, NotificationsService } from '../notifications/notifications.service';
import { ParametresService } from '../parametres/parametres.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  accesLoueur,
  accesPartie,
  locationNotee,
  type Reservation,
  trouverReservation,
  variablesReservation,
} from '../reservations/reservation';
import { ReservationsService } from '../reservations/reservations.service';
import { nomVehicule } from '../vehicules/annonce';
import { vehiculeVisible } from '../vehicules/recherche.service';
import {
  AVIS_VISIBLES,
  moyenne,
  nomAuteur,
  selectionAuteur,
  versAvisPublic,
  versAvisRecu,
} from './avis';

/** Les tests lancent eux-mêmes les traitements. */
const disabled = process.env.NODE_ENV === 'test';
const HEURE = 60;
const PAR_LOT = 200;

/** Avis et notes (10.6). Un avis n'a aucun effet sur l'argent, ni sur les sanctions. */
@Injectable()
export class AvisService {
  private readonly logger = new Logger('Avis');
  private enCours = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly parametres: ParametresService,
    private readonly reservations: ReservationsService,
    private readonly notifications: NotificationsService,
  ) {}

  async donner(
    utilisateurId: string,
    reservationId: string,
    saisie: AvisSaisi,
  ): Promise<ReponseReservation> {
    const regles = await this.parametres.lire();
    await this.reservations.agir(
      reservationId,
      accesPartie(utilisateurId),
      async (tx, reservation) => {
        const { avis, clientId, loueurId, vehiculeId } = reservation;
        if (avis.some(({ auteurId }) => auteurId === utilisateurId)) {
          throw conflit('AVIS_DEJA_DONNE', 'Vous avez déjà donné votre avis sur cette location.');
        }
        const periode = periodeAvis(locationNotee(reservation), regles);
        // Un retour confirmé très tard rouvre la période : pas après avoir lu l'autre avis.
        if (!dansPeriode(periode, new Date()) || avis.some(({ visibleLe }) => visibleLe)) {
          throw conflit(
            'AVIS_HORS_DELAI',
            `Un avis se donne dans les ${regles['avis.delai_jours']} jours après le retour.`,
          );
        }
        const parClient = utilisateurId === clientId;
        const champs = this.champs(saisie, parClient);
        const { id } = await tx.avis.create({
          data: {
            ...champs,
            reservationId,
            auteurId: utilisateurId,
            cibleId: parClient ? loueurId : clientId,
            vehiculeId: parClient ? vehiculeId : null,
          },
        });
        await this.historiser(tx, id, null, champs.statut, utilisateurId);
        return { messages: [] };
      },
    );
    return this.reservations.lire(utilisateurId, reservationId);
  }

  /** Pendant 5 minutes, tant qu'aucun agent n'a décidé. */
  async modifier(
    utilisateurId: string,
    reservationId: string,
    saisie: AvisSaisi,
  ): Promise<ReponseReservation> {
    const regles = await this.parametres.lire();
    await this.reservations.agir(
      reservationId,
      accesPartie(utilisateurId),
      async (tx, reservation) => {
        const avis = reservation.avis.find(({ auteurId }) => auteurId === utilisateurId);
        if (!avis) throw introuvable('Avis introuvable.');
        const maintenant = new Date();
        if (avis.visibleLe || !finModification(avis, regles, maintenant)) {
          throw conflit('AVIS_FIGE', 'Votre avis ne peut plus être modifié.');
        }
        const champs = this.champs(saisie, avis.vehiculeId !== null);
        await tx.avis.update({
          where: { id: avis.id },
          data: { ...champs, modifieLe: maintenant },
        });
        await this.historiser(tx, avis.id, avis.statut, champs.statut, utilisateurId);
        return { messages: [] };
      },
    );
    return this.reservations.lire(utilisateurId, reservationId);
  }

  /** Une seule réponse, par la personne notée, relue par Bougna avant d'être publiée. */
  async repondre(utilisateurId: string, id: string, texte: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.avis.updateMany({
        where: { id, cibleId: utilisateurId, reponse: null, ...AVIS_VISIBLES },
        data: { reponse: texte, reponseStatut: StatutAvis.EN_ATTENTE, reponseLe: new Date() },
      });
      if (count === 0) {
        const avis = await tx.avis.findFirst({
          where: { id, cibleId: utilisateurId, ...AVIS_VISIBLES },
        });
        if (!avis) throw introuvable('Avis introuvable.');
        throw conflit('REPONSE_DEJA_DONNEE', 'Vous avez déjà répondu à cet avis.');
      }
      await historiserStatut(tx, {
        entite: 'REPONSE_AVIS',
        entiteId: id,
        ancienStatut: null,
        nouveauStatut: StatutAvis.EN_ATTENTE,
        auteurId: utilisateurId,
      });
    });
  }

  /** Ouvert aux visiteurs, comme la fiche du véhicule. */
  async listerPourVehicule(vehiculeId: string, page: Pagination): Promise<ReponseAvisPublics> {
    const vehicule = await this.prisma.vehicule.findFirst({
      where: { id: vehiculeId, ...vehiculeVisible() },
      select: { noteMoyenne: true },
    });
    if (!vehicule) throw introuvable('Véhicule introuvable.');
    return this.listerPublics({ vehiculeId }, page, vehicule.noteMoyenne);
  }

  /** Avis sur le client d'une réservation reçue : le loueur sait à qui il confie son véhicule. */
  async listerPourClient(
    loueurId: string,
    reservationId: string,
    page: Pagination,
  ): Promise<ReponseAvisPublics> {
    const { clientId, client } = await trouverReservation(
      this.prisma,
      reservationId,
      accesLoueur(loueurId),
    );
    return this.listerPublics({ cibleId: clientId, vehiculeId: null }, page, client.noteClient);
  }

  async listerRecus(
    utilisateurId: string,
    { vue, page, limit }: FiltreAvisRecus,
  ): Promise<ReponseAvisRecus> {
    const where: Prisma.AvisWhereInput = {
      ...AVIS_VISIBLES,
      cibleId: utilisateurId,
      vehiculeId: vue === 'loueur' ? { not: null } : null,
    };
    const [avis, total, compte] = await this.prisma.$transaction([
      this.prisma.avis.findMany({
        where,
        include: {
          auteur: { select: selectionAuteur },
          reservation: { select: { vehicule: { select: { marque: true, modele: true } } } },
        },
        orderBy: [{ visibleLe: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.avis.count({ where }),
      this.prisma.utilisateur.findUniqueOrThrow({
        where: { id: utilisateurId },
        select: { noteClient: true, loueurProfil: { select: { noteMoyenne: true } } },
      }),
    ]);
    return {
      data: avis.map((a) => ({
        ...versAvisRecu(a),
        auteur: nomAuteur(a.auteur),
        reservationId: a.reservationId,
        vehicule: nomVehicule(a.reservation.vehicule),
      })),
      meta: { page, limit, total },
      note: moyenne(vue === 'loueur' ? compte.loueurProfil?.noteMoyenne : compte.noteClient),
    };
  }

  @Cron(CronExpression.EVERY_MINUTE, { disabled })
  async traiter(): Promise<void> {
    if (this.enCours) return;
    this.enCours = true;
    try {
      await this.tenter('découverte', () => this.decouvrir());
      await this.tenter('invitations', () => this.inviter());
    } finally {
      this.enCours = false;
    }
  }

  /** Rend visibles les avis dont l'attente est finie et dont le texte est relu. */
  async decouvrir(): Promise<void> {
    const attente = await this.prisma.avis.findMany({
      // « not » écarterait aussi les avis sans texte, dont le statut est null.
      where: {
        visibleLe: null,
        OR: [{ statut: null }, { statut: { not: StatutAvis.EN_ATTENTE } }],
      },
      select: {
        id: true,
        createdAt: true,
        reservation: {
          select: {
            statut: true,
            dateFin: true,
            etatsDesLieux: { where: { deletedAt: null } },
            avis: { select: { id: true, createdAt: true } },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
    const regles = await this.parametres.lire();
    const maintenant = new Date();
    for (const { id, createdAt, reservation } of attente) {
      const autre = reservation.avis.find((a) => a.id !== id);
      const periode = periodeAvis(locationNotee(reservation), regles);
      if (!estDecouvert({ createdAt }, autre, periode, regles, maintenant)) continue;
      await this.tenter(`avis ${id}`, async () => {
        const messages = await this.prisma.$transaction(async (tx) => {
          const { avis, reservation } = await this.prendre(tx, id);
          return this.publier(tx, avis, reservation);
        });
        for (const message of messages) await this.notifications.transmettre(message);
      });
    }
  }

  /** Le lendemain du retour, une fois, à ceux qui n'ont pas encore donné leur avis (section 16). */
  async inviter(): Promise<void> {
    const regles = await this.parametres.lire();
    const maintenant = new Date();
    const delai = regles['avis.invitation_heures'] * HEURE;
    const auPlusTard = ajouterMinutes(maintenant, -delai);
    const auPlusTot = ajouterMinutes(maintenant, -regles['avis.delai_jours'] * 24 * HEURE);
    const reservations = await this.prisma.reservation.findMany({
      where: {
        deletedAt: null,
        invitationAvisLe: null,
        OR: [
          {
            statut: StatutReservation.TERMINEE,
            etatsDesLieux: {
              some: { type: 'RETOUR', confirmeLoueurLe: { lte: auPlusTard, gt: auPlusTot } },
            },
          },
          {
            statut: StatutReservation.EN_COURS,
            dateFin: {
              lte: ajouterMinutes(
                maintenant,
                -Math.max(delai, regles['avis.ouverture_sans_retour_heures'] * HEURE),
              ),
              gt: auPlusTot,
            },
          },
        ],
      },
      include: {
        vehicule: true,
        etatsDesLieux: { where: { deletedAt: null } },
        avis: { select: { auteurId: true } },
      },
      orderBy: { dateFin: 'asc' },
      take: PAR_LOT,
    });
    for (const reservation of reservations) {
      const periode = periodeAvis(locationNotee(reservation), regles);
      if (!periode) continue;
      const { count } = await this.prisma.reservation.updateMany({
        where: { id: reservation.id, invitationAvisLe: null },
        data: { invitationAvisLe: maintenant },
      });
      if (count === 0) continue;
      const variables = {
        ...variablesReservation(reservation),
        echeance: formaterInstant(periode.fin),
      };
      for (const id of [reservation.clientId, reservation.loueurId]) {
        if (reservation.avis.some(({ auteurId }) => auteurId === id)) continue;
        await this.notifications.notifier(id, 'AVIS_INVITATION', variables);
      }
    }
  }

  /** Verrouille le véhicule puis la réservation (ordre commun), et relit l'avis. */
  async prendre(
    tx: Prisma.TransactionClient,
    id: string,
  ): Promise<{ avis: Avis; reservation: Reservation }> {
    const cle = await tx.avis.findUnique({
      where: { id },
      select: { reservationId: true, vehiculeId: true },
    });
    if (!cle) throw introuvable('Avis introuvable.');
    if (cle.vehiculeId) await verrouillerVehicule(tx, cle.vehiculeId);
    await verrouillerReservation(tx, cle.reservationId);
    const reservation = await trouverReservation(tx, cle.reservationId);
    const avis = reservation.avis.find((a) => a.id === id);
    if (!avis) throw introuvable('Avis introuvable.');
    return { avis, reservation };
  }

  /**
   * Seul endroit où un avis devient visible et entre dans les moyennes. Sans effet
   * si son texte n'est pas relu, ou si l'autre avis est encore attendu.
   */
  async publier(
    tx: Prisma.TransactionClient,
    avis: Avis,
    reservation: Reservation,
  ): Promise<Message[]> {
    if (avis.visibleLe || avis.statut === StatutAvis.EN_ATTENTE) return [];
    const regles = await this.parametres.lire();
    const maintenant = new Date();
    const autre = reservation.avis.find((a) => a.id !== avis.id);
    const periode = periodeAvis(locationNotee(reservation), regles);
    if (!estDecouvert(avis, autre, periode, regles, maintenant)) return [];
    await tx.avis.update({ where: { id: avis.id }, data: { visibleLe: maintenant } });
    await this.recalculer(tx, avis);
    const variables = { ...variablesReservation(reservation), note: String(avis.note) };
    return [[avis.cibleId, 'AVIS_RECU', variables]];
  }

  /** Moyennes recalculées depuis les avis, sous verrou : deux publications ne se perdent pas. */
  private async recalculer(
    tx: Prisma.TransactionClient,
    { cibleId, vehiculeId }: Avis,
  ): Promise<void> {
    await verrouillerUtilisateur(tx, cibleId);
    const personne = await tx.avis.aggregate({
      where: { ...AVIS_VISIBLES, cibleId, vehiculeId: vehiculeId ? { not: null } : null },
      _avg: { note: true },
      _count: true,
    });
    if (!vehiculeId) {
      await tx.utilisateur.update({
        where: { id: cibleId },
        data: { noteClient: personne._avg.note, nbAvisClient: personne._count },
      });
      return;
    }
    const profil = { noteMoyenne: personne._avg.note, nbAvis: personne._count };
    await tx.loueurProfil.upsert({
      where: { utilisateurId: cibleId },
      create: { utilisateurId: cibleId, ...profil },
      update: profil,
    });
    const vehicule = await tx.avis.aggregate({
      where: { ...AVIS_VISIBLES, vehiculeId },
      _avg: { noteVehicule: true },
      _count: true,
    });
    await tx.vehicule.update({
      where: { id: vehiculeId },
      data: { noteMoyenne: vehicule._avg.noteVehicule, nbAvis: vehicule._count },
    });
  }

  private champs({ note, noteVehicule, commentaire }: AvisSaisi, parClient: boolean) {
    if (parClient !== (noteVehicule !== undefined)) {
      throw invalide('DONNEES_INVALIDES', 'Certaines informations sont invalides.', [
        {
          champ: 'noteVehicule',
          message: parClient ? 'Choisissez une note' : 'Seul le client note le véhicule',
        },
      ]);
    }
    return {
      note,
      noteVehicule: noteVehicule ?? null,
      commentaire: commentaire ?? null,
      // Une note sans texte n'attend personne.
      statut: commentaire ? StatutAvis.EN_ATTENTE : null,
    };
  }

  /** Seul un texte a un statut. */
  private async historiser(
    tx: Prisma.TransactionClient,
    entiteId: string,
    ancienStatut: StatutAvis | null,
    nouveauStatut: StatutAvis | null,
    auteurId: string,
  ): Promise<void> {
    if (!nouveauStatut || ancienStatut === nouveauStatut) return;
    await historiserStatut(tx, {
      entite: 'AVIS',
      entiteId,
      ancienStatut,
      nouveauStatut,
      auteurId,
    });
  }

  private async listerPublics(
    filtre: Prisma.AvisWhereInput,
    { page, limit }: Pagination,
    note: Prisma.Decimal | null,
  ): Promise<ReponseAvisPublics> {
    const where = { ...AVIS_VISIBLES, ...filtre };
    const [avis, total] = await this.prisma.$transaction([
      this.prisma.avis.findMany({
        where,
        include: { auteur: { select: selectionAuteur } },
        orderBy: [{ visibleLe: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.avis.count({ where }),
    ]);
    return { data: avis.map(versAvisPublic), meta: { page, limit, total }, note: moyenne(note) };
  }

  private async tenter(nom: string, action: () => Promise<void>): Promise<void> {
    try {
      await action();
    } catch (erreur) {
      this.logger.error(`${nom} : ${String(erreur)}`);
    }
  }
}
