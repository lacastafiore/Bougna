import { Injectable } from '@nestjs/common';
import type { CreationMarque, ModificationMarque, ReponseMarque } from '@bougna/shared';
import { conflit, introuvable } from '../commun/erreurs';
import type { Agent } from '../commun/requete';
import { journaliser } from '../commun/tracabilite';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

const choix = {
  id: true,
  nom: true,
  actif: true,
  _count: { select: { vehicules: { where: { deletedAt: null } } } },
} satisfies Prisma.MarqueSelect;

const presenter = ({
  _count,
  ...marque
}: Prisma.MarqueGetPayload<{ select: typeof choix }>): ReponseMarque => ({
  ...marque,
  nbAnnonces: _count.vehicules,
});

/**
 * Liste des marques proposées aux loueurs. Une marque ne se supprime pas : masquée,
 * elle n'est plus proposée, mais ses annonces la gardent. La renommer corrige ses
 * annonces (clé étrangère en cascade).
 */
@Injectable()
export class MarquesService {
  constructor(private readonly prisma: PrismaService) {}

  async lister(): Promise<ReponseMarque[]> {
    const marques = await this.prisma.marque.findMany({
      where: { deletedAt: null },
      select: choix,
    });
    return marques.map(presenter).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  }

  ajouter({ nom }: CreationMarque, agent: Agent): Promise<ReponseMarque> {
    return this.enregistrer(async (tx) => {
      const marque = await tx.marque.create({ data: { nom }, select: choix });
      await journaliser(tx, {
        acteurId: agent.id,
        action: 'MARQUE_AJOUTEE',
        entite: 'marque',
        entiteId: marque.id,
        apres: { nom },
        ip: agent.ip,
      });
      return marque;
    });
  }

  modifier(id: string, saisie: ModificationMarque, agent: Agent): Promise<ReponseMarque> {
    return this.enregistrer(async (tx) => {
      const avant = await tx.marque.findFirst({ where: { id, deletedAt: null }, select: choix });
      if (!avant) throw introuvable('Marque introuvable.');
      const marque = await tx.marque.update({ where: { id }, data: saisie, select: choix });
      await journaliser(tx, {
        acteurId: agent.id,
        action: 'MARQUE_MODIFIEE',
        entite: 'marque',
        entiteId: id,
        avant: { nom: avant.nom, actif: avant.actif },
        apres: { nom: marque.nom, actif: marque.actif },
        ip: agent.ip,
      });
      return marque;
    });
  }

  private async enregistrer(
    action: (
      tx: Prisma.TransactionClient,
    ) => Promise<Prisma.MarqueGetPayload<{ select: typeof choix }>>,
  ): Promise<ReponseMarque> {
    try {
      return presenter(await this.prisma.$transaction(action));
    } catch (erreur) {
      // Nom déjà pris, sans tenir compte des majuscules (marque_nom_minuscule_key).
      if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === 'P2002') {
        throw conflit('MARQUE_EXISTANTE', 'Cette marque est déjà dans la liste.');
      }
      throw erreur;
    }
  }
}
