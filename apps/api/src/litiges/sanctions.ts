import { TypeSanction } from '@bougna/shared';
import { interdit } from '../commun/erreurs';
import { JOUR_MS } from '../domaine/temps';
import type { Prisma, Sanction } from '../generated/prisma/client';

/** Un avertissement laisse une trace, sans rien bloquer. */
const BLOQUANTES = [TypeSanction.SUSPENSION, TypeSanction.EXCLUSION];

/** Sanctions qui bloquent le compte à cet instant ; une suspension finit seule. */
export const sanctionsActives = (maintenant: Date) =>
  ({
    type: { in: BLOQUANTES },
    leveeLe: null,
    OR: [{ finLe: null }, { finLe: { gt: maintenant } }],
  }) satisfies Prisma.SanctionWhereInput;

const RAPPEL_AVERTISSEMENT_MS = 30 * JOUR_MS;

/** Ce que la personne voit dans son application : ses blocages et ses avertissements récents. */
export const sanctionsAffichees = (maintenant: Date) =>
  ({
    OR: [
      sanctionsActives(maintenant),
      {
        type: TypeSanction.AVERTISSEMENT,
        leveeLe: null,
        createdAt: { gt: new Date(maintenant.getTime() - RAPPEL_AVERTISSEMENT_MS) },
      },
    ],
  }) satisfies Prisma.SanctionWhereInput;

export const estActive = (
  { type, leveeLe, finLe }: Pick<Sanction, 'type' | 'leveeLe' | 'finLe'>,
  maintenant: Date,
): boolean => type !== TypeSanction.AVERTISSEMENT && !leveeLe && (!finLe || finLe > maintenant);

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
