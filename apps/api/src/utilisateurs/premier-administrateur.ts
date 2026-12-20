import { type AjoutAgent, Role } from '@bougna/shared';
import { conflit } from '../commun/erreurs';
import type { Prisma } from '../generated/prisma/client';
import { attribuerRoles, compteAgent, serialiserAgents } from './agents.service';

export type Identite = Omit<AjoutAgent, 'roles'>;

/** Ensuite, les agents s'ajoutent depuis le back-office. */
export async function refuserSiAdministrateur(tx: Prisma.TransactionClient): Promise<void> {
  const administrateurs = await tx.utilisateur.count({
    where: { deletedAt: null, roles: { some: { role: Role.ADMIN } } },
  });
  if (administrateurs > 0) {
    throw conflit(
      'ADMINISTRATEUR_EXISTANT',
      "Un administrateur existe déjà : ajoutez les autres depuis l'écran Agents du back-office.",
    );
  }
}

/**
 * L'écran Agents demande déjà un administrateur : le tout premier est créé en ligne
 * de commande. Un compte existant garde son mot de passe et son profil.
 */
export async function creerPremierAdministrateur(
  tx: Prisma.TransactionClient,
  identite: Identite,
  motDePasseHash: string,
): Promise<void> {
  await serialiserAgents(tx);
  await refuserSiAdministrateur(tx);
  const compte = await compteAgent(tx, identite, motDePasseHash);
  // Les autres rôles d'agent sont gardés : il n'y a personne pour les rendre.
  const roles = [...new Set([...compte.anciens, Role.ADMIN])];
  await attribuerRoles(tx, compte, roles, { id: null }, 'PREMIER_ADMINISTRATEUR');
}
