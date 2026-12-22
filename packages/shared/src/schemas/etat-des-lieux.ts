import { z } from 'zod';
import { TypeEtatDesLieux } from '../enums';
import { schemaId, schemaInstant, schemaMotif } from './communs';
import { DOCUMENTS_VEHICULE } from './comptes';

/** Matériel à trouver dans le véhicule, quelle que soit l'annonce. */
export const ACCESSOIRES_SECURITE = [
  'ROUE_SECOURS',
  'CRIC',
  'CALE',
  'TRIANGLE',
  'EXTINCTEUR',
  'GILET',
  'TROUSSE_SECOURS',
] as const;
export type AccessoireSecurite = (typeof ACCESSOIRES_SECURITE)[number];

export const GROUPES_CONTROLE = ['PAPIERS', 'SECURITE', 'EQUIPEMENTS'] as const;
export type GroupeControle = (typeof GROUPES_CONTROLE)[number];

/** Un point contrôlé, figé au moment de la remise. */
export const schemaControle = z.object({
  groupe: z.enum(GROUPES_CONTROLE),
  /** Type de document, accessoire, ou identifiant de l'équipement. */
  code: z.string(),
  /** Nom de l'équipement annoncé ; null pour les papiers et la sécurité. */
  libelle: z.string().nullable(),
  present: z.boolean(),
});
export type Controle = z.output<typeof schemaControle>;

const schemaKilometrage = z
  .int('Indiquez un kilométrage valide')
  .nonnegative('Indiquez un kilométrage valide')
  .max(5_000_000, 'Indiquez un kilométrage valide');
const schemaCarburant = z.int('Indiquez le niveau de carburant').min(0).max(100);
const schemaRemarques = z.string().trim().max(1000).optional();

/** Restitution (US-LOU-05) : relevé facultatif, confirmé par le loueur seul. */
export const schemaEtatDesLieux = z.object({
  kilometrage: schemaKilometrage.optional(),
  niveauCarburant: schemaCarburant.optional(),
  remarques: schemaRemarques,
});

/**
 * Remise du véhicule, remplie par le loueur. Sans l'un des papiers, le client ne
 * peut pas rouler : ils sont tous exigés. Un autre point absent est seulement noté.
 */
export const schemaEtatDepart = z.strictObject({
  papiers: z
    .array(z.enum(DOCUMENTS_VEHICULE))
    .refine((papiers) => DOCUMENTS_VEHICULE.every((papier) => papiers.includes(papier)), {
      error: 'Tous les papiers doivent être dans le véhicule',
    }),
  accessoires: z.array(z.enum(ACCESSOIRES_SECURITE)),
  /** Équipements de l'annonce présents dans le véhicule. */
  equipements: z.array(schemaId).max(100),
  defauts: z.boolean('Indiquez l’état de la carrosserie'),
  kilometrage: schemaKilometrage,
  niveauCarburant: schemaCarburant,
  /** Kilométrage au compteur de la prochaine vidange. Sans objet pour un véhicule électrique. */
  prochaineVidangeKm: schemaKilometrage.optional(),
  remarques: schemaRemarques,
});

/** Accord du client : il porte sur l'état des lieux qu'il a eu sous les yeux. */
export const schemaConfirmationDepart = z.strictObject({
  etatVuLe: schemaInstant,
  remarques: schemaRemarques,
});

export const schemaCorrectionDepart = z.strictObject({ motif: schemaMotif });

export const schemaPhotoEtat = z.object({
  type: z.enum(TypeEtatDesLieux),
  /** Partie photographiée, ex. « Aile avant droite ». */
  legende: z.string().trim().max(100).optional(),
});

/** Kilomètres restants avant la vidange, et alerte si elle est proche ou dépassée. */
export function etatVidange(
  kilometrage: number,
  prochaineVidangeKm: number,
  alerteKm: number,
): { reste: number; alerte: 'DEPASSEE' | 'PROCHE' | null } {
  const reste = prochaineVidangeKm - kilometrage;
  return { reste, alerte: reste <= 0 ? 'DEPASSEE' : reste <= alerteKm ? 'PROCHE' : null };
}

export type EtatDesLieuxSaisi = z.output<typeof schemaEtatDesLieux>;
export type EtatDepartSaisi = z.output<typeof schemaEtatDepart>;
export type ConfirmationDepart = z.output<typeof schemaConfirmationDepart>;
export type CorrectionDepart = z.output<typeof schemaCorrectionDepart>;
export type PhotoEtatSaisie = z.output<typeof schemaPhotoEtat>;
