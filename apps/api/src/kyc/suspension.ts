import { StatutKyc } from '@bougna/shared';
import type { HistoriqueStatut, Prisma } from '../generated/prisma/client';

/**
 * Suspension en cours du loueur, ou null. Sans auteur, elle vient du contrôle
 * automatique des échéances (pièce expirée) ; avec un auteur, c'est une sanction :
 * décision d'un agent ou trop d'annulations.
 */
export async function suspensionKyc(
  tx: Prisma.TransactionClient,
  utilisateurId: string,
): Promise<HistoriqueStatut | null> {
  const derniere = await tx.historiqueStatut.findFirst({
    where: { entite: 'UTILISATEUR_KYC', entiteId: utilisateurId },
    orderBy: { date: 'desc' },
  });
  return derniere?.nouveauStatut === StatutKyc.SUSPENDU ? derniere : null;
}
