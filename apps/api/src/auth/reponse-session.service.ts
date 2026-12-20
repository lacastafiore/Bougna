import { Inject, Injectable } from '@nestjs/common';
import {
  API_PREFIX,
  type ClientApi,
  type Rafraichissement,
  type ReponseSession,
} from '@bougna/shared';
import type { CookieOptions, Request, Response } from 'express';
import { lireClient } from '../commun/requete';
import { ENV, type Env } from '../config/env';
import { UtilisateursService } from '../utilisateurs/utilisateurs.service';
import type { SessionOuverte } from './auth.service';
import { DoubleAuthentificationService } from './double-authentification.service';
import { DUREE_ACCES_SECONDES, DUREE_SESSION_MS, type Origine } from './jetons.service';

const nomCookie = (client: ClientApi) => `bougna_refresh_${client}`;

export const lireOrigine = (requete: Request): Origine => ({
  ip: requete.ip ?? 'inconnue',
  userAgent: requete.header('user-agent'),
});

/** Remet les jetons : dans un cookie httpOnly sur le web, dans le corps sur mobile. */
@Injectable()
export class ReponseSessionService {
  private readonly optionsCookie: CookieOptions;

  constructor(
    private readonly utilisateurs: UtilisateursService,
    private readonly doubleAuthentification: DoubleAuthentificationService,
    @Inject(ENV) env: Env,
  ) {
    this.optionsCookie = {
      httpOnly: true,
      secure: env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: `${API_PREFIX}/auth`,
    };
  }

  /**
   * Le cookie n'est lu que si l'en-tête X-Bougna-Client est présent : un site
   * tiers ne peut pas l'ajouter sans accord CORS, ce qui protège du CSRF.
   */
  lireJeton(requete: Request, saisie: Rafraichissement = {}): string | undefined {
    const client = lireClient(requete);
    if (client === 'mobile') return saisie.refreshToken;
    const cookies = requete.cookies as Record<string, string | undefined>;
    return cookies[nomCookie(client)];
  }

  async repondre(
    { accessToken, refreshToken, utilisateurId, doubleAuthentification }: SessionOuverte,
    requete: Request,
    reponse: Response,
  ): Promise<ReponseSession> {
    const client = lireClient(requete);
    const [utilisateur, etat] = await Promise.all([
      this.utilisateurs.lire(utilisateurId),
      this.doubleAuthentification.etat(utilisateurId, doubleAuthentification),
    ]);
    const session = {
      accessToken,
      expiresIn: DUREE_ACCES_SECONDES,
      utilisateur,
      doubleAuthentification: etat,
    };
    if (client === 'mobile') return { ...session, refreshToken };
    reponse.cookie(nomCookie(client), refreshToken, {
      ...this.optionsCookie,
      maxAge: DUREE_SESSION_MS,
    });
    return session;
  }

  effacerCookie(requete: Request, reponse: Response): void {
    const client = lireClient(requete);
    if (client !== 'mobile') reponse.clearCookie(nomCookie(client), this.optionsCookie);
  }
}
