/**
 * Dernier recours : un agent a perdu son téléphone et ses codes de secours, et aucun
 * autre administrateur ne peut l'aider. Efface sa double authentification ; il la
 * réactive à la connexion suivante, avec son mot de passe.
 *
 * Lancer : pnpm admin:secours
 */
import 'reflect-metadata';
import { ROLES_AGENT, schemaAjoutAgent } from '@bougna/shared';
import { effacerDoubleAuthentification } from './auth/double-authentification.service';
import { lancer, ouvrirSaisie } from './commun/terminal';
import { chargerEnv } from './config/env';
import { PrismaService } from './prisma/prisma.service';

async function main(): Promise<void> {
  const env = chargerEnv();
  const prisma = new PrismaService(env);
  const saisie = ouvrirSaisie();
  try {
    const { host, pathname } = new URL(env.DATABASE_URL);
    console.log(`Double authentification, dans la base ${pathname.slice(1)} (${host})\n`);
    const email = await saisie.demander("Email de l'agent : ", schemaAjoutAgent.shape.email);
    const agent = await prisma.utilisateur.findFirst({
      where: { email, deletedAt: null, roles: { some: { role: { in: [...ROLES_AGENT] } } } },
      select: { id: true, prenom: true, nom: true },
    });
    if (!agent) throw new Error('Aucun agent avec cet email.');
    const reponse = await saisie.lire(
      `Effacer la double authentification de ${agent.prenom} ${agent.nom} ? (oui/non) : `,
    );
    if (reponse.trim().toLowerCase() !== 'oui') throw new Error('Abandon : rien n’a changé.');
    await prisma.$transaction((tx) => effacerDoubleAuthentification(tx, agent.id, { id: null }));
    console.log('\nEffacée. Cette personne associe un nouveau téléphone à sa prochaine connexion.');
  } finally {
    saisie.fermer();
    await prisma.$disconnect();
  }
}

lancer(main);
