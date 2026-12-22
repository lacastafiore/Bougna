import { Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiTags } from '@nestjs/swagger';
import {
  type Pagination,
  type ReponseNotifications,
  schemaPagination,
  schemaReponseNotifications,
} from '@bougna/shared';
import { Connecte, type UtilisateurConnecte } from '../commun/requete';
import { ApiErreurs, ApiFiltres, ApiReponse, IdPipe, ValidationZod } from '../commun/zod';
import { NotificationsService } from './notifications.service';

@ApiTags('notifications')
@ApiBearerAuth()
@ApiErreurs(401)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiFiltres(schemaPagination)
  @ApiReponse(200, schemaReponseNotifications)
  lister(
    @Connecte() { id }: UtilisateurConnecte,
    @Query(new ValidationZod(schemaPagination)) pagination: Pagination,
  ): Promise<ReponseNotifications> {
    return this.notifications.lister(id, pagination);
  }

  @Post('read-all')
  @HttpCode(204)
  @ApiNoContentResponse()
  marquerToutLu(@Connecte() { id }: UtilisateurConnecte): Promise<void> {
    return this.notifications.marquerToutLu(id);
  }

  @Patch(':id/read')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiErreurs(404)
  marquerLue(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) notificationId: string,
  ): Promise<void> {
    return this.notifications.marquerLue(id, notificationId);
  }
}
