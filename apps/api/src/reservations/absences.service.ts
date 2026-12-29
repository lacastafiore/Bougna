import { Injectable } from '@nestjs/common';
import {
  type ConfirmationAbsence,
  type ReponseAbsenceSaisie,
  type ReponseReservation,
  StatutAbsence,
  StatutReservation,
} from '@bougna/shared';
import { conflit, interdit } from '../commun/erreurs';
import { formaterInstant, formaterMontant } from '../commun/format';
import { LimiteurService } from '../commun/limiteur';
import type { Agent } from '../commun/requete';
import { historiserStatut, journaliser } from '../commun/tracabilite';
import { absenceDecidable, debutDeclaration } from '../domaine/absence';
import { ajouterMinutes } from '../domaine/temps';
import { type Message, NotificationsService } from '../notifications/notifications.service';
import { ParametresService } from '../parametres/parametres.service';
import { PrismaService } from '../prisma/prisma.service';
import { changerStatutAbsence } from './absence';
import { accesLoueur, type Reservation, variablesReservation } from './reservation';
import { ReservationsService } from './reservations.service';

/** Chaque déclaration envoie un email au client. */
const DECLARATIONS = { nom: 'absence', max: 5, fenetreSecondes: 60 * 60 };

const MOTIF = 'Le client ne s’est pas présenté.';

/**
 * Client absent au départ : le loueur le signale, le client répond, un
 * administrateur décide. Rien n'est automatique, et le loueur n'est pas pénalisé.
 */
@Injectable()
export class AbsencesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly parametres: ParametresService,
    private readonly reservations: ReservationsService,
    private readonly notifications: NotificationsService,
    private readonly limiteur: LimiteurService,
  ) {}

  async declarer(loueurId: string, id: string): Promise<ReponseReservation> {
    await this.limiteur.compter(DECLARATIONS, loueurId);
    const regles = await this.parametres.lire();
    await this.reservations.agir(id, accesLoueur(loueurId), async (tx, reservation) => {
      const maintenant = new Date();
      const possibleLe = debutDeclaration(reservation.dateDebut, regles);
      if (reservation.statut !== StatutReservation.CONFIRMEE) {
        throw conflit('ABSENCE_IMPOSSIBLE', "Cette location n'attend plus son départ.");
      }
      if (maintenant < possibleLe) {
        throw conflit(
          'ABSENCE_TROP_TOT',
          `Vous pourrez signaler l'absence du client le ${formaterInstant(possibleLe)}.`,
        );
      }
      if (this.ouverte(reservation)) {
        throw conflit('ABSENCE_DEJA_SIGNALEE', "L'absence du client est déjà signalée.");
      }
      const repondreAvant = ajouterMinutes(maintenant, regles['absence.reponse_minutes']);
      const absence = await tx.absence.create({ data: { reservationId: id, repondreAvant } });
      await historiserStatut(tx, {
        entite: 'ABSENCE',
        entiteId: absence.id,
        ancienStatut: null,
        nouveauStatut: StatutAbsence.DECLAREE,
        auteurId: loueurId,
      });
      const variables = {
        ...variablesReservation(reservation),
        echeance: formaterInstant(repondreAvant),
      };
      return { messages: [[reservation.clientId, 'ABSENCE_SIGNALEE', variables]] };
    });
    return this.reservations.lire(loueurId, id);
  }

  /** Le client est finalement arrivé. */
  async retirer(loueurId: string, id: string): Promise<ReponseReservation> {
    await this.reservations.agir(id, accesLoueur(loueurId), async (tx, reservation) => {
      const absence = this.exigerOuverte(reservation);
      await changerStatutAbsence(tx, absence, StatutAbsence.RETIREE, { auteurId: loueurId });
      const variables = variablesReservation(reservation);
      return { messages: [[reservation.clientId, 'ABSENCE_RETIREE', variables]] };
    });
    return this.reservations.lire(loueurId, id);
  }

  /** « J'arrive » ou contestation. Le client peut changer de réponse avant la décision. */
  async repondre(
    clientId: string,
    id: string,
    { reponse, texte }: ReponseAbsenceSaisie,
  ): Promise<ReponseReservation> {
    let reference = '';
    await this.reservations.agir(id, { clientId }, async (tx, reservation) => {
      const absence = this.exigerOuverte(reservation);
      if (absence.reponse === reponse && absence.reponseTexte === (texte ?? null)) {
        return { messages: [] };
      }
      const maintenant = new Date();
      await tx.absence.update({
        where: { id: absence.id },
        data: {
          reponse,
          reponseTexte: texte ?? null,
          repondueLe: maintenant,
          alerteLe: maintenant,
        },
      });
      ({ reference } = reservation);
      const evenement = reponse === 'ARRIVE' ? 'ABSENCE_CLIENT_ARRIVE' : 'ABSENCE_CONTESTEE';
      return {
        messages: [[reservation.loueurId, evenement, variablesReservation(reservation)]],
      };
    });
    if (reference) await this.notifications.alerterAbsence({ reference });
    return this.reservations.lire(clientId, id);
  }

  /** La somme retenue suit les conditions acceptées à la réservation, plafond compris. */
  async confirmer(id: string, { reponseVueLe }: ConfirmationAbsence, agent: Agent): Promise<void> {
    await this.reservations.agir(id, {}, async (tx, reservation) => {
      const absence = this.exigerDecidable(reservation, reponseVueLe, agent);
      const decompte = this.reservations.decompterClient(reservation);
      await changerStatutAbsence(tx, absence, StatutAbsence.CONFIRMEE, { auteurId: agent.id });
      const suites = await this.reservations.clore(
        tx,
        reservation,
        StatutReservation.ANNULEE_ADMIN,
        decompte,
        { auteurId: agent.id, motif: MOTIF },
      );
      const { montantRembourse, montantLoueur } = decompte;
      await journaliser(tx, {
        acteurId: agent.id,
        action: 'ABSENCE_CONFIRMEE',
        entite: 'reservation',
        entiteId: id,
        apres: { montantRembourse, montantLoueur },
        ip: agent.ip,
      });
      const variables = variablesReservation(reservation);
      const messages: Message[] = [
        [
          reservation.clientId,
          'ABSENCE_CONFIRMEE',
          { ...variables, montant: formaterMontant(montantRembourse) },
        ],
        [
          reservation.loueurId,
          'ABSENCE_CONFIRMEE_LOUEUR',
          { ...variables, montant: formaterMontant(montantLoueur) },
        ],
      ];
      return { ...suites, messages };
    });
  }

  /** La réservation continue ; les deux parties lisent le motif. */
  async refuser(
    id: string,
    { reponseVueLe, motif }: ConfirmationAbsence & { motif: string },
    agent: Agent,
  ): Promise<void> {
    await this.reservations.agir(id, {}, async (tx, reservation) => {
      const absence = this.exigerDecidable(reservation, reponseVueLe, agent);
      await changerStatutAbsence(tx, absence, StatutAbsence.REFUSEE, {
        auteurId: agent.id,
        motif,
      });
      await journaliser(tx, {
        acteurId: agent.id,
        action: 'ABSENCE_REFUSEE',
        entite: 'reservation',
        entiteId: id,
        apres: { motif },
        ip: agent.ip,
      });
      const variables = { ...variablesReservation(reservation), motif };
      return {
        messages: [
          [reservation.clientId, 'ABSENCE_REFUSEE', variables],
          [reservation.loueurId, 'ABSENCE_REFUSEE', variables],
        ],
      };
    });
  }

  /** Client resté muet : les administrateurs peuvent maintenant décider. */
  async signalerEcheances(): Promise<void> {
    const echues = { statut: StatutAbsence.DECLAREE, alerteLe: null };
    const absences = await this.prisma.absence.findMany({
      where: { ...echues, repondreAvant: { lte: new Date() } },
      select: { id: true, reservation: { select: { reference: true } } },
    });
    for (const { id, reservation } of absences) {
      const { count } = await this.prisma.absence.updateMany({
        where: { id, ...echues },
        data: { alerteLe: new Date() },
      });
      if (count > 0) await this.notifications.alerterAbsence(reservation);
    }
  }

  private ouverte({ absences }: Reservation) {
    return absences.find(({ statut }) => statut === StatutAbsence.DECLAREE);
  }

  private exigerOuverte(reservation: Reservation) {
    const absence = this.ouverte(reservation);
    if (!absence) throw conflit('ABSENCE_CLOSE', "Il n'y a plus d'absence à traiter.");
    return absence;
  }

  private exigerDecidable(reservation: Reservation, reponseVueLe: Date | null, agent: Agent) {
    if (agent.id === reservation.clientId || agent.id === reservation.loueurId) {
      throw interdit('PROPRE_DOSSIER', 'Un agent ne peut pas traiter sa propre réservation.');
    }
    const absence = this.exigerOuverte(reservation);
    if (!absenceDecidable(absence, new Date())) {
      throw conflit('ABSENCE_EN_ATTENTE', 'Le client a encore du temps pour répondre.');
    }
    // Le client vient de répondre : l'agent doit d'abord le lire.
    if (absence.repondueLe?.getTime() !== reponseVueLe?.getTime()) {
      throw conflit('ABSENCE_MODIFIEE', 'Le client a répondu entre-temps. Relisez le dossier.');
    }
    return absence;
  }
}
