import { attenteConseillee, ErreurApi, ErreurReseau } from '@/api/erreurs';
import { i18n } from '@/i18n';
import { fr } from '@/i18n/fr';

/** « 45 s » ou « 12 min ». */
export const formaterDuree = (secondes: number): string =>
  secondes < 60 ? `${secondes} s` : `${Math.ceil(secondes / 60)} min`;

/** « 3 h » ou « 45 min ». */
export const formaterDelai = (minutes: number): string =>
  minutes % 60 === 0 ? `${minutes / 60} h` : `${minutes} min`;

type CleMotif =
  | `periode.motifs.${keyof typeof fr.periode.motifs}`
  | `conducteur.motifs.${keyof typeof fr.conducteur.motifs}`;

/** Refus qui s'expliquent en détail, et où trouver la phrase de chaque motif. */
const REFUS_MOTIVES: Record<string, 'periode' | 'conducteur' | undefined> = {
  PERIODE_INVALIDE: 'periode',
  CONDUCTEUR_NON_ELIGIBLE: 'conducteur',
};

/** RG-03 : phrase pour chaque règle non respectée. */
export const expliquerPeriode = (
  motifs: readonly (keyof typeof fr.periode.motifs)[],
  regles: { dureeMinHeures: number; dureeMaxJours: number; prevenanceMinutes: number },
): string =>
  motifs.map((motif) => i18n.t(`periode.motifs.${motif}`, variables({ ...regles }))).join(' ');

/** Les limites viennent de la table parametre : rien n'est écrit en dur dans les textes. */
const variables = (details: Record<string, unknown>) => ({
  ...details,
  dureeMin: Number(details.dureeMinHeures),
  dureeMaxJours: Number(details.dureeMaxJours),
  ageMin: Number(details.ageMin),
  anciennetePermisAns: Number(details.anciennetePermisAns),
  prevenance: formaterDelai(Number(details.prevenanceMinutes)),
});

function expliquerRefus({ code, details }: ErreurApi): string | null {
  const groupe = REFUS_MOTIVES[code];
  const { motifs, ...limites } = (details ?? {}) as { motifs?: unknown };
  if (!groupe || !Array.isArray(motifs) || motifs.length === 0) return null;
  const connus: Record<string, string> = fr[groupe].motifs;
  // Motif ajouté à l'API depuis cette version : son message général suffit.
  if (!motifs.every((motif) => typeof motif === 'string' && motif in connus)) return null;
  return motifs
    .map((motif) => i18n.t(`${groupe}.motifs.${motif}` as CleMotif, variables(limites)))
    .join(' ');
}

const codes: Record<string, string | undefined> = fr.erreurs.codes;

/** Texte à afficher : les messages de l'API sont déjà en français. */
export function messageErreur(erreur: unknown): string {
  if (erreur instanceof ErreurReseau) return i18n.t('erreurs.reseau');
  if (!(erreur instanceof ErreurApi)) return i18n.t('erreurs.inconnue');
  const attente = attenteConseillee(erreur);
  if (attente !== null) return i18n.t('erreurs.attente', { duree: formaterDuree(attente) });
  const message =
    (expliquerRefus(erreur) ?? codes[erreur.code] ?? erreur.message) || i18n.t('erreurs.inconnue');
  // La référence permet au support de retrouver l'erreur dans les journaux.
  return erreur.statut >= 500 && erreur.traceId
    ? `${message} ${i18n.t('erreurs.trace', { trace: erreur.traceId })}`
    : message;
}

/** « 3 jours ». Les pluriels d'i18next manquent sur Android (Hermes). */
export const nommerJours = (nombre: number): string =>
  i18n.t(nombre > 1 ? 'commun.jours' : 'commun.jour', { nombre });
