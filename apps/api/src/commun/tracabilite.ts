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

const ALERTE = 'ALERTE_EXPIRATION';

/**
 * Trace l'alerte d'expiration d'un document. Renvoie false si elle est déjà
 * partie : une seule alerte par échéance, même si le contrôle est relancé.
 */
export async function tracerAlerte(
  tx: Prisma.TransactionClient,
  documentId: string,
  jours: number,
): Promise<boolean> {
  const alerte = { entite: 'document_kyc', entiteId: documentId, action: ALERTE };
  const dejaEnvoyee = await tx.journalAudit.count({
    where: { ...alerte, apres: { path: ['jours'], equals: jours } },
  });
  if (dejaEnvoyee > 0) return false;
  await journaliser(tx, { ...alerte, acteurId: null, apres: { jours } });
  return true;
}

/**
 * Verrouille un véhicule : photos, documents, statut, blocages et réservations
 * d'un même véhicule ne se croisent pas.
 */
export async function verrouillerVehicule(tx: Prisma.TransactionClient, id: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM vehicule WHERE id = ${id}::uuid FOR UPDATE`;
}

/** Verrouille le dossier d'un utilisateur jusqu'à la fin de la transaction. */
export async function verrouillerUtilisateur(
  tx: Prisma.TransactionClient,
  id: string,
): Promise<void> {
  await tx.$queryRaw`SELECT id FROM utilisateur WHERE id = ${id}::uuid FOR UPDATE`;
}
