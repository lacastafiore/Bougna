import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiTags } from '@nestjs/swagger';
import {
  type FiltreConversations,
  type FiltreSignalements,
  type LectureMessages,
  type MessageSaisi,
  type Pagination,
  type ReponseConversationAdmin,
  type ReponseConversations,
  type ReponseEchanges,
  type ReponseMessage,
  type ReponsePaginee,
  type ReponseSignalement,
  Role,
  schemaFiltreConversations,
  schemaFiltreSignalements,
  schemaLectureMessages,
  schemaMessage,
  schemaPage,
  schemaPagination,
  schemaReponseConversationAdmin,
  schemaReponseConversations,
  schemaReponseEchanges,
  schemaReponseMessage,
  schemaReponseSignalement,
  schemaSignalement,
  schemaSuiteSignalement,
  type SignalementSaisi,
  type SuiteSignalement,
} from '@bougna/shared';
import { Roles } from '../auth/gardes';
import { Idempotent } from '../commun/idempotence';
import { Connecte, Ip, type UtilisateurConnecte } from '../commun/requete';
import { ApiCorps, ApiErreurs, ApiFiltres, ApiReponse, IdPipe, ValidationZod } from '../commun/zod';
import { MessagerieService } from './messagerie.service';
import { SignalementsService } from './signalements.service';

/** Échanges entre le client et le loueur d'une réservation payée. */
@ApiTags('messagerie')
@ApiBearerAuth()
@ApiErreurs(401, 403, 422)
@Roles(Role.CLIENT, Role.LOUEUR)
@Controller()
export class MessagerieController {
  constructor(private readonly messagerie: MessagerieService) {}

  @Get('conversations')
  @ApiFiltres(schemaFiltreConversations)
  @ApiReponse(200, schemaReponseConversations)
  lister(
    @Connecte() { id }: UtilisateurConnecte,
    @Query(new ValidationZod(schemaFiltreConversations)) filtre: FiltreConversations,
  ): Promise<ReponseConversations> {
    return this.messagerie.lister(id, filtre);
  }

  /** Ne marque rien comme lu : l'application le fait quand le message est à l'écran. */
  @Get('bookings/:id/messages')
  @ApiFiltres(schemaPagination)
  @ApiReponse(200, schemaReponseEchanges)
  @ApiErreurs(404)
  lire(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
    @Query(new ValidationZod(schemaPagination)) page: Pagination,
  ): Promise<ReponseEchanges> {
    return this.messagerie.lire(id, reservationId, page);
  }

  /** Avant confirmation, les numéros et les emails sont masqués. */
  @Post('bookings/:id/messages')
  @Idempotent()
  @ApiCorps(schemaMessage)
  @ApiReponse(201, schemaReponseMessage)
  @ApiErreurs(404, 409, 429)
  ecrire(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
    @Body(new ValidationZod(schemaMessage)) { texte }: MessageSaisi,
  ): Promise<ReponseMessage> {
    return this.messagerie.ecrire(id, reservationId, texte);
  }

  @Post('bookings/:id/messages/read')
  @HttpCode(204)
  @ApiCorps(schemaLectureMessages)
  @ApiNoContentResponse()
  @ApiErreurs(404)
  marquerLus(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
    @Body(new ValidationZod(schemaLectureMessages)) { jusquA }: LectureMessages,
  ): Promise<void> {
    return this.messagerie.marquerLus(id, reservationId, jusquA);
  }

  @Post('messages/:id/report')
  @HttpCode(204)
  @ApiCorps(schemaSignalement)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409)
  signaler(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) messageId: string,
    @Body(new ValidationZod(schemaSignalement)) { motif }: SignalementSaisi,
  ): Promise<void> {
    return this.messagerie.signaler(id, messageId, motif);
  }
}

@ApiTags('back-office : signalements')
@ApiBearerAuth()
@ApiErreurs(401, 403, 422)
@Roles(Role.ADMIN)
@Controller('admin')
export class SignalementsController {
  constructor(private readonly signalements: SignalementsService) {}

  @Get('reports')
  @ApiFiltres(schemaFiltreSignalements)
  @ApiReponse(200, schemaPage(schemaReponseSignalement))
  lister(
    @Query(new ValidationZod(schemaFiltreSignalements)) filtre: FiltreSignalements,
  ): Promise<ReponsePaginee<ReponseSignalement>> {
    return this.signalements.lister(filtre);
  }

  /** Seulement s'il y a un litige ou un message signalé. Chaque lecture est journalisée. */
  @Get('conversations/:id')
  @ApiFiltres(schemaPagination)
  @ApiReponse(200, schemaReponseConversationAdmin)
  @ApiErreurs(404)
  lireConversation(
    @Param('id', IdPipe) reservationId: string,
    @Query(new ValidationZod(schemaPagination)) page: Pagination,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<ReponseConversationAdmin> {
    return this.signalements.lireConversation(reservationId, page, { id, ip });
  }

  @Post('reports/:id/handle')
  @HttpCode(204)
  @ApiCorps(schemaSuiteSignalement)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409)
  traiter(
    @Param('id', IdPipe) messageId: string,
    @Body(new ValidationZod(schemaSuiteSignalement)) { suite }: SuiteSignalement,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<void> {
    return this.signalements.traiter(messageId, suite, { id, ip });
  }
}
