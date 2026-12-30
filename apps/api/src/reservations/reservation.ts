import { StatutReservation, TypeEtatDesLieux } from '@bougna/shared';
import { introuvable } from '../commun/erreurs';
import { formaterInstant } from '../commun/format';
import { verrouillerReservation } from '../commun/tracabilite';
import type { LocationNotee } from '../domaine/avis';
import type { LocationDiscutee } from '../domaine/messagerie';
import { TRANSITIONS_RESERVATION, verifierTransition } from '../domaine/transitions';
import type { EtatDesLieux, Prisma } from '../generated/prisma/client';
import { changerStatutPaiement, PAIEMENT_EN_COURS } from '../paiements/paiement';
import { nomVehicule } from '../vehicules/annonce';
import { classerAbsence } from './absence';

const selectionPartie = {
  id: true,
  prenom: true,
  nom: true,
  telephone: true,
  deletedAt: true,
};

const lienReservation = { id: true, reference: true, loueurId: true };

export const inclusReservation = {
  vehicule: {
    include: {
      ville: true,
      zone: true,
      photos: { where: { deletedAt: null }, orderBy: [{ ordre: 'asc' }, { id: 'asc' }], take: 1 },
      equipements: { include: { equipement: true } },
    },
  },
  client: { select: { ...selectionPartie, noteClient: true, nbAvisClient: true } },
  loueur: {
    select: { ...selectionPartie, loueurProfil: { select: { raisonSociale: true } } },
  },
  etatsDesLieux: {
    where: { deletedAt: null },
    include: {
      photos: { where: { deletedAt: null }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
    },
    orderBy: { type: 'asc' },
  },
  paiements: { where: { deletedAt: null }, orderBy: { date: 'desc' } },
  litiges: {
    where: { deletedAt: null },
    include: {
      messages: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
      photos: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
    },
    orderBy: { createdAt: 'desc' },
  },
  avis: true,
  absences: { orderBy: { createdAt: 'desc' }, take: 1 },
  remplacement: {
    include: {
      vehiculePropose: { select: { id: true, marque: true, modele: true, loueurId: true } },
      nouvelleReservation: { select: lienReservation },
    },
  },
  remplace: { include: { reservation: { select: lienReservation } } },
  messages: { where: { luLe: null }, select: { auteurId: true } },
  historique: { orderBy: { date: 'desc' }, take: 1, select: { date: true } },
} satisfies Prisma.ReservationInclude;

export type Reservation = Prisma.ReservationGetPayload<{ include: typeof inclusReservation }>;

/** Retour confirmé par le loueur ; null tant que le véhicule n'est pas rendu. */
export const dateRetour = ({
  etatsDesLieux,
}: {
  etatsDesLieux: Pick<EtatDesLieux, 'type' | 'confirmeLoueurLe'>[];
}): Date | null =>
  etatsDesLieux.find(({ type }) => type === TypeEtatDesLieux.RETOUR)?.confirmeLoueurLe ?? null;

/** Ce dont dépend la période des avis. */
export const locationNotee = (
  reservation: Pick<Reservation, 'statut' | 'dateFin'> & {
    etatsDesLieux: Pick<EtatDesLieux, 'type' | 'confirmeLoueurLe'>[];
  },
): LocationNotee => ({
  statut: reservation.statut,
  dateFin: reservation.dateFin,
  retourLe: dateRetour(reservation),
});

/** Ce dont dépend la durée des échanges. */
export const locationDiscutee = (reservation: Reservation): LocationDiscutee => ({
  statut: reservation.statut,
  reponseLoueurAvant: reservation.reponseLoueurAvant,
  dateFin: reservation.dateFin,
  retourLe: dateRetour(reservation),
  statutLe: reservation.historique[0]?.date ?? reservation.createdAt,
});

/** La réservation engage les deux parties : elles peuvent se contacter (US-CLI-07). */
export const STATUTS_CONFIRMES: readonly StatutReservation[] = [
  StatutReservation.CONFIRMEE,
  StatutReservation.EN_COURS,
  StatutReservation.TERMINEE,
  StatutReservation.EN_LITIGE,
];

/** Le loueur ne voit une réservation qu'une fois payée. */
export const accesLoueur = (loueurId: string) =>
  ({
    loueurId,
    NOT: {
      OR: [
        { statut: StatutReservation.EN_ATTENTE_PAIEMENT },
        { statut: StatutReservation.EXPIREE, reponseLoueurAvant: null },
      ],
    },
  }) satisfies Prisma.ReservationWhereInput;

export const accesPartie = (id: string): Prisma.ReservationWhereInput => ({
  OR: [{ clientId: id }, accesLoueur(id)],
});

/** Change le statut et l'historise (section 11). Sans auteur, la décision vient du système. */
export async function changerStatutReservation(
  tx: Prisma.TransactionClient,
  { id, statut: ancien }: { id: string; statut: StatutReservation },
  nouveau: StatutReservation,
  decision: {
    auteurId?: string;
    commentaire?: string;
    champs?: Prisma.ReservationUncheckedUpdateInput;
  } = {},
): Promise<void> {
  verifierTransition(TRANSITIONS_RESERVATION, ancien, nouveau);
  await tx.reservation.update({ where: { id }, data: { ...decision.champs, statut: nouveau } });
  if (ancien === StatutReservation.CONFIRMEE) await classerAbsence(tx, id);
  await tx.reservationHistorique.create({
    data: {
      reservationId: id,
      ancienStatut: ancien,
      nouveauStatut: nouveau,
      auteurId: decision.auteurId,
      commentaire: decision.commentaire,
    },
  });
}

/** RG-05 : libère le créneau et clôt les paiements restés sans réponse. */
export async function expirerImpayee(
  tx: Prisma.TransactionClient,
  reservation: { id: string; statut: StatutReservation },
  decision: { auteurId?: string; commentaire: string } = {
    commentaire: 'Délai de paiement dépassé',
  },
): Promise<void> {
  await changerStatutReservation(tx, reservation, StatutReservation.EXPIREE, decision);
  const paiements = await tx.paiement.findMany({
    where: { reservationId: reservation.id, statut: { in: [...PAIEMENT_EN_COURS] } },
  });
  for (const paiement of paiements) await changerStatutPaiement(tx, paiement, 'EXPIRE');
}

export async function trouverReservation(
  tx: Prisma.TransactionClient,
  id: string,
  acces: Prisma.ReservationWhereInput = {},
): Promise<Reservation> {
  const reservation = await tx.reservation.findFirst({
    where: { AND: [{ id, deletedAt: null }, acces] },
    include: inclusReservation,
  });
  if (!reservation) throw introuvable('Réservation introuvable.');
  return reservation;
}

/** Verrouille puis relit la réservation : ce qui a été lu avant ne compte pas. */
export async function prendreReservation(
  tx: Prisma.TransactionClient,
  id: string,
  acces: Prisma.ReservationWhereInput = {},
): Promise<Reservation> {
  await verrouillerReservation(tx, id);
  return trouverReservation(tx, id, acces);
}

/** Variables communes aux messages de réservation ; l'identifiant sert au lien. */
export function variablesReservation(reservation: {
  id: string;
  reference: string;
  dateDebut: Date;
  dateFin: Date;
  vehicule: { marque: string; modele: string };
}) {
  return {
    reservation_id: reservation.id,
    reference: reservation.reference,
    vehicule: nomVehicule(reservation.vehicule),
    date_debut: formaterInstant(reservation.dateDebut),
    date_fin: formaterInstant(reservation.dateFin),
  };
}
