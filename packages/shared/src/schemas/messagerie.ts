import { z } from 'zod';
import { StatutReservation } from '../enums';
import { schemaId, schemaMotif, schemaPagination } from './communs';
import { schemaPage } from './reponses';

export const MESSAGE_MAX = 1000;

export const schemaMessage = z.strictObject({
  texte: z.string().trim().min(1, 'Écrivez un message').max(MESSAGE_MAX, 'Ce texte est trop long'),
});

/** Tout ce que l'autre partie a écrit jusqu'à ce message est lu. */
export const schemaLectureMessages = z.strictObject({ jusquA: schemaId });

export const schemaSignalement = z.strictObject({ motif: schemaMotif });

/** Conversations de l'espace client, ou de l'espace loueur. */
export const schemaFiltreConversations = schemaPagination.extend({
  vue: z.enum(['client', 'loueur']),
});

export const FILTRES_SIGNALEMENTS = ['A_TRAITER', 'TRAITES'] as const;
export const schemaFiltreSignalements = schemaPagination.extend({
  statut: z.enum(FILTRES_SIGNALEMENTS).default('A_TRAITER'),
});

/** Ce que l'administrateur a décidé, gardé avec le signalement. */
export const schemaSuiteSignalement = z.strictObject({ suite: schemaMotif });

const instant = z.iso.datetime();
const partie = z.enum(['client', 'loueur']);

export const schemaReponseMessage = z.object({
  id: schemaId,
  deMoi: z.boolean(),
  texte: z.string(),
  /** Un numéro ou un email y a été masqué. */
  masque: z.boolean(),
  date: instant,
  /** Lu par la personne qui l'a reçu. */
  lu: z.boolean(),
  /** Signalé par l'utilisateur. Un auteur ignore que son message est signalé. */
  signale: z.boolean(),
});

const conversation = z.object({
  /** Identifiant de la réservation : il y a une conversation par réservation. */
  id: schemaId,
  reference: z.string(),
  statut: z.enum(StatutReservation),
  vuePar: partie,
  /** Null : « Ancien membre ». */
  contact: z.string().nullable(),
  vehicule: z.object({
    marque: z.string(),
    modele: z.string(),
    annee: z.number(),
    miniature: z.string().nullable(),
  }),
  debut: instant,
  fin: instant,
  nonLus: z.number(),
});

export const schemaReponseConversation = conversation.extend({
  dernierMessage: z.object({ texte: z.string(), deMoi: z.boolean(), date: instant }).nullable(),
});

/** « nonLus » : messages non lus de toutes les conversations de cet espace. */
export const schemaReponseConversations = schemaPage(schemaReponseConversation).extend({
  nonLus: z.number(),
});

/** Messages du plus récent au plus ancien. */
export const schemaReponseEchanges = schemaPage(schemaReponseMessage).extend({
  conversation: conversation.extend({
    /** L'utilisateur peut écrire maintenant. */
    ouverte: z.boolean(),
    /** Dernier moment pour écrire ; null tant que la location n'est pas finie. */
    fermeLe: instant.nullable(),
    /** Les numéros et les emails sont masqués à l'envoi. */
    filtree: z.boolean(),
  }),
});

const signalement = z.object({
  motif: z.string(),
  signaleLe: instant,
  suite: z.string().nullable(),
  traiteLe: instant.nullable(),
});

/** Sans le texte : le lire ouvre la conversation, et cette lecture est journalisée. */
export const schemaReponseSignalement = signalement.extend({
  id: schemaId,
  reservationId: schemaId,
  reference: z.string(),
  vehicule: z.string(),
  auteur: z.string(),
  signalePar: z.string(),
});

/** Conversation lue par un administrateur, du plus ancien message au plus récent. */
export const schemaReponseConversationAdmin = schemaPage(
  z.object({
    id: schemaId,
    auteur: partie,
    texte: z.string(),
    masque: z.boolean(),
    date: instant,
    luLe: instant.nullable(),
    signalement: signalement.nullable(),
  }),
).extend({
  reservation: z.object({
    id: schemaId,
    reference: z.string(),
    statut: z.enum(StatutReservation),
    vehicule: z.string(),
    debut: instant,
    fin: instant,
    client: z.string(),
    loueur: z.string(),
  }),
});

export type MessageSaisi = z.output<typeof schemaMessage>;
export type LectureMessages = z.output<typeof schemaLectureMessages>;
export type SignalementSaisi = z.output<typeof schemaSignalement>;
export type SuiteSignalement = z.output<typeof schemaSuiteSignalement>;
export type FiltreConversations = z.output<typeof schemaFiltreConversations>;
export type FiltreSignalements = z.output<typeof schemaFiltreSignalements>;
export type StatutSignalement = FiltreSignalements['statut'];
export type ReponseMessage = z.output<typeof schemaReponseMessage>;
export type ReponseConversation = z.output<typeof schemaReponseConversation>;
export type ReponseConversations = z.output<typeof schemaReponseConversations>;
export type ReponseEchanges = z.output<typeof schemaReponseEchanges>;
export type ReponseSignalement = z.output<typeof schemaReponseSignalement>;
export type ReponseConversationAdmin = z.output<typeof schemaReponseConversationAdmin>;
