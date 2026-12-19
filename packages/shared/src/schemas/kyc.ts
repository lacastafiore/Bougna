import { z } from 'zod';
import { StatutKyc } from '../enums';
import { schemaId, schemaMotif, schemaPagination } from './communs';

/** GET /admin/kyc : file des dossiers, en attente par défaut (US-ADM-01). */
export const schemaFiltreKyc = schemaPagination.extend({
  statut: z.enum(StatutKyc).default(StatutKyc.EN_ATTENTE),
});

/** Le document examiné est précisé : il a pu être remplacé entre-temps. */
export const schemaValidationKyc = z.object({ documentId: schemaId });
export const schemaRejetKyc = schemaValidationKyc.extend({ motif: schemaMotif });
export const schemaDecisionMotivee = z.object({ motif: schemaMotif });

export type FiltreKyc = z.output<typeof schemaFiltreKyc>;
export type ValidationKyc = z.output<typeof schemaValidationKyc>;
export type RejetKyc = z.output<typeof schemaRejetKyc>;
export type DecisionMotivee = z.output<typeof schemaDecisionMotivee>;
