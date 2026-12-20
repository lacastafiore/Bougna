/**
 * Crée le tout premier administrateur d'une nouvelle installation.
 *
 * Lancer : pnpm admin:premier, une fois l'API construite et la base migrée. Le mot de
 * passe est demandé à l'écran : jamais en argument, il resterait dans l'historique.
 */
import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import { hash } from '@node-rs/argon2';
import { schemaAjoutAgent, schemaMotDePasse } from '@bougna/shared';
import { lancer, ouvrirSaisie } from './commun/terminal';
import { chargerEnv } from './config/env';
import { PrismaService } from './prisma/prisma.service';
import {
  creerPremierAdministrateur,
  refuserSiAdministrateur,
} from './utilisateurs/premier-administrateur';

const { prenom, nom, email, telephone } = schemaAjoutAgent.shape;

async function choisirMotDePasse(saisie: ReturnType<typeof ouvrirSaisie>): Promise<string> {
  for (;;) {
    const motDePasse = await saisie.demander(
      'Mot de passe (non affiché) : ',
      schemaMotDePasse,
      true,
    );
    if ((await saisie.lire('Le même mot de passe : ', true)) === motDePasse) return motDePasse;
    console.log('  Les deux mots de passe sont différents.');
  }
}

async function main(): Promise<void> {
  const env = chargerEnv();
  const prisma = new PrismaService(env);
  const saisie = ouvrirSaisie();
  try {
    await refuserSiAdministrateur(prisma);
    const { host, pathname } = new URL(env.DATABASE_URL);
    console.log(`Premier administrateur de Bougna, dans la base ${pathname.slice(1)} (${host})\n`);
    const identite = {
      prenom: await saisie.demander('Prénom : ', prenom),
      nom: await saisie.demander('Nom : ', nom),
      email: await saisie.demander('Email : ', email),
      telephone: await saisie.demander('Téléphone (ex. 077 00 00 00) : ', telephone),
    };
    const existant = await prisma.utilisateur.findFirst({
      where: {
        email: identite.email,
        telephone: identite.telephone,
        deletedAt: null,
        telephoneVerifieLe: { not: null },
      },
      select: { id: true },
    });
    if (existant) console.log('\nCe compte existe déjà : il garde son mot de passe.');
    const motDePasse = existant
      ? randomBytes(32).toString('base64url')
      : await choisirMotDePasse(saisie);

    console.log(`\n${identite.email} · ${identite.telephone}`);
    const reponse = await saisie.lire('Donner tous les droits à ce compte ? (oui/non) : ');
    if (reponse.trim().toLowerCase() !== 'oui') throw new Error('Abandon : rien n’a été créé.');

    const motDePasseHash = await hash(motDePasse);
    await prisma.$transaction((tx) => creerPremierAdministrateur(tx, identite, motDePasseHash));
    console.log('\nAdministrateur créé. Il peut se connecter au back-office.');
  } finally {
    saisie.fermer();
    await prisma.$disconnect();
  }
}

lancer(main);
