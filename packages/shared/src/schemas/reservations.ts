import { z } from 'zod';
import {
  MoyenPaiement,
  ReponseAbsence,
  StatutRemboursement,
  StatutReservation,
  StatutVersement,
  TypeMoyenEncaissement,
} from '../enums';
import {
  ERREUR_PERIODE,
  finApresDebut,
  schemaId,
  schemaInstant,
  schemaMontant,
  schemaMotif,
  schemaPagination,
  schemaTelephone,
} from './communs';

const schemaLieu = z.string().trim().min(2, 'Le lieu est obligatoire').max(200);

/** POST /vehicles/{id}/quote */
export const schemaDevis = z
  .object({ debut: schemaInstant, fin: schemaInstant })
  .refine(finApresDebut, ERREUR_PERIODE);

/**
 * US-CLI-05. Aucun montant n'est accepté : strictObject rejette tout champ
 * inconnu, le prix est toujours calculé par le serveur (10.2).
 */
export const schemaCreationReservation = z
  .strictObject({
    vehiculeId: schemaId,
    debut: schemaInstant,
    fin: schemaInstant,
    lieuPrise: schemaLieu,
    lieuRetour: schemaLieu,
    conditionsAnnulationAcceptees: z.literal(true, {
      error: "Vous devez accepter les conditions d'annulation",
    }),
  })
  .refine(finApresDebut, ERREUR_PERIODE);

export const schemaAnnulation = z.object({
  motif: schemaMotif.optional(),
  /** Montant affiché au client avant de confirmer (US-CLI-07). */
  montantRembourseAttendu: schemaMontant,
});

/** Le loueur peut proposer un autre de ses véhicules, au prix de la réservation. */
const fin = z.object({ motif: schemaMotif, vehiculeProposeId: schemaId.optional() });

/** Annulation par le loueur : le client en connaît la raison. */
export const schemaAnnulationLoueur = fin;

/** Véhicule choisi par le client à la place de celui qu'il n'aura pas. */
export const schemaChoixRemplacement = z.strictObject({ vehiculeId: schemaId });

/** US-ADM-03. 0 % pour un client absent, 100 % par défaut. */
export const schemaAnnulationAdmin = z.object({
  motif: schemaMotif,
  remboursementPct: z.int().min(0).max(100).default(100),
});

/** Réponse du client signalé absent. */
export const schemaReponseAbsence = z
  .strictObject({
    reponse: z.enum(ReponseAbsence),
    texte: schemaMotif.optional(),
  })
  .refine(({ reponse, texte }) => reponse !== ReponseAbsence.CONTESTE || texte !== undefined, {
    error: 'Expliquez ce qui s’est passé',
    path: ['texte'],
  });

/** Date de la réponse lue par l'agent : la décision est refusée si elle a changé. */
export const schemaConfirmationAbsence = z.strictObject({ reponseVueLe: schemaInstant.nullable() });
export const schemaRefusAbsence = schemaConfirmationAbsence.extend({ motif: schemaMotif });

/** Onglets des écrans CLI-05 et LOU-04. */
export const ETATS_RESERVATION = [
  'a_traiter',
  'a_venir',
  'en_cours',
  'terminees',
  'annulees',
] as const;
export const schemaFiltreReservations = schemaPagination.extend({
  etat: z.enum(ETATS_RESERVATION).optional(),
});

/** US-ADM-03 : la période porte sur le début de la location. */
export const schemaCriteresReservations = z.object({
  statut: z.enum(StatutReservation).optional(),
  du: schemaInstant.optional(),
  au: schemaInstant.optional(),
  loueurId: schemaId.optional(),
  clientId: schemaId.optional(),
  reference: z.string().trim().max(30).optional(),
  /** Client signalé absent : à décider maintenant, ou à qui il reste du temps pour répondre. */
  absence: z.enum(['A_DECIDER', 'EN_ATTENTE']).optional(),
  /** Référence, nom ou téléphone du client ou du loueur. */
  recherche: z.string().trim().max(100).optional(),
});
export const schemaFiltreReservationsAdmin = schemaPagination.extend(
  schemaCriteresReservations.shape,
);

/** US-ADM-04 */
export const schemaDeclenchementVersement = z.strictObject({
  loueurId: schemaId,
  /** Montant affiché à l'agent : le versement est refusé s'il a changé. */
  montantAttendu: z.int().positive(),
});
export const schemaFiltreRemboursements = schemaPagination.extend({
  statut: z.enum(StatutRemboursement).optional(),
});
export const schemaFiltreVersements = schemaPagination.extend({
  statut: z.enum(StatutVersement).optional(),
});

/** US-LOU-04 : un refus est toujours motivé. */
export const schemaRefusReservation = fin;

/** US-CLI-06. Comme pour la réservation, aucun montant n'est accepté. */
export const schemaInitiationPaiement = z.strictObject({
  reservationId: schemaId,
  moyen: z.enum(MoyenPaiement),
  telephone: schemaTelephone,
});

const schemaTitulaire = z.string().trim().min(2, 'Le titulaire est obligatoire').max(120);

/** US-LOU-06 */
export const schemaMoyenEncaissement = z.discriminatedUnion('type', [
  z.object({
    type: z.enum([TypeMoyenEncaissement.AIRTEL, TypeMoyenEncaissement.MOOV]),
    titulaire: schemaTitulaire,
    numero: schemaTelephone,
  }),
  z.object({
    type: z.literal(TypeMoyenEncaissement.BANQUE),
    titulaire: schemaTitulaire,
    numero: z
      .string()
      .transform((iban) => iban.replace(/\s/g, '').toUpperCase())
      .pipe(z.string().regex(/^[A-Z0-9]{10,34}$/, 'Numéro de compte invalide')),
  }),
]);

export type Devis = z.output<typeof schemaDevis>;
export type CreationReservation = z.output<typeof schemaCreationReservation>;
export type Annulation = z.output<typeof schemaAnnulation>;
export type AnnulationLoueur = z.output<typeof schemaAnnulationLoueur>;
export type AnnulationAdmin = z.output<typeof schemaAnnulationAdmin>;
export type ChoixRemplacement = z.output<typeof schemaChoixRemplacement>;
export type ReponseAbsenceSaisie = z.output<typeof schemaReponseAbsence>;
export type ConfirmationAbsence = z.output<typeof schemaConfirmationAbsence>;
export type RefusAbsence = z.output<typeof schemaRefusAbsence>;
export type EtatReservation = (typeof ETATS_RESERVATION)[number];
export type FiltreReservations = z.output<typeof schemaFiltreReservations>;
export type CriteresReservations = z.output<typeof schemaCriteresReservations>;
export type FiltreReservationsAdmin = z.output<typeof schemaFiltreReservationsAdmin>;
export type DeclenchementVersement = z.output<typeof schemaDeclenchementVersement>;
export type FiltreRemboursements = z.output<typeof schemaFiltreRemboursements>;
export type FiltreVersements = z.output<typeof schemaFiltreVersements>;
export type RefusReservation = z.output<typeof schemaRefusReservation>;
export type InitiationPaiement = z.output<typeof schemaInitiationPaiement>;
export type MoyenEncaissementSaisi = z.output<typeof schemaMoyenEncaissement>;
