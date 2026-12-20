import {
  EN_TETE_CLIENT,
  EN_TETE_IDEMPOTENCE,
  type ReponseSession,
  schemaErreurApi,
} from '@bougna/shared';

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

/** Le dossier a changé, ou n'existe plus : la décision préparée n'est plus valable. */
export const estPerimee = (erreur: unknown): boolean =>
  erreur instanceof ErreurApi && (erreur.statut === 404 || erreur.statut === 409);

/** L'API n'a pas répondu : pas de réseau, délai dépassé ou serveur arrêté. */
export class ErreurReseau extends Error {
  constructor() {
    super('RESEAU');
    this.name = 'ErreurReseau';
  }
}

export interface Options {
  methode?: 'GET' | 'POST' | 'PATCH';
  corps?: object;
  /** Obligatoire pour un versement, un remboursement ou une annulation (14.1). */
  cleIdempotence?: string;
  /** La réponse est un fichier texte, pas du JSON. */
  texte?: boolean;
  /** Route sans jeton : connexion, renouvellement, déconnexion. */
  publique?: boolean;
}

const DELAI_MS = 20_000;
const STATUTS_INJOIGNABLE = [502, 503, 504];

/**
 * Appels à l'API. Le jeton d'accès reste en mémoire et le jeton de session dans
 * un cookie httpOnly : rien n'est lisible dans le stockage du navigateur. Un
 * jeton expiré est renouvelé une seule fois, même si plusieurs appels échouent.
 */
export class ClientApi {
  private acces: string | null = null;
  private renouvellement: Promise<ReponseSession> | null = null;
  /** Change à chaque ouverture ou fermeture : une réponse en retard est ignorée. */
  private generation = 0;
  /** Prévenu quand l'API refuse la session (expirée, révoquée, compte désactivé). */
  surExpiration: () => void = () => {};
  /** Prévenu à chaque renouvellement : le compte ou ses rôles ont pu changer. */
  surRenouvellement: (session: ReponseSession) => void = () => {};

  constructor(
    private readonly adresse: string,
    private readonly envoyer: typeof fetch = (...requete) => fetch(...requete),
  ) {}

  async appeler<T>(chemin: string, options: Options = {}): Promise<T> {
    if (options.publique) return this.lire<T>(await this.transmettre(chemin, options), options);
    if (!this.acces) await this.renouveler();
    const jeton = this.acces;
    let reponse = await this.transmettre(chemin, options);
    if (reponse.status === 401) {
      // Un autre appel a pu renouveler le jeton pendant celui-ci.
      if (this.acces === jeton) await this.renouveler();
      reponse = await this.transmettre(chemin, options);
    }
    return this.lire<T>(reponse, options);
  }

  adopter(session: ReponseSession): void {
    this.generation++;
    this.acces = session.accessToken;
  }

  oublier(): void {
    this.generation++;
    this.acces = null;
  }

  /** Seule l'API peut effacer le cookie : sans réponse, on reste connecté. */
  async deconnecter(): Promise<void> {
    // Un renouvellement en cours reposerait un cookie après la déconnexion.
    await this.renouvellement?.catch(() => undefined);
    await this.appeler('/auth/logout', { methode: 'POST', corps: {}, publique: true });
    this.oublier();
  }

  renouveler(): Promise<ReponseSession> {
    this.renouvellement ??= this.demanderJeton().finally(() => {
      this.renouvellement = null;
    });
    return this.renouvellement;
  }

  private async demanderJeton(): Promise<ReponseSession> {
    const { generation } = this;
    try {
      const session = await this.appeler<ReponseSession>('/auth/refresh', {
        methode: 'POST',
        corps: {},
        publique: true,
      });
      // Déconnecté entre-temps : ce jeton ne doit pas rouvrir la session.
      if (generation !== this.generation) throw new ErreurReseau();
      this.adopter(session);
      this.surRenouvellement(session);
      return session;
    } catch (erreur) {
      const refusee = erreur instanceof ErreurApi && erreur.statut === 401;
      if (refusee && generation === this.generation) {
        this.oublier();
        this.surExpiration();
      }
      throw erreur;
    }
  }

  private async transmettre(chemin: string, options: Options): Promise<Response> {
    const { methode = 'GET', corps, publique, cleIdempotence } = options;
    try {
      return await this.envoyer(`${this.adresse}${chemin}`, {
        method: methode,
        credentials: 'include',
        cache: 'no-store',
        signal: AbortSignal.timeout(DELAI_MS),
        headers: {
          Accept: 'application/json',
          [EN_TETE_CLIENT]: 'admin',
          ...(corps ? { 'Content-Type': 'application/json' } : {}),
          ...(cleIdempotence ? { [EN_TETE_IDEMPOTENCE]: cleIdempotence } : {}),
          ...(this.acces && !publique ? { Authorization: `Bearer ${this.acces}` } : {}),
        },
        body: corps && JSON.stringify(corps),
      });
    } catch {
      throw new ErreurReseau();
    }
  }

  private async lire<T>(reponse: Response, options: Options): Promise<T> {
    if (STATUTS_INJOIGNABLE.includes(reponse.status)) throw new ErreurReseau();
    const texte = await reponse.text().catch(() => {
      throw new ErreurReseau();
    });
    if (reponse.ok && options.texte) return avecMarqueUtf8(texte) as T;
    const corps = lireJson(texte);
    if (reponse.ok) return corps as T;
    const { data } = schemaErreurApi.safeParse(corps);
    if (!data) throw new ErreurApi(reponse.status, 'ERREUR_INCONNUE', '');
    throw new ErreurApi(reponse.status, data.code, data.message, data.details, data.traceId);
  }
}

/**
 * La lecture d'une réponse retire la marque UTF-8 du début. Sans elle, Excel lit mal
 * les accents d'un CSV.
 */
const avecMarqueUtf8 = (csv: string) => `\ufeff${csv.replace(/^\ufeff/, '')}`;

function lireJson(texte: string): unknown {
  try {
    return texte ? JSON.parse(texte) : null;
  } catch {
    return null;
  }
}
