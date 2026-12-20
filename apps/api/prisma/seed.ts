/**
 * Jeu de données de démonstration (section 18.2) : villes et zones, catégories,
 * équipements, paramètres métier par défaut (sections 10 et 21.2.4) et un compte
 * de test par rôle. Rejouable : chaque entrée est créée ou mise à jour.
 *
 * En production (NODE_ENV=production), aucun compte de test n'est créé : le premier
 * administrateur vient de pnpm admin:premier.
 *
 * Lancer : pnpm --filter @bougna/api db:seed
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { hash } from '@node-rs/argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, Role, StatutKyc } from '../src/generated/prisma/client';
import { modelesNotification } from './modeles';
import { parametres } from './parametres';

const fichierEnv = resolve(__dirname, '../../../.env');
if (existsSync(fichierEnv)) {
  process.loadEnvFile(fichierEnv);
}

const urlBase = process.env.DATABASE_URL;
const production = process.env.NODE_ENV === 'production';
const motDePasseSeed = process.env.SEED_MOT_DE_PASSE;
if (!urlBase) throw new Error('DATABASE_URL doit être défini (voir .env.example).');
if (!production && !motDePasseSeed) {
  throw new Error('SEED_MOT_DE_PASSE doit être défini (voir .env.example).');
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: urlBase }) });

// Coordonnées relevées sur OpenStreetMap (© les contributeurs d'OpenStreetMap, ODbL).
const villes = [
  { nom: 'Libreville', latitude: 0.4087, longitude: 9.4419 },
  { nom: 'Akanda', latitude: 0.5164, longitude: 9.3882 },
  { nom: 'Owendo', latitude: 0.3208, longitude: 9.4953 },
  { nom: 'Ntoum', latitude: 0.3913, longitude: 9.7589 },
  { nom: 'Port-Gentil', latitude: -0.7152, longitude: 8.7788 },
  { nom: 'Franceville', latitude: -1.6344, longitude: 13.5895 },
  { nom: 'Moanda', latitude: -1.5548, longitude: 13.2219 },
  { nom: 'Oyem', latitude: 1.5998, longitude: 11.5751 },
  { nom: 'Lambaréné', latitude: -0.6943, longitude: 10.2236 },
  { nom: 'Mouila', latitude: -1.8627, longitude: 11.0587 },
];

// Sans coordonnées, une zone se rabat sur celles de sa ville.
const zones: { ville: string; nom: string; latitude?: number; longitude?: number }[] = [
  { ville: 'Libreville', nom: 'Centre-ville', latitude: 0.4087, longitude: 9.4419 },
  { ville: 'Libreville', nom: 'Aéroport Léon-Mba', latitude: 0.462, longitude: 9.4113 },
  { ville: 'Libreville', nom: 'Louis', latitude: 0.4106, longitude: 9.4328 },
  { ville: 'Libreville', nom: 'Glass', latitude: 0.3771, longitude: 9.4533 },
  { ville: 'Libreville', nom: 'Nombakélé', latitude: 0.3871, longitude: 9.4478 },
  { ville: 'Libreville', nom: 'Akébé', latitude: 0.3932, longitude: 9.4643 },
  { ville: 'Libreville', nom: 'Oloumi', latitude: 0.3709, longitude: 9.4574 },
  { ville: 'Libreville', nom: 'Batterie IV', latitude: 0.4192, longitude: 9.4288 },
  { ville: 'Libreville', nom: 'Nzeng-Ayong', latitude: 0.4271, longitude: 9.4822 },
  // Position non confirmée sur OpenStreetMap
  { ville: 'Libreville', nom: 'Okala' },
  { ville: 'Akanda', nom: 'Angondjé', latitude: 0.5288, longitude: 9.4144 },
];

const categories = [
  { code: 'CITADINE', libelle: 'Citadine' },
  { code: 'BERLINE', libelle: 'Berline' },
  { code: 'SUV', libelle: 'SUV' },
  { code: '4X4', libelle: '4x4' },
  { code: 'PICK_UP', libelle: 'Pick-up' },
  { code: 'MINIBUS', libelle: 'Minibus' },
  { code: 'UTILITAIRE', libelle: 'Utilitaire' },
];

const equipements = [
  { libelle: 'Bluetooth', icone: 'bluetooth' },
  { libelle: 'GPS', icone: 'navigation' },
  { libelle: 'Caméra de recul', icone: 'camera' },
  { libelle: 'Radar de stationnement', icone: 'radar' },
  { libelle: 'Régulateur de vitesse', icone: 'gauge' },
  { libelle: 'Prise USB', icone: 'usb' },
  { libelle: 'Apple CarPlay / Android Auto', icone: 'smartphone' },
  { libelle: 'Toit ouvrant', icone: 'sun' },
  { libelle: 'Sièges enfant', icone: 'baby' },
];

const comptes: {
  email: string;
  telephone: string;
  prenom: string;
  nom: string;
  roles: Role[];
  statutKyc?: StatutKyc;
}[] = [
  {
    email: 'client@bougna.test',
    telephone: '+24177000001',
    prenom: 'Awa',
    nom: 'Client',
    roles: [Role.CLIENT],
  },
  {
    email: 'loueur@bougna.test',
    telephone: '+24177000002',
    prenom: 'Jean',
    nom: 'Loueur',
    roles: [Role.LOUEUR, Role.CLIENT],
    statutKyc: StatutKyc.VALIDE,
  },
  {
    email: 'admin@bougna.test',
    telephone: '+24177000003',
    prenom: 'Admin',
    nom: 'Bougna',
    roles: [Role.ADMIN],
  },
  {
    email: 'moderateur@bougna.test',
    telephone: '+24177000004',
    prenom: 'Modérateur',
    nom: 'Bougna',
    roles: [Role.MODERATEUR],
  },
  {
    email: 'finance@bougna.test',
    telephone: '+24177000005',
    prenom: 'Finance',
    nom: 'Bougna',
    roles: [Role.FINANCE],
  },
];

async function seedReferentiels(): Promise<void> {
  for (const ville of villes) {
    await prisma.ville.upsert({
      where: { nom_pays: { nom: ville.nom, pays: 'GA' } },
      update: { latitude: ville.latitude, longitude: ville.longitude },
      create: { ...ville, pays: 'GA' },
    });
  }

  for (const { ville: nomVille, nom, latitude, longitude } of zones) {
    const ville = await prisma.ville.findUniqueOrThrow({
      where: { nom_pays: { nom: nomVille, pays: 'GA' } },
    });
    await prisma.zone.upsert({
      where: { villeId_nom: { villeId: ville.id, nom } },
      update: { latitude, longitude },
      create: { villeId: ville.id, nom, latitude, longitude },
    });
  }

  for (const [ordre, categorie] of categories.entries()) {
    await prisma.categorie.upsert({
      where: { code: categorie.code },
      update: { libelle: categorie.libelle, ordre },
      create: { ...categorie, ordre },
    });
  }

  for (const equipement of equipements) {
    await prisma.equipement.upsert({
      where: { libelle: equipement.libelle },
      update: { icone: equipement.icone },
      create: equipement,
    });
  }
}

async function seedParametres(): Promise<void> {
  // Une valeur déjà modifiée depuis le back-office n'est pas écrasée.
  for (const parametre of parametres) {
    await prisma.parametre.upsert({
      where: { cle: parametre.cle },
      update: { type: parametre.type, description: parametre.description },
      create: parametre,
    });
  }
}

async function seedModeles(): Promise<void> {
  // Un texte déjà modifié n'est pas écrasé.
  await prisma.modeleNotification.createMany({ data: modelesNotification, skipDuplicates: true });
}

async function seedComptes(motDePasse: string): Promise<void> {
  const motDePasseHash = await hash(motDePasse);
  const maintenant = new Date();

  for (const compte of comptes) {
    const utilisateur = await prisma.utilisateur.upsert({
      where: { email: compte.email },
      update: {},
      create: {
        email: compte.email,
        telephone: compte.telephone,
        prenom: compte.prenom,
        nom: compte.nom,
        motDePasseHash,
        telephoneVerifieLe: maintenant,
        statutKyc: compte.statutKyc ?? StatutKyc.NON_SOUMIS,
        cguVersion: '1.0',
        cguAccepteesLe: maintenant,
        ...(compte.roles.includes(Role.CLIENT)
          ? { dateNaissance: new Date('1992-05-14'), datePermis: new Date('2014-09-01') }
          : {}),
      },
    });

    await prisma.utilisateurRole.createMany({
      data: compte.roles.map((role) => ({ utilisateurId: utilisateur.id, role })),
      skipDuplicates: true,
    });

    if (compte.roles.includes(Role.LOUEUR)) {
      await prisma.loueurProfil.upsert({
        where: { utilisateurId: utilisateur.id },
        update: {},
        create: { utilisateurId: utilisateur.id },
      });
    }
  }
}

async function main(): Promise<void> {
  await seedReferentiels();
  await seedParametres();
  await seedModeles();
  if (!production) await seedComptes(motDePasseSeed as string);

  const [nbVilles, nbZones, nbCategories, nbEquipements, nbParametres, nbComptes] =
    await Promise.all([
      prisma.ville.count(),
      prisma.zone.count(),
      prisma.categorie.count(),
      prisma.equipement.count(),
      prisma.parametre.count(),
      prisma.utilisateur.count(),
    ]);
  console.log(
    `Seed terminé : ${nbVilles} villes, ${nbZones} zones, ${nbCategories} catégories, ` +
      `${nbEquipements} équipements, ${nbParametres} paramètres, ${nbComptes} comptes.`,
  );
}

main()
  .catch((erreur: unknown) => {
    console.error(erreur);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
