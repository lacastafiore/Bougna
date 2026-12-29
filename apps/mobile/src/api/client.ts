import { EN_TETE_CLIENT, EN_TETE_IDEMPOTENCE, type ReponseSession } from '@bougna/shared';
import { ErreurApi, ErreurReseau, lireErreur } from './erreurs';
import type { Reponse, Transport } from './transport';

export interface Options {
  methode?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  corps?: object | FormData;
  /** Route ouverte aux visiteurs : le jeton n'est pas envoyé. */
  publique?: boolean;
  /** Clé d'idempotence, gardée par l'écran tant que l'opération est la même. */
  cle?: string;
  /** La réponse est un fichier, rendu en octets. */
  fichier?: boolean;
}

interface Stockage {
  lire(cle: string): Promise<string | null>;
  ecrire(cle: string, valeur: string): Promise<void>;
  effacer(cle: string): Promise<void>;
}

/** Sur mobile : le jeton. Sur le web : un simple indice, le jeton est dans le cookie. */
const CLE_SESSION = 'bougna.session';

/**
 * Appels à l'API. Le jeton d'accès reste en mémoire ; quand il expire, il est
 * renouvelé une seule fois, même si plusieurs appels échouent ensemble.
 */
export class ClientApi {
  private acces: string | null = null;
  private renouvellement: Promise<ReponseSession> | null = null;
  /** Change à chaque ouverture ou fermeture : une réponse en retard est ignorée. */
  private generation = 0;
  /** Prévenu quand l'API refuse la session (expirée, révoquée, compte supprimé). */
  surExpiration: () => void = () => {};

  constructor(
    private readonly reglages: {
      adresse: string;
      web: boolean;
      stockage: Stockage;
      envoyer: Transport;
    },
  ) {}

  async appeler<T>(chemin: string, options: Options = {}): Promise<T> {
    if (options.publique) return this.lire<T>(await this.transmettre(chemin, options));
    if (!this.acces) await this.renouveler();
    const jeton = this.acces;
    let reponse = await this.transmettre(chemin, options);
    if (reponse.statut === 401) {
      // Un autre appel a pu renouveler le jeton pendant celui-ci.
      if (this.acces === jeton) await this.renouveler();
      reponse = await this.transmettre(chemin, options);
    }
    return this.lire<T>(reponse);
  }

  async sessionEnregistree(): Promise<boolean> {
    return (await this.reglages.stockage.lire(CLE_SESSION)) !== null;
  }

  async adopter(session: ReponseSession): Promise<void> {
    this.generation++;
    this.acces = session.accessToken;
    await this.reglages.stockage.ecrire(CLE_SESSION, session.refreshToken ?? 'web');
  }

  async oublier(): Promise<void> {
    this.generation++;
    this.acces = null;
    await this.reglages.stockage.effacer(CLE_SESSION);
  }

  /** Sur le web, seule l'API peut effacer le cookie : sans réseau, on reste connecté. */
  async deconnecter(): Promise<void> {
    const corps = await this.corpsSession();
    try {
      await this.appeler('/auth/logout', { methode: 'POST', corps, publique: true });
    } catch (erreur) {
      if (this.reglages.web) throw erreur;
    }
    await this.oublier();
  }

  renouveler(): Promise<ReponseSession> {
    this.renouvellement ??= this.demanderJeton().finally(() => {
      this.renouvellement = null;
    });
    return this.renouvellement;
  }

  private async demanderJeton(): Promise<ReponseSession> {
    const { generation } = this;
    const corps = await this.corpsSession();
    try {
      const session = await this.appeler<ReponseSession>('/auth/refresh', {
        methode: 'POST',
        corps,
        publique: true,
      });
      // Déconnecté entre-temps : ce jeton ne doit pas rouvrir la session.
      if (generation !== this.generation) throw new ErreurReseau();
      await this.adopter(session);
      return session;
    } catch (erreur) {
      const refusee = erreur instanceof ErreurApi && erreur.statut === 401;
      if (refusee && generation === this.generation) {
        await this.oublier();
        this.surExpiration();
      }
      throw erreur;
    }
  }

  private async corpsSession(): Promise<{ refreshToken?: string }> {
    if (this.reglages.web) return {};
    return { refreshToken: (await this.reglages.stockage.lire(CLE_SESSION)) ?? undefined };
  }

  private transmettre(chemin: string, options: Options): Promise<Reponse> {
    const { methode = 'GET', corps, publique, cle, fichier } = options;
    const { adresse, web, envoyer } = this.reglages;
    const formulaire = corps instanceof FormData;
    return envoyer({
      methode,
      url: `${adresse}${chemin}`,
      enTetes: {
        Accept: 'application/json',
        [EN_TETE_CLIENT]: web ? 'web' : 'mobile',
        ...(corps && !formulaire ? { 'Content-Type': 'application/json' } : {}),
        ...(this.acces && !publique ? { Authorization: `Bearer ${this.acces}` } : {}),
        ...(cle ? { [EN_TETE_IDEMPOTENCE]: cle } : {}),
      },
      corps: formulaire ? corps : corps && JSON.stringify(corps),
      ...(fichier ? { fichier } : {}),
    });
  }

  private lire<T>({ statut, corps }: Reponse): T {
    if (statut >= 200 && statut < 300) return corps as T;
    if (statut === 0 || statut === 502 || statut === 503 || statut === 504) {
      throw new ErreurReseau();
    }
    throw lireErreur(statut, corps);
  }
}
