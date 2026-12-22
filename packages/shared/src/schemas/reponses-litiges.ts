import { z } from 'zod';
import { IssueLitige, MotifLitige, StatutLitige } from '../enums';
import { schemaId } from './communs';

const instant = z.iso.datetime();

/** Les liens des photos durent 5 minutes. */
export const photoLitige = z.object({
  id: schemaId,
  auteur: z.enum(['client', 'loueur']),
  legende: z.string().nullable(),
  url: z.string(),
  miniature: z.string(),
  date: instant,
});

/** Vu par les deux parties. Les sanctions n'y figurent pas : elles ne regardent que l'intéressé. */
export const reponseLitige = z.object({
  id: schemaId,
  motif: z.enum(MotifLitige),
  statut: z.enum(StatutLitige),
  auteur: z.enum(['client', 'loueur']),
  ouvertLe: instant,
  issue: z.enum(IssueLitige).nullable(),
  conclusion: z.string().nullable(),
  closLe: instant.nullable(),
  /** Le premier est la description du problème. */
  messages: z.array(
    z.object({
      id: schemaId,
      auteur: z.enum(['client', 'loueur', 'bougna']),
      texte: z.string(),
      date: instant,
    }),
  ),
  photos: z.array(photoLitige),
});
