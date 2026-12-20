import { type ReponseSession, Role } from '@bougna/shared';
import { describe, expect, it, vi } from 'vitest';
import { ClientApi, ErreurApi, ErreurReseau } from './client';

const session = (accessToken: string) =>
  ({ accessToken, expiresIn: 900, utilisateur: { roles: [Role.ADMIN] } }) as ReponseSession;
const reponse = (statut: number, corps?: unknown) =>
  new Response(corps === undefined ? null : JSON.stringify(corps), { status: statut });
const refus = (statut: number, code: string) =>
  reponse(statut, { code, message: 'Refusé', traceId: 't' });

/** API simulée : `jeton` est le seul jeton d'accès valable. */
function preparer() {
  const etat = { jeton: 'a1', sessionValable: true };
  const envoyer = vi.fn(async (url: string | URL | Request, options?: RequestInit) => {
    const chemin = String(url);
    if (chemin === '/auth/refresh') {
      return etat.sessionValable
        ? reponse(200, session(etat.jeton))
        : refus(401, 'SESSION_EXPIREE');
    }
    if (chemin === '/auth/logout') return reponse(204);
    const { Authorization } = options?.headers as Record<string, string>;
    return Authorization === `Bearer ${etat.jeton}`
      ? reponse(200, { ok: true })
      : refus(401, 'NON_AUTHENTIFIE');
  });
  const api = new ClientApi('', envoyer);
  const appels = (chemin: string) => envoyer.mock.calls.filter(([url]) => url === chemin).length;
  return { api, etat, envoyer, appels };
}

describe('client du back-office', () => {
  it('reprend la session du cookie au premier appel', async () => {
    const { api, envoyer } = preparer();
    expect(await api.appeler('/admin/kyc')).toEqual({ ok: true });
    expect(envoyer.mock.calls[0]?.[1]).toMatchObject({
      credentials: 'include',
      headers: { 'X-Bougna-Client': 'admin' },
    });
  });

  it('renouvelle une seule fois un jeton expiré, pour plusieurs appels', async () => {
    const { api, etat, appels } = preparer();
    await api.appeler('/admin/kyc');
    etat.jeton = 'a2';
    await Promise.all([api.appeler('/admin/kyc'), api.appeler('/admin/vehicles')]);
    expect(appels('/auth/refresh')).toBe(2);
  });

  it('garde la marque UTF-8 des exports, pour les accents dans Excel', async () => {
    const api = new ClientApi('', async (url) =>
      String(url) === '/auth/refresh'
        ? reponse(200, session('a1'))
        : new Response('\ufeff"Référence"'),
    );
    expect(await api.appeler('/admin/bookings/export', { texte: true })).toBe('\ufeff"Référence"');
  });

  it('prévient quand la session est refusée', async () => {
    const { api, etat } = preparer();
    etat.sessionValable = false;
    api.surExpiration = vi.fn();
    await expect(api.appeler('/admin/kyc')).rejects.toMatchObject({ code: 'SESSION_EXPIREE' });
    expect(api.surExpiration).toHaveBeenCalledOnce();
  });

  it('attend le renouvellement en cours avant de se déconnecter', async () => {
    const { api, envoyer } = preparer();
    const renouvellement = api.renouveler();
    await api.deconnecter();
    await renouvellement;
    expect(envoyer.mock.calls.map(([url]) => url)).toEqual(['/auth/refresh', '/auth/logout']);
  });

  it('distingue une panne de réseau d’un refus', async () => {
    const coupe = new ClientApi('', () => Promise.reject(new TypeError('Failed to fetch')));
    await expect(coupe.renouveler()).rejects.toBeInstanceOf(ErreurReseau);
    const arretee = new ClientApi('', async () => reponse(503));
    await expect(arretee.renouveler()).rejects.toBeInstanceOf(ErreurReseau);
    const illisible = new ClientApi('', async () => new Response('<html>', { status: 500 }));
    await expect(illisible.renouveler()).rejects.toBeInstanceOf(ErreurApi);
  });
});
