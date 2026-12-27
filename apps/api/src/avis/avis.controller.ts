import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiTags } from '@nestjs/swagger';
import {
  type AvisSaisi,
  type FiltreAvis,
  type FiltreAvisRecus,
  type Pagination,
  type PublicationAvis,
  type RejetAvis,
  type ReponseAvisAdmin,
  type ReponseAvisPublics,
  type ReponseAvisRecus,
  type ReponseAvisSaisie,
  type ReponsePaginee,
  type ReponseReservation,
  Role,
  schemaAvis,
  schemaFiltreAvis,
  schemaFiltreAvisRecus,
  schemaPage,
  schemaPagination,
  schemaPublicationAvis,
  schemaRejetAvis,
  schemaReponseAvis,
  schemaReponseAvisAdmin,
  schemaReponseAvisPublics,
  schemaReponseAvisRecus,
  schemaReponseReservation,
} from '@bougna/shared';
import { Public, Roles } from '../auth/gardes';
import { LimiteParIp } from '../commun/limiteur';
import { Connecte, Ip, type UtilisateurConnecte } from '../commun/requete';
import { ApiCorps, ApiErreurs, ApiFiltres, ApiReponse, IdPipe, ValidationZod } from '../commun/zod';
import { AvisService } from './avis.service';
import { ModerationAvisService } from './moderation-avis.service';

/** Avis du client sur le véhicule et le loueur, et du loueur sur le client (10.6). */
@ApiTags('avis')
@ApiBearerAuth()
@Roles(Role.CLIENT, Role.LOUEUR)
@Controller()
export class AvisController {
  constructor(private readonly avis: AvisService) {}

  /** Dans les 14 jours après le retour. Reste caché tant que l'autre partie peut donner le sien. */
  @Post('bookings/:id/reviews')
  @ApiCorps(schemaAvis)
  @ApiReponse(201, schemaReponseReservation)
  @ApiErreurs(401, 403, 404, 409, 422)
  donner(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
    @Body(new ValidationZod(schemaAvis)) saisie: AvisSaisi,
  ): Promise<ReponseReservation> {
    return this.avis.donner(id, reservationId, saisie);
  }

  /** Remplace tout l'avis, dans les 5 minutes et avant toute décision de Bougna. */
  @Patch('bookings/:id/reviews')
  @ApiCorps(schemaAvis)
  @ApiReponse(200, schemaReponseReservation)
  @ApiErreurs(401, 403, 404, 409, 422)
  modifier(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
    @Body(new ValidationZod(schemaAvis)) saisie: AvisSaisi,
  ): Promise<ReponseReservation> {
    return this.avis.modifier(id, reservationId, saisie);
  }

  @Post('reviews/:id/reply')
  @HttpCode(204)
  @ApiCorps(schemaReponseAvis)
  @ApiNoContentResponse()
  @ApiErreurs(401, 403, 404, 409, 422)
  repondre(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) avisId: string,
    @Body(new ValidationZod(schemaReponseAvis)) { texte }: ReponseAvisSaisie,
  ): Promise<void> {
    return this.avis.repondre(id, avisId, texte);
  }

  @Get('me/reviews')
  @ApiFiltres(schemaFiltreAvisRecus)
  @ApiReponse(200, schemaReponseAvisRecus)
  @ApiErreurs(401, 403, 422)
  listerRecus(
    @Connecte() { id }: UtilisateurConnecte,
    @Query(new ValidationZod(schemaFiltreAvisRecus)) filtre: FiltreAvisRecus,
  ): Promise<ReponseAvisRecus> {
    return this.avis.listerRecus(id, filtre);
  }

  @Get('vehicles/:id/reviews')
  @Public()
  @LimiteParIp({ nom: 'avis', max: 300, fenetreSecondes: 60 })
  @ApiFiltres(schemaPagination)
  @ApiReponse(200, schemaReponseAvisPublics)
  @ApiErreurs(404, 422, 429)
  listerPourVehicule(
    @Param('id', IdPipe) vehiculeId: string,
    @Query(new ValidationZod(schemaPagination)) page: Pagination,
  ): Promise<ReponseAvisPublics> {
    return this.avis.listerPourVehicule(vehiculeId, page);
  }

  /** Avis des autres loueurs sur le client de cette réservation. */
  @Get('owner/bookings/:id/client-reviews')
  @Roles(Role.LOUEUR)
  @ApiFiltres(schemaPagination)
  @ApiReponse(200, schemaReponseAvisPublics)
  @ApiErreurs(401, 403, 404, 422)
  listerPourClient(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
    @Query(new ValidationZod(schemaPagination)) page: Pagination,
  ): Promise<ReponseAvisPublics> {
    return this.avis.listerPourClient(id, reservationId, page);
  }
}

@ApiTags('back-office : avis')
@ApiBearerAuth()
@ApiErreurs(401, 403)
@Roles(Role.MODERATEUR, Role.ADMIN)
@Controller('admin/reviews')
export class AdminAvisController {
  constructor(private readonly moderation: ModerationAvisService) {}

  @Get()
  @ApiFiltres(schemaFiltreAvis)
  @ApiReponse(200, schemaPage(schemaReponseAvisAdmin))
  lister(
    @Query(new ValidationZod(schemaFiltreAvis)) filtre: FiltreAvis,
  ): Promise<ReponsePaginee<ReponseAvisAdmin>> {
    return this.moderation.lister(filtre);
  }

  @Get(':id')
  @ApiReponse(200, schemaReponseAvisAdmin)
  @ApiErreurs(404)
  consulter(@Param('id', IdPipe) id: string): Promise<ReponseAvisAdmin> {
    return this.moderation.consulter(id);
  }

  @Post(':id/approve')
  @HttpCode(204)
  @ApiCorps(schemaPublicationAvis)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409, 422)
  publier(
    @Param('id', IdPipe) avisId: string,
    @Body(new ValidationZod(schemaPublicationAvis)) saisie: PublicationAvis,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<void> {
    return this.moderation.publier(avisId, saisie, { id, ip });
  }

  /** Le texte reste caché, les notes comptent. Vaut aussi pour un texte déjà publié. */
  @Post(':id/reject')
  @HttpCode(204)
  @ApiCorps(schemaRejetAvis)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409, 422)
  rejeter(
    @Param('id', IdPipe) avisId: string,
    @Body(new ValidationZod(schemaRejetAvis)) saisie: RejetAvis,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<void> {
    return this.moderation.rejeter(avisId, saisie, { id, ip });
  }
}
