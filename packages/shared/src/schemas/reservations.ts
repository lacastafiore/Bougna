import { z } from 'zod';
import { MoyenPaiement, TypeMoyenEncaissement } from '../enums';
import {
  ERREUR_PERIODE,
  finApresDebut,
  schemaId,
  schemaInstant,
  schemaMotif,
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

export const schemaAnnulation = z.object({ motif: schemaMotif.optional() });

/** US-LOU-04 : un refus est toujours motivé. */
export const schemaRefusReservation = z.object({ motif: schemaMotif });

/** US-LOU-05 : kilométrage et carburant facultatifs au MVP. */
export const schemaEtatDesLieux = z.object({
  kilometrage: z.int().nonnegative().optional(),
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
export type RefusReservation = z.output<typeof schemaRefusReservation>;
export type EtatDesLieuxSaisi = z.output<typeof schemaEtatDesLieux>;
export type InitiationPaiement = z.output<typeof schemaInitiationPaiement>;
export type MoyenEncaissementSaisi = z.output<typeof schemaMoyenEncaissement>;
