import type { ReponseConfig, ReponseDevis, ReponsePeriodes } from '@bougna/shared';
import type { JoursChoisis } from './calendrier';
import { ajouterJours, heureLocale, jourLocal, versInstant } from './dates';

/** Instants ISO, tels qu'attendus par l'API. */
export interface Periode {
  debut: string;
  fin: string;
}

export type ReglesPeriode = Pick<
  ReponseConfig,
  'dureeMinHeures' | 'dureeMaxJours' | 'prevenanceMinutes'
>;
export type MotifPeriode = 'DUREE_TROP_COURTE' | 'DUREE_TROP_LONGUE' | 'PREVENANCE_INSUFFISANTE';

const HEURE_MS = 60 * 60_000;
const HEURE_PAR_DEFAUT = 9;

export const creerPeriode = (
  [jourDebut, heureDebut]: [string, number],
  [jourFin, heureFin]: [string, number],
): Periode => ({
  debut: versInstant(jourDebut, heureDebut).toISOString(),
  fin: versInstant(jourFin, heureFin).toISOString(),
});

/** RG-03, vérifiée dès la saisie. L'API garde le dernier mot. */
export function controlerPeriode(
  { debut, fin }: Periode,
  maintenant: Date,
  regles: ReglesPeriode,
): MotifPeriode[] {
  const duree = Date.parse(fin) - Date.parse(debut);
  const motifs: MotifPeriode[] = [];
  if (duree < regles.dureeMinHeures * HEURE_MS) motifs.push('DUREE_TROP_COURTE');
  if (duree > regles.dureeMaxJours * 24 * HEURE_MS) motifs.push('DUREE_TROP_LONGUE');
  if (Date.parse(debut) < maintenant.getTime() + regles.prevenanceMinutes * 60_000) {
    motifs.push('PREVENANCE_INSUFFISANTE');
  }
  return motifs;
}

/** Deux jours à partir du premier matin possible, dès demain. */
export function periodeParDefaut(maintenant: Date, regles: ReglesPeriode): Periode {
  const auPlusTot = maintenant.getTime() + regles.prevenanceMinutes * 60_000;
  let jour = ajouterJours(jourLocal(maintenant), 1);
  while (versInstant(jour, HEURE_PAR_DEFAUT).getTime() < auPlusTot) jour = ajouterJours(jour, 1);
  const duree = Math.max(2, Math.ceil(regles.dureeMinHeures / 24));
  return creerPeriode([jour, HEURE_PAR_DEFAUT], [ajouterJours(jour, duree), HEURE_PAR_DEFAUT]);
}

/**
 * Location correspondant à des jours touchés dans le calendrier du client : du premier au
 * dernier, ou jusqu'au lendemain pour un seul. Départ à 9 h, ou à la première heure encore
 * possible ce jour-là ; null s'il n'y en a plus.
 */
export function periodeDesJours(
  { premier, dernier }: JoursChoisis,
  maintenant: Date,
  regles: ReglesPeriode,
): Periode | null {
  const retour =
    premier === dernier
      ? ajouterJours(premier, Math.max(1, Math.ceil(regles.dureeMinHeures / 24)))
      : dernier;
  for (let heure = HEURE_PAR_DEFAUT; heure < 24; heure++) {
    const periode = creerPeriode([premier, heure], [retour, heure]);
    if (!controlerPeriode(periode, maintenant, regles).includes('PREVENANCE_INSUFFISANTE')) {
      return periode;
    }
  }
  return null;
}

/**
 * Tranche de 24 h entamée (10.2) : elle est due en entier, et le client doit le savoir avant
 * de valider. Null si la durée tombe juste. `retourPlein` évite le dernier jour.
 */
export function trancheEntamee({ debut, fin }: Periode) {
  const heures = Math.round((Date.parse(fin) - Date.parse(debut)) / HEURE_MS);
  const joursPleins = Math.floor(heures / 24);
  if (joursPleins < 1 || heures % 24 === 0) return null;
  return {
    heures,
    nbJours: joursPleins + 1,
    joursPleins,
    retourPlein: versInstant(
      ajouterJours(jourLocal(debut), joursPleins),
      heureLocale(debut),
    ).toISOString(),
  };
}

/** Un jour n'est grisé que s'il est occupé en entier : on peut louer à partir de midi. */
export function estJourOccupe(jour: string, occupations: ReponsePeriodes): boolean {
  const debut = versInstant(jour, 0).getTime();
  const fin = debut + 24 * HEURE_MS;
  return occupations.some((o) => Date.parse(o.debut) <= debut && Date.parse(o.fin) >= fin);
}

/** Une ligne par tarif, dans l'ordre des jours : « 45 000 FCFA × 3 jours ». */
export function regrouperTarifs(detail: ReponseDevis['detail']) {
  const lignes: { prixJour: number; jours: number }[] = [];
  for (const { prixJour } of detail) {
    const ligne = lignes.find((l) => l.prixJour === prixJour);
    if (ligne) ligne.jours++;
    else lignes.push({ prixJour, jours: 1 });
  }
  return lignes;
}
