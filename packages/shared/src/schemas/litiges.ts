import { z } from 'zod';
import { IssueLitige, MotifLitige, StatutLitige, StatutReservation, TypeSanction } from '../enums';
import { schemaId, schemaMotif, schemaPagination } from './communs';
import { schemaReponseEtatDesLieux } from './reponses-reservations';
import type { photoLitige } from './reponses-litiges';
import { reponseLitige } from './reponses-litiges';

const schemaTexte = z
  .string()
  .trim()
  .min(10, 'Décrivez le problème en quelques mots')
  .max(2000, 'Ce texte est trop long');

/** Ouvert par le client ou le loueur, du jour du départ au jour du retour. */
export const schemaCreationLitige = z.strictObject({
  motif: z.enum(MotifLitige, 'Choisissez un motif'),
  description: schemaTexte,
});

export const schemaMessageLitige = z.strictObject({
  texte: z.string().trim().min(1, 'Écrivez un message').max(2000, 'Ce texte est trop long'),
});

export const schemaPhotoLitige = z.object({ legende: z.string().trim().max(100).optional() });

/** « SANCTIONNES » : litiges où une suspension ou une exclusion est encore en cours. */
export const FILTRES_LITIGES = [StatutLitige.OUVERT, StatutLitige.CLOS, 'SANCTIONNES'] as const;

export const schemaFiltreLitiges = schemaPagination.extend({
  statut: z.enum(FILTRES_LITIGES).default(StatutLitige.OUVERT),
});

/** Bougna constate l'issue, sans effet sur l'argent. Les deux parties lisent la conclusion. */
export const schemaClotureLitige = z.strictObject({
  issue: z.enum(IssueLitige, "Choisissez l'issue"),
  conclusion: schemaMotif,
});

export const JOURS_SUSPENSION_MAX = 365;

export const schemaSanction = z
  .strictObject({
    partie: z.enum(['client', 'loueur'], 'Choisissez la personne'),
    type: z.enum(TypeSanction, 'Choisissez la sanction'),
    /** Durée d'une suspension. */
    jours: z
      .number('Indiquez un nombre de jours')
      .int()
      .min(1)
      .max(JOURS_SUSPENSION_MAX)
      .optional(),
    motif: schemaMotif,
  })
  .refine(({ type, jours }) => (type === TypeSanction.SUSPENSION) === (jours !== undefined), {
    path: ['jours'],
    message: 'La durée est obligatoire pour une suspension, et pour elle seule',
  });

export const schemaLeveeSanction = z.strictObject({ motif: schemaMotif });

const instant = z.iso.datetime();

const sanction = z.object({
  id: schemaId,
  /** Litige où elle a été décidée : c'est là qu'elle se lève. */
  litigeId: schemaId,
  type: z.enum(TypeSanction),
  motif: z.string(),
  creeeLe: instant,
  finLe: instant.nullable(),
  leveeLe: instant.nullable(),
  /** Ni levée, ni terminée. Une suspension active sans fin est automatique. */
  active: z.boolean(),
  /** Avertissement en cours : locations sans litige avant son retrait. */
  locationsRestantes: z.number().nullable(),
});

/** Passé de la personne, utile pour décider d'une sanction. */
const partie = z.object({
  id: schemaId,
  nom: z.string(),
  telephone: z.string(),
  nbLitiges: z.number(),
  /** Avertissements en cours, et nombre qui suspend le compte. */
  avertissements: z.number(),
  avertissementsMax: z.number(),
  sanctions: z.array(sanction),
});

export const schemaReponseLitigeAdmin = z.object({
  id: schemaId,
  reference: z.string(),
  vehicule: z.string(),
  motif: z.enum(MotifLitige),
  statut: z.enum(StatutLitige),
  auteur: z.enum(['client', 'loueur']),
  client: z.string(),
  loueur: z.string(),
  ouvertLe: instant,
});

export const schemaReponseDetailLitige = reponseLitige.extend({
  reservation: z.object({
    id: schemaId,
    reference: z.string(),
    statut: z.enum(StatutReservation),
    vehicule: z.string(),
    debut: instant,
    fin: instant,
    caution: z.number(),
  }),
  client: partie,
  loueur: partie,
  etatsDesLieux: z.array(schemaReponseEtatDesLieux),
});

export type CreationLitige = z.output<typeof schemaCreationLitige>;
export type MessageLitige = z.output<typeof schemaMessageLitige>;
export type PhotoLitigeSaisie = z.output<typeof schemaPhotoLitige>;
export type FiltreLitiges = z.output<typeof schemaFiltreLitiges>;
export type FiltreStatutLitige = FiltreLitiges['statut'];
export type ClotureLitige = z.output<typeof schemaClotureLitige>;
export type SanctionSaisie = z.output<typeof schemaSanction>;
export type LeveeSanction = z.output<typeof schemaLeveeSanction>;
export type ReponseLitige = z.output<typeof reponseLitige>;
export type ReponsePhotoLitige = z.output<typeof photoLitige>;
export type ReponseLitigeAdmin = z.output<typeof schemaReponseLitigeAdmin>;
export type ReponseDetailLitige = z.output<typeof schemaReponseDetailLitige>;
export type ReponseSanction = z.output<typeof sanction>;
