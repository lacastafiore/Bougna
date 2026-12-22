import { Body, Controller, Get, HttpCode, Param, Post, Query, UploadedFile } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiTags } from '@nestjs/swagger';
import {
  type ClotureLitige,
  type CreationLitige,
  type FiltreLitiges,
  type LeveeSanction,
  type MessageLitige,
  type PhotoLitigeSaisie,
  type ReponseDetailLitige,
  type ReponseLitigeAdmin,
  type ReponsePaginee,
  type ReponseReservation,
  Role,
  type SanctionSaisie,
  schemaClotureLitige,
  schemaCreationLitige,
  schemaFiltreLitiges,
  schemaLeveeSanction,
  schemaMessageLitige,
  schemaPage,
  schemaPhotoLitige,
  schemaReponseDetailLitige,
  schemaReponseLitigeAdmin,
  schemaReponseReservation,
  schemaSanction,
} from '@bougna/shared';
import { Roles } from '../auth/gardes';
import { LimiteParIp } from '../commun/limiteur';
import { Connecte, Ip, type UtilisateurConnecte } from '../commun/requete';
import { ApiCorps, ApiErreurs, ApiFiltres, ApiReponse, IdPipe, ValidationZod } from '../commun/zod';
import { DepotFichier, exigerFichier } from '../stockage/depot';
import { AdminLitigesService } from './admin-litiges.service';
import { LitigesService } from './litiges.service';

/** Problème signalé par le client ou le loueur. Chaque réponse est la réservation à jour. */
@ApiTags('litiges')
@ApiBearerAuth()
@ApiErreurs(401, 403, 404, 409, 422)
@Roles(Role.CLIENT, Role.LOUEUR)
@Controller('bookings/:id/disputes')
export class LitigesController {
  constructor(private readonly litiges: LitigesService) {}

  @Post()
  @ApiCorps(schemaCreationLitige)
  @ApiReponse(201, schemaReponseReservation)
  ouvrir(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
    @Body(new ValidationZod(schemaCreationLitige)) saisie: CreationLitige,
  ): Promise<ReponseReservation> {
    return this.litiges.ouvrir(id, reservationId, saisie);
  }

  @Post(':litigeId/messages')
  @ApiCorps(schemaMessageLitige)
  @ApiReponse(201, schemaReponseReservation)
  @ApiErreurs(429)
  ecrire(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
    @Param('litigeId', IdPipe) litigeId: string,
    @Body(new ValidationZod(schemaMessageLitige)) { texte }: MessageLitige,
  ): Promise<ReponseReservation> {
    return this.litiges.ecrire(id, reservationId, litigeId, texte);
  }

  @Post(':litigeId/photos')
  @LimiteParIp({ nom: 'depot-photo-litige', max: 300, fenetreSecondes: 60 * 60 })
  @DepotFichier('JPEG, PNG ou WebP', { legende: { type: 'string', maxLength: 100 } })
  @ApiReponse(201, schemaReponseReservation)
  @ApiErreurs(413, 429)
  ajouterPhoto(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
    @Param('litigeId', IdPipe) litigeId: string,
    @Body(new ValidationZod(schemaPhotoLitige)) saisie: PhotoLitigeSaisie,
    @UploadedFile() fichier: Express.Multer.File | undefined,
  ): Promise<ReponseReservation> {
    return this.litiges.ajouterPhoto(id, reservationId, litigeId, saisie, exigerFichier(fichier));
  }
}

@ApiTags('back-office : litiges')
@ApiBearerAuth()
@ApiErreurs(401, 403)
@Roles(Role.ADMIN)
@Controller('admin/disputes')
export class AdminLitigesController {
  constructor(private readonly litiges: AdminLitigesService) {}

  @Get()
  @ApiFiltres(schemaFiltreLitiges)
  @ApiReponse(200, schemaPage(schemaReponseLitigeAdmin))
  lister(
    @Query(new ValidationZod(schemaFiltreLitiges)) filtre: FiltreLitiges,
  ): Promise<ReponsePaginee<ReponseLitigeAdmin>> {
    return this.litiges.lister(filtre);
  }

  /** Échanges, photos, états des lieux, et passé de chaque partie. */
  @Get(':id')
  @ApiReponse(200, schemaReponseDetailLitige)
  @ApiErreurs(404)
  consulter(@Param('id', IdPipe) id: string): Promise<ReponseDetailLitige> {
    return this.litiges.consulter(id);
  }

  /** Message de Bougna, lu par les deux parties. */
  @Post(':id/messages')
  @HttpCode(204)
  @ApiCorps(schemaMessageLitige)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409, 422)
  ecrire(
    @Param('id', IdPipe) litigeId: string,
    @Body(new ValidationZod(schemaMessageLitige)) { texte }: MessageLitige,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<void> {
    return this.litiges.ecrire(litigeId, texte, { id, ip });
  }

  @Post(':id/close')
  @HttpCode(204)
  @ApiCorps(schemaClotureLitige)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409, 422)
  clore(
    @Param('id', IdPipe) litigeId: string,
    @Body(new ValidationZod(schemaClotureLitige)) saisie: ClotureLitige,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<void> {
    return this.litiges.clore(litigeId, saisie, { id, ip });
  }

  @Post(':id/sanctions')
  @HttpCode(204)
  @ApiCorps(schemaSanction)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409, 422)
  sanctionner(
    @Param('id', IdPipe) litigeId: string,
    @Body(new ValidationZod(schemaSanction)) saisie: SanctionSaisie,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<void> {
    return this.litiges.sanctionner(litigeId, saisie, { id, ip });
  }

  @Post(':id/sanctions/:sanctionId/lift')
  @HttpCode(204)
  @ApiCorps(schemaLeveeSanction)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409, 422)
  lever(
    @Param('id', IdPipe) litigeId: string,
    @Param('sanctionId', IdPipe) sanctionId: string,
    @Body(new ValidationZod(schemaLeveeSanction)) { motif }: LeveeSanction,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<void> {
    return this.litiges.lever(litigeId, sanctionId, motif, { id, ip });
  }
}
