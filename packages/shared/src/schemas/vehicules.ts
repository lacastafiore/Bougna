import { z } from 'zod';
import { Boite, Carburant, ModeReservation, MotifIndisponibilite, StatutAnnonce } from '../enums';
import {
  ERREUR_PERIODE,
  finApresDebut,
  schemaCoordonnees,
  schemaId,
  schemaInstant,
  schemaMontant,
  schemaPagination,
} from './communs';

const TARIF_INVALIDE = 'Le tarif journalier doit être supérieur à 0';
const schemaPrixJour = z.int(TARIF_INVALIDE).positive(TARIF_INVALIDE);

const texteCourt = (message: string) =>
  z.string().trim().min(1, message).max(60, 'Texte trop long');

const entier = (min: number, max: number) => {
  const message = `Indiquez un nombre entre ${min} et ${max}`;
  return z.int(message).min(min, message).max(max, message);
};

const schemaAnnonce = z.object({
  categorieId: z.uuid('Choisissez une catégorie'),
  marque: texteCourt('Choisissez une marque'),
  modele: texteCourt('Indiquez le modèle'),
  annee: z
    .int('Année invalide')
    .min(1980, 'Année invalide')
    .refine((annee) => annee <= new Date().getUTCFullYear() + 1, 'Année invalide'),
  immatriculation: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9 -]{2,13}[A-Z0-9]$/, 'Immatriculation invalide'),
  description: z.string().trim().max(2000, 'Texte trop long').nullish(),
  boite: z.enum(Boite, 'Choisissez une boîte'),
  carburant: z.enum(Carburant, 'Choisissez un carburant'),
  nbPlaces: entier(1, 60),
  nbPortes: entier(1, 6),
  climatisation: z.boolean(),
  kilometrageInclusJour: entier(1, 5000).nullish(),
  prixKmSupp: schemaMontant.nullish(),
  ageMin: entier(18, 99).nullish(),
  caution: schemaMontant,
  modeReservation: z.enum(ModeReservation, 'Choisissez un mode de réservation'),
  villeId: z.uuid('Choisissez une ville'),
  zoneId: schemaId.nullish(),
  adresse: z.string().trim().max(200).nullish(),
  /** Sans position précise, celle de la zone, sinon de la ville, est utilisée. */
  position: schemaCoordonnees.optional(),
  equipementIds: z.array(schemaId).max(50),
  /** Tarif de base : le seul saisissable au MVP. */
  prixJour: schemaPrixJour,
});

/**
 * US-LOU-02 : contenu d'une annonce. Le nombre de photos et les documents sont
 * contrôlés à la soumission, car leurs règles dépendent de la table parametre.
 */
export const schemaCreationVehicule = schemaAnnonce.extend({
  equipementIds: schemaAnnonce.shape.equipementIds.default([]),
});

/** Un champ absent n'est pas modifié ; null efface un champ facultatif. */
export const schemaModificationVehicule = schemaAnnonce
  .partial()
  .refine((annonce) => Object.values(annonce).some((valeur) => valeur !== undefined), {
    error: 'Aucune modification demandée',
  });

/** Nouvel ordre des photos : la première est la photo principale. */
export const schemaOrdrePhotos = z.object({ photoIds: z.array(schemaId).min(1).max(50) });

export const schemaFiltreAnnonces = schemaPagination.extend({
  statut: z.enum(StatutAnnonce).optional(),
});

/** File de modération (US-ADM-02). */
export const schemaFiltreModeration = schemaPagination.extend({
  statut: z.enum(StatutAnnonce).default(StatutAnnonce.EN_MODERATION),
});

/**
 * Publier valide les documents en attente : l'agent les énumère, car le loueur a
 * pu en remplacer un pendant l'examen.
 */
export const schemaPublication = z.object({ documentIds: z.array(schemaId).max(20) });

const JOURS_CALENDRIER_MAX = 93;

/** Période affichée par un calendrier, trois mois au plus. */
export const schemaPeriodeCalendrier = z
  .object({ debut: schemaInstant, fin: schemaInstant })
  .refine(finApresDebut, ERREUR_PERIODE)
  .refine(
    ({ debut, fin }) => fin.getTime() - debut.getTime() <= JOURS_CALENDRIER_MAX * 86_400_000,
    { error: `La période ne peut pas dépasser ${JOURS_CALENDRIER_MAX} jours`, path: ['fin'] },
  );

/** US-LOU-03 */
export const schemaBlocage = z
  .object({
    debut: schemaInstant,
    fin: schemaInstant,
    motif: z.enum(MotifIndisponibilite).default(MotifIndisponibilite.BLOCAGE_LOUEUR),
    commentaire: z.string().trim().max(200).optional(),
  })
  .refine(finApresDebut, ERREUR_PERIODE);

export const TRIS_RECHERCHE = ['pertinence', 'prix_asc', 'prix_desc', 'note'] as const;

const schemaLatitude = z.coerce.number().min(-90).max(90);
const schemaLongitude = z.coerce.number().min(-180).max(180);
const schemaPrixFiltre = z.coerce.number().int().nonnegative();

/**
 * US-CLI-01 et 02 : GET /vehicles/search. Les valeurs arrivent en texte.
 * Le lieu est soit une ville (et une zone), soit une position avec rayon (RG-04).
 */
export const schemaRecherche = schemaPagination
  .extend({
    villeId: schemaId.optional(),
    zoneId: schemaId.optional(),
    lat: schemaLatitude.optional(),
    lng: schemaLongitude.optional(),
    rayon: z.coerce.number().positive().max(200).optional(),
    debut: schemaInstant,
    fin: schemaInstant,
    categorieId: schemaId.optional(),
    boite: z.enum(Boite).optional(),
    carburant: z.enum(Carburant).optional(),
    places: z.coerce.number().int().min(1).optional(),
    /** Les bornes portent sur le prix par jour. */
    prixMin: schemaPrixFiltre.optional(),
    prixMax: schemaPrixFiltre.optional(),
    /** Note moyenne du véhicule ; un véhicule sans avis est alors écarté. */
    noteMin: z.coerce.number().min(1).max(5).optional(),
    tri: z.enum(TRIS_RECHERCHE).default('pertinence'),
  })
  .refine(finApresDebut, ERREUR_PERIODE)
  .refine((r) => (r.lat === undefined) === (r.lng === undefined), {
    error: 'La latitude et la longitude vont ensemble',
    path: ['lat'],
  })
  .refine((r) => (r.villeId === undefined) !== (r.lat === undefined), {
    error: 'Indiquez une ville ou une position',
    path: ['villeId'],
  })
  .refine((r) => r.prixMin === undefined || r.prixMax === undefined || r.prixMin <= r.prixMax, {
    error: 'Le prix minimum dépasse le prix maximum',
    path: ['prixMin'],
  });

/** Liste des marques, tenue par l'administrateur. */
export const schemaCreationMarque = z.object({
  nom: texteCourt('Indiquez le nom de la marque').overwrite((nom) => nom.replace(/\s+/g, ' ')),
});
export const schemaModificationMarque = schemaCreationMarque
  .extend({ actif: z.boolean() })
  .partial()
  .refine(({ nom, actif }) => nom !== undefined || actif !== undefined, {
    error: 'Aucune modification demandée',
  });

export type CreationMarque = z.output<typeof schemaCreationMarque>;
export type ModificationMarque = z.output<typeof schemaModificationMarque>;
export type CreationVehicule = z.output<typeof schemaCreationVehicule>;
export type ModificationVehicule = z.output<typeof schemaModificationVehicule>;
export type OrdrePhotos = z.output<typeof schemaOrdrePhotos>;
export type FiltreAnnonces = z.output<typeof schemaFiltreAnnonces>;
export type FiltreModeration = z.output<typeof schemaFiltreModeration>;
export type Publication = z.output<typeof schemaPublication>;
export type PeriodeCalendrier = z.output<typeof schemaPeriodeCalendrier>;
export type Blocage = z.output<typeof schemaBlocage>;
export type Recherche = z.output<typeof schemaRecherche>;
