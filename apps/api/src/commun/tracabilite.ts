import type { EntiteHistorisee, Prisma } from '../generated/prisma/client';

/** Historise une transition de statut (section 11). `auteurId` absent = système. */
export async function historiserStatut(
  tx: Prisma.TransactionClient,
  transition: {
    entite: EntiteHistorisee;
    entiteId: string;
    ancienStatut: string | null;
    nouveauStatut: string;
    auteurId?: string;
    commentaire?: string;
  },
): Promise<void> {
  await tx.historiqueStatut.create({ data: transition });
}

/** Journalise une action sensible. Ne jamais y mettre de secret ni de document. */
export async function journaliser(
  tx: Prisma.TransactionClient,
  action: {
    acteurId: string | null;
    action: string;
    entite: string;
    entiteId: string;
    avant?: Prisma.InputJsonObject;
    apres?: Prisma.InputJsonObject;
    ip?: string;
  },
): Promise<void> {
  await tx.journalAudit.create({ data: action });
}

/** Verrouille le dossier d'un utilisateur jusqu'à la fin de la transaction. */
export async function verrouillerUtilisateur(
  tx: Prisma.TransactionClient,
  id: string,
): Promise<void> {
  await tx.$queryRaw`SELECT id FROM utilisateur WHERE id = ${id}::uuid FOR UPDATE`;
}
