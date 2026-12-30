import type { Parametres } from '@bougna/shared';
import { ajouterMinutes } from './temps';

/**
 * Fin du temps laissé au client pour choisir un autre véhicule ; null s'il est trop
 * tard pour lui en proposer un. Le véhicule choisi par le loueur peut l'être jusqu'au
 * départ ; les autres loueurs gardent le temps de se préparer.
 */
export function echeanceRemplacement(
  { dateDebut, proposeParLoueur }: { dateDebut: Date; proposeParLoueur: boolean },
  maintenant: Date,
  regles: Pick<Parametres, 'remplacement.delai_minutes' | 'reservation.prevenance_minutes'>,
): Date | null {
  const prevenance = proposeParLoueur ? 0 : regles['reservation.prevenance_minutes'];
  const limite = ajouterMinutes(dateDebut, -prevenance);
  if (limite <= maintenant) return null;
  const fin = ajouterMinutes(maintenant, regles['remplacement.delai_minutes']);
  return fin < limite ? fin : limite;
}

/** Bornes du prix par jour d'un véhicule similaire. */
export function fourchettePrix(prixJour: number, ecartPct: number): { min: number; max: number } {
  const ecart = Math.round((prixJour * ecartPct) / 100);
  return { min: prixJour - ecart, max: prixJour + ecart };
}
