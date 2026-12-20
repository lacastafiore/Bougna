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
});

/**
 * Comptes du back-office (section 13). L'agent choisit lui-même son mot de passe
 * avec un code reçu par SMS : personne d'autre ne le connaît.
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
        // Comme à l'inscription : un compte jamais vérifié ne bloque personne.
        await tx.utilisateur.deleteMany({
          where: { telephoneVerifieLe: null, OR: [{ telephone }, { email }] },
        });
        const existants = await tx.utilisateur.findMany({
          where: { OR: [{ telephone }, { email }] },
          select: { ...choix, deletedAt: true },
        });
        const [existant] = existants;
        if (!existant) {
          const { id } = await tx.utilisateur.create({
            data: {
              prenom,
              nom,
              email,
              telephone,
              motDePasseHash,
              // L'administrateur répond du numéro ; le code SMS le confirme ensuite.
              telephoneVerifieLe: new Date(),
            },
          });
          return this.changerRoles(tx, { id, anciens: [] }, roles, agent, 'AGENT_AJOUTE');
        }
        // Un client ou un loueur peut devenir agent, si c'est bien la même personne.
        const memeCompte = existant.telephone === telephone && existant.email === email;
        if (!memeCompte || existant.deletedAt) {
          throw conflit(
            'COMPTE_DIFFERENT',
            'Ce téléphone ou cet email appartient déjà à un autre compte.',
          );
        }
        const anciens = rolesDe(existant);
        if (anciens.length > 0) throw conflit('AGENT_EXISTANT', 'Cette personne est déjà agent.');
        return this.changerRoles(tx, { id: existant.id, anciens }, roles, agent, 'AGENT_AJOUTE');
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
      return this.changerRoles(tx, { id, anciens }, roles, agent, 'AGENT_MODIFIE');
    });
  }

  private async changerRoles(
    tx: Prisma.TransactionClient,
    { id, anciens }: { id: string; anciens: RoleAgent[] },
    demandes: readonly RoleAgent[],
    agent: Agent,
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
      acteurId: agent.id,
      action,
      entite: 'utilisateur',
      entiteId: id,
      avant: { roles: anciens },
      apres: { roles: rolesDe(compte) },
      ip: agent.ip,
    });
    return presenter(compte);
  }

  /**
   * Un changement à la fois, puis nouvelle vérification : deux administrateurs qui
   * se retirent l'un l'autre laisseraient le back-office sans administrateur.
   */
  private async exigerAdministrateur(tx: Prisma.TransactionClient, id: string): Promise<void> {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('agents'))::text`;
    const administrateurs = await tx.utilisateurRole.count({
      where: { utilisateurId: id, role: Role.ADMIN },
    });
    if (administrateurs === 0) throw interdit('ACCES_REFUSE', "Vous n'êtes plus administrateur.");
  }
}
