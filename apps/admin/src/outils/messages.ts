import { ErreurApi, ErreurReseau } from '@/api/client';
import { i18n } from '@/i18n';

/** Secondes à attendre après un refus HTTP 429, si l'API les indique. */
function attenteConseillee({ statut, details }: ErreurApi): number | null {
  if (statut !== 429) return null;
  const { attendreSecondes } = (details ?? {}) as { attendreSecondes?: unknown };
  return typeof attendreSecondes === 'number' ? attendreSecondes : null;
}

/** Texte à afficher : les messages de l'API sont déjà en français. */
export function messageErreur(erreur: unknown): string {
  if (erreur instanceof ErreurReseau) return i18n.t('erreurs.reseau');
  if (!(erreur instanceof ErreurApi)) return i18n.t('erreurs.inconnue');
  const attente = attenteConseillee(erreur);
  if (attente !== null) {
    const duree = attente < 60 ? `${attente} s` : `${Math.ceil(attente / 60)} min`;
    return i18n.t('erreurs.attente', { duree });
  }
  const message =
    erreur.statut >= 500
      ? i18n.t('erreurs.inconnue')
      : erreur.message || i18n.t('erreurs.inconnue');
  // La référence permet de retrouver l'erreur dans les journaux.
  return erreur.statut >= 500 && erreur.traceId
    ? `${message} ${i18n.t('erreurs.trace', { trace: erreur.traceId })}`
    : message;
}
