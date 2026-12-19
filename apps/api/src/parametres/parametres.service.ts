import { Injectable } from '@nestjs/common';
import type { Parametres, ReponseParametre } from '@bougna/shared';
import { introuvable, invalide } from '../commun/erreurs';
import type { Agent } from '../commun/requete';
import { journaliser } from '../commun/tracabilite';
import { lireParametres } from '../domaine/parametres';
import type { Parametre, Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

function presenter({ cle, valeur, type, description, updatedAt }: Parametre): ReponseParametre {
  return { cle, valeur, type, description, modifieLe: updatedAt.toISOString() };
}

@Injectable()
export class ParametresService {
  constructor(private readonly prisma: PrismaService) {}

  /** Relus à chaque appel : un changement du back-office s'applique aussitôt. */
  async lire(tx: Prisma.TransactionClient = this.prisma): Promise<Parametres> {
    return lireParametres(await tx.parametre.findMany());
  }

  async lister(): Promise<ReponseParametre[]> {
    const parametres = await this.prisma.parametre.findMany({ orderBy: { cle: 'asc' } });
    return parametres.map(presenter);
  }

  /** Contrôle l'ensemble des paramètres : une valeur invalide bloquerait toute l'API. */
  async modifier(cle: string, valeur: string, agent: Agent): Promise<ReponseParametre> {
    const modifie = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT cle FROM parametre ORDER BY cle FOR UPDATE`;
      const lignes = await tx.parametre.findMany();
      const ancien = lignes.find((ligne) => ligne.cle === cle);
      if (!ancien) throw introuvable('Paramètre introuvable.');
      const nouvelles = lignes.map((ligne) => (ligne.cle === cle ? { ...ligne, valeur } : ligne));
      try {
        lireParametres(nouvelles);
      } catch (erreur) {
        throw invalide('PARAMETRE_INVALIDE', 'Cette valeur est invalide.', {
          raison: erreur instanceof Error ? erreur.message : String(erreur),
        });
      }
      await journaliser(tx, {
        acteurId: agent.id,
        action: 'PARAMETRE_MODIFIE',
        entite: 'parametre',
        entiteId: cle,
        avant: { valeur: ancien.valeur },
        apres: { valeur },
        ip: agent.ip,
      });
      return tx.parametre.update({ where: { cle }, data: { valeur, modifieParId: agent.id } });
    });
    return presenter(modifie);
  }
}
