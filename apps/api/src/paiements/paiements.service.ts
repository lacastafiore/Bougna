import type { IncomingHttpHeaders } from 'node:http';
import { Injectable, Logger } from '@nestjs/common';
import {
  type InitiationPaiement,
  ModeReservation,
  type ReponsePaiement,
  StatutPaiement,
  StatutReservation,
} from '@bougna/shared';
import { conflit, introuvable, invalide, nonAuthentifie } from '../commun/erreurs';
import { formaterInstant, formaterMontant } from '../commun/format';
import { journaliser } from '../commun/tracabilite';
import { estPaiementEchu } from '../domaine/disponibilite';
import { ajouterMinutes } from '../domaine/temps';
import type { Paiement, Prisma } from '../generated/prisma/client';
import { type Message, NotificationsService } from '../notifications/notifications.service';
import { ParametresService } from '../parametres/parametres.service';
import { estDoublon, PrismaService } from '../prisma/prisma.service';
import {
  changerStatutReservation,
  expirerImpayee,
  prendreReservation,
  type Reservation,
  variablesReservation,
} from '../reservations/reservation';
import { changerStatutPaiement, PAIEMENT_EN_COURS } from './paiement';
import {
  PaymentProvider,
  type ResultatPaiement,
  SignatureInvalide,
  type WebhookPaiement,
} from './prestataire';
import { RemboursementsService } from './remboursements.service';

/** Un paiement expiré est encore vérifié : l'opérateur a pu débiter le client trop tard. */
const SUIVI_EXPIRES_MINUTES = 24 * 60;
const INTERVALLE_EXPIRES_MINUTES = 60;

/** Ce qui reste à faire une fois la transaction validée. */
interface Suites {
  remboursementId?: string;
  /** Référence de la réservation dont le débit est à signaler à la finance. */
  anomalie?: string;
  messages: Message[];
}

const RIEN: Suites = { messages: [] };

/**
 * Séquence 15.1. Le statut d'un paiement ne vient que du prestataire, par webhook
 * ou par vérification, et passe toujours par appliquer().
 */
@Injectable()
export class PaiementsService {
  private readonly logger = new Logger('Paiements');

  constructor(
    private readonly prisma: PrismaService,
    private readonly prestataire: PaymentProvider,
    private readonly parametres: ParametresService,
    private readonly remboursements: RemboursementsService,
    private readonly notifications: NotificationsService,
  ) {}

  /** US-CLI-06. Une nouvelle tentative est possible après un échec, dans le délai. */
  async initier(
    clientId: string,
    { reservationId, moyen, telephone }: InitiationPaiement,
    cle: string,
  ): Promise<ReponsePaiement> {
    const idempotencyKey = `${clientId}:${cle}`;
    const existant = await this.prisma.paiement.findUnique({ where: { idempotencyKey } });
    if (existant) return this.lire(clientId, existant.id);

    const paiement = await this.creer(clientId, {
      reservationId,
      moyen,
      telephonePayeur: telephone,
      idempotencyKey,
    });
    const { id, montant } = paiement;
    try {
      const { etat, referenceExterne } = await this.prestataire.initier({
        reference: id,
        montant,
        moyen,
        telephone,
      });
      if (etat === 'ECHOUE') await this.appliquer(id, { etat, montant, referenceExterne });
      else await this.noterEnvoi(paiement, referenceExterne);
    } catch (erreur) {
      // Le prestataire a peut-être reçu la demande : la vérification tranchera.
      this.logger.error(`Envoi du paiement ${id} : ${String(erreur)}`);
    }
    return this.lire(clientId, id);
  }

  async lire(clientId: string, id: string): Promise<ReponsePaiement> {
    const paiement = await this.prisma.paiement.findFirst({
      where: { id, deletedAt: null, reservation: { clientId } },
      include: { reservation: true },
    });
    if (!paiement) throw introuvable('Paiement introuvable.');
    const { reservationId, moyen, montant, statut, reservation } = paiement;
    return {
      id,
      reservationId,
      moyen,
      montant,
      statut,
      statutReservation: reservation.statut,
      expireLe: reservation.expireLe?.toISOString() ?? null,
    };
  }

  /** La même notification reçue plusieurs fois n'est traitée qu'une fois (15.1). */
  async recevoirWebhook(corps: Buffer, entetes: IncomingHttpHeaders): Promise<void> {
    const { idEvenement, reference, ...resultat } = this.lireWebhook(corps, entetes);
    const unique = { prestataire: this.prestataire.nom, idEvenement };
    const payload = { reference, ...resultat };
    await this.prisma.webhookRecu.createMany({
      data: [{ ...unique, payload }],
      skipDuplicates: true,
    });
    const recu = await this.prisma.webhookRecu.findUniqueOrThrow({
      where: { prestataire_idEvenement: unique },
    });
    if (recu.traiteLe) return;
    await this.appliquer(reference, resultat, payload);
    await this.prisma.webhookRecu.update({
      where: { id: recu.id },
      data: { traiteLe: new Date() },
    });
  }

  /** Sans webhook après 3 min, interroge le prestataire (15.1). */
  async verifierEnAttente(): Promise<void> {
    const maintenant = new Date();
    const attente = (await this.parametres.lire())['paiement.polling_apres_minutes'];
    const paiements = await this.prisma.paiement.findMany({
      where: {
        deletedAt: null,
        OR: [
          {
            statut: { in: [...PAIEMENT_EN_COURS] },
            date: { lte: ajouterMinutes(maintenant, -attente) },
          },
          {
            statut: StatutPaiement.EXPIRE,
            date: { gte: ajouterMinutes(maintenant, -SUIVI_EXPIRES_MINUTES) },
            OR: [
              { verifieLe: null },
              { verifieLe: { lte: ajouterMinutes(maintenant, -INTERVALLE_EXPIRES_MINUTES) } },
            ],
          },
        ],
      },
      orderBy: { date: 'asc' },
      take: 100,
    });
    for (const { id, referenceExterne } of paiements) {
      try {
        const resultat = await this.prestataire.verifier({ reference: id, referenceExterne });
        await this.prisma.paiement.update({ where: { id }, data: { verifieLe: new Date() } });
        await this.appliquer(id, resultat);
      } catch (erreur) {
        // Un paiement en erreur ne doit pas bloquer les suivants.
        this.logger.error(`Vérification du paiement ${id} : ${String(erreur)}`);
      }
    }
  }

  private lireWebhook(corps: Buffer, entetes: IncomingHttpHeaders): WebhookPaiement {
    try {
      return this.prestataire.lireWebhook(corps, entetes);
    } catch (erreur) {
      if (erreur instanceof SignatureInvalide) {
        this.logger.warn('Webhook refusé : signature invalide');
        throw nonAuthentifie('SIGNATURE_INVALIDE', 'Signature invalide.');
      }
      this.logger.error(`Webhook illisible : ${String(erreur)}`);
      throw invalide('WEBHOOK_INVALIDE', 'Notification illisible.');
    }
  }

  private async creer(
    clientId: string,
    demande: Pick<
      Prisma.PaiementUncheckedCreateInput,
      'reservationId' | 'moyen' | 'telephonePayeur' | 'idempotencyKey'
    >,
  ): Promise<Paiement> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const reservation = await prendreReservation(tx, demande.reservationId, { clientId });
        if (
          reservation.statut === StatutReservation.EXPIREE ||
          estPaiementEchu(reservation, new Date())
        ) {
          throw conflit('RESERVATION_EXPIREE', 'Le délai de paiement est dépassé.');
        }
        if (reservation.statut !== StatutReservation.EN_ATTENTE_PAIEMENT) {
          throw conflit('RESERVATION_NON_PAYABLE', "Cette réservation n'attend pas de paiement.");
        }
        return tx.paiement.create({
          data: {
            ...demande,
            montant: reservation.montantTotal,
            prestataire: this.prestataire.nom,
          },
        });
      });
    } catch (erreur) {
      if (!estDoublon(erreur)) throw erreur;
      throw conflit('PAIEMENT_EN_COURS', 'Un paiement est déjà en cours sur votre téléphone.');
    }
  }

  /** Le webhook a pu arriver avant cette réponse : on ne revient pas en arrière. */
  private async noterEnvoi(
    { id, reservationId }: Paiement,
    referenceExterne: string | null,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await prendreReservation(tx, reservationId);
      const paiement = await tx.paiement.findUniqueOrThrow({ where: { id } });
      if (paiement.statut === StatutPaiement.INITIE) {
        await changerStatutPaiement(tx, paiement, StatutPaiement.EN_ATTENTE_CONFIRMATION, {
          referenceExterne,
        });
      } else if (!paiement.referenceExterne) {
        await tx.paiement.update({ where: { id }, data: { referenceExterne } });
      }
    });
  }

  /** Enregistre le résultat donné par le prestataire. Rejouable sans effet. */
  private async appliquer(
    paiementId: string,
    resultat: ResultatPaiement,
    payloadWebhook?: Prisma.InputJsonObject,
  ): Promise<void> {
    if (resultat.etat === 'EN_ATTENTE') return;
    const connu = await this.prisma.paiement.findUnique({ where: { id: paiementId } });
    if (!connu) throw introuvable('Paiement inconnu.');

    const suites = await this.prisma.$transaction(async (tx): Promise<Suites> => {
      const reservation = await prendreReservation(tx, connu.reservationId);
      const paiement = await tx.paiement.findUniqueOrThrow({ where: { id: paiementId } });
      const champs = {
        ...(resultat.referenceExterne ? { referenceExterne: resultat.referenceExterne } : {}),
        ...(payloadWebhook ? { payloadWebhook } : {}),
      };
      return resultat.etat === 'REUSSI'
        ? this.encaisser(tx, reservation, paiement, resultat, champs)
        : this.echouer(tx, reservation, paiement, champs);
    });
    await this.remboursements.executer(suites.remboursementId);
    for (const message of suites.messages) await this.notifications.transmettre(message);
    if (suites.anomalie) {
      await this.notifications.alerterFinance({
        operation: 'Un débit qui ne correspond pas à la réservation',
        identifiant: suites.anomalie,
      });
    }
  }

  private async echouer(
    tx: Prisma.TransactionClient,
    reservation: Reservation,
    paiement: Paiement,
    champs: Prisma.PaiementUncheckedUpdateInput,
  ): Promise<Suites> {
    if (!PAIEMENT_EN_COURS.includes(paiement.statut)) return RIEN;
    await changerStatutPaiement(tx, paiement, StatutPaiement.ECHOUE, champs);
    return {
      messages: [[reservation.clientId, 'PAIEMENT_ECHOUE', variablesReservation(reservation)]],
    };
  }

  private async encaisser(
    tx: Prisma.TransactionClient,
    reservation: Reservation,
    paiement: Paiement,
    resultat: ResultatPaiement,
    champs: Prisma.PaiementUncheckedUpdateInput,
  ): Promise<Suites> {
    const { montant, referenceExterne } = resultat;
    const incoherent =
      montant !== paiement.montant ||
      (paiement.referenceExterne !== null &&
        referenceExterne !== null &&
        paiement.referenceExterne !== referenceExterne);
    // Un paiement annoncé échoué, puis réussi, est lui aussi à examiner.
    if (incoherent || paiement.statut === StatutPaiement.ECHOUE) {
      const nouvelle = await this.noterAnomalie(tx, paiement, resultat);
      return { anomalie: nouvelle ? reservation.reference : undefined, messages: [] };
    }
    const attendu =
      PAIEMENT_EN_COURS.includes(paiement.statut) || paiement.statut === StatutPaiement.EXPIRE;
    if (!attendu) return RIEN;
    await changerStatutPaiement(tx, paiement, StatutPaiement.REUSSI, champs);

    const { clientId, loueurId, statut, modeReservation, dateDebut } = reservation;
    const maintenant = new Date();
    const variables = { ...variablesReservation(reservation), montant: formaterMontant(montant) };
    const echue = estPaiementEchu(reservation, maintenant);
    if (echue) await expirerImpayee(tx, reservation);
    if (echue || statut !== StatutReservation.EN_ATTENTE_PAIEMENT) {
      // Arbitrage ÉTAPE 3 : débit confirmé trop tard, ou en double.
      const motif = 'Paiement confirmé trop tard ou en double';
      return {
        remboursementId: await this.remboursements.demander(tx, paiement, montant, motif),
        messages: [[clientId, 'PAIEMENT_TARDIF', variables]],
      };
    }

    if (modeReservation === ModeReservation.INSTANTANEE) {
      await changerStatutReservation(tx, reservation, StatutReservation.CONFIRMEE, {
        commentaire: 'Paiement reçu',
      });
      return {
        messages: [
          [clientId, 'RESERVATION_CONFIRMEE', variables],
          [loueurId, 'RESERVATION_RECUE', variables],
        ],
      };
    }

    const regles = await this.parametres.lire(tx);
    const limite = ajouterMinutes(maintenant, regles['reservation.delai_reponse_loueur_minutes']);
    // Le loueur ne peut plus accepter une location qui aurait déjà commencé.
    const reponseLoueurAvant = limite < dateDebut ? limite : dateDebut;
    await changerStatutReservation(tx, reservation, StatutReservation.EN_ATTENTE_LOUEUR, {
      commentaire: 'Paiement reçu',
      champs: { reponseLoueurAvant },
    });
    const echeance = formaterInstant(reponseLoueurAvant);
    return {
      messages: [
        [clientId, 'PAIEMENT_REUSSI', { ...variables, echeance }],
        [loueurId, 'NOUVELLE_DEMANDE', { ...variables, echeance }],
      ],
    };
  }

  /** Renvoie faux si ce paiement a déjà été signalé. */
  private async noterAnomalie(
    tx: Prisma.TransactionClient,
    { id, montant, statut }: Paiement,
    resultat: ResultatPaiement,
  ): Promise<boolean> {
    const anomalie = { entite: 'paiement', entiteId: id, action: 'PAIEMENT_INCOHERENT' };
    if ((await tx.journalAudit.count({ where: anomalie })) > 0) return false;
    this.logger.error(`Paiement ${id} incohérent : à examiner par la finance`);
    await journaliser(tx, {
      ...anomalie,
      acteurId: null,
      avant: { montant, statut },
      apres: { ...resultat },
    });
    return true;
  }
}
