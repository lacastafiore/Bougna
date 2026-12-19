import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiTags } from '@nestjs/swagger';
import {
  type DecisionMotivee,
  type FiltreModeration,
  type Publication,
  type ReponseAnnonceModeration,
  type ReponseDetailModeration,
  type ReponsePaginee,
  Role,
  schemaDecisionMotivee,
  schemaFiltreModeration,
  schemaPage,
  schemaPublication,
  schemaReponseAnnonceModeration,
  schemaReponseDetailModeration,
} from '@bougna/shared';
import { Roles } from '../auth/gardes';
import { Connecte, Ip, type UtilisateurConnecte } from '../commun/requete';
import { ApiCorps, ApiErreurs, ApiFiltres, ApiReponse, IdPipe, ValidationZod } from '../commun/zod';
import { ModerationService } from './moderation.service';

/** US-ADM-02 : modération des annonces et des documents de véhicule. */
@ApiTags('back-office : annonces')
@ApiBearerAuth()
@ApiErreurs(401, 403)
@Roles(Role.MODERATEUR, Role.ADMIN)
@Controller('admin/vehicles')
export class ModerationController {
  constructor(private readonly moderation: ModerationService) {}

  @Get()
  @ApiFiltres(schemaFiltreModeration)
  @ApiReponse(200, schemaPage(schemaReponseAnnonceModeration))
  lister(
    @Query(new ValidationZod(schemaFiltreModeration)) filtre: FiltreModeration,
  ): Promise<ReponsePaginee<ReponseAnnonceModeration>> {
    return this.moderation.lister(filtre);
  }

  @Get(':id')
  @ApiReponse(200, schemaReponseDetailModeration)
  @ApiErreurs(404)
  consulter(
    @Param('id', IdPipe) vehiculeId: string,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<ReponseDetailModeration> {
    return this.moderation.consulter(vehiculeId, { id, ip });
  }

  /** Publie l'annonce et valide les documents énumérés. */
  @Post(':id/approve')
  @HttpCode(204)
  @ApiCorps(schemaPublication)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409, 422)
  publier(
    @Param('id', IdPipe) vehiculeId: string,
    @Body(new ValidationZod(schemaPublication)) { documentIds }: Publication,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<void> {
    return this.moderation.publier(vehiculeId, documentIds, { id, ip });
  }

  @Post(':id/reject')
  @HttpCode(204)
  @ApiCorps(schemaDecisionMotivee)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409, 422)
  refuser(
    @Param('id', IdPipe) vehiculeId: string,
    @Body(new ValidationZod(schemaDecisionMotivee)) { motif }: DecisionMotivee,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<void> {
    return this.moderation.refuser(vehiculeId, motif, { id, ip });
  }

  @Post(':id/suspend')
  @HttpCode(204)
  @ApiCorps(schemaDecisionMotivee)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409, 422)
  suspendre(
    @Param('id', IdPipe) vehiculeId: string,
    @Body(new ValidationZod(schemaDecisionMotivee)) { motif }: DecisionMotivee,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<void> {
    return this.moderation.suspendre(vehiculeId, motif, { id, ip });
  }

  @Post(':id/reinstate')
  @HttpCode(204)
  @ApiCorps(schemaDecisionMotivee)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409, 422)
  retablir(
    @Param('id', IdPipe) vehiculeId: string,
    @Body(new ValidationZod(schemaDecisionMotivee)) { motif }: DecisionMotivee,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<void> {
    return this.moderation.retablir(vehiculeId, motif, { id, ip });
  }

  /** Document renouvelé d'une annonce déjà publiée. */
  @Post(':id/documents/:documentId/approve')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409)
  validerDocument(
    @Param('id', IdPipe) vehiculeId: string,
    @Param('documentId', IdPipe) documentId: string,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<void> {
    return this.moderation.validerDocument(vehiculeId, documentId, { id, ip });
  }

  @Post(':id/documents/:documentId/reject')
  @HttpCode(204)
  @ApiCorps(schemaDecisionMotivee)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409, 422)
  rejeterDocument(
    @Param('id', IdPipe) vehiculeId: string,
    @Param('documentId', IdPipe) documentId: string,
    @Body(new ValidationZod(schemaDecisionMotivee)) { motif }: DecisionMotivee,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<void> {
    return this.moderation.rejeterDocument(vehiculeId, documentId, motif, { id, ip });
  }
}
