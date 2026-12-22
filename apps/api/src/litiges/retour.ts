import type { ChiffrementService } from '../commun/chiffrement';
import { journaliser } from '../commun/tracabilite';
import type { Prisma } from '../generated/prisma/client';
import { AVERTISSEMENTS_EN_COURS } from './sanctions';

interface Coordonnees {
  telephone: string;
  email: string;
}

const empreintes = (chiffrement: ChiffrementService, { telephone, email }: Coordonnees) => ({
  empreinteTelephone: chiffrement.empreinte(telephone),
  empreinteEmail: chiffrement.empreinte(email),
});

/**
 * À garder sur un compte supprimé, seulement s'il est averti : de quoi le
 * reconnaître s'il revient, sans conserver son numéro ni son email.
 */
export async function empreintesDuCompteAverti(
  tx: Prisma.TransactionClient,
  chiffrement: ChiffrementService,
  utilisateurId: string,
  coordonnees: Coordonnees,
) {
  const avertissements = await tx.sanction.count({
    where: { utilisateurId, ...AVERTISSEMENTS_EN_COURS },
  });
  return avertissements > 0 ? empreintes(chiffrement, coordonnees) : {};
}

/**
 * La personne revient avec le même numéro ou le même email : ses sanctions passent
 * sur le nouveau compte, avec leurs dates. L'ancien compte y renvoie désormais.
 */
export async function reprendreSanctions(
  tx: Prisma.TransactionClient,
  chiffrement: ChiffrementService,
  nouveau: Coordonnees & { id: string },
): Promise<void> {
  const { empreinteTelephone, empreinteEmail } = empreintes(chiffrement, nouveau);
  const anciens = await tx.utilisateur.findMany({
    where: {
      deletedAt: { not: null },
      compteSuivantId: null,
      OR: [{ empreinteTelephone }, { empreinteEmail }],
    },
    select: { id: true },
  });
  for (const { id } of anciens) {
    const { count } = await tx.utilisateur.updateMany({
      where: { id, compteSuivantId: null },
      data: { compteSuivantId: nouveau.id, empreinteTelephone: null, empreinteEmail: null },
    });
    if (count === 0) continue;
    // Plusieurs retours : chaque ancien compte renvoie directement au dernier.
    await tx.utilisateur.updateMany({
      where: { compteSuivantId: id },
      data: { compteSuivantId: nouveau.id },
    });
    const { count: sanctions } = await tx.sanction.updateMany({
      where: { utilisateurId: id },
      data: { utilisateurId: nouveau.id },
    });
    await journaliser(tx, {
      acteurId: null,
      action: 'SANCTIONS_REPRISES',
      entite: 'utilisateur',
      entiteId: nouveau.id,
      apres: { ancienCompteId: id, sanctions },
    });
  }
}
