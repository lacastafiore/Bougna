import { z } from 'zod';
import { TypeDocument } from '../enums';
import { schemaId } from './communs';

/** Mois AAAA-MM, à Libreville. */
export const schemaMois = z
  .string()
  .regex(/^20\d{2}-(0[1-9]|1[0-2])$/, { error: 'Mois invalide (AAAA-MM attendu)' });

/** Sans mois : le mois en cours. */
export const schemaFiltreTableauDeBord = z.object({ mois: schemaMois.optional() });

const occupation = z.object({
  /** En % ; null si rien n'était à louer. */
  taux: z.number().nullable(),
  joursLoues: z.number(),
  joursLouables: z.number(),
});

/** Revenus : montants nets des locations, au mois de leur départ. */
export const schemaReponseTableauDeBord = z.object({
  mois: schemaMois,
  /** Les chiffres d'un mois en cours s'arrêtent à maintenant. */
  termine: z.boolean(),
  /** Premier mois où il y a quelque chose à voir. */
  premierMois: schemaMois,
  revenus: z.object({
    montant: z.number(),
    nbLocations: z.number(),
    moisPrecedent: z.number(),
    /** En %, pour un mois terminé seulement. */
    evolution: z.number().nullable(),
  }),
  occupation,
  /** Du plus ancien au plus récent, jusqu'au mois demandé. */
  graphique: z.array(z.object({ mois: schemaMois, montant: z.number() })),
  /** Aujourd'hui, quel que soit le mois demandé. */
  actuel: z.object({
    vehiculesPublies: z.number(),
    vehiculesEnLocation: z.number(),
    note: z.number().nullable(),
    nbAvis: z.number(),
  }),
  /** Du plus au moins rentable. */
  vehicules: z.array(
    occupation.extend({
      id: schemaId,
      nom: z.string(),
      immatriculation: z.string(),
      miniature: z.string().nullable(),
      revenus: z.number(),
      nbLocations: z.number(),
    }),
  ),
  aFaire: z.object({
    demandes: z.number(),
    papiers: z.array(
      z.object({
        type: z.enum(TypeDocument),
        /** null pour la pièce d'identité. */
        vehicule: z.object({ id: schemaId, nom: z.string() }).nullable(),
        dateExpiration: z.iso.date(),
        expire: z.boolean(),
      }),
    ),
    moyenEncaissementManquant: z.boolean(),
  }),
  /** Un relevé PDF existe pour ce mois. */
  releve: z.boolean(),
});

export type FiltreTableauDeBord = z.output<typeof schemaFiltreTableauDeBord>;
export type ReponseTableauDeBord = z.output<typeof schemaReponseTableauDeBord>;
