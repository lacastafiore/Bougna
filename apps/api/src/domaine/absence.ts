import type { Parametres } from '@bougna/shared';
import { ajouterMinutes } from './temps';

/** Le loueur attend le client avant de pouvoir signaler son absence. */
export const debutDeclaration = (
  dateDebut: Date,
  regles: Pick<Parametres, 'absence.declaration_minutes'>,
): Date => ajouterMinutes(dateDebut, regles['absence.declaration_minutes']);

/** Bougna décide une fois que le client a répondu, ou que son temps est écoulé. */
export const absenceDecidable = (
  { repondueLe, repondreAvant }: { repondueLe: Date | null; repondreAvant: Date },
  maintenant: Date,
): boolean => repondueLe !== null || maintenant >= repondreAvant;
