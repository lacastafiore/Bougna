import { schemaErreurApi } from '@bougna/shared';

/** Refus de l'API, avec son code stable (14.1). */
export class ErreurApi extends Error {
  constructor(
    readonly statut: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
    readonly traceId?: string,
  ) {
    super(message);
    this.name = 'ErreurApi';
  }
}

/** L'API n'a pas répondu : pas de réseau, délai dépassé ou serveur arrêté. */
export class ErreurReseau extends Error {
  constructor() {
    super('RESEAU');
    this.name = 'ErreurReseau';
  }
}

export function lireErreur(statut: number, corps: unknown): ErreurApi {
  const { success, data } = schemaErreurApi.safeParse(corps);
  if (!success) return new ErreurApi(statut, 'ERREUR_INCONNUE', '');
  return new ErreurApi(statut, data.code, data.message, data.details, data.traceId);
}

/** Messages par champ, quand l'API refuse une saisie (DONNEES_INVALIDES). */
export function erreursDeChamps(erreur: unknown): Record<string, string> {
  if (!(erreur instanceof ErreurApi) || !Array.isArray(erreur.details)) return {};
  const champs: Record<string, string> = {};
  for (const detail of erreur.details as { champ?: unknown; message?: unknown }[]) {
    if (typeof detail?.champ === 'string' && typeof detail.message === 'string') {
      champs[detail.champ] ??= detail.message;
    }
  }
  return champs;
}

/** Secondes à attendre après un refus HTTP 429, si l'API les indique. */
export function attenteConseillee(erreur: unknown): number | null {
  if (!(erreur instanceof ErreurApi) || erreur.statut !== 429) return null;
  const { attendreSecondes } = (erreur.details ?? {}) as { attendreSecondes?: unknown };
  return typeof attendreSecondes === 'number' ? attendreSecondes : null;
}
