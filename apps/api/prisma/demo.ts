/**
 * Véhicules de démonstration, pour la base de développement uniquement. Ils
 * appartiennent au compte loueur@bougna.test. Rejouable : une annonce déjà créée
 * n'est pas touchée, seuls ses documents sont prolongés.
 *
 * Lancer : pnpm db:demo (après pnpm db:seed)
 */
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { DOCUMENTS_A_EXPIRATION, DOCUMENTS_VEHICULE, type TypeDocument } from '@bougna/shared';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  type Boite,
  type Carburant,
  type ModeReservation,
  PrismaClient,
} from '../src/generated/prisma/client';
import { changerStatutAnnonce } from '../src/vehicules/annonce';
import { convertirIllustration, dessiner, type Silhouette } from './demo-images';

const fichierEnv = resolve(__dirname, '../../../.env');
if (existsSync(fichierEnv)) process.loadEnvFile(fichierEnv);

function exiger(nom: string): string {
  const valeur = process.env[nom];
  if (!valeur) throw new Error(`${nom} doit être défini (voir .env.example).`);
  return valeur;
}

if (process.env.NODE_ENV === 'production') {
  throw new Error('Les véhicules de démonstration ne vont jamais en production.');
}

const JOUR_MS = 24 * 60 * 60 * 1000;
const EMAIL_LOUEUR = 'loueur@bougna.test';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: exiger('DATABASE_URL') }),
});
const s3 = new S3Client({
  endpoint: exiger('S3_ENDPOINT'),
  region: process.env.S3_REGION ?? 'us-east-1',
  credentials: { accessKeyId: exiger('S3_ACCESS_KEY'), secretAccessKey: exiger('S3_SECRET_KEY') },
  forcePathStyle: true,
});
const BUCKET_PUBLIC = exiger('S3_BUCKET_PUBLIC');
const BUCKET_PRIVE = exiger('S3_BUCKET_PRIVE');

interface VehiculeDemo {
  marque: string;
  modele: string;
  annee: number;
  categorie: string;
  silhouette: Silhouette;
  couleur: string;
  boite: Boite;
  carburant: Carburant;
  nbPlaces: number;
  nbPortes: number;
  ville: string;
  zone?: string;
  prixJour: number;
  caution: number;
  mode: ModeReservation;
  equipements: string[];
  ageMin?: number;
  /** Null : kilométrage illimité. */
  kilometrage: number | null;
  prixKmSupp?: number;
  description: string;
  /** Jours bloqués par le loueur, comptés depuis le lancement du script. */
  blocage?: [debut: number, fin: number];
}

const vehicules: VehiculeDemo[] = [
  {
    marque: 'Toyota',
    modele: 'RAV4',
    annee: 2022,
    categorie: 'SUV',
    silhouette: 'suv',
    couleur: '#1E6FE0',
    boite: 'AUTOMATIQUE',
    carburant: 'ESSENCE',
    nbPlaces: 5,
    nbPortes: 5,
    ville: 'Libreville',
    zone: 'Glass',
    prixJour: 45_000,
    caution: 150_000,
    mode: 'INSTANTANEE',
    equipements: ['Bluetooth', 'GPS', 'Caméra de recul', 'Sièges enfant'],
    ageMin: 23,
    kilometrage: 200,
    prixKmSupp: 150,
    description: 'SUV confortable, idéal pour la ville et la route vers Ntoum.',
    blocage: [12, 15],
  },
  {
    marque: 'Peugeot',
    modele: '208',
    annee: 2021,
    categorie: 'CITADINE',
    silhouette: 'citadine',
    couleur: '#F5A623',
    boite: 'MANUELLE',
    carburant: 'ESSENCE',
    nbPlaces: 5,
    nbPortes: 5,
    ville: 'Libreville',
    zone: 'Louis',
    prixJour: 22_000,
    caution: 80_000,
    mode: 'INSTANTANEE',
    equipements: ['Bluetooth', 'Prise USB'],
    kilometrage: 150,
    prixKmSupp: 100,
    description: 'Petite citadine économique, facile à garer.',
  },
  {
    marque: 'Hyundai',
    modele: 'Tucson',
    annee: 2023,
    categorie: 'SUV',
    silhouette: 'suv',
    couleur: '#1E9E6B',
    boite: 'AUTOMATIQUE',
    carburant: 'DIESEL',
    nbPlaces: 5,
    nbPortes: 5,
    ville: 'Libreville',
    zone: 'Batterie IV',
    prixJour: 50_000,
    caution: 200_000,
    mode: 'SUR_DEMANDE',
    equipements: ['Bluetooth', 'Apple CarPlay / Android Auto', 'Caméra de recul', 'Toit ouvrant'],
    ageMin: 25,
    kilometrage: 200,
    prixKmSupp: 200,
    description: 'SUV récent et très équipé. Le loueur confirme chaque demande.',
  },
  {
    marque: 'Kia',
    modele: 'Sportage',
    annee: 2020,
    categorie: 'SUV',
    silhouette: 'suv',
    couleur: '#7C4FE0',
    boite: 'AUTOMATIQUE',
    carburant: 'ESSENCE',
    nbPlaces: 5,
    nbPortes: 5,
    ville: 'Libreville',
    zone: 'Nzeng-Ayong',
    prixJour: 40_000,
    caution: 150_000,
    mode: 'INSTANTANEE',
    equipements: ['Bluetooth', 'Radar de stationnement'],
    kilometrage: 200,
    description: 'SUV polyvalent, entretenu en concession.',
  },
  {
    marque: 'Toyota',
    modele: 'Corolla',
    annee: 2019,
    categorie: 'BERLINE',
    silhouette: 'berline',
    couleur: '#7A716D',
    boite: 'AUTOMATIQUE',
    carburant: 'HYBRIDE',
    nbPlaces: 5,
    nbPortes: 4,
    ville: 'Libreville',
    zone: 'Centre-ville',
    prixJour: 30_000,
    caution: 100_000,
    mode: 'INSTANTANEE',
    equipements: ['Bluetooth', 'Régulateur de vitesse', 'Prise USB'],
    kilometrage: null,
    description: 'Berline sobre, kilométrage illimité.',
  },
  {
    marque: 'Toyota',
    modele: 'Hilux',
    annee: 2021,
    categorie: 'PICK_UP',
    silhouette: 'pickup',
    couleur: '#B42328',
    boite: 'MANUELLE',
    carburant: 'DIESEL',
    nbPlaces: 5,
    nbPortes: 4,
    ville: 'Libreville',
    zone: 'Oloumi',
    prixJour: 65_000,
    caution: 250_000,
    mode: 'SUR_DEMANDE',
    equipements: ['Bluetooth', 'GPS'],
    ageMin: 25,
    kilometrage: 250,
    prixKmSupp: 250,
    description: 'Pick-up 4 roues motrices pour les pistes et les chantiers.',
  },
  {
    marque: 'Toyota',
    modele: 'HiAce',
    annee: 2018,
    categorie: 'MINIBUS',
    silhouette: 'minibus',
    couleur: '#2F86F6',
    boite: 'MANUELLE',
    carburant: 'DIESEL',
    nbPlaces: 15,
    nbPortes: 4,
    ville: 'Libreville',
    zone: 'Aéroport Léon-Mba',
    prixJour: 80_000,
    caution: 300_000,
    mode: 'SUR_DEMANDE',
    equipements: ['Prise USB'],
    ageMin: 25,
    kilometrage: 200,
    prixKmSupp: 250,
    description: 'Minibus de 15 places pour les groupes et les familles.',
  },
  {
    marque: 'Renault',
    modele: 'Kangoo',
    annee: 2020,
    categorie: 'UTILITAIRE',
    silhouette: 'utilitaire',
    couleur: '#1557B0',
    boite: 'MANUELLE',
    carburant: 'DIESEL',
    nbPlaces: 2,
    nbPortes: 4,
    ville: 'Libreville',
    zone: 'Akébé',
    prixJour: 35_000,
    caution: 120_000,
    mode: 'INSTANTANEE',
    equipements: ['Radar de stationnement'],
    kilometrage: 150,
    prixKmSupp: 150,
    description: 'Fourgonnette pour un déménagement ou une livraison.',
  },
  {
    marque: 'Suzuki',
    modele: 'Swift',
    annee: 2022,
    categorie: 'CITADINE',
    silhouette: 'citadine',
    couleur: '#E5484D',
    boite: 'AUTOMATIQUE',
    carburant: 'ESSENCE',
    nbPlaces: 5,
    nbPortes: 5,
    ville: 'Akanda',
    zone: 'Angondjé',
    prixJour: 25_000,
    caution: 80_000,
    mode: 'INSTANTANEE',
    equipements: ['Bluetooth', 'Caméra de recul'],
    kilometrage: 150,
    prixKmSupp: 100,
    description: 'Citadine automatique, agréable dans les embouteillages.',
  },
  {
    marque: 'Toyota',
    modele: 'Land Cruiser Prado',
    annee: 2021,
    categorie: '4X4',
    silhouette: 'suv',
    couleur: '#4A423F',
    boite: 'AUTOMATIQUE',
    carburant: 'DIESEL',
    nbPlaces: 7,
    nbPortes: 5,
    ville: 'Port-Gentil',
    prixJour: 95_000,
    caution: 400_000,
    mode: 'SUR_DEMANDE',
    equipements: ['Bluetooth', 'GPS', 'Caméra de recul', 'Toit ouvrant'],
    ageMin: 28,
    kilometrage: 200,
    prixKmSupp: 300,
    description: '4x4 de 7 places, à l’aise partout.',
  },
  {
    marque: 'Hyundai',
    modele: 'Accent',
    annee: 2020,
    categorie: 'BERLINE',
    silhouette: 'berline',
    couleur: '#13734D',
    boite: 'MANUELLE',
    carburant: 'ESSENCE',
    nbPlaces: 5,
    nbPortes: 4,
    ville: 'Port-Gentil',
    prixJour: 27_000,
    caution: 90_000,
    mode: 'INSTANTANEE',
    equipements: ['Bluetooth'],
    kilometrage: 200,
    description: 'Berline simple et fiable pour se déplacer en ville.',
  },
  {
    marque: 'Mitsubishi',
    modele: 'L200',
    annee: 2019,
    categorie: 'PICK_UP',
    silhouette: 'pickup',
    couleur: '#8F5A06',
    boite: 'MANUELLE',
    carburant: 'DIESEL',
    nbPlaces: 5,
    nbPortes: 4,
    ville: 'Franceville',
    prixJour: 60_000,
    caution: 250_000,
    mode: 'INSTANTANEE',
    equipements: ['Prise USB'],
    kilometrage: 250,
    prixKmSupp: 250,
    description: 'Pick-up robuste pour le Haut-Ogooué.',
  },
];

const deposer = (Bucket: string, Key: string, Body: Buffer) =>
  s3.send(new PutObjectCommand({ Bucket, Key, Body, ContentType: 'image/webp' }));

const aUneExpiration = (type: TypeDocument) =>
  (DOCUMENTS_A_EXPIRATION as readonly TypeDocument[]).includes(type);

/** Dépose les illustrations et renvoie leurs clés, la première étant la principale. */
async function deposerPhotos(id: string, demo: VehiculeDemo): Promise<string[]> {
  return Promise.all(
    dessiner(demo.silhouette, demo.couleur).map(async (svg) => {
      const cle = `vehicules/${id}/${randomUUID()}.webp`;
      const { grande, miniature } = await convertirIllustration(svg);
      await deposer(BUCKET_PUBLIC, cle, grande);
      await deposer(BUCKET_PUBLIC, cle.replace(/\.webp$/, '-miniature.webp'), miniature);
      return cle;
    }),
  );
}

async function creer(
  loueurId: string,
  immatriculation: string,
  demo: VehiculeDemo,
  dateExpiration: Date,
): Promise<void> {
  const categorie = await prisma.categorie.findUniqueOrThrow({ where: { code: demo.categorie } });
  const ville = await prisma.ville.findUniqueOrThrow({
    where: { nom_pays: { nom: demo.ville, pays: 'GA' } },
    include: { zones: true },
  });
  const zone = ville.zones.find(({ nom }) => nom === demo.zone);
  if (demo.zone && !zone) throw new Error(`Quartier inconnu : ${demo.zone}`);
  const equipements = await prisma.equipement.findMany({
    where: { libelle: { in: demo.equipements } },
  });

  const id = randomUUID();
  const photos = await deposerPhotos(id, demo);
  const fichierCle = `documents/demo/${id}.webp`;
  const [image = ''] = dessiner(demo.silhouette, demo.couleur);
  await deposer(BUCKET_PRIVE, fichierCle, (await convertirIllustration(image)).miniature);

  const maintenant = new Date();
  try {
    await prisma.$transaction(async (tx) => {
      const annonce = await tx.vehicule.create({
        data: {
          id,
          loueurId,
          categorieId: categorie.id,
          marque: demo.marque,
          modele: demo.modele,
          annee: demo.annee,
          immatriculation,
          description: demo.description,
          boite: demo.boite,
          carburant: demo.carburant,
          nbPlaces: demo.nbPlaces,
          nbPortes: demo.nbPortes,
          kilometrageInclusJour: demo.kilometrage,
          prixKmSupp: demo.prixKmSupp,
          ageMin: demo.ageMin,
          caution: demo.caution,
          modeReservation: demo.mode,
          villeId: ville.id,
          zoneId: zone?.id,
          adresse: 'Adresse de démonstration',
          latitude: zone?.latitude ?? ville.latitude,
          longitude: zone?.longitude ?? ville.longitude,
          tarifs: { create: { type: 'BASE', prixJour: demo.prixJour } },
          equipements: { create: equipements.map((e) => ({ equipementId: e.id })) },
          photos: {
            create: photos.map((url, ordre) => ({ url, ordre, estPrincipale: ordre === 0 })),
          },
          documents: {
            create: DOCUMENTS_VEHICULE.map((type) => ({
              utilisateurId: loueurId,
              type,
              fichierCle,
              statut: 'VALIDE' as const,
              valideLe: maintenant,
              dateExpiration: aUneExpiration(type) ? dateExpiration : null,
            })),
          },
          ...(demo.blocage
            ? {
                indisponibilites: {
                  create: {
                    motif: 'ENTRETIEN' as const,
                    dateDebut: new Date(maintenant.getTime() + demo.blocage[0] * JOUR_MS),
                    dateFin: new Date(maintenant.getTime() + demo.blocage[1] * JOUR_MS),
                  },
                },
              }
            : {}),
        },
      });
      // Mêmes étapes qu'une vraie annonce, pour un historique cohérent.
      await changerStatutAnnonce(tx, annonce, 'EN_MODERATION', { auteurId: loueurId });
      await changerStatutAnnonce(tx, { id, statut: 'EN_MODERATION' }, 'PUBLIEE');
    });
  } catch (erreur) {
    const cles = photos.flatMap((cle) => [cle, cle.replace(/\.webp$/, '-miniature.webp')]);
    for (const Key of cles) {
      await s3.send(new DeleteObjectCommand({ Bucket: BUCKET_PUBLIC, Key }));
    }
    await s3.send(new DeleteObjectCommand({ Bucket: BUCKET_PRIVE, Key: fichierCle }));
    throw erreur;
  }
}

async function main(): Promise<void> {
  const loueur = await prisma.utilisateur.findUnique({ where: { email: EMAIL_LOUEUR } });
  if (!loueur) throw new Error(`Compte ${EMAIL_LOUEUR} absent : lancer d'abord pnpm db:seed.`);
  const dateExpiration = new Date(Date.now() + 365 * JOUR_MS);

  let crees = 0;
  for (const [index, demo] of vehicules.entries()) {
    const immatriculation = `DEMO-${String(index + 1).padStart(3, '0')}`;
    const existant = await prisma.vehicule.findFirst({
      where: { immatriculation, loueurId: loueur.id, deletedAt: null },
    });
    if (existant) {
      await prisma.documentKyc.updateMany({
        where: { vehiculeId: existant.id, statut: 'VALIDE', dateExpiration: { not: null } },
        data: { dateExpiration },
      });
      continue;
    }
    await creer(loueur.id, immatriculation, demo, dateExpiration);
    crees++;
  }
  console.log(
    `Démonstration : ${crees} véhicules créés, ${vehicules.length - crees} déjà présents.`,
  );
}

main()
  .catch((erreur: unknown) => {
    console.error(erreur);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
