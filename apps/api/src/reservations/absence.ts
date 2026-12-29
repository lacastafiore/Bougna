import type { StatutAbsence } from '@bougna/shared';
import { historiserStatut } from '../commun/tracabilite';
import { TRANSITIONS_ABSENCE, verifierTransition } from '../domaine/transitions';
import type { Prisma } from '../generated/prisma/client';

/** Seul endroit où une déclaration change de statut. La réservation est déjà verrouillée. */
export async function changerStatutAbsence(
  tx: Prisma.TransactionClient,
  { id, statut: ancien }: { id: string; statut: StatutAbsence },
  nouveau: StatutAbsence,
  { auteurId, motif }: { auteurId?: string; motif?: string } = {},
): Promise<void> {
  verifierTransition(TRANSITIONS_ABSENCE, ancien, nouveau);
  await tx.absence.update({
    where: { id },
    data: { statut: nouveau, decideeLe: new Date(), decideeParId: auteurId, motif },
  });
  await historiserStatut(tx, {
    entite: 'ABSENCE',
    entiteId: id,
    ancienStatut: ancien,
    nouveauStatut: nouveau,
    auteurId,
    commentaire: motif,
  });
}

/** Le client est venu, ou la réservation est annulée : il n'y a plus rien à décider. */
export async function classerAbsence(
  tx: Prisma.TransactionClient,
  reservationId: string,
): Promise<void> {
  const ouverte = await tx.absence.findFirst({ where: { reservationId, statut: 'DECLAREE' } });
  if (ouverte) await changerStatutAbsence(tx, ouverte, 'SANS_SUITE');
}
