/**
 * Crée le tout premier administrateur d'une nouvelle installation.
 *
 * Lancer : pnpm admin:premier, une fois l'API construite et la base migrée. Le mot de
 * passe est demandé à l'écran : jamais en argument, il resterait dans l'historique.
 */
import 'reflect-metadata';
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { hash } from '@node-rs/argon2';
import { schemaAjoutAgent, schemaMotDePasse } from '@bougna/shared';
import { chargerEnv } from './config/env';
import { PrismaService } from './prisma/prisma.service';
import {
  creerPremierAdministrateur,
  refuserSiAdministrateur,
} from './utilisateurs/premier-administrateur';

interface Schema<T> {
  safeParse(
    valeur: unknown,
  ): { success: true; data: T } | { success: false; error: { issues: { message: string }[] } };
}

const { prenom, nom, email, telephone } = schemaAjoutAgent.shape;

/** Pose les questions une à une ; la frappe d'un mot de passe n'est pas affichée. */
function ouvrirSaisie() {
  let masque = false;
  const sortie = new Writable({
    write(morceau: Buffer, _encodage, suite) {
      if (!masque) process.stdout.write(morceau);
      suite();
    },
  });
  const lecture = createInterface({
    input: process.stdin,
    output: sortie,
    terminal: true,
    historySize: 0,
  });
  const lignes = lecture[Symbol.asyncIterator]();

  const lire = async (question: string, secret = false): Promise<string> => {
    // Levé seulement ici : une frappe en avance après un mot de passe reste cachée.
    masque = false;
    lecture.setPrompt(question);
    lecture.prompt();
    masque = secret;
    const { value, done } = await lignes.next();
    if (secret) process.stdout.write('\n');
    if (done) throw new Error('Abandon : rien n’a été créé.');
    return value;
  };

  /** Une réponse invalide est redemandée. */
  const demander = async <T>(question: string, schema: Schema<T>, secret = false): Promise<T> => {
    for (;;) {
      const resultat = schema.safeParse(await lire(question, secret));
      if (resultat.success) return resultat.data;
      console.log(`  ${resultat.error.issues[0]?.message ?? 'Réponse invalide'}`);
    }
  };

  return { lire, demander, fermer: () => lecture.close() };
}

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
  if (!process.stdin.isTTY) {
    throw new Error('Cette commande pose des questions : lancez-la dans un terminal.');
  }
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

main().catch((erreur: unknown) => {
  console.error(`\n${erreur instanceof Error ? erreur.message : String(erreur)}`);
  process.exitCode = 1;
});
