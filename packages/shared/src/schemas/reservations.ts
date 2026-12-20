import { z } from 'zod';
import {
  MoyenPaiement,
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

/** Annulation par le loueur : le client en connaît la raison. */
export const schemaAnnulationLoueur = z.object({ motif: schemaMotif });

/** US-ADM-03. 0 % pour un client absent, 100 % par défaut. */
export const schemaAnnulationAdmin = z.object({
  motif: schemaMotif,
  remboursementPct: z.int().min(0).max(100).default(100),
});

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
export const schemaRefusReservation = z.object({ motif: schemaMotif });

/** US-LOU-05 : kilométrage et carburant facultatifs au MVP. */
export const schemaEtatDesLieux = z.object({
  kilometrage: z
    .int('Kilométrage invalide')
    .nonnegative('Kilométrage invalide')
    .max(5_000_000, 'Kilométrage invalide')
    .optional(),
  niveauCarburant: z.int().min(0).max(100).optional(),
  remarques: z.string().trim().max(1000).optional(),
});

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
export type EtatReservation = (typeof ETATS_RESERVATION)[number];
export type FiltreReservations = z.output<typeof schemaFiltreReservations>;
export type CriteresReservations = z.output<typeof schemaCriteresReservations>;
export type FiltreReservationsAdmin = z.output<typeof schemaFiltreReservationsAdmin>;
export type DeclenchementVersement = z.output<typeof schemaDeclenchementVersement>;
export type FiltreRemboursements = z.output<typeof schemaFiltreRemboursements>;
export type FiltreVersements = z.output<typeof schemaFiltreVersements>;
export type RefusReservation = z.output<typeof schemaRefusReservation>;
export type EtatDesLieuxSaisi = z.output<typeof schemaEtatDesLieux>;
export type InitiationPaiement = z.output<typeof schemaInitiationPaiement>;
export type MoyenEncaissementSaisi = z.output<typeof schemaMoyenEncaissement>;
