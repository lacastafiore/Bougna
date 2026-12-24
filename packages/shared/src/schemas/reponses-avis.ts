import { z } from 'zod';
import { StatutAvis } from '../enums';
import { schemaId } from './communs';

const instant = z.iso.datetime();

/** Texte vu par son auteur : il sait s'il est publié, et sinon pourquoi. */
const texteSuivi = z.object({
  texte: z.string(),
  statut: z.enum(StatutAvis),
  motifRejet: z.string().nullable(),
});

const notes = z.object({
  id: schemaId,
  /** Note de la personne, de 1 à 5. */
  note: z.number(),
  /** Donnée par le client seulement. */
  noteVehicule: z.number().nullable(),
});

/** Avis vu par son auteur. */
export const avisDonne = notes.extend({
  commentaire: texteSuivi.nullable(),
  /** Null dès que l'avis est figé. */
  modifiableJusquAu: instant.nullable(),
  visible: z.boolean(),
  /** Réponse publiée de l'autre partie. */
  reponse: z.string().nullable(),
});

/** Avis visible, vu par la personne notée. Un commentaire rejeté n'est pas transmis. */
export const avisRecu = notes.extend({
  commentaire: z.string().nullable(),
  date: instant,
  /** La sienne : une seule est possible. */
  reponse: texteSuivi.nullable(),
});
