import type { StatutRemplacement } from '@bougna/shared';
import { historiserStatut } from '../commun/tracabilite';
import { TRANSITIONS_REMPLACEMENT, verifierTransition } from '../domaine/transitions';
import type { Prisma, Remplacement } from '../generated/prisma/client';

/** Ce que le client pourra choisir, établi avant de mettre fin à la réservation. */
export interface Ouverture {
  expireLe: Date;
  vehiculeProposeId: string | null;
}

/** Garde le paiement chez Bougna le temps du choix. La réservation est déjà verrouillée. */
export async function ouvrirRemplacement(
  tx: Prisma.TransactionClient,
  reservationId: string,
  ouverture: Ouverture,
  auteurId?: string,
): Promise<void> {
  const { id } = await tx.remplacement.create({ data: { reservationId, ...ouverture } });
  await historiserStatut(tx, {
    entite: 'REMPLACEMENT',
    entiteId: id,
    ancienStatut: null,
    nouveauStatut: 'OUVERT',
    auteurId,
  });
}

/** Seul endroit où un remplacement change de statut, réservation d'origine verrouillée. */
export async function changerStatutRemplacement(
  tx: Prisma.TransactionClient,
  { id, statut: ancien }: Pick<Remplacement, 'id' | 'statut'>,
  nouveau: StatutRemplacement,
  { auteurId, nouvelleReservationId }: { auteurId?: string; nouvelleReservationId?: string } = {},
): Promise<void> {
  verifierTransition(TRANSITIONS_REMPLACEMENT, ancien, nouveau);
  await tx.remplacement.update({ where: { id }, data: { statut: nouveau, nouvelleReservationId } });
  await historiserStatut(tx, {
    entite: 'REMPLACEMENT',
    entiteId: id,
    ancienStatut: ancien,
    nouveauStatut: nouveau,
    auteurId,
  });
}
