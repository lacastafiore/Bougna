import { attenteConseillee, ErreurApi, ErreurReseau } from '@/api/erreurs';
import { i18n } from '@/i18n';
import { fr } from '@/i18n/fr';

/** « 45 s » ou « 12 min ». */
export const formaterDuree = (secondes: number): string =>
  secondes < 60 ? `${secondes} s` : `${Math.ceil(secondes / 60)} min`;

const codes: Record<string, string | undefined> = fr.erreurs.codes;

/** Texte à afficher : les messages de l'API sont déjà en français. */
export function messageErreur(erreur: unknown): string {
  if (erreur instanceof ErreurReseau) return i18n.t('erreurs.reseau');
  if (!(erreur instanceof ErreurApi)) return i18n.t('erreurs.inconnue');
  const attente = attenteConseillee(erreur);
  if (attente !== null) return i18n.t('erreurs.attente', { duree: formaterDuree(attente) });
  const message = (codes[erreur.code] ?? erreur.message) || i18n.t('erreurs.inconnue');
  // La référence permet au support de retrouver l'erreur dans les journaux.
  return erreur.statut >= 500 && erreur.traceId
    ? `${message} ${i18n.t('erreurs.trace', { trace: erreur.traceId })}`
    : message;
}
