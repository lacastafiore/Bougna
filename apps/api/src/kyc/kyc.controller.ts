import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiTags } from '@nestjs/swagger';
import {
  type DecisionMotivee,
  type FiltreKyc,
  type RejetKyc,
  type ReponseDetailKyc,
  type ReponseDossierKyc,
  type ReponsePaginee,
  Role,
  schemaDecisionMotivee,
  schemaFiltreKyc,
  schemaPage,
  schemaRejetKyc,
  schemaReponseDetailKyc,
  schemaReponseDossierKyc,
  schemaValidationKyc,
  type ValidationKyc,
} from '@bougna/shared';
import { Roles } from '../auth/gardes';
import { Connecte, Ip, type UtilisateurConnecte } from '../commun/requete';
import { ApiCorps, ApiErreurs, ApiFiltres, ApiReponse, IdPipe, ValidationZod } from '../commun/zod';
import { KycService } from './kyc.service';

/** US-ADM-01 : dossiers KYC des loueurs. */
@ApiTags('back-office : KYC')
@ApiBearerAuth()
@ApiErreurs(401, 403)
@Roles(Role.MODERATEUR, Role.ADMIN)
@Controller('admin/kyc')
export class KycController {
  constructor(private readonly kyc: KycService) {}

  @Get()
  @ApiFiltres(schemaFiltreKyc)
  @ApiReponse(200, schemaPage(schemaReponseDossierKyc))
  lister(
    @Query(new ValidationZod(schemaFiltreKyc)) filtre: FiltreKyc,
  ): Promise<ReponsePaginee<ReponseDossierKyc>> {
    return this.kyc.lister(filtre);
  }

  @Get(':utilisateurId')
  @ApiReponse(200, schemaReponseDetailKyc)
  @ApiErreurs(404)
  consulter(
    @Param('utilisateurId', IdPipe) utilisateurId: string,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<ReponseDetailKyc> {
    return this.kyc.consulter(utilisateurId, { id, ip });
  }

  @Post(':utilisateurId/approve')
  @HttpCode(204)
  @ApiCorps(schemaValidationKyc)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409, 422)
  valider(
    @Param('utilisateurId', IdPipe) utilisateurId: string,
    @Body(new ValidationZod(schemaValidationKyc)) { documentId }: ValidationKyc,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<void> {
    return this.kyc.valider(utilisateurId, documentId, { id, ip });
  }

  @Post(':utilisateurId/reject')
  @HttpCode(204)
  @ApiCorps(schemaRejetKyc)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409, 422)
  rejeter(
    @Param('utilisateurId', IdPipe) utilisateurId: string,
    @Body(new ValidationZod(schemaRejetKyc)) { documentId, motif }: RejetKyc,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<void> {
    return this.kyc.rejeter(utilisateurId, documentId, motif, { id, ip });
  }

  @Post(':utilisateurId/suspend')
  @HttpCode(204)
  @ApiCorps(schemaDecisionMotivee)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409, 422)
  suspendre(
    @Param('utilisateurId', IdPipe) utilisateurId: string,
    @Body(new ValidationZod(schemaDecisionMotivee)) { motif }: DecisionMotivee,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<void> {
    return this.kyc.suspendre(utilisateurId, motif, { id, ip });
  }

  /** Réservé à l'administrateur (arbitrage ÉTAPE 3). */
  @Post(':utilisateurId/reinstate')
  @HttpCode(204)
  @Roles(Role.ADMIN)
  @ApiCorps(schemaDecisionMotivee)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409, 422)
  retablir(
    @Param('utilisateurId', IdPipe) utilisateurId: string,
    @Body(new ValidationZod(schemaDecisionMotivee)) { motif }: DecisionMotivee,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<void> {
    return this.kyc.retablir(utilisateurId, motif, { id, ip });
  }
}
