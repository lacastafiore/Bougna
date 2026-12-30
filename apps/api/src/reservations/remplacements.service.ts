import { Injectable } from '@nestjs/common';
import {
  ModeReservation,
  type ReponseReservation,
  schemaPolitiqueAnnulation,
  StatutPaiement,
  StatutRemplacement,
  StatutReservation,
} from '@bougna/shared';
import { conflit } from '../commun/erreurs';
import { formaterMontant } from '../commun/format';
import { verrouillerVehicule } from '../commun/tracabilite';
import { remboursementIntegral } from '../domaine/annulation';
import type { Prisma } from '../generated/prisma/client';
import { type Message, NotificationsService } from '../notifications/notifications.service';
import { RemboursementsService } from '../paiements/remboursements.service';
import { ParametresService } from '../parametres/parametres.service';
import { estChevauchement, PrismaService } from '../prisma/prisma.service';
import { nomVehicule } from '../vehicules/annonce';
import { RechercheService } from '../vehicules/recherche.service';
import { exigerOuvert } from './autres-vehicules.service';
import { changerStatutRemplacement } from './remplacement';
import {
  changerStatutReservation,
  prendreReservation,
  type Reservation,
  trouverReservation,
  variablesReservation,
} from './reservation';
import { ReservationsService } from './reservations.service';

const indisponible = () =>
  conflit(
    'VEHICULE_INDISPONIBLE',
    "Ce véhicule vient d'être réservé. Choisissez-en un autre, ou demandez votre remboursement.",
  );

/**
 * Une réservation n'aura pas lieu par la faute du loueur ou de Bougna : le client
 * choisit un autre véhicule, payé avec l'argent déjà reçu, ou il est remboursé.
 */
@Injectable()
export class RemplacementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly parametres: ParametresService,
    private readonly recherche: RechercheService,
    private readonly reservations: ReservationsService,
    private readonly remboursements: RemboursementsService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Confirme aussitôt le véhicule choisi : même prix, même paiement, nouveau loueur
   * destinataire. Ordre des verrous : véhicule, réservation, puis client.
   */
  async choisir(clientId: string, id: string, vehiculeId: string): Promise<ReponseReservation> {
    const regles = await this.parametres.lire();
    try {
      const { nouvelleId, sansSuite } = await this.prisma.$transaction(async (tx) => {
        await verrouillerVehicule(tx, vehiculeId);
        const ancienne = await prendreReservation(tx, id, { clientId });
        const { remplacement, montantTotal, dateDebut: debut, dateFin: fin } = ancienne;
        exigerOuvert(remplacement);
        const maintenant = new Date();
        await this.reservations.libererEchues(tx, vehiculeId, maintenant);
        const propose = vehiculeId === remplacement.vehiculeProposeId;
        const { annonce, prix } = await this.recherche.evaluer(
          tx,
          vehiculeId,
          { debut, fin },
          maintenant,
          // Le loueur sait déjà pour quand il propose son véhicule.
          propose ? { ...regles, 'reservation.prevenance_minutes': 0 } : regles,
        );
        const memeOffre =
          annonce.modeReservation === ModeReservation.INSTANTANEE &&
          prix.montantTotal === montantTotal &&
          vehiculeId !== ancienne.vehiculeId;
        if (!propose && !memeOffre) {
          throw conflit('REMPLACEMENT_IMPOSSIBLE', 'Ce véhicule ne peut pas remplacer le vôtre.');
        }
        await this.reservations.controlerClient(tx, clientId, annonce, debut, regles);

        const lieu = [annonce.zone?.nom, annonce.ville.nom].filter(Boolean).join(', ');
        const nouvelleId = await this.reservations.enregistrer(tx, {
          clientId,
          annonce,
          periode: { debut, fin },
          prix: ancienne,
          lieuPrise: lieu,
          lieuRetour: lieu,
          // Celles que le client a acceptées en payant.
          conditions: {
            politiqueAnnulation: schemaPolitiqueAnnulation.parse(ancienne.politiqueAnnulation),
            plafondRetenue: ancienne.plafondRetenue,
          },
          modeReservation: ModeReservation.INSTANTANEE,
          regles,
        });
        await this.deplacerPaiement(tx, ancienne, nouvelleId);
        await changerStatutReservation(
          tx,
          { id: nouvelleId, statut: StatutReservation.EN_ATTENTE_PAIEMENT },
          StatutReservation.CONFIRMEE,
          {
            auteurId: clientId,
            commentaire: `Remplace ${ancienne.reference}, avec le même paiement`,
          },
        );
        await changerStatutRemplacement(tx, remplacement, StatutRemplacement.CHOISI, {
          auteurId: clientId,
          nouvelleReservationId: nouvelleId,
        });
        return { nouvelleId, sansSuite: propose ? null : this.messageSansSuite(ancienne) };
      });
      const nouvelle = await trouverReservation(this.prisma, nouvelleId);
      const variables = variablesReservation(nouvelle);
      await this.notifications.notifier(clientId, 'RESERVATION_CONFIRMEE', variables);
      await this.notifications.notifier(nouvelle.loueurId, 'RESERVATION_RECUE', variables);
      if (sansSuite) await this.notifications.transmettre(sansSuite);
      return await this.reservations.lire(clientId, nouvelleId);
    } catch (erreur) {
      if (estChevauchement(erreur)) throw indisponible();
      throw erreur;
    }
  }

  /** Le client préfère être remboursé sans attendre. */
  async renoncer(clientId: string, id: string): Promise<void> {
    await this.reservations.agir(id, { clientId }, async (tx, reservation) => {
      exigerOuvert(reservation.remplacement);
      return this.rembourser(tx, reservation, clientId);
    });
  }

  /** Aucun choix à temps : remboursement automatique. Sans effet si le client a choisi. */
  async expirer(id: string): Promise<void> {
    await this.reservations.agir(id, {}, async (tx, reservation) => {
      const { remplacement } = reservation;
      const echu =
        remplacement?.statut === StatutRemplacement.OUVERT && remplacement.expireLe <= new Date();
      return echu ? this.rembourser(tx, reservation) : { messages: [] };
    });
  }

  private async rembourser(
    tx: Prisma.TransactionClient,
    reservation: Reservation,
    auteurId?: string,
  ): Promise<{ remboursementId?: string; messages: Message[] }> {
    const { id, remplacement, montantTotal, clientId, motifAnnulation } = reservation;
    if (!remplacement) return { messages: [] };
    await changerStatutRemplacement(tx, remplacement, StatutRemplacement.REMBOURSE, { auteurId });
    const { montantRembourse, montantLoueur } = remboursementIntegral(montantTotal);
    await tx.reservation.update({
      where: { id },
      data: { montantRembourse, partLoueurAnnulation: montantLoueur },
    });
    const remboursementId = await this.remboursements.demanderPourReservation(
      tx,
      id,
      montantRembourse,
      motifAnnulation ?? 'Aucun autre véhicule choisi',
    );
    const variables = {
      ...variablesReservation(reservation),
      montant: formaterMontant(montantRembourse),
    };
    const sansSuite = this.messageSansSuite(reservation);
    return {
      remboursementId,
      messages: [
        [clientId, 'REMPLACEMENT_REMBOURSE', variables],
        ...(sansSuite ? [sansSuite] : []),
      ],
    };
  }

  /** L'argent encaissé change de réservation, donc de loueur destinataire. */
  private async deplacerPaiement(
    tx: Prisma.TransactionClient,
    { id, reference }: Reservation,
    reservationId: string,
  ): Promise<void> {
    const { count } = await tx.paiement.updateMany({
      where: { reservationId: id, statut: StatutPaiement.REUSSI, remboursements: { none: {} } },
      data: { reservationId },
    });
    if (count !== 1) throw new Error(`Réservation ${reference} : ${count} paiement(s) à déplacer`);
  }

  /** Le loueur qui avait proposé un véhicule apprend qu'il reste libre. */
  private messageSansSuite(reservation: Reservation): Message | null {
    const propose = reservation.remplacement?.vehiculePropose;
    if (!propose) return null;
    const variables = { ...variablesReservation(reservation), vehicule: nomVehicule(propose) };
    return [reservation.loueurId, 'PROPOSITION_SANS_SUITE', variables];
  }
}
