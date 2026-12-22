import { StatutReservation, TypeEtatDesLieux, TypeSanction } from '@bougna/shared';
import { interdit } from '../commun/erreurs';
import { journaliser } from '../commun/tracabilite';
import { debutDuJour } from '../domaine/temps';
import type { Prisma, Sanction } from '../generated/prisma/client';
import type { Message } from '../notifications/notifications.service';

/** Un avertissement ne bloque rien par lui-même. */
const BLOQUANTES = [TypeSanction.SUSPENSION, TypeSanction.EXCLUSION];

/** Une suspension décidée pour une durée finit seule ; les autres sanctions attendent leur levée. */
const enCours = (maintenant: Date) =>
  ({
    leveeLe: null,
    OR: [{ finLe: null }, { finLe: { gt: maintenant } }],
  }) satisfies Prisma.SanctionWhereInput;

/** Sanctions qui bloquent le compte à cet instant. */
export const sanctionsActives = (maintenant: Date) =>
  ({ type: { in: BLOQUANTES }, ...enCours(maintenant) }) satisfies Prisma.SanctionWhereInput;

/** Ce que la personne voit dans son application : ses blocages et ses avertissements. */
export const sanctionsAffichees = enCours;

export const AVERTISSEMENTS_EN_COURS = {
  type: TypeSanction.AVERTISSEMENT,
  leveeLe: null,
} satisfies Prisma.SanctionWhereInput;

export const estActive = (
  { leveeLe, finLe }: Pick<Sanction, 'leveeLe' | 'finLe'>,
  maintenant: Date,
): boolean => !leveeLe && (!finLe || finLe > maintenant);

/**
 * Un compte sanctionné termine ses locations et reçoit son argent, mais ne prend
 * plus de nouvel engagement.
 */
export async function exigerNonSanctionne(
  tx: Prisma.TransactionClient,
  utilisateurId: string,
): Promise<void> {
  const nombre = await tx.sanction.count({
    where: { utilisateurId, ...sanctionsActives(new Date()) },
  });
  if (nombre > 0) {
    throw interdit(
      'COMPTE_SANCTIONNE',
      'Votre compte est suspendu : vous ne pouvez ni louer, ni accepter de demande.',
    );
  }
}

/**
 * Bonnes locations encore nécessaires au retrait d'un avertissement ; null pour une
 * autre sanction. Une bonne location, prise comme client ou comme loueur, s'est
 * terminée après l'avertissement, sans litige. Elle compte dès le lendemain du
 * retour, quand plus personne ne peut signaler de problème.
 */
export async function locationsRestantes(
  db: Prisma.TransactionClient,
  { type, utilisateurId, createdAt }: Pick<Sanction, 'type' | 'utilisateurId' | 'createdAt'>,
  seuil: number,
): Promise<number | null> {
  if (type !== TypeSanction.AVERTISSEMENT) return null;
  // Avec celles du compte supprimé, si la personne est revenue (voir retour.ts).
  const compte = { OR: [{ id: utilisateurId }, { compteSuivantId: utilisateurId }] };
  const bonnes = await db.reservation.count({
    where: {
      OR: [{ client: compte }, { loueur: compte }],
      statut: StatutReservation.TERMINEE,
      litiges: { none: {} },
      etatsDesLieux: {
        some: {
          type: TypeEtatDesLieux.RETOUR,
          confirmeLoueurLe: { gt: createdAt, lt: debutDuJour(new Date()) },
        },
      },
    },
  });
  return Math.max(0, seuil - bonnes);
}

/** Retire les avertissements rachetés. L'utilisateur doit être verrouillé. */
export async function retirerAvertissements(
  tx: Prisma.TransactionClient,
  utilisateurId: string,
  seuil: number,
): Promise<Message[]> {
  const avertissements = await tx.sanction.findMany({
    where: { utilisateurId, ...AVERTISSEMENTS_EN_COURS },
  });
  const messages: Message[] = [];
  for (const avertissement of avertissements) {
    if ((await locationsRestantes(tx, avertissement, seuil)) !== 0) continue;
    const motif = `Retrait automatique après ${seuil} location(s) sans litige`;
    await tx.sanction.update({
      where: { id: avertissement.id },
      data: { leveeLe: new Date(), motifLevee: motif },
    });
    await journaliser(tx, {
      acteurId: null,
      action: 'SANCTION_LEVEE',
      entite: 'utilisateur',
      entiteId: utilisateurId,
      apres: { sanctionId: avertissement.id, type: avertissement.type, motif },
    });
    messages.push([utilisateurId, 'AVERTISSEMENT_RETIRE', { motif: avertissement.motif }]);
  }
  return messages;
}
