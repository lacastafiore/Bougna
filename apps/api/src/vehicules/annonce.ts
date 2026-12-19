import { OrigineSuspension, StatutAnnonce, StatutReservation } from '@bougna/shared';
import { versJour } from '../commun/dates';
import { historiserStatut } from '../commun/tracabilite';
import { STATUTS_BLOQUANTS } from '../domaine/disponibilite';
import type { DocumentVehicule } from '../domaine/eligibilite';
import { TRANSITIONS_ANNONCE, verifierTransition } from '../domaine/transitions';
import type { DocumentKyc, Prisma } from '../generated/prisma/client';

const actif = { deletedAt: null };

export const inclusAnnonce = {
  categorie: true,
  ville: true,
  zone: true,
  photos: { where: actif, orderBy: [{ ordre: 'asc' }, { id: 'asc' }] },
  tarifs: { where: actif },
  equipements: { include: { equipement: true } },
  documents: { where: actif, orderBy: { createdAt: 'desc' } },
} satisfies Prisma.VehiculeInclude;

export type Annonce = Prisma.VehiculeGetPayload<{ include: typeof inclusAnnonce }>;

export const nomVehicule = ({ marque, modele }: { marque: string; modele: string }) =>
  `${marque} ${modele}`;

export function versDocumentVehicule(document: DocumentKyc): DocumentVehicule {
  const { type, statut, dateExpiration } = document;
  return { type, statut, dateExpiration: versJour(dateExpiration) };
}

/** Réservations qui occupent le véhicule ; un délai de paiement échu ne compte plus (RG-05). */
export function reservationsActives(maintenant: Date) {
  return {
    deletedAt: null,
    OR: [
      { statut: { in: STATUTS_BLOQUANTS.filter((s) => s !== 'EN_ATTENTE_PAIEMENT') } },
      {
        statut: StatutReservation.EN_ATTENTE_PAIEMENT,
        OR: [{ expireLe: null }, { expireLe: { gt: maintenant } }],
      },
    ],
  } satisfies Prisma.ReservationWhereInput;
}

/** Change le statut et l'historise. Sans auteur, la décision vient du système. */
export async function changerStatutAnnonce(
  tx: Prisma.TransactionClient,
  { id, statut: ancien }: { id: string; statut: StatutAnnonce },
  nouveau: StatutAnnonce,
  decision: { auteurId?: string; motif?: string; origine?: OrigineSuspension } = {},
): Promise<void> {
  // Bougna peut reprendre la main sur une annonce déjà suspendue par le loueur.
  const reprise =
    ancien === StatutAnnonce.SUSPENDUE &&
    nouveau === ancien &&
    decision.origine === OrigineSuspension.BOUGNA;
  if (!reprise) verifierTransition(TRANSITIONS_ANNONCE, ancien, nouveau);
  await tx.vehicule.update({
    where: { id },
    data: {
      statut: nouveau,
      origineSuspension: decision.origine ?? null,
      motifRefus:
        nouveau === StatutAnnonce.REFUSEE || nouveau === StatutAnnonce.SUSPENDUE
          ? (decision.motif ?? null)
          : null,
    },
  });
  await historiserStatut(tx, {
    entite: 'VEHICULE',
    entiteId: id,
    ancienStatut: ancien,
    nouveauStatut: nouveau,
    auteurId: decision.auteurId,
    commentaire: decision.motif,
  });
}
