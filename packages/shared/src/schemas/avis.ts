import { z } from 'zod';
import { StatutAvis } from '../enums';
import { schemaId, schemaInstant, schemaMotif, schemaPagination } from './communs';
import { schemaPage } from './reponses';
import type { avisDonne } from './reponses-avis';
import { avisRecu } from './reponses-avis';

export const NOTE_MAX = 5;
export const COMMENTAIRE_AVIS_MAX = 1000;

const schemaNote = z.int('Choisissez une note').min(1, 'Choisissez une note').max(NOTE_MAX);

/** Le client note aussi le véhicule ; l'API refuse cette note au loueur. */
export const schemaAvis = z.strictObject({
  note: schemaNote,
  noteVehicule: schemaNote.optional(),
  commentaire: z
    .string()
    .trim()
    .max(COMMENTAIRE_AVIS_MAX, 'Ce texte est trop long')
    .optional()
    .transform((texte) => texte || undefined),
});

/** Formulaire du client : la note du véhicule y est obligatoire. */
export const schemaAvisClient = schemaAvis.extend({ noteVehicule: schemaNote });

export const schemaReponseAvis = z.strictObject({
  texte: z
    .string()
    .trim()
    .min(1, 'Écrivez votre réponse')
    .max(COMMENTAIRE_AVIS_MAX, 'Ce texte est trop long'),
});

/** Avis reçus comme client, ou comme loueur. */
export const schemaFiltreAvisRecus = schemaPagination.extend({
  vue: z.enum(['client', 'loueur']),
});

export const schemaFiltreAvis = schemaPagination.extend({
  statut: z.enum(StatutAvis).default(StatutAvis.EN_ATTENTE),
});

/** « vuLe » : date du texte lu par l'agent, refusée si l'auteur l'a modifié depuis. */
export const schemaPublicationAvis = z.strictObject({
  objet: z.enum(['commentaire', 'reponse']),
  vuLe: schemaInstant,
});
export const schemaRejetAvis = schemaPublicationAvis.extend({ motif: schemaMotif });

const instant = z.iso.datetime();

/** Avis lu par un tiers : ni nom complet, ni réservation. */
export const schemaReponseAvisPublic = z.object({
  id: schemaId,
  /** « Sarah M. », ou null si le compte est supprimé. */
  auteur: z.string().nullable(),
  note: z.number(),
  noteVehicule: z.number().nullable(),
  commentaire: z.string().nullable(),
  date: instant,
  reponse: z.string().nullable(),
});

const moyenne = { note: z.number().nullable() };
/** Avis d'un véhicule, ou d'un client pour le loueur qui reçoit sa réservation. */
export const schemaReponseAvisPublics = schemaPage(schemaReponseAvisPublic).extend(moyenne);

export const schemaReponseAvisRecu = avisRecu.extend({
  auteur: z.string().nullable(),
  reservationId: schemaId,
  vehicule: z.string(),
});
export const schemaReponseAvisRecus = schemaPage(schemaReponseAvisRecu).extend(moyenne);

const texteModere = z.object({
  texte: z.string(),
  statut: z.enum(StatutAvis),
  motifRejet: z.string().nullable(),
  /** À renvoyer avec la décision. */
  date: instant,
});

export const schemaReponseAvisAdmin = z.object({
  id: schemaId,
  reference: z.string(),
  vehicule: z.string(),
  auteur: z.string(),
  cible: z.string(),
  parClient: z.boolean(),
  note: z.number(),
  noteVehicule: z.number().nullable(),
  creeLe: instant,
  /** Null : l'avis attend celui de l'autre partie, ou la fin du délai. */
  visibleLe: instant.nullable(),
  commentaire: texteModere.nullable(),
  reponse: texteModere.nullable(),
});

export type AvisSaisi = z.output<typeof schemaAvis>;
export type ReponseAvisSaisie = z.output<typeof schemaReponseAvis>;
export type FiltreAvisRecus = z.output<typeof schemaFiltreAvisRecus>;
export type FiltreAvis = z.output<typeof schemaFiltreAvis>;
export type PublicationAvis = z.output<typeof schemaPublicationAvis>;
export type RejetAvis = z.output<typeof schemaRejetAvis>;
export type AvisDonne = z.output<typeof avisDonne>;
export type AvisRecu = z.output<typeof avisRecu>;
export type ReponseAvisPublic = z.output<typeof schemaReponseAvisPublic>;
export type ReponseAvisPublics = z.output<typeof schemaReponseAvisPublics>;
export type ReponseAvisRecu = z.output<typeof schemaReponseAvisRecu>;
export type ReponseAvisRecus = z.output<typeof schemaReponseAvisRecus>;
export type ReponseAvisAdmin = z.output<typeof schemaReponseAvisAdmin>;
