import { Body, Controller, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import { ApiHeader, ApiNoContentResponse, ApiTags } from '@nestjs/swagger';
import {
  API_PREFIX,
  CLIENTS,
  type ClientApi,
  type Connexion,
  type DemandeOtp,
  EN_TETE_CLIENT,
  type Inscription,
  type Rafraichissement,
  type ReinitialisationMotDePasse,
  type ReponseInscription,
  type ReponseSession,
  schemaConnexion,
  schemaDemandeOtp,
  schemaInscription,
  schemaRafraichissement,
  schemaReinitialisationMotDePasse,
  schemaReponseInscription,
  schemaReponseSession,
  schemaVerificationOtp,
  type VerificationOtp,
} from '@bougna/shared';
import type { CookieOptions, Request, Response } from 'express';
import { nonAuthentifie } from '../commun/erreurs';
import { LimiteParIp } from '../commun/limiteur';
import { Ip, lireClient } from '../commun/requete';
import { ApiCorps, ApiErreurs, ApiReponse, ValidationZod } from '../commun/zod';
import { ENV, type Env } from '../config/env';
import { UtilisateursService } from '../utilisateurs/utilisateurs.service';
import { AuthService, type SessionOuverte } from './auth.service';
import { Public } from './gardes';
import {
  DUREE_ACCES_SECONDES,
  DUREE_SESSION_MS,
  JetonsService,
  type Origine,
} from './jetons.service';

const QUART_HEURE = 15 * 60;
const HEURE = 60 * 60;

const nomCookie = (client: ClientApi) => `bougna_refresh_${client}`;
const lireOrigine = (requete: Request): Origine => ({
  ip: requete.ip ?? 'inconnue',
  userAgent: requete.header('user-agent'),
});

@ApiTags('authentification')
@ApiHeader({
  name: EN_TETE_CLIENT,
  required: false,
  schema: { type: 'string', enum: [...CLIENTS] },
})
@Public()
@Controller('auth')
export class AuthController {
  private readonly optionsCookie: CookieOptions;

  constructor(
    private readonly auth: AuthService,
    private readonly jetons: JetonsService,
    private readonly utilisateurs: UtilisateursService,
    @Inject(ENV) env: Env,
  ) {
    this.optionsCookie = {
      httpOnly: true,
      secure: env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: `${API_PREFIX}/auth`,
    };
  }

  /** Crée un compte inactif et envoie un code par SMS. */
  @Post('register')
  @LimiteParIp({ nom: 'inscription', max: 30, fenetreSecondes: HEURE })
  @ApiCorps(schemaInscription)
  @ApiReponse(201, schemaReponseInscription)
  @ApiErreurs(409, 422, 429)
  inscrire(
    @Body(new ValidationZod(schemaInscription)) saisie: Inscription,
  ): Promise<ReponseInscription> {
    return this.auth.inscrire(saisie);
  }

  /** Renvoie le code d'inscription. */
  @Post('otp/send')
  @HttpCode(204)
  @LimiteParIp({ nom: 'otp-envoi', max: 30, fenetreSecondes: HEURE })
  @ApiCorps(schemaDemandeOtp)
  @ApiNoContentResponse()
  @ApiErreurs(422, 429)
  renvoyerCode(@Body(new ValidationZod(schemaDemandeOtp)) saisie: DemandeOtp): Promise<void> {
    return this.auth.renvoyerCode(saisie.telephone);
  }

  /** Vérifie le code d'inscription, active le compte et ouvre une session. */
  @Post('otp/verify')
  @HttpCode(200)
  @LimiteParIp({ nom: 'otp-verification', max: 100, fenetreSecondes: QUART_HEURE })
  @ApiCorps(schemaVerificationOtp)
  @ApiReponse(200, schemaReponseSession)
  @ApiErreurs(422, 429)
  async verifierCode(
    @Body(new ValidationZod(schemaVerificationOtp)) saisie: VerificationOtp,
    @Req() requete: Request,
    @Res({ passthrough: true }) reponse: Response,
  ): Promise<ReponseSession> {
    const session = await this.auth.verifierInscription(saisie, lireOrigine(requete));
    return this.repondre(session, requete, reponse);
  }

  @Post('login')
  @HttpCode(200)
  @LimiteParIp({ nom: 'connexion', max: 100, fenetreSecondes: QUART_HEURE })
  @ApiCorps(schemaConnexion)
  @ApiReponse(200, schemaReponseSession)
  @ApiErreurs(401, 403, 422, 429)
  async connecter(
    @Body(new ValidationZod(schemaConnexion)) saisie: Connexion,
    @Req() requete: Request,
    @Res({ passthrough: true }) reponse: Response,
  ): Promise<ReponseSession> {
    const session = await this.auth.connecter(saisie, lireOrigine(requete));
    return this.repondre(session, requete, reponse);
  }

  /** Échange le jeton de rafraîchissement ; l'ancien ne fonctionne plus. */
  @Post('refresh')
  @HttpCode(200)
  @LimiteParIp({ nom: 'rafraichissement', max: 300, fenetreSecondes: QUART_HEURE })
  @ApiCorps(schemaRafraichissement)
  @ApiReponse(200, schemaReponseSession)
  @ApiErreurs(401, 429)
  async rafraichir(
    @Body(new ValidationZod(schemaRafraichissement)) saisie: Rafraichissement,
    @Req() requete: Request,
    @Res({ passthrough: true }) reponse: Response,
  ): Promise<ReponseSession> {
    const jeton = this.lireJeton(saisie, requete);
    if (!jeton) throw nonAuthentifie('NON_AUTHENTIFIE', 'Connexion requise.');
    const session = await this.jetons.renouveler(jeton, lireOrigine(requete));
    return this.repondre(session, requete, reponse);
  }

  @Post('logout')
  @HttpCode(204)
  @ApiCorps(schemaRafraichissement)
  @ApiNoContentResponse()
  async deconnecter(
    @Body(new ValidationZod(schemaRafraichissement)) saisie: Rafraichissement,
    @Req() requete: Request,
    @Res({ passthrough: true }) reponse: Response,
  ): Promise<void> {
    const jeton = this.lireJeton(saisie, requete);
    if (jeton) await this.jetons.fermer(jeton);
    const client = lireClient(requete);
    if (client !== 'mobile') reponse.clearCookie(nomCookie(client), this.optionsCookie);
  }

  /** Répond toujours 204, que le numéro ait un compte ou non. */
  @Post('password/forgot')
  @HttpCode(204)
  @LimiteParIp({ nom: 'mot-de-passe-oublie', max: 30, fenetreSecondes: HEURE })
  @ApiCorps(schemaDemandeOtp)
  @ApiNoContentResponse()
  @ApiErreurs(422, 429)
  oublier(@Body(new ValidationZod(schemaDemandeOtp)) saisie: DemandeOtp): void {
    this.auth.demanderReinitialisation(saisie.telephone);
  }

  /** Change le mot de passe et ferme toutes les sessions. */
  @Post('password/reset')
  @HttpCode(204)
  @LimiteParIp({ nom: 'reinitialisation', max: 100, fenetreSecondes: QUART_HEURE })
  @ApiCorps(schemaReinitialisationMotDePasse)
  @ApiNoContentResponse()
  @ApiErreurs(422, 429)
  reinitialiser(
    @Body(new ValidationZod(schemaReinitialisationMotDePasse)) saisie: ReinitialisationMotDePasse,
    @Ip() ip: string,
  ): Promise<void> {
    return this.auth.reinitialiser(saisie, ip);
  }

  /**
   * Le cookie n'est lu que si l'en-tête X-Bougna-Client est présent : un site
   * tiers ne peut pas l'ajouter sans accord CORS, ce qui protège du CSRF.
   */
  private lireJeton(saisie: Rafraichissement, requete: Request): string | undefined {
    const client = lireClient(requete);
    if (client === 'mobile') return saisie.refreshToken;
    const cookies = requete.cookies as Record<string, string | undefined>;
    return cookies[nomCookie(client)];
  }

  private async repondre(
    { accessToken, refreshToken, utilisateurId }: SessionOuverte,
    requete: Request,
    reponse: Response,
  ): Promise<ReponseSession> {
    const client = lireClient(requete);
    const session = {
      accessToken,
      expiresIn: DUREE_ACCES_SECONDES,
      utilisateur: await this.utilisateurs.lire(utilisateurId),
    };
    if (client === 'mobile') return { ...session, refreshToken };
    reponse.cookie(nomCookie(client), refreshToken, {
      ...this.optionsCookie,
      maxAge: DUREE_SESSION_MS,
    });
    return session;
  }
}
