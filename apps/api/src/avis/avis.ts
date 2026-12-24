import {
  type AvisDonne,
  type AvisRecu,
  type Parametres,
  type ReponseAvisPublic,
  StatutAvis,
} from '@bougna/shared';
import { finModification, nomPublic } from '../domaine/avis';
import type { Avis, Prisma } from '../generated/prisma/client';

type Texte = Pick<Avis, 'commentaire' | 'statut' | 'motifRejet'>;

/** Visible, donc lu et compté. Publiques ou non, toutes les listes partent de là. */
export const AVIS_VISIBLES = { visibleLe: { not: null } } satisfies Prisma.AvisWhereInput;

export const selectionAuteur = { prenom: true, nom: true, deletedAt: true } as const;

/** Null pour un compte supprimé : l'application affiche « Ancien membre ». */
export const nomAuteur = (auteur: {
  prenom: string;
  nom: string;
  deletedAt: Date | null;
}): string | null => (auteur.deletedAt ? null : nomPublic(auteur));

const publie = (texte: string | null, statut: StatutAvis | null): string | null =>
  statut === StatutAvis.PUBLIE ? texte : null;

const suivre = ({ commentaire, statut, motifRejet }: Texte) =>
  commentaire !== null && statut !== null ? { texte: commentaire, statut, motifRejet } : null;

const notes = ({ id, note, noteVehicule }: Avis) => ({ id, note, noteVehicule });

export function versAvisDonne(avis: Avis, regles: Parametres, maintenant: Date): AvisDonne {
  return {
    ...notes(avis),
    commentaire: suivre(avis),
    modifiableJusquAu: avis.visibleLe
      ? null
      : (finModification(avis, regles, maintenant)?.toISOString() ?? null),
    visible: avis.visibleLe !== null,
    reponse: publie(avis.reponse, avis.reponseStatut),
  };
}

export function versAvisRecu(avis: Avis): AvisRecu {
  return {
    ...notes(avis),
    commentaire: publie(avis.commentaire, avis.statut),
    date: (avis.visibleLe ?? avis.createdAt).toISOString(),
    reponse: suivre({
      commentaire: avis.reponse,
      statut: avis.reponseStatut,
      motifRejet: avis.reponseMotifRejet,
    }),
  };
}

export function versAvisPublic(
  avis: Avis & { auteur: Parameters<typeof nomAuteur>[0] },
): ReponseAvisPublic {
  return {
    ...versAvisRecu(avis),
    auteur: nomAuteur(avis.auteur),
    reponse: publie(avis.reponse, avis.reponseStatut),
  };
}

export const moyenne = (note: Prisma.Decimal | null | undefined): number | null =>
  note?.toNumber() ?? null;
