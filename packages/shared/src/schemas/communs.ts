import { z } from 'zod';
import { PAGINATION_LIMITE_MAX } from '../constantes';

export const schemaId = z.uuid({ error: 'Identifiant invalide' });

/** Montant en francs CFA : entier, jamais négatif (10.2). */
export const schemaMontant = z
  .int({ error: 'Le montant doit être un nombre entier' })
  .nonnegative('Le montant ne peut pas être négatif');

/** Instant ISO 8601 avec fuseau (Z ou décalage), converti en Date UTC. */
export const schemaInstant = z.iso
  .datetime({ offset: true, error: 'Date invalide (format ISO 8601 attendu)' })
  .transform((valeur) => new Date(valeur));

/** Date calendaire sans heure, ex. 1992-05-14. */
export const schemaJour = z.iso.date({ error: 'Date invalide (AAAA-MM-JJ attendu)' });

/**
 * Numéro gabonais, normalisé en E.164. Accepte 077 00 00 01, 24177000001,
 * 0024177000001 ou +24177000001.
 */
export const schemaTelephone = z
  .string()
  .transform((saisie) => {
    const chiffres = saisie.replace(/[\s.\-()]/g, '').replace(/^(\+|00)/, '');
    if (/^241\d{8}$/.test(chiffres)) return `+${chiffres}`;
    if (/^0\d{8}$/.test(chiffres)) return `+241${chiffres.slice(1)}`;
    return saisie;
  })
  .pipe(z.string().regex(/^\+241\d{8}$/, 'Numéro de téléphone gabonais invalide'));

export const schemaEmail = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Adresse email invalide' }));

export const schemaMotDePasse = z
  .string()
  .min(8, 'Le mot de passe doit contenir au moins 8 caractères')
  .max(128, 'Le mot de passe est trop long');

export const schemaCoordonnees = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

/** Paramètres ?page&limit (14.1). */
export const schemaPagination = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(PAGINATION_LIMITE_MAX).default(20),
});

export const schemaMotif = z
  .string()
  .trim()
  .min(3, 'Le motif est obligatoire')
  .max(500, 'Le motif est trop long');

/** Format d'erreur unique de l'API (14.1). */
export const schemaErreurApi = z.object({
  code: z.string(),
  message: z.string(),
  details: z.unknown().optional(),
  traceId: z.string(),
});

export type Pagination = z.output<typeof schemaPagination>;
export type ErreurApi = z.infer<typeof schemaErreurApi>;

export interface ReponsePaginee<T> {
  data: T[];
  meta: { page: number; limit: number; total: number };
}

/** Ajoute à un objet { debut, fin } le contrôle de l'ordre des dates. */
export function finApresDebut(periode: { debut: Date; fin: Date }): boolean {
  return periode.fin.getTime() > periode.debut.getTime();
}

export const ERREUR_PERIODE = {
  error: 'La fin doit être postérieure au début',
  path: ['fin'],
};
