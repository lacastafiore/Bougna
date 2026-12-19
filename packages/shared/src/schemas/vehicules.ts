import { z } from 'zod';
import { Boite, Carburant, ModeReservation, MotifIndisponibilite } from '../enums';
import {
  ERREUR_PERIODE,
  finApresDebut,
  schemaCoordonnees,
  schemaId,
  schemaInstant,
  schemaMontant,
  schemaPagination,
} from './communs';

const schemaPrixJour = z.int().positive('Le tarif journalier doit être supérieur à 0');

/**
 * US-LOU-02 : contenu d'une annonce. Le nombre de photos et les documents sont
 * contrôlés à la soumission, car leurs règles dépendent de la table parametre.
 */
export const schemaCreationVehicule = schemaCoordonnees.extend({
  categorieId: schemaId,
  marque: z.string().trim().min(1).max(60),
  modele: z.string().trim().min(1).max(60),
  annee: z
    .int()
    .min(1980)
    .refine((annee) => annee <= new Date().getUTCFullYear() + 1, 'Année invalide'),
  immatriculation: z
    .string()
    .trim()
    .toUpperCase()
    .min(4, 'Immatriculation invalide')
    .max(15, 'Immatriculation invalide'),
  description: z.string().trim().max(2000).optional(),
  boite: z.enum(Boite),
  carburant: z.enum(Carburant),
  nbPlaces: z.int().min(1).max(60),
  nbPortes: z.int().min(1).max(6),
  climatisation: z.boolean(),
  kilometrageInclusJour: z.int().positive().optional(),
  prixKmSupp: schemaMontant.optional(),
  ageMin: z.int().min(18).max(99).optional(),
  caution: schemaMontant,
  modeReservation: z.enum(ModeReservation),
  villeId: schemaId,
  zoneId: schemaId.optional(),
  adresse: z.string().trim().max(200).optional(),
  equipementIds: z.array(schemaId).max(50).default([]),
  /** Tarif de base : le seul saisissable au MVP. */
  prixJour: schemaPrixJour,
});

/** Sans les valeurs par défaut : un champ absent n'est pas modifié. */
export const schemaModificationVehicule = schemaCreationVehicule
  .extend({ equipementIds: z.array(schemaId).max(50) })
  .partial();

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
    prixMin: schemaPrixFiltre.optional(),
    prixMax: schemaPrixFiltre.optional(),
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

export type CreationVehicule = z.output<typeof schemaCreationVehicule>;
export type ModificationVehicule = z.output<typeof schemaModificationVehicule>;
export type Blocage = z.output<typeof schemaBlocage>;
export type Recherche = z.output<typeof schemaRecherche>;
