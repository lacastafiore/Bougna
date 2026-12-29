import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  UploadedFile,
} from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import {
  type Annulation,
  type AnnulationLoueur,
  type ChoixRemplacement,
  type ConfirmationDepart,
  type CorrectionDepart,
  type CreationReservation,
  type EtatDepartSaisi,
  type EtatDesLieuxSaisi,
  type FiltreReservations,
  type PeriodeCalendrier,
  type PhotoEtatSaisie,
  type RefusReservation,
  type ReponseAbsenceSaisie,
  type ReponseDecompte,
  type ReponsePaginee,
  type ReponseRemplacement,
  type ReponseReservation,
  type ReponseResultat,
  type ReponseResumeReservation,
  Role,
  schemaAnnulation,
  schemaAnnulationLoueur,
  schemaChoixRemplacement,
  schemaConfirmationDepart,
  schemaCorrectionDepart,
  schemaCreationReservation,
  schemaEtatDepart,
  schemaEtatDesLieux,
  schemaFiltreReservations,
  schemaPage,
  schemaPeriodeCalendrier,
  schemaPhotoEtat,
  schemaRefusReservation,
  schemaReponseAbsence,
  schemaReponseDecompte,
  schemaReponseRemplacement,
  schemaReponseReservation,
  schemaReponseResultat,
  schemaReponseResumeReservation,
  TypeEtatDesLieux,
} from '@bougna/shared';
import { Roles } from '../auth/gardes';
import { Idempotent } from '../commun/idempotence';
import { LimiteParIp } from '../commun/limiteur';
import { Connecte, type UtilisateurConnecte } from '../commun/requete';
import { ApiCorps, ApiErreurs, ApiFiltres, ApiReponse, IdPipe, ValidationZod } from '../commun/zod';
import { DepotFichier, exigerFichier } from '../stockage/depot';
import { AbsencesService } from './absences.service';
import { AutresVehiculesService } from './autres-vehicules.service';
import { EtatsDesLieuxService } from './etats-des-lieux.service';
import { RemplacementsService } from './remplacements.service';
import { ReservationsService } from './reservations.service';

@ApiTags('réservations')
@ApiBearerAuth()
@ApiErreurs(401, 403)
@Roles(Role.CLIENT)
@Controller('bookings')
export class ReservationsController {
  constructor(
    private readonly reservations: ReservationsService,
    private readonly etats: EtatsDesLieuxService,
    private readonly absences: AbsencesService,
    private readonly autres: AutresVehiculesService,
    private readonly remplacements: RemplacementsService,
  ) {}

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

  /** Véhicules que le client peut prendre à la place, sans rien payer de plus. */
  @Get(':id/replacement')
  @ApiReponse(200, schemaReponseRemplacement)
  @ApiErreurs(404, 409)
  lireRemplacement(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
  ): Promise<ReponseRemplacement> {
    return this.autres.choix(id, reservationId);
  }

  /** Confirme le véhicule choisi et renvoie la nouvelle réservation, déjà payée. */
  @Post(':id/replacement')
  @Idempotent()
  @ApiCorps(schemaChoixRemplacement)
  @ApiReponse(201, schemaReponseReservation)
  @ApiErreurs(404, 409, 422)
  choisirRemplacement(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
    @Body(new ValidationZod(schemaChoixRemplacement)) { vehiculeId }: ChoixRemplacement,
  ): Promise<ReponseReservation> {
    return this.remplacements.choisir(id, reservationId, vehiculeId);
  }

  /** Aucun de ces véhicules ne convient : remboursement intégral, sans attendre. */
  @Post(':id/replacement/refund')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409)
  renoncerRemplacement(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
  ): Promise<void> {
    return this.remplacements.renoncer(id, reservationId);
  }

  /** Signalé absent, le client dit qu'il arrive ou conteste. */
  @Post(':id/no-show/answer')
  @HttpCode(200)
  @ApiCorps(schemaReponseAbsence)
  @ApiReponse(200, schemaReponseReservation)
  @ApiErreurs(404, 409, 422)
  repondreAbsence(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
    @Body(new ValidationZod(schemaReponseAbsence)) saisie: ReponseAbsenceSaisie,
  ): Promise<ReponseReservation> {
    return this.absences.repondre(id, reservationId, saisie);
  }

  /** Le client accepte l'état des lieux rempli par le loueur : la location commence (US-LOU-05). */
  @Post(':id/checkin')
  @HttpCode(200)
  @ApiCorps(schemaConfirmationDepart)
  @ApiReponse(200, schemaReponseReservation)
  @ApiErreurs(404, 409, 422)
  accepterDepart(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
    @Body(new ValidationZod(schemaConfirmationDepart)) saisie: ConfirmationDepart,
  ): Promise<ReponseReservation> {
    return this.etats.accepterDepart(id, reservationId, saisie);
  }

  /** Le client n'est pas d'accord : le loueur doit refaire l'état des lieux. */
  @Post(':id/checkin/correction')
  @HttpCode(200)
  @ApiCorps(schemaCorrectionDepart)
  @ApiReponse(200, schemaReponseReservation)
  @ApiErreurs(404, 409, 422)
  demanderCorrection(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
    @Body(new ValidationZod(schemaCorrectionDepart)) { motif }: CorrectionDepart,
  ): Promise<ReponseReservation> {
    return this.etats.demanderCorrection(id, reservationId, motif);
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
    return this.etats.confirmerRetour(id, reservationId, saisie);
  }

  /** Photo de l'état des lieux, visible des deux parties. */
  @Post(':id/photos')
  @Roles(Role.CLIENT, Role.LOUEUR)
  @LimiteParIp({ nom: 'depot-photo-etat', max: 300, fenetreSecondes: 60 * 60 })
  @DepotFichier('JPEG, PNG ou WebP', {
    type: { type: 'string', enum: Object.values(TypeEtatDesLieux) },
    legende: { type: 'string', maxLength: 100 },
  })
  @ApiReponse(201, schemaReponseReservation)
  @ApiErreurs(404, 409, 413, 422, 429)
  ajouterPhoto(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
    @Body(new ValidationZod(schemaPhotoEtat)) saisie: PhotoEtatSaisie,
    @UploadedFile() fichier: Express.Multer.File | undefined,
  ): Promise<ReponseReservation> {
    return this.etats.ajouterPhoto(id, reservationId, saisie, exigerFichier(fichier));
  }

  @Delete(':id/photos/:photoId')
  @Roles(Role.CLIENT, Role.LOUEUR)
  @ApiReponse(200, schemaReponseReservation)
  @ApiErreurs(404, 409)
  supprimerPhoto(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
    @Param('photoId', IdPipe) photoId: string,
  ): Promise<ReponseReservation> {
    return this.etats.supprimerPhoto(id, reservationId, photoId);
  }
}

/** US-LOU-04 */
@ApiTags('loueur : réservations')
@ApiBearerAuth()
@ApiErreurs(401, 403)
@Roles(Role.LOUEUR)
@Controller('owner/bookings')
export class ReservationsLoueurController {
  constructor(
    private readonly reservations: ReservationsService,
    private readonly etats: EtatsDesLieuxService,
    private readonly absences: AbsencesService,
    private readonly autres: AutresVehiculesService,
  ) {}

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

  /** Autres véhicules du loueur, libres aux mêmes dates : il peut en proposer un au client. */
  @Get(':id/alternatives')
  @ApiReponse(200, z.array(schemaReponseResultat))
  @ApiErreurs(404)
  listerProposables(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
  ): Promise<ReponseResultat[]> {
    return this.autres.proposables(id, reservationId);
  }

  /** Le client choisit un autre véhicule, ou il est remboursé intégralement. */
  @Post(':id/refuse')
  @HttpCode(204)
  @ApiCorps(schemaRefusReservation)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409, 422)
  refuser(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
    @Body(new ValidationZod(schemaRefusReservation)) saisie: RefusReservation,
  ): Promise<void> {
    return this.reservations.refuser(id, reservationId, saisie);
  }

  /** Remise du véhicule : le loueur remplit l'état des lieux, que le client contrôle ensuite. */
  @Post(':id/checkin')
  @HttpCode(200)
  @ApiCorps(schemaEtatDepart)
  @ApiReponse(200, schemaReponseReservation)
  @ApiErreurs(404, 409, 422)
  etablirDepart(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
    @Body(new ValidationZod(schemaEtatDepart)) saisie: EtatDepartSaisi,
  ): Promise<ReponseReservation> {
    return this.etats.etablirDepart(id, reservationId, saisie);
  }

  /** Le client ne s'est pas présenté : il a un délai pour répondre, puis Bougna décide. */
  @Post(':id/no-show')
  @HttpCode(200)
  @ApiReponse(200, schemaReponseReservation)
  @ApiErreurs(404, 409, 429)
  signalerAbsence(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
  ): Promise<ReponseReservation> {
    return this.absences.declarer(id, reservationId);
  }

  @Delete(':id/no-show')
  @ApiReponse(200, schemaReponseReservation)
  @ApiErreurs(404, 409)
  retirerAbsence(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) reservationId: string,
  ): Promise<ReponseReservation> {
    return this.absences.retirer(id, reservationId);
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
    @Body(new ValidationZod(schemaAnnulationLoueur)) saisie: AnnulationLoueur,
  ): Promise<void> {
    return this.reservations.annulerParLoueur(id, reservationId, saisie);
  }
}
