import { Injectable, Logger } from '@nestjs/common';
import {
  type FiltreRemboursements,
  type ReponsePaginee,
  type ReponseRemboursement,
  type ReponseRemboursementAdmin,
  StatutPaiement,
  StatutRemboursement,
} from '@bougna/shared';
import { conflit, introuvable } from '../commun/erreurs';
import { formaterMontant } from '../commun/format';
import type { Agent } from '../commun/requete';
import { historiserStatut, journaliser } from '../commun/tracabilite';
import { TRANSITIONS_REMBOURSEMENT, verifierTransition } from '../domaine/transitions';
import type { Paiement, Prisma, Remboursement } from '../generated/prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { ParametresService } from '../parametres/parametres.service';
import { PrismaService } from '../prisma/prisma.service';
import { changerStatutPaiement } from './paiement';
import { PaymentProvider, type ResultatTransfert } from './prestataire';
import {
  filtreEchecsDefinitifs,
  filtreReprises,
  type ModeReprise,
  peutReprendre,
} from './reprises';

export function presenterRemboursement(remboursement: Remboursement): ReponseRemboursement {
  const { id, montant, motif, statut, tentatives, createdAt } = remboursement;
  return { id, montant, motif, statut, tentatives, date: createdAt.toISOString() };
}

/**
 * Remboursements automatiques. Demandés dans la transaction métier, ils sont
 * exécutés après : le prestataire n'est jamais appelé sous verrou.
 */
@Injectable()
export class RemboursementsService {
  private readonly logger = new Logger('Remboursements');

  constructor(
    private readonly prisma: PrismaService,
    private readonly prestataire: PaymentProvider,
    private readonly parametres: ParametresService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Un paiement n'est remboursé qu'une fois : la clé unique le garantit. */
  async demander(
    tx: Prisma.TransactionClient,
    paiement: Paiement,
    montant: number,
    motif: string,
  ): Promise<string> {
    if (montant > paiement.montant) throw new RangeError('Remboursement supérieur au paiement');
    const { id } = await tx.remboursement.create({
      data: { paiementId: paiement.id, montant, motif, idempotencyKey: `paiement:${paiement.id}` },
    });
    await historiserStatut(tx, {
      entite: 'REMBOURSEMENT',
      entiteId: id,
      ancienStatut: null,
      nouveauStatut: StatutRemboursement.DEMANDE,
    });
    return id;
  }

  /** Rembourse tout ou partie du paiement encaissé d'une réservation. */
  async demanderPourReservation(
    tx: Prisma.TransactionClient,
    reservationId: string,
    montant: number,
    motif: string,
  ): Promise<string | undefined> {
    if (montant === 0) return undefined;
    const paiement = await tx.paiement.findFirst({
      where: { reservationId, statut: StatutPaiement.REUSSI, remboursements: { none: {} } },
    });
    if (!paiement) throw new Error(`Réservation ${reservationId} sans paiement à rembourser`);
    return this.demander(tx, paiement, montant, motif);
  }

  /** Ne lève jamais d'erreur : en cas de panne, reprendre() recommence plus tard. */
  async executer(id: string | undefined, mode: ModeReprise = 'automatique'): Promise<void> {
    if (!id) return;
    try {
      const relancesMax = (await this.parametres.lire())['versement.relances_max'];
      const remboursement = await this.commencer(id, mode, relancesMax);
      if (!remboursement) return;
      const { paiement, montant, tentatives } = remboursement;
      const resultat = await this.prestataire.rembourser({
        reference: `${id}-${tentatives}`,
        paiement: { reference: paiement.id, referenceExterne: paiement.referenceExterne },
        montant,
      });
      const echecFinal = await this.terminer(remboursement, resultat, relancesMax);
      if (echecFinal) {
        await this.notifications.alerterFinance({
          operation: `Un remboursement de ${formaterMontant(montant)}, échoué après toutes les relances,`,
          identifiant: id,
        });
      }
    } catch (erreur) {
      this.logger.error(`Remboursement ${id} : ${String(erreur)}`);
    }
  }

  async reprendre(): Promise<void> {
    const relancesMax = (await this.parametres.lire())['versement.relances_max'];
    const aReprendre = await this.prisma.remboursement.findMany({
      where: filtreReprises(StatutRemboursement.DEMANDE, new Date(), relancesMax),
      select: { id: true },
      take: 50,
    });
    for (const { id } of aReprendre) await this.executer(id);
  }

  async compterEchecs(): Promise<number> {
    const relancesMax = (await this.parametres.lire())['versement.relances_max'];
    return this.prisma.remboursement.count({ where: filtreEchecsDefinitifs(relancesMax) });
  }

  async lister({
    statut,
    page,
    limit,
  }: FiltreRemboursements): Promise<ReponsePaginee<ReponseRemboursementAdmin>> {
    const where = { statut, deletedAt: null };
    const [remboursements, total] = await this.prisma.$transaction([
      this.prisma.remboursement.findMany({
        where,
        include: { paiement: { include: { reservation: true } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.remboursement.count({ where }),
    ]);
    return {
      data: remboursements.map((remboursement) => {
        const { id, reference } = remboursement.paiement.reservation;
        return { ...presenterRemboursement(remboursement), reservation: { id, reference } };
      }),
      meta: { page, limit, total },
    };
  }

  /** Relance décidée par la finance, après l'échec des relances automatiques. */
  async relancer(id: string, agent: Agent): Promise<void> {
    const remboursement = await this.prisma.remboursement.findUnique({ where: { id } });
    if (!remboursement) throw introuvable('Remboursement introuvable.');
    if (remboursement.statut !== StatutRemboursement.ECHOUE) {
      throw conflit('RELANCE_IMPOSSIBLE', "Ce remboursement n'est pas en échec.");
    }
    await journaliser(this.prisma, {
      acteurId: agent.id,
      action: 'REMBOURSEMENT_RELANCE',
      entite: 'remboursement',
      entiteId: id,
      ip: agent.ip,
    });
    await this.executer(id, 'manuelle');
  }

  private commencer(id: string, mode: ModeReprise, relancesMax: number) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM remboursement WHERE id = ${id}::uuid FOR NO KEY UPDATE`;
      const remboursement = await tx.remboursement.findUniqueOrThrow({
        where: { id },
        include: { paiement: true },
      });
      if (!peutReprendre(remboursement, new Date(), mode, relancesMax)) return null;
      // Déjà en cours : même tentative, donc même référence chez le prestataire.
      if (remboursement.statut === StatutRemboursement.EN_COURS) {
        await tx.remboursement.update({ where: { id }, data: { updatedAt: new Date() } });
        return remboursement;
      }
      const tentatives = remboursement.tentatives + 1;
      await this.changerStatut(tx, remboursement, StatutRemboursement.EN_COURS, { tentatives });
      return { ...remboursement, tentatives };
    });
  }

  /** Renvoie vrai si c'était la dernière tentative automatique. */
  private terminer(
    { id, montant, paiement, tentatives }: Remboursement & { paiement: Paiement },
    resultat: ResultatTransfert,
    relancesMax: number,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM remboursement WHERE id = ${id}::uuid FOR NO KEY UPDATE`;
      const actuel = await tx.remboursement.findUniqueOrThrow({ where: { id } });
      // Une autre instance a déjà enregistré ce résultat.
      if (actuel.statut !== StatutRemboursement.EN_COURS || actuel.tentatives !== tentatives) {
        return false;
      }
      if (resultat.etat === 'ECHOUE') {
        await this.changerStatut(tx, actuel, StatutRemboursement.ECHOUE, {}, resultat.raison);
        return tentatives > relancesMax;
      }
      const { referenceExterne } = resultat;
      await this.changerStatut(tx, actuel, StatutRemboursement.EFFECTUE, { referenceExterne });
      await changerStatutPaiement(
        tx,
        paiement,
        montant === paiement.montant ? StatutPaiement.REMBOURSE : StatutPaiement.REMBOURSE_PARTIEL,
      );
      return false;
    });
  }

  private async changerStatut(
    tx: Prisma.TransactionClient,
    { id, statut: ancien }: Pick<Remboursement, 'id' | 'statut'>,
    nouveau: StatutRemboursement,
    champs: Prisma.RemboursementUncheckedUpdateInput = {},
    commentaire?: string,
  ): Promise<void> {
    verifierTransition(TRANSITIONS_REMBOURSEMENT, ancien, nouveau);
    await tx.remboursement.update({ where: { id }, data: { ...champs, statut: nouveau } });
    await historiserStatut(tx, {
      entite: 'REMBOURSEMENT',
      entiteId: id,
      ancienStatut: ancien,
      nouveauStatut: nouveau,
      commentaire,
    });
  }
}
