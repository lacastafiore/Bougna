import { type Parametres, StatutReservation } from '@bougna/shared';
import { ajouterMinutes, type Periode } from './temps';

const HEURE = 60;
const JOUR = 24 * HEURE;

export interface LocationNotee {
  statut: StatutReservation;
  dateFin: Date;
  /** Retour confirmé par le loueur. */
  retourLe: Date | null;
}

export type ReglesAvis = Pick<
  Parametres,
  'avis.delai_jours' | 'avis.modification_minutes' | 'avis.ouverture_sans_retour_heures'
>;

/**
 * Période où les deux parties peuvent donner leur avis (10.6) : 14 jours après la
 * restitution. Sans retour confirmé, elle s'ouvre 24 h après la fin prévue : un
 * loueur ne peut pas échapper à une mauvaise note en laissant la location ouverte.
 */
export function periodeAvis(
  { statut, dateFin, retourLe }: LocationNotee,
  regles: ReglesAvis,
): Periode | null {
  let debut: Date;
  if (statut === StatutReservation.TERMINEE) debut = retourLe ?? dateFin;
  else if (statut === StatutReservation.EN_COURS) {
    debut = ajouterMinutes(dateFin, regles['avis.ouverture_sans_retour_heures'] * HEURE);
  } else return null;
  return { debut, fin: ajouterMinutes(debut, regles['avis.delai_jours'] * JOUR) };
}

export const dansPeriode = (periode: Periode | null, maintenant: Date): boolean =>
  periode !== null && maintenant >= periode.debut && maintenant < periode.fin;

/** L'auteur corrige son avis pendant quelques minutes, sauf si un agent a déjà décidé. */
export function finModification(
  { createdAt, modereLe }: { createdAt: Date; modereLe: Date | null },
  regles: ReglesAvis,
  maintenant: Date,
): Date | null {
  const fin = ajouterMinutes(createdAt, regles['avis.modification_minutes']);
  return modereLe || maintenant >= fin ? null : fin;
}

/**
 * Un avis se découvre quand les deux parties ont donné le leur, ou à la fin du
 * délai. Personne ne peut encore modifier le sien à ce moment : aucun avis n'est
 * écrit ou changé après avoir lu celui de l'autre.
 */
export function estDecouvert(
  avis: { createdAt: Date },
  autre: { createdAt: Date } | undefined,
  periode: Periode | null,
  regles: ReglesAvis,
  maintenant: Date,
): boolean {
  const fige = ({ createdAt }: { createdAt: Date }) =>
    maintenant >= ajouterMinutes(createdAt, regles['avis.modification_minutes']);
  if (!fige(avis) || (autre && !fige(autre))) return false;
  return autre !== undefined || periode === null || maintenant >= periode.fin;
}

/** « Sarah M. » : assez pour lire un avis, pas pour identifier la personne. */
export function nomPublic({ prenom, nom }: { prenom: string; nom: string }): string {
  const initiale = nom.trim().charAt(0).toUpperCase();
  return initiale ? `${prenom.trim()} ${initiale}.` : prenom.trim();
}
