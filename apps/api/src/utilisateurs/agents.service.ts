import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { hash } from '@node-rs/argon2';
import {
  type AjoutAgent,
  type ModificationAgent,
  type ReponseAgent,
  Role,
  ROLES_AGENT,
  type RoleAgent,
} from '@bougna/shared';
import { conflit, interdit, introuvable } from '../commun/erreurs';
import type { Agent } from '../commun/requete';
import { journaliser } from '../commun/tracabilite';
import type { Prisma } from '../generated/prisma/client';
import { estDoublon, PrismaService } from '../prisma/prisma.service';

const ROLES = [...ROLES_AGENT];
const choix = {
  id: true,
  prenom: true,
  nom: true,
  email: true,
  telephone: true,
  derniereConnexion: true,
  doubleAuthentification: { select: { activeLe: true } },
  roles: { where: { role: { in: ROLES } }, select: { role: true } },
} satisfies Prisma.UtilisateurSelect;

type Compte = Prisma.UtilisateurGetPayload<{ select: typeof choix }>;

const rolesDe = ({ roles }: Pick<Compte, 'roles'>): RoleAgent[] =>
  ROLES.filter((role) => roles.some((r) => r.role === role));

const presenter = (compte: Compte): ReponseAgent => ({
  id: compte.id,
  prenom: compte.prenom,
  nom: compte.nom,
  email: compte.email,
  telephone: compte.telephone,
  roles: rolesDe(compte),
  derniereConnexion: compte.derniereConnexion?.toISOString() ?? null,
  doubleAuthentification: !!compte.doubleAuthentification?.activeLe,
});

/** Un seul changement d'agents à la fois, jusqu'à la fin de la transaction. */
export async function serialiserAgents(tx: Prisma.TransactionClient): Promise<void> {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('agents'))::text`;
}

/** Trouve ou crée le compte d'un futur agent. Un compte existant n'est pas modifié. */
export async function compteAgent(
  tx: Prisma.TransactionClient,
  { prenom, nom, email, telephone }: Omit<AjoutAgent, 'roles'>,
  motDePasseHash: string,
): Promise<{ id: string; anciens: RoleAgent[] }> {
  // Comme à l'inscription : un compte jamais vérifié ne bloque personne.
  await tx.utilisateur.deleteMany({
    where: { telephoneVerifieLe: null, OR: [{ telephone }, { email }] },
  });
  const [existant] = await tx.utilisateur.findMany({
    where: { OR: [{ telephone }, { email }] },
    select: { ...choix, deletedAt: true },
  });
  if (!existant) {
    const { id } = await tx.utilisateur.create({
      // Celui qui ajoute l'agent répond du numéro.
      data: { prenom, nom, email, telephone, motDePasseHash, telephoneVerifieLe: new Date() },
    });
    return { id, anciens: [] };
  }
  // Un client ou un loueur peut devenir agent, si c'est bien la même personne.
  const memeCompte = existant.telephone === telephone && existant.email === email;
  if (!memeCompte || existant.deletedAt) {
    throw conflit(
      'COMPTE_DIFFERENT',
      'Ce téléphone ou cet email appartient déjà à un autre compte.',
    );
  }
  return { id: existant.id, anciens: rolesDe(existant) };
}

/** `auteur.id` null = ligne de commande. */
export async function attribuerRoles(
  tx: Prisma.TransactionClient,
  { id, anciens }: { id: string; anciens: RoleAgent[] },
  demandes: readonly RoleAgent[],
  auteur: { id: string | null; ip?: string },
  action: string,
): Promise<ReponseAgent> {
  await tx.utilisateurRole.deleteMany({
    where: { utilisateurId: id, role: { in: ROLES.filter((role) => !demandes.includes(role)) } },
  });
  await tx.utilisateurRole.createMany({
    data: demandes.map((role) => ({ utilisateurId: id, role })),
    skipDuplicates: true,
  });
  const compte = await tx.utilisateur.findUniqueOrThrow({ where: { id }, select: choix });
  await journaliser(tx, {
    acteurId: auteur.id,
    action,
    entite: 'utilisateur',
    entiteId: id,
    avant: { roles: anciens },
    apres: { roles: rolesDe(compte) },
    ip: auteur.ip,
  });
  return presenter(compte);
}

/**
 * Comptes du back-office (section 13). L'agent choisit lui-même son mot de passe
 * avec un code reçu par email : personne d'autre ne le connaît.
 */
@Injectable()
export class AgentsService {
  constructor(private readonly prisma: PrismaService) {}

  async lister(): Promise<ReponseAgent[]> {
    const comptes = await this.prisma.utilisateur.findMany({
      where: { deletedAt: null, roles: { some: { role: { in: ROLES } } } },
      select: choix,
      orderBy: [{ nom: 'asc' }, { prenom: 'asc' }, { id: 'asc' }],
    });
    return comptes.map(presenter);
  }

  async ajouter(
    { prenom, nom, email, telephone, roles }: AjoutAgent,
    agent: Agent,
  ): Promise<ReponseAgent> {
    // Personne ne connaît ce mot de passe : il sera remplacé par celui de l'agent.
    const motDePasseHash = await hash(randomBytes(32).toString('base64url'));
    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.exigerAdministrateur(tx, agent.id);
        const compte = await compteAgent(tx, { prenom, nom, email, telephone }, motDePasseHash);
        if (compte.anciens.length > 0) {
          throw conflit('AGENT_EXISTANT', 'Cette personne est déjà agent.');
        }
        return attribuerRoles(tx, compte, roles, agent, 'AGENT_AJOUTE');
      });
    } catch (erreur) {
      if (!estDoublon(erreur)) throw erreur;
      throw conflit('AGENT_EXISTANT', 'Ce compte vient d’être créé. Rechargez la page.');
    }
  }

  /** Sans aucun rôle, l'accès au back-office est retiré aussitôt ; le compte reste. */
  modifier(id: string, { roles }: ModificationAgent, agent: Agent): Promise<ReponseAgent> {
    if (id === agent.id) {
      throw interdit('PROPRE_COMPTE', 'Un administrateur ne change pas ses propres rôles.');
    }
    return this.prisma.$transaction(async (tx) => {
      await this.exigerAdministrateur(tx, agent.id);
      const compte = await tx.utilisateur.findFirst({
        where: { id, deletedAt: null, roles: { some: { role: { in: ROLES } } } },
        select: choix,
      });
      if (!compte) throw introuvable('Agent introuvable.');
      const anciens = rolesDe(compte);
      return attribuerRoles(tx, { id, anciens }, roles, agent, 'AGENT_MODIFIE');
    });
  }

  /**
   * Un changement à la fois, puis nouvelle vérification : deux administrateurs qui
   * se retirent l'un l'autre laisseraient le back-office sans administrateur.
   */
  private async exigerAdministrateur(tx: Prisma.TransactionClient, id: string): Promise<void> {
    await serialiserAgents(tx);
    const administrateurs = await tx.utilisateurRole.count({
      where: { utilisateurId: id, role: Role.ADMIN },
    });
    if (administrateurs === 0) throw interdit('ACCES_REFUSE', "Vous n'êtes plus administrateur.");
  }
}
