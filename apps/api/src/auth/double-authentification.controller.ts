import { Body, Controller, HttpCode, Param, Post, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiTags } from '@nestjs/swagger';
import {
  type ActivationDoubleAuthentification,
  type CodeDoubleAuthentification,
  type ReponseActivation,
  type ReponsePreparation,
  type ReponseSession,
  Role,
  schemaActivationDoubleAuthentification,
  schemaCodeDoubleAuthentification,
  schemaReponseActivation,
  schemaReponsePreparation,
  schemaReponseSession,
} from '@bougna/shared';
import type { Request, Response } from 'express';
import { LimiteParIp } from '../commun/limiteur';
import { Connecte, Ip, type UtilisateurConnecte } from '../commun/requete';
import { ApiCorps, ApiErreurs, ApiReponse, IdPipe, ValidationZod } from '../commun/zod';
import { DoubleAuthentificationService } from './double-authentification.service';
import { Roles } from './gardes';
import { JetonsService } from './jetons.service';
import { lireOrigine, ReponseSessionService } from './reponse-session.service';

const QUART_HEURE = 15 * 60;

/** Ouvert à une session sans droits d'agent : c'est ici qu'elle les obtient. */
@ApiTags('authentification')
@ApiBearerAuth()
@Controller('auth/2fa')
export class DoubleAuthentificationController {
  constructor(
    private readonly doubleAuthentification: DoubleAuthentificationService,
    private readonly jetons: JetonsService,
    private readonly reponses: ReponseSessionService,
  ) {}

  /** Donne un nouveau secret à enregistrer dans l'application d'authentification. */
  @Post('setup')
  @HttpCode(200)
  @ApiReponse(200, schemaReponsePreparation)
  @ApiErreurs(401, 403)
  preparer(@Connecte() utilisateur: UtilisateurConnecte): Promise<ReponsePreparation> {
    return this.doubleAuthentification.preparer(utilisateur);
  }

  /** Confirme le téléphone, ferme les autres sessions et donne les codes de secours. */
  @Post('enable')
  @HttpCode(200)
  @LimiteParIp({ nom: '2fa-activation', max: 100, fenetreSecondes: QUART_HEURE })
  @ApiCorps(schemaActivationDoubleAuthentification)
  @ApiReponse(200, schemaReponseActivation)
  @ApiErreurs(401, 403, 409, 422, 429)
  async activer(
    @Body(new ValidationZod(schemaActivationDoubleAuthentification))
    { code }: ActivationDoubleAuthentification,
    @Connecte() utilisateur: UtilisateurConnecte,
    @Req() requete: Request,
    @Res({ passthrough: true }) reponse: Response,
  ): Promise<ReponseActivation> {
    const { codesSecours, ...session } = await this.doubleAuthentification.activer(
      utilisateur,
      code,
      lireOrigine(requete),
    );
    return { ...(await this.reponses.repondre(session, requete, reponse)), codesSecours };
  }

  /** Remplace la session par une session avec les droits d'agent. */
  @Post('verify')
  @HttpCode(200)
  @LimiteParIp({ nom: '2fa-verification', max: 100, fenetreSecondes: QUART_HEURE })
  @ApiCorps(schemaCodeDoubleAuthentification)
  @ApiReponse(200, schemaReponseSession)
  @ApiErreurs(401, 409, 422, 429)
  async verifier(
    @Body(new ValidationZod(schemaCodeDoubleAuthentification))
    { code }: CodeDoubleAuthentification,
    @Connecte() { id }: UtilisateurConnecte,
    @Req() requete: Request,
    @Res({ passthrough: true }) reponse: Response,
  ): Promise<ReponseSession> {
    const session = await this.doubleAuthentification.verifier(id, code, lireOrigine(requete));
    const ancien = this.reponses.lireJeton(requete);
    if (ancien) await this.jetons.fermer(ancien);
    return this.reponses.repondre(session, requete, reponse);
  }
}

@ApiTags('back-office : agents')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('admin/agents')
export class AgentsDoubleAuthentificationController {
  constructor(private readonly doubleAuthentification: DoubleAuthentificationService) {}

  /** Téléphone perdu : l'agent est déconnecté et réactive la double authentification. */
  @Post(':id/reset-2fa')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiErreurs(401, 403, 404)
  effacer(
    @Param('id', IdPipe) agentId: string,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<void> {
    return this.doubleAuthentification.effacer(agentId, { id, ip });
  }
}
