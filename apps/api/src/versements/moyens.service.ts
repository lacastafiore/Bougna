import { Injectable } from '@nestjs/common';
import type { MoyenEncaissementSaisi, ReponseMoyenEncaissement } from '@bougna/shared';
import { ChiffrementService } from '../commun/chiffrement';
import { conflit, introuvable } from '../commun/erreurs';
import { journaliser, verrouillerUtilisateur } from '../commun/tracabilite';
import type { MoyenEncaissement, Prisma } from '../generated/prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

const MOYENS_MAX = 5;

export function presenterMoyen(moyen: MoyenEncaissement): ReponseMoyenEncaissement {
  const { id, type, titulaire, numeroMasque, estDefaut } = moyen;
  return { id, type, titulaire, numeroMasque, estDefaut };
}

/**
 * US-LOU-06. Le numéro est chiffré et jamais renvoyé. Toute modification est
 * journalisée et notifiée : c'est le signe d'un compte volé.
 */
@Injectable()
export class MoyensService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly chiffrement: ChiffrementService,
    private readonly notifications: NotificationsService,
  ) {}

  async lister(loueurId: string): Promise<ReponseMoyenEncaissement[]> {
    const moyens = await this.prisma.moyenEncaissement.findMany({
      where: { loueurId, deletedAt: null },
      orderBy: [{ estDefaut: 'desc' }, { createdAt: 'desc' }],
    });
    return moyens.map(presenterMoyen);
  }

  /** Le premier moyen déclaré reçoit les versements. */
  async ajouter(
    loueurId: string,
    { type, titulaire, numero }: MoyenEncaissementSaisi,
    ip: string,
  ): Promise<ReponseMoyenEncaissement> {
    const moyen = await this.modifier(loueurId, 'AJOUTE', ip, async (tx) => {
      const existants = await tx.moyenEncaissement.count({ where: { loueurId, deletedAt: null } });
      if (existants >= MOYENS_MAX) {
        throw conflit('TROP_DE_MOYENS', `${MOYENS_MAX} moyens d'encaissement au maximum.`);
      }
      return tx.moyenEncaissement.create({
        data: {
          loueurId,
          type,
          titulaire,
          numeroChiffre: this.chiffrement.chiffrer(numero, loueurId),
          numeroMasque: `•••• ${numero.slice(-4)}`,
          estDefaut: existants === 0,
        },
      });
    });
    return presenterMoyen(moyen);
  }

  async choisir(loueurId: string, id: string, ip: string): Promise<void> {
    await this.modifier(loueurId, 'CHOISI', ip, async (tx) => {
      await this.trouver(tx, loueurId, id);
      await tx.moyenEncaissement.updateMany({
        where: { loueurId, estDefaut: true },
        data: { estDefaut: false },
      });
      return tx.moyenEncaissement.update({ where: { id }, data: { estDefaut: true } });
    });
  }

  /** Les versements déjà lancés gardent leur moyen ; le plus récent devient celui par défaut. */
  async supprimer(loueurId: string, id: string, ip: string): Promise<void> {
    await this.modifier(loueurId, 'SUPPRIME', ip, async (tx) => {
      const { estDefaut } = await this.trouver(tx, loueurId, id);
      const supprime = await tx.moyenEncaissement.update({
        where: { id },
        data: { deletedAt: new Date(), estDefaut: false },
      });
      const suivant = await tx.moyenEncaissement.findFirst({
        where: { loueurId, deletedAt: null },
        orderBy: { createdAt: 'desc' },
      });
      if (estDefaut && suivant) {
        await tx.moyenEncaissement.update({
          where: { id: suivant.id },
          data: { estDefaut: true },
        });
      }
      return supprime;
    });
  }

  private async modifier(
    loueurId: string,
    operation: 'AJOUTE' | 'CHOISI' | 'SUPPRIME',
    ip: string,
    action: (tx: Prisma.TransactionClient) => Promise<MoyenEncaissement>,
  ): Promise<MoyenEncaissement> {
    const moyen = await this.prisma.$transaction(async (tx) => {
      await verrouillerUtilisateur(tx, loueurId);
      const modifie = await action(tx);
      const { id, type, numeroMasque } = modifie;
      await journaliser(tx, {
        acteurId: loueurId,
        action: `MOYEN_ENCAISSEMENT_${operation}`,
        entite: 'moyen_encaissement',
        entiteId: id,
        apres: { type, numeroMasque },
        ip,
      });
      return modifie;
    });
    await this.notifications.notifier(loueurId, 'MOYEN_ENCAISSEMENT_MODIFIE', {
      operation: { AJOUTE: 'ajouté', CHOISI: 'choisi par défaut', SUPPRIME: 'supprimé' }[operation],
      numero: moyen.numeroMasque,
    });
    return moyen;
  }

  private async trouver(
    tx: Prisma.TransactionClient,
    loueurId: string,
    id: string,
  ): Promise<MoyenEncaissement> {
    const moyen = await tx.moyenEncaissement.findFirst({
      where: { id, loueurId, deletedAt: null },
    });
    if (!moyen) throw introuvable("Moyen d'encaissement introuvable.");
    return moyen;
  }
}
