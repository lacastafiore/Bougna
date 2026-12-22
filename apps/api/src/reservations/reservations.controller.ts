import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import {
  type Annulation,
  type AnnulationLoueur,
  type CreationReservation,
  type EtatDesLieuxSaisi,
  type FiltreReservations,
  type PeriodeCalendrier,
  type RefusReservation,
  type ReponseDecompte,
  type ReponsePaginee,
  type ReponseReservation,
  type ReponseResumeReservation,
  Role,
  schemaAnnulation,
  schemaAnnulationLoueur,
  schemaCreationReservation,
  schemaEtatDesLieux,
  schemaFiltreReservations,
  schemaPage,
  schemaPeriodeCalendrier,
  schemaRefusReservation,
  schemaReponseDecompte,
  schemaReponseReservation,
  schemaReponseResumeReservation,
} from '@bougna/shared';
import { Roles } from '../auth/gardes';
import { Idempotent } from '../commun/idempotence';
import { Connecte, type UtilisateurConnecte } from '../commun/requete';
import { ApiCorps, ApiErreurs, ApiFiltres, ApiReponse, IdPipe, ValidationZod } from '../commun/zod';
import { ReservationsService } from './reservations.service';

@ApiTags('réservations')
@ApiBearerAuth()
@ApiErreurs(401, 403)
@Roles(Role.CLIENT)
@Controller('bookings')
export class ReservationsController {
  constructor(private readonly reservations: ReservationsService) {}

  /** US-CLI-05 : bloque le véhicule le temps de payer (15 min par défaut). */
  @Post()
  @Idempotent()
  @ApiCorps(schemaCreationReservation)
  @ApiReponse(201, schemaReponseReservation)
  @ApiErreurs(404, 409, 422, 429)
  creer(
    @Connecte() { id }: UtilisateurConnecte,
    @Body(new ValidationZod(schemaCreationReservation)) saisie: CreationReservation,
  ): Promise<ReponseReservation> {
    return this.reservations.creer(id, saisie);
  }

  @Get()
  @ApiFiltres(schemaFiltreReservations)
  @ApiReponse(200, schemaPage(schemaReponseResumeReservation))
  lister(
    @Connecte() { id }: UtilisateurConnecte,
    @Query(new ValidationZod(schemaFiltreReservations)) filtre: FiltreReservations,
  ): Promise<ReponsePaginee<ReponseResumeReservation>> {
    return this.reservations.lister(id, 'client', filtre);
  }

  /** Calendrier du client : ses locations de la période, sans celles qui n'ont pas eu lieu. */
  @Get('calendar')
  @ApiFiltres(schemaPeriodeCalendrier)
  @ApiReponse(200, z.array(schemaReponseResumeReservation))
  @ApiErreurs(422)
  lireCalendrier(
    @Connecte() { id }: UtilisateurConnecte,
    @Query(new ValidationZod(schemaPeriodeCalendrier)) periode: PeriodeCalendrier,
  ): Promise<ReponseResumeReservation[]> {
    return this.reservations.listerPeriode(id, periode);
  }

  /** Vue du client ou du loueur, selon qui la demande. */
  @Get(':id')
  @Roles(Role.CLIENT, Role.LOUEUR)
  @ApiReponse(200, schemaReponseReservation)
  @ApiErreurs(404)
  lire(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
  ): Promise<ReponseReservation> {
    return this.reservations.lire(id, reservationId);
  }

  /** Montant remboursé si le client annulait maintenant (US-CLI-07). */
  @Get(':id/cancellation')
  @ApiReponse(200, schemaReponseDecompte)
  @ApiErreurs(404, 409)
  estimerAnnulation(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
  ): Promise<ReponseDecompte> {
    return this.reservations.estimerAnnulation(id, reservationId);
  }

  @Post(':id/cancel')
  @HttpCode(204)
  @ApiCorps(schemaAnnulation)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409, 422)
  annuler(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
    @Body(new ValidationZod(schemaAnnulation)) saisie: Annulation,
  ): Promise<void> {
    return this.reservations.annulerParClient(id, reservationId, saisie);
  }

  /** Remise du véhicule, à confirmer par le client et par le loueur (US-LOU-05). */
  @Post(':id/checkin')
  @HttpCode(200)
  @Roles(Role.CLIENT, Role.LOUEUR)
  @ApiCorps(schemaEtatDesLieux)
  @ApiReponse(200, schemaReponseReservation)
  @ApiErreurs(404, 409, 422)
  confirmerDepart(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
    @Body(new ValidationZod(schemaEtatDesLieux)) saisie: EtatDesLieuxSaisi,
  ): Promise<ReponseReservation> {
    return this.reservations.confirmerDepart(id, reservationId, saisie);
  }

  /** Restitution, confirmée par le loueur seul au MVP. */
  @Post(':id/checkout')
  @HttpCode(200)
  @Roles(Role.LOUEUR)
  @ApiCorps(schemaEtatDesLieux)
  @ApiReponse(200, schemaReponseReservation)
  @ApiErreurs(404, 409, 422)
  confirmerRetour(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
    @Body(new ValidationZod(schemaEtatDesLieux)) saisie: EtatDesLieuxSaisi,
  ): Promise<ReponseReservation> {
    return this.reservations.confirmerRetour(id, reservationId, saisie);
  }
}

/** US-LOU-04 */
@ApiTags('loueur : réservations')
@ApiBearerAuth()
@ApiErreurs(401, 403)
@Roles(Role.LOUEUR)
@Controller('owner/bookings')
export class ReservationsLoueurController {
  constructor(private readonly reservations: ReservationsService) {}

  /** Une réservation n'apparaît qu'une fois payée. */
  @Get()
  @ApiFiltres(schemaFiltreReservations)
  @ApiReponse(200, schemaPage(schemaReponseResumeReservation))
  lister(
    @Connecte() { id }: UtilisateurConnecte,
    @Query(new ValidationZod(schemaFiltreReservations)) filtre: FiltreReservations,
  ): Promise<ReponsePaginee<ReponseResumeReservation>> {
    return this.reservations.lister(id, 'loueur', filtre);
  }

  @Post(':id/accept')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409)
  accepter(
    @Connecte() loueur: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
  ): Promise<void> {
    return this.reservations.accepter(loueur, reservationId);
  }

  /** Le client est remboursé intégralement. */
  @Post(':id/refuse')
  @HttpCode(204)
  @ApiCorps(schemaRefusReservation)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409, 422)
  refuser(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
    @Body(new ValidationZod(schemaRefusReservation)) { motif }: RefusReservation,
  ): Promise<void> {
    return this.reservations.refuser(id, reservationId, motif);
  }

  /** Remboursement intégral du client et pénalité pour le loueur (10.4). */
  @Post(':id/cancel')
  @HttpCode(204)
  @ApiCorps(schemaAnnulationLoueur)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409, 422)
  annuler(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
    @Body(new ValidationZod(schemaAnnulationLoueur)) { motif }: AnnulationLoueur,
  ): Promise<void> {
    return this.reservations.annulerParLoueur(id, reservationId, motif);
  }
}
