import { z } from 'zod';
import { Role, StatutDocument, StatutKyc, TypeDocument, TypeSanction } from '../enums';
import { schemaId } from './communs';

/** Réponses de l'API : elles alimentent OpenAPI et typent les applications. */
const instant = z.iso.datetime();
const jour = z.iso.date();

export const schemaReponseConfig = z.object({
  cguVersion: z.string(),
  documentTailleMaxMo: z.number(),
  /** Les codes d'inscription et de mot de passe arrivent par email ou par SMS. */
  codesCanal: z.enum(['EMAIL', 'SMS']),
  /** Aucun argent ne circule : l'écran de paiement doit le dire. */
  paiementSimule: z.boolean(),
  otpDelaiRenvoiSecondes: z.number(),
  /** Rayon par défaut d'une recherche autour d'une position (RG-04). */
  rechercheRayonKm: z.number(),
  /** Limites d'une période de location (RG-03), pour les expliquer dès la saisie. */
  dureeMinHeures: z.number(),
  dureeMaxJours: z.number(),
  prevenanceMinutes: z.number(),
  /** Nombre de photos exigé par une annonce (US-LOU-02). */
  photosMin: z.number(),
  photosMax: z.number(),
  /** Âge du conducteur quand le loueur n'en fixe pas (10.6). */
  conducteurAgeMin: z.number(),
  /** Le loueur est suspendu à la n-ième annulation (10.4). */
  annulationsAvantSuspension: z.number(),
  /** Le compte est suspendu au n-ième avertissement en cours. */
  avertissementsAvantSuspension: z.number(),
  /** État des lieux : photos par personne, et alerte avant la prochaine vidange. */
  etatPhotosMax: z.number(),
  alerteVidangeKm: z.number(),
  /** Avis : jours pour le donner après le retour, minutes pour le corriger. */
  avisDelaiJours: z.number(),
  avisModificationMinutes: z.number(),
  /** Contact de Bougna, null s'il n'est pas renseigné. */
  contactTelephone: z.string().nullable(),
  contactEmail: z.string().nullable(),
});

export const schemaReponseMoi = z.object({
  id: schemaId,
  prenom: z.string(),
  nom: z.string(),
  email: z.string(),
  /** Nos emails n'arrivent plus à cette adresse. */
  emailRefuse: z.boolean(),
  /** Canaux que la personne accepte. */
  preferences: z.object({ push: z.boolean(), emails: z.boolean() }),
  telephone: z.string(),
  roles: z.array(z.enum(Role)),
  statutKyc: z.enum(StatutKyc),
  dateNaissance: jour.nullable(),
  datePermis: jour.nullable(),
  photoPermisDeposee: z.boolean(),
  /** Sanctions en cours ; une suspension sans fin dure jusqu'à la décision de Bougna. */
  sanctions: z.array(
    z.object({
      id: schemaId,
      type: z.enum(TypeSanction),
      motif: z.string(),
      finLe: instant.nullable(),
      /** Avertissement : locations sans litige avant son retrait. */
      locationsRestantes: z.number().nullable(),
    }),
  ),
});

export const schemaReponseInscription = z.object({
  inscriptionId: schemaId,
  telephone: z.string(),
  /** Où le code est envoyé. */
  canal: z.enum(['EMAIL', 'SMS']),
  destination: z.string(),
});

/**
 * Ce qu'un agent doit encore faire pour entrer dans le back-office (section 20) :
 * associer son téléphone, saisir un code, ou plus rien.
 */
export const ETATS_DOUBLE_AUTHENTIFICATION = ['A_ACTIVER', 'CODE_REQUIS', 'VALIDEE'] as const;
export type EtatDoubleAuthentification = (typeof ETATS_DOUBLE_AUTHENTIFICATION)[number];

export const schemaReponseSession = z.object({
  accessToken: z.string(),
  /** Durée de validité du jeton d'accès, en secondes. */
  expiresIn: z.number(),
  /** Absent sur le web, où il est dans un cookie httpOnly. */
  refreshToken: z.string().optional(),
  utilisateur: schemaReponseMoi,
  /** null pour un client ou un loueur. */
  doubleAuthentification: z.enum(ETATS_DOUBLE_AUTHENTIFICATION).nullable(),
});

/** Secret à enregistrer dans une application d'authentification. */
export const schemaReponsePreparation = z.object({
  secret: z.string(),
  /** Contenu du QR code (otpauth://). */
  adresse: z.string(),
});

/** Les codes de secours ne sont donnés qu'une fois. */
export const schemaReponseActivation = schemaReponseSession.extend({
  codesSecours: z.array(z.string()),
});

export const schemaReponseDocument = z.object({
  id: schemaId,
  type: z.enum(TypeDocument),
  statut: z.enum(StatutDocument),
  motifRejet: z.string().nullable(),
  dateExpiration: jour.nullable(),
  deposeLe: instant,
  /** Lien signé, valable quelques minutes. */
  url: z.string(),
});

export const schemaReponseDossierKyc = z.object({
  utilisateurId: schemaId,
  prenom: z.string(),
  nom: z.string(),
  email: z.string(),
  telephone: z.string(),
  statutKyc: z.enum(StatutKyc),
  deposeLe: instant.nullable(),
});

export const schemaReponseDetailKyc = schemaReponseDossierKyc.extend({
  documents: z.array(schemaReponseDocument),
  historique: z.array(
    z.object({
      ancienStatut: z.string().nullable(),
      nouveauStatut: z.string(),
      auteur: z.string().nullable(),
      commentaire: z.string().nullable(),
      date: instant,
    }),
  ),
});

export function schemaPage<T extends z.ZodType>(element: T) {
  return z.object({
    data: z.array(element),
    meta: z.object({ page: z.number(), limit: z.number(), total: z.number() }),
  });
}

export type ReponseConfig = z.output<typeof schemaReponseConfig>;
export type ReponseMoi = z.output<typeof schemaReponseMoi>;
export type ReponseInscription = z.output<typeof schemaReponseInscription>;
export type ReponseSession = z.output<typeof schemaReponseSession>;
export type ReponsePreparation = z.output<typeof schemaReponsePreparation>;
export type ReponseActivation = z.output<typeof schemaReponseActivation>;
export type ReponseDocument = z.output<typeof schemaReponseDocument>;
export type ReponseDossierKyc = z.output<typeof schemaReponseDossierKyc>;
export type ReponseDetailKyc = z.output<typeof schemaReponseDetailKyc>;
