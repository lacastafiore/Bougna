import { StatutPaiement } from '@bougna/shared';
import { historiserStatut } from '../commun/tracabilite';
import { TRANSITIONS_PAIEMENT, verifierTransition } from '../domaine/transitions';
import type { Prisma } from '../generated/prisma/client';

/** Liste identique à celle de l'index paiement_en_cours_key. */
export const PAIEMENT_EN_COURS: readonly StatutPaiement[] = [
  StatutPaiement.INITIE,
  StatutPaiement.EN_ATTENTE_CONFIRMATION,
];

/** Change le statut et l'historise ; l'auteur est toujours le système. */
export async function changerStatutPaiement(
  tx: Prisma.TransactionClient,
  { id, statut: ancien }: { id: string; statut: StatutPaiement },
  nouveau: StatutPaiement,
  champs: Prisma.PaiementUncheckedUpdateInput = {},
): Promise<void> {
  verifierTransition(TRANSITIONS_PAIEMENT, ancien, nouveau);
  await tx.paiement.update({ where: { id }, data: { ...champs, statut: nouveau } });
  await historiserStatut(tx, {
    entite: 'PAIEMENT',
    entiteId: id,
    ancienStatut: ancien,
    nouveauStatut: nouveau,
  });
}
