import type { ReponseSession } from '@bougna/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ClientApi } from './client';
import { ErreurApi, ErreurReseau } from './erreurs';
import type { Reponse, Requete } from './transport';

const session = (n: number, web = false) =>
  ({
    accessToken: `acces-${n}`,
    expiresIn: 900,
    ...(web ? {} : { refreshToken: `jeton-${n}` }),
    utilisateur: {},
  }) as ReponseSession;

const refus = (statut: number, code: string): Reponse => ({
  statut,
  corps: { code, message: 'Refusé.', traceId: 't' },
});

let coffre: Map<string, string>;
let envois: Requete[];
let repondre: (requete: Requete) => Reponse | Promise<Reponse>;

function creer(web = false) {
  return new ClientApi({
    adresse: 'https://api.test',
    web,
    stockage: {
      lire: async (cle) => coffre.get(cle) ?? null,
      ecrire: async (cle, valeur) => void coffre.set(cle, valeur),
      effacer: async (cle) => void coffre.delete(cle),
    },
    envoyer: async (requete) => {
      envois.push(requete);
      return repondre(requete);
    },
  });
}
const vers = (chemin: string) => envois.filter(({ url }) => url.endsWith(chemin));

beforeEach(() => {
  coffre = new Map();
  envois = [];
  repondre = () => ({ statut: 200, corps: {} });
});

describe('appels', () => {
  it("envoie le jeton, l'application et la clé d'idempotence", async () => {
    const api = creer();
    await api.adopter(session(1));
    await api.appeler('/bookings', { methode: 'POST', corps: { a: 1 }, cle: 'cle' });
    expect(envois[0]).toMatchObject({
      methode: 'POST',
      url: 'https://api.test/bookings',
      corps: '{"a":1}',
      enTetes: {
        Authorization: 'Bearer acces-1',
        'X-Bougna-Client': 'mobile',
        'Idempotency-Key': 'cle',
        'Content-Type': 'application/json',
      },
    });
    await api.appeler('/config', { publique: true });
    expect(envois[1]?.enTetes.Authorization).toBeUndefined();
  });

  it('laisse le navigateur écrire le type d’un formulaire', async () => {
    const api = creer();
    await api.adopter(session(1));
    await api.appeler('/me/documents', { methode: 'POST', corps: new FormData() });
    expect(envois[0]?.corps).toBeInstanceOf(FormData);
    expect(envois[0]?.enTetes['Content-Type']).toBeUndefined();
  });

  it('distingue un refus de l’API et une panne', async () => {
    const api = creer();
    repondre = () => refus(409, 'CONFLIT');
    await expect(api.appeler('/x', { publique: true })).rejects.toMatchObject({
      statut: 409,
      code: 'CONFLIT',
    });
    repondre = () => ({ statut: 503, corps: null });
    await expect(api.appeler('/x', { publique: true })).rejects.toBeInstanceOf(ErreurReseau);
  });
});

describe('renouvellement du jeton', () => {
  it('renouvelle une seule fois pour plusieurs appels refusés ensemble', async () => {
    const api = creer();
    await api.adopter(session(1));
    repondre = async ({ url, enTetes }) => {
      await new Promise((suite) => setTimeout(suite, 5));
      if (url.endsWith('/auth/refresh')) return { statut: 200, corps: session(2) };
      return enTetes.Authorization === 'Bearer acces-2'
        ? { statut: 200, corps: 'ok' }
        : refus(401, 'NON_AUTHENTIFIE');
    };
    const resultats = await Promise.all([api.appeler('/a'), api.appeler('/b'), api.appeler('/c')]);
    expect(resultats).toEqual(['ok', 'ok', 'ok']);
    expect(vers('/auth/refresh')).toHaveLength(1);
    expect(vers('/auth/refresh')[0]?.corps).toBe('{"refreshToken":"jeton-1"}');
    expect([...coffre.values()]).toEqual(['jeton-2']);
  });

  it('ferme la session quand le jeton est refusé', async () => {
    const api = creer();
    api.surExpiration = vi.fn();
    await api.adopter(session(1));
    repondre = () => refus(401, 'SESSION_EXPIREE');
    await expect(api.appeler('/me')).rejects.toBeInstanceOf(ErreurApi);
    expect(api.surExpiration).toHaveBeenCalledOnce();
    expect(coffre.size).toBe(0);
  });

  it('garde la session quand le réseau manque', async () => {
    const api = creer();
    api.surExpiration = vi.fn();
    coffre.set('bougna.session', 'jeton-1');
    repondre = () => Promise.reject(new ErreurReseau());
    await expect(api.renouveler()).rejects.toBeInstanceOf(ErreurReseau);
    expect(api.surExpiration).not.toHaveBeenCalled();
    expect(await api.sessionEnregistree()).toBe(true);
  });

  it('ne rouvre pas une session fermée pendant le renouvellement', async () => {
    const api = creer();
    await api.adopter(session(1));
    repondre = async () => {
      await api.oublier();
      return { statut: 200, corps: session(2) };
    };
    await expect(api.renouveler()).rejects.toBeInstanceOf(ErreurReseau);
    expect(coffre.size).toBe(0);
  });
});

describe('déconnexion', () => {
  it('sur le téléphone, fonctionne même sans réseau', async () => {
    const api = creer();
    await api.adopter(session(1));
    repondre = () => Promise.reject(new ErreurReseau());
    await api.deconnecter();
    expect(coffre.size).toBe(0);
  });

  it("sur le web, ne garde jamais le jeton et attend l'accord de l'API", async () => {
    const api = creer(true);
    await api.adopter(session(1, true));
    expect([...coffre.values()]).toEqual(['web']);
    repondre = () => Promise.reject(new ErreurReseau());
    await expect(api.deconnecter()).rejects.toBeInstanceOf(ErreurReseau);
    expect(await api.sessionEnregistree()).toBe(true);
    repondre = () => ({ statut: 204, corps: null });
    await api.deconnecter();
    expect(envois.at(-1)?.corps).toBe('{}');
    expect(await api.sessionEnregistree()).toBe(false);
  });
});
