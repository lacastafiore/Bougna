import { randomInt, randomUUID } from 'node:crypto';
import {
  ACCESSOIRES_SECURITE,
  DOCUMENTS_VEHICULE,
  type ModeReservation,
  type ReponseReservation,
} from '@bougna/shared';
import { PaymentProvider } from '../src/paiements/prestataire';
import { EN_TETE_SIGNATURE, type PrestataireMock } from '../src/paiements/prestataire-mock';
import { TraitementsService } from '../src/reservations/traitements.service';
import type { Contexte } from './outils';

export type Compte = Awaited<ReturnType<Contexte['creerCompte']>>;

const JOUR_MS = 24 * 60 * 60 * 1000;
/** Lu une seule fois : 48 h et 1 ms entre deux dates feraient 3 jours facturés. */
const DEPART = Date.now();
export const dans = (jours: number) => new Date(DEPART + jours * JOUR_MS);
export const ilYA = (minutes: number) => new Date(Date.now() - minutes * 60_000);

/** Papiers du véhicule, validés et valables longtemps. */
export const papiers = (utilisateurId: string) =>
  DOCUMENTS_VEHICULE.map((type) => ({
    utilisateurId,
    type,
    fichierCle: 'papier.png',
    statut: 'VALIDE' as const,
    dateExpiration: type === 'CARTE_GRISE' ? null : new Date('2035-01-01'),
  }));

/** État des lieux complet, sans rien à signaler. */
export const ETAT_DEPART = {
  papiers: [...DOCUMENTS_VEHICULE],
  accessoires: [...ACCESSOIRES_SECURITE],
  equipements: [],
  defauts: false,
  kilometrage: 42_000,
  niveauCarburant: 75,
  prochaineVidangeKm: 45_000,
};

/** Étapes d'une location, pour les tests de réservation et de paiement. */
export async function preparerParcours(c: Contexte) {
  const { prisma, appeler } = c;
  const mock = c.app.get<PrestataireMock>(PaymentProvider);
  const traitements = c.app.get(TraitementsService);
  const categorie = await prisma.categorie.create({
    data: { code: `C${randomUUID()}`, libelle: 'SUV' },
  });
  const creerVille = () =>
    prisma.ville.create({
      data: { nom: `Ville ${randomUUID()}`, latitude: 0.41, longitude: 9.44 },
    });

  const creerLoueur = async () => {
    const loueur = await c.creerCompte('LOUEUR');
    await prisma.utilisateur.update({
      where: { id: loueur.id },
      data: { statutKyc: 'VALIDE', loueurProfil: { create: {} } },
    });
    return loueur;
  };

  /** Chaque véhicule a sa ville, sauf demande : aucun ne peut en remplacer un autre. */
  const creerVehicule = async (
    loueurId: string,
    modeReservation: ModeReservation = 'INSTANTANEE',
    prixJour = 45_000,
    villeId?: string,
  ) =>
    prisma.vehicule.create({
      data: {
        loueurId,
        categorieId: categorie.id,
        villeId: villeId ?? (await creerVille()).id,
        marque: 'Toyota',
        modele: 'RAV4',
        annee: 2022,
        immatriculation: `GA${randomInt(1_000_000_000)}`,
        boite: 'AUTOMATIQUE',
        carburant: 'ESSENCE',
        nbPlaces: 5,
        nbPortes: 5,
        climatisation: true,
        caution: 150_000,
        modeReservation,
        statut: 'PUBLIEE',
        adresse: '12 rue des Manguiers',
        latitude: 0.41234,
        longitude: 9.44321,
        tarifs: { create: { type: 'BASE', prixJour } },
        documents: { create: papiers(loueurId) },
      },
    });

  const creerClient = async (modif: object = {}) => {
    const client = await c.creerCompte('CLIENT');
    await prisma.utilisateur.update({
      where: { id: client.id },
      data: {
        dateNaissance: new Date('1990-01-01'),
        datePermis: new Date('2015-01-01'),
        documents: { create: { type: 'PERMIS_CONDUIRE', fichierCle: 'permis.png' } },
        ...modif,
      },
    });
    return client;
  };

  const saisie = (vehiculeId: string, [debut, fin]: [number, number], modif: object = {}) => ({
    vehiculeId,
    debut: dans(debut).toISOString(),
    fin: dans(fin).toISOString(),
    lieuPrise: 'Glass',
    lieuRetour: 'Glass',
    conditionsAnnulationAcceptees: true,
    ...modif,
  });

  const envoyer = (jeton: string, chemin: string, corps: object = {}, cle = randomUUID()) =>
    appeler('post', chemin, jeton).set('Idempotency-Key', cle).send(corps);

  const reserver = (client: Compte, vehiculeId: string, periode: [number, number] = [10, 12]) =>
    envoyer(client.jeton, '/bookings', saisie(vehiculeId, periode));

  const payer = (
    client: Compte,
    reservationId: string,
    telephone = '+24177000001',
    cle = randomUUID(),
  ) => envoyer(client.jeton, '/payments', { reservationId, moyen: 'AIRTEL_MONEY', telephone }, cle);

  /** Notification signée, comme l'enverrait le prestataire. */
  const notifier = async (
    paiementId: string,
    modif: object = {},
    signature?: (corps: string) => string,
  ) => {
    const paiement = await prisma.paiement.findUniqueOrThrow({ where: { id: paiementId } });
    const corps = JSON.stringify({
      idEvenement: randomUUID(),
      reference: paiementId,
      referenceExterne: paiement.referenceExterne,
      etat: 'REUSSI',
      montant: paiement.montant,
      ...modif,
    });
    return appeler('post', '/webhooks/mock')
      .set('Content-Type', 'application/json')
      .set(EN_TETE_SIGNATURE, signature ? signature(corps) : mock.signer(corps))
      .send(corps);
  };

  const statut = async (id: string) =>
    (await prisma.reservation.findUniqueOrThrow({ where: { id } })).statut;

  /** Réservation payée : confirmée, ou en attente du loueur si « sur demande ». */
  const louer = async (
    options: {
      mode?: ModeReservation;
      periode?: [number, number];
      loueur?: Compte;
      client?: Compte;
      prixJour?: number;
      villeId?: string;
    } = {},
  ) => {
    const loueur = options.loueur ?? (await creerLoueur());
    const client = options.client ?? (await creerClient());
    const vehicule = await creerVehicule(
      loueur.id,
      options.mode,
      options.prixJour,
      options.villeId,
    );
    const { body } = await reserver(client, vehicule.id, options.periode).expect(201);
    const reservation = body as ReponseReservation;
    const paiement = (await payer(client, reservation.id).expect(201)).body as { id: string };
    const webhook = await notifier(paiement.id);
    if (webhook.status !== 204) throw new Error(`Webhook refusé : ${webhook.status}`);
    return { id: reservation.id, reservation, paiementId: paiement.id, loueur, client, vehicule };
  };

  /** Avance une location confirmée jusqu'à la remise du véhicule. */
  const demarrerLocation = async (location: { id: string; client: Compte; loueur: Compte }) => {
    await prisma.reservation.update({
      where: { id: location.id },
      data: { dateDebut: ilYA(5) },
    });
    const { id, client, loueur } = location;
    const { body } = await appeler('post', `/owner/bookings/${id}/checkin`, loueur.jeton)
      .send(ETAT_DEPART)
      .expect(200);
    await appeler('post', `/bookings/${id}/checkin`, client.jeton)
      .send({ etatVuLe: body.etatsDesLieux[0].confirmeLoueurLe })
      .expect(200);
  };

  const evenements = async (utilisateurId: string) =>
    (
      await prisma.notification.findMany({
        where: { utilisateurId, canal: 'PUSH' },
        orderBy: { createdAt: 'asc' },
      })
    ).map(({ evenement }) => evenement);

  return {
    mock,
    traitements,
    creerVille,
    creerLoueur,
    creerVehicule,
    creerClient,
    saisie,
    envoyer,
    reserver,
    payer,
    notifier,
    statut,
    louer,
    demarrerLocation,
    evenements,
  };
}

export type Parcours = Awaited<ReturnType<typeof preparerParcours>>;
