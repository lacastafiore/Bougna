import { z } from 'zod';

/** Canaux dont l'administrateur modifie les textes ; les SMS restent simulés. */
export const CANAUX_MODELES = ['PUSH', 'EMAIL'] as const;
export type CanalModele = (typeof CANAUX_MODELES)[number];

/** Un push trop long est coupé par le téléphone, puis refusé par le service d'envoi. */
export const LONGUEUR_MODELE: Record<CanalModele, number> = { PUSH: 500, EMAIL: 3000 };

export const schemaModele = z.strictObject({
  titre: z
    .string()
    .trim()
    .min(1, 'Le titre est obligatoire')
    .max(100, 'Le titre a 100 caractères au maximum')
    .regex(/^[^\r\n]*$/, 'Le titre tient sur une ligne'),
  contenu: z
    .string()
    .trim()
    .transform((texte) => texte.replaceAll('\r\n', '\n'))
    .pipe(
      z
        .string()
        .min(1, 'Le texte est obligatoire')
        .max(LONGUEUR_MODELE.EMAIL, `Le texte a ${LONGUEUR_MODELE.EMAIL} caractères au maximum`),
    ),
});
export const schemaCanalModele = z.enum(CANAUX_MODELES);

const texte = z.object({ titre: z.string(), contenu: z.string() });

export const schemaReponseModele = texte.extend({
  evenement: z.string(),
  canal: schemaCanalModele,
  /** Rubrique d'affichage. */
  groupe: z.string(),
  /** L'email part même si la personne a coupé les emails. */
  emailObligatoire: z.boolean(),
  /** Mots remplacés à l'envoi, à écrire entre accolades. */
  variables: z.array(z.string()),
  /** Texte fourni par Bougna au départ, ou null s'il n'y en a pas. */
  origine: texte.nullable(),
  modifieLe: z.iso.datetime(),
});

/** Message tel qu'il sera reçu, avec des valeurs d'essai. */
export const schemaReponseApercu = texte.extend({
  /** Page complète de l'email ; null pour un push. */
  html: z.string().nullable(),
});

export type Modele = z.output<typeof schemaModele>;
export type ReponseModele = z.output<typeof schemaReponseModele>;
export type ReponseApercu = z.output<typeof schemaReponseApercu>;
