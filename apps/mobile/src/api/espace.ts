import type { Role } from '@bougna/shared';

/** Côté de l'application affiché : un compte peut être client et loueur. */
export type Espace = 'client' | 'loueur';

/** US-GEN-02 : espace du profil ; avec les deux profils, le dernier utilisé. */
export function espaceInitial(roles: Role[], dernier: string | null): Espace {
  if (!roles.includes('LOUEUR')) return 'client';
  if (!roles.includes('CLIENT')) return 'loueur';
  return dernier === 'loueur' ? 'loueur' : 'client';
}
