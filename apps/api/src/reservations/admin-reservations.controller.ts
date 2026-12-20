import { Body, Controller, Get, Header, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiProduces, ApiTags } from '@nestjs/swagger';
import {
  type AnnulationAdmin,
  type CriteresReservations,
  type FiltreReservationsAdmin,
  type ReponseDetailReservationAdmin,
  type ReponsePaginee,
  type ReponseReservationAdmin,
  type ReponseTotaux,
  Role,
  schemaAnnulationAdmin,
  schemaCriteresReservations,
  schemaFiltreReservationsAdmin,
  schemaPage,
  schemaReponseDetailReservationAdmin,
  schemaReponseReservationAdmin,
  schemaReponseTotaux,
} from '@bougna/shared';
import { Roles } from '../auth/gardes';
import { Idempotent } from '../commun/idempotence';
import { Connecte, Ip, type UtilisateurConnecte } from '../commun/requete';
import { ApiCorps, ApiErreurs, ApiFiltres, ApiReponse, IdPipe, ValidationZod } from '../commun/zod';
import { AdminReservationsService } from './admin-reservations.service';

/** US-ADM-03 */
@ApiTags('back-office : réservations')
@ApiBearerAuth()
@ApiErreurs(401, 403)
@Roles(Role.ADMIN, Role.FINANCE)
@Controller('admin/bookings')
export class AdminReservationsController {
  constructor(private readonly reservations: AdminReservationsService) {}

  @Get()
  @ApiFiltres(schemaFiltreReservationsAdmin)
  @ApiReponse(200, schemaPage(schemaReponseReservationAdmin))
  lister(
    @Query(new ValidationZod(schemaFiltreReservationsAdmin)) filtre: FiltreReservationsAdmin,
  ): Promise<ReponsePaginee<ReponseReservationAdmin>> {
    return this.reservations.lister(filtre);
  }

  /** Sur les mêmes critères que la liste. */
  @Get('totals')
  @ApiFiltres(schemaCriteresReservations)
  @ApiReponse(200, schemaReponseTotaux)
  totaliser(
    @Query(new ValidationZod(schemaCriteresReservations)) criteres: CriteresReservations,
  ): Promise<ReponseTotaux> {
    return this.reservations.totaliser(criteres);
  }

  @Get('export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="reservations.csv"')
  @Header('Cache-Control', 'no-store')
  @ApiProduces('text/csv')
  @ApiFiltres(schemaCriteresReservations)
  @ApiErreurs(422)
  exporter(
    @Query(new ValidationZod(schemaCriteresReservations)) criteres: CriteresReservations,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<string> {
    return this.reservations.exporter(criteres, { id, ip });
  }

  /** Avec l'historique des statuts, les paiements et les remboursements. */
  @Get(':id')
  @ApiReponse(200, schemaReponseDetailReservationAdmin)
  @ApiErreurs(404)
  consulter(@Param('id', IdPipe) id: string): Promise<ReponseDetailReservationAdmin> {
    return this.reservations.consulter(id);
  }

  /** Annulation exceptionnelle. Client absent : remboursementPct = 0. */
  @Post(':id/cancel')
  @HttpCode(204)
  @Roles(Role.ADMIN)
  @Idempotent()
  @ApiCorps(schemaAnnulationAdmin)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409, 422)
  annuler(
    @Param('id', IdPipe) reservationId: string,
    @Body(new ValidationZod(schemaAnnulationAdmin)) saisie: AnnulationAdmin,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<void> {
    return this.reservations.annuler(reservationId, saisie, { id, ip });
  }
}
