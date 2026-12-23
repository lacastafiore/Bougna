import { StatutKyc } from '@bougna/shared';
import type { ChiffrementService } from '../commun/chiffrement';
import { historiserStatut, journaliser } from '../commun/tracabilite';
import type { Prisma } from '../generated/prisma/client';
import { suspensionKyc } from '../kyc/suspension';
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
 * À garder sur un compte supprimé, seulement s'il porte une sanction (avertissement,
 * annulations de loueur, suspension du loueur) : de quoi le reconnaître s'il revient,
 * sans conserver son numéro ni son email. Un compte suspendu ou exclu après un litige
 * ne peut pas être supprimé.
 */
export async function empreintesDuCompteSanctionne(
  tx: Prisma.TransactionClient,
  chiffrement: ChiffrementService,
  utilisateurId: string,
  coordonnees: Coordonnees,
) {
  const avertissements = await tx.sanction.count({
    where: { utilisateurId, ...AVERTISSEMENTS_EN_COURS },
  });
  const { nbAnnulations, suspension } = await sanctionsLoueur(tx, utilisateurId);
  const sanctionne = avertissements > 0 || nbAnnulations > 0 || suspension;
  return sanctionne ? empreintes(chiffrement, coordonnees) : {};
}

/** Annulations déjà comptées (10.4), et suspension décidée par Bougna. */
async function sanctionsLoueur(tx: Prisma.TransactionClient, utilisateurId: string) {
  const profil = await tx.loueurProfil.findUnique({ where: { utilisateurId } });
  const suspension = await suspensionKyc(tx, utilisateurId);
  return {
    nbAnnulations: profil?.nbAnnulations ?? 0,
    // Une pièce expirée n'est pas une sanction : le nouveau compte devra en déposer une.
    suspension: suspension?.auteurId ? suspension : null,
  };
}

/** Le nouveau compte devient loueur suspendu dès son inscription, ou garde son compteur. */
async function reprendreSanctionsLoueur(
  tx: Prisma.TransactionClient,
  ancienId: string,
  nouveauId: string,
  ancienStatut: StatutKyc | null,
) {
  const { nbAnnulations, suspension } = await sanctionsLoueur(tx, ancienId);
  if (nbAnnulations > 0) {
    // Même pour une inscription comme client : le profil loueur peut être activé ensuite.
    await tx.loueurProfil.upsert({
      where: { utilisateurId: nouveauId },
      create: { utilisateurId: nouveauId, nbAnnulations },
      update: { nbAnnulations: { increment: nbAnnulations } },
    });
  }
  if (suspension) {
    // Sanction qui suit la personne, et non une transition : seul un administrateur la lève,
    // après validation d'une pièce d'identité.
    await tx.utilisateur.update({
      where: { id: nouveauId },
      data: { statutKyc: StatutKyc.SUSPENDU },
    });
    await historiserStatut(tx, {
      entite: 'UTILISATEUR_KYC',
      entiteId: nouveauId,
      ancienStatut,
      nouveauStatut: StatutKyc.SUSPENDU,
      // Avec un auteur, pour rester une sanction (voir suspensionKyc).
      auteurId: suspension.auteurId === ancienId ? nouveauId : (suspension.auteurId ?? undefined),
      commentaire: suspension.commentaire ?? undefined,
    });
  }
  return { nbAnnulations, suspendu: suspension !== null };
}

/**
 * La personne revient avec le même numéro ou le même email, dès l'inscription ou en
 * changeant d'email plus tard (`statutKyc` est alors celui de son compte) : ses sanctions
 * passent sur le nouveau compte, avec leurs dates. L'ancien compte y renvoie désormais.
 */
export async function reprendreSanctions(
  tx: Prisma.TransactionClient,
  chiffrement: ChiffrementService,
  nouveau: Coordonnees & { id: string; statutKyc?: StatutKyc },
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
    const loueur = await reprendreSanctionsLoueur(tx, id, nouveau.id, nouveau.statutKyc ?? null);
    await journaliser(tx, {
      acteurId: null,
      action: 'SANCTIONS_REPRISES',
      entite: 'utilisateur',
      entiteId: nouveau.id,
      apres: { ancienCompteId: id, sanctions, ...loueur },
    });
  }
}
