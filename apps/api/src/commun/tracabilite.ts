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

/*
 * Verrous. Ordre à respecter pour éviter les blocages croisés : véhicule, puis
 * réservation, paiement et utilisateur. FOR NO KEY UPDATE laisse passer les clés
 * étrangères : créer une réservation n'attend pas un dossier KYC en cours.
 */

/**
 * Verrouille un véhicule : photos, documents, statut, blocages et réservations
 * d'un même véhicule ne se croisent pas.
 */
export async function verrouillerVehicule(tx: Prisma.TransactionClient, id: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM vehicule WHERE id = ${id}::uuid FOR NO KEY UPDATE`;
}

/** Verrouille le dossier d'un utilisateur jusqu'à la fin de la transaction. */
export async function verrouillerUtilisateur(
  tx: Prisma.TransactionClient,
  id: string,
): Promise<void> {
  await tx.$queryRaw`SELECT id FROM utilisateur WHERE id = ${id}::uuid FOR NO KEY UPDATE`;
}

/**
 * Verrou plus fort, pour supprimer un compte : il attend aussi les créations en
 * cours qui désignent cet utilisateur (réservation, annonce).
 */
export async function verrouillerUtilisateurPourSuppression(
  tx: Prisma.TransactionClient,
  id: string,
): Promise<void> {
  await tx.$queryRaw`SELECT id FROM utilisateur WHERE id = ${id}::uuid FOR UPDATE`;
}

/** Verrouille une réservation : tout changement de statut ou de paiement passe par là. */
export async function verrouillerReservation(
  tx: Prisma.TransactionClient,
  id: string,
): Promise<void> {
  await tx.$queryRaw`SELECT id FROM reservation WHERE id = ${id}::uuid FOR NO KEY UPDATE`;
}
