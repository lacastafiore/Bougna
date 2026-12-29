import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiProduces, ApiTags } from '@nestjs/swagger';
import {
  type DeclenchementVersement,
  type FiltreRemboursements,
  type FiltreVersements,
  type MoyenEncaissementSaisi,
  type Pagination,
  type ReponseDu,
  type ReponseMoyenEncaissement,
  type ReponseNombresVersements,
  type ReponsePaginee,
  type ReponseRemboursementAdmin,
  type ReponseRevenus,
  type ReponseVersement,
  type ReponseVersementAdmin,
  Role,
  schemaDeclenchementVersement,
  schemaFiltreRemboursements,
  schemaFiltreVersements,
  schemaMoyenEncaissement,
  schemaPage,
  schemaPagination,
  schemaReponseDu,
  schemaReponseMoyenEncaissement,
  schemaReponseNombresVersements,
  schemaReponseRemboursementAdmin,
  schemaReponseRevenus,
  schemaReponseVersement,
  schemaReponseVersementAdmin,
} from '@bougna/shared';
import { Roles } from '../auth/gardes';
import { Idempotent } from '../commun/idempotence';
import { Connecte, Ip, type UtilisateurConnecte } from '../commun/requete';
import { ApiCorps, ApiErreurs, ApiFiltres, ApiReponse, IdPipe, ValidationZod } from '../commun/zod';
import { RemboursementsService } from '../paiements/remboursements.service';
import { MoyensService } from './moyens.service';
import { VersementsService } from './versements.service';

/** US-LOU-06 et écran LOU-05. */
@ApiTags('loueur : revenus')
@ApiBearerAuth()
@ApiErreurs(401, 403)
@Roles(Role.LOUEUR)
@Controller('owner')
export class RevenusController {
  constructor(
    private readonly versements: VersementsService,
    private readonly moyens: MoyensService,
  ) {}

  @Get('earnings')
  @ApiReponse(200, schemaReponseRevenus)
  lireRevenus(@Connecte() { id }: UtilisateurConnecte): Promise<ReponseRevenus> {
    return this.versements.lireRevenus(id);
  }

  @Get('payouts')
  @ApiFiltres(schemaPagination)
  @ApiReponse(200, schemaPage(schemaReponseVersement))
  listerVersements(
    @Connecte() { id }: UtilisateurConnecte,
    @Query(new ValidationZod(schemaPagination)) pagination: Pagination,
  ): Promise<ReponsePaginee<ReponseVersement>> {
    return this.versements.listerPourLoueur(id, pagination);
  }

  /** Relevé des versements, une ligne par réservation. */
  @Get('payouts/export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="versements.csv"')
  @Header('Cache-Control', 'no-store')
  @ApiProduces('text/csv')
  exporterVersements(@Connecte() { id }: UtilisateurConnecte): Promise<string> {
    return this.versements.exporterPourLoueur(id);
  }

  @Get('payout-methods')
  @ApiReponse(200, schemaReponseMoyenEncaissement.array())
  listerMoyens(@Connecte() { id }: UtilisateurConnecte): Promise<ReponseMoyenEncaissement[]> {
    return this.moyens.lister(id);
  }

  @Post('payout-methods')
  @ApiCorps(schemaMoyenEncaissement)
  @ApiReponse(201, schemaReponseMoyenEncaissement)
  @ApiErreurs(409, 422)
  ajouterMoyen(
    @Connecte() { id }: UtilisateurConnecte,
    @Body(new ValidationZod(schemaMoyenEncaissement)) saisie: MoyenEncaissementSaisi,
    @Ip() ip: string,
  ): Promise<ReponseMoyenEncaissement> {
    return this.moyens.ajouter(id, saisie, ip);
  }

  /** Reçoit les prochains versements. */
  @Post('payout-methods/:id/default')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiErreurs(404)
  choisirMoyen(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) moyenId: string,
    @Ip() ip: string,
  ): Promise<void> {
    return this.moyens.choisir(id, moyenId, ip);
  }

  @Delete('payout-methods/:id')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiErreurs(404)
  supprimerMoyen(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) moyenId: string,
    @Ip() ip: string,
  ): Promise<void> {
    return this.moyens.supprimer(id, moyenId, ip);
  }
}

/** US-ADM-04, et suivi des remboursements. */
@ApiTags('back-office : finance')
@ApiBearerAuth()
@ApiErreurs(401, 403)
@Roles(Role.FINANCE, Role.ADMIN)
@Controller('admin')
export class FinanceController {
  constructor(
    private readonly versements: VersementsService,
    private readonly remboursements: RemboursementsService,
  ) {}

  /** Montants dus par loueur, pas encore versés. */
  @Get('payouts/due')
  @ApiReponse(200, schemaReponseDu.array())
  listerDus(): Promise<ReponseDu[]> {
    return this.versements.listerDus();
  }

  /** Nombres affichés dans le menu et sur les filtres du back-office. */
  @Get('payouts/counts')
  @ApiReponse(200, schemaReponseNombresVersements)
  async compter(): Promise<ReponseNombresVersements> {
    const [nombres, remboursementsEchoues] = await Promise.all([
      this.versements.compter(),
      this.remboursements.compterEchecs(),
    ]);
    return { ...nombres, remboursementsEchoues };
  }

  @Get('payouts')
  @ApiFiltres(schemaFiltreVersements)
  @ApiReponse(200, schemaPage(schemaReponseVersementAdmin))
  listerVersements(
    @Query(new ValidationZod(schemaFiltreVersements)) filtre: FiltreVersements,
  ): Promise<ReponsePaginee<ReponseVersementAdmin>> {
    return this.versements.lister(filtre);
  }

  /** Verse au loueur tout ce qui lui est dû. */
  @Post('payouts')
  @Idempotent()
  @ApiCorps(schemaDeclenchementVersement)
  @ApiReponse(201, schemaReponseVersementAdmin)
  @ApiErreurs(409, 422)
  declencher(
    @Body(new ValidationZod(schemaDeclenchementVersement)) saisie: DeclenchementVersement,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<ReponseVersementAdmin> {
    return this.versements.declencher(saisie, { id, ip });
  }

  @Post('payouts/:id/retry')
  @HttpCode(200)
  @Idempotent()
  @ApiReponse(200, schemaReponseVersementAdmin)
  @ApiErreurs(404, 409, 422)
  relancerVersement(
    @Param('id', IdPipe) versementId: string,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<ReponseVersementAdmin> {
    return this.versements.relancer(versementId, { id, ip });
  }

  @Get('refunds')
  @ApiFiltres(schemaFiltreRemboursements)
  @ApiReponse(200, schemaPage(schemaReponseRemboursementAdmin))
  listerRemboursements(
    @Query(new ValidationZod(schemaFiltreRemboursements)) filtre: FiltreRemboursements,
  ): Promise<ReponsePaginee<ReponseRemboursementAdmin>> {
    return this.remboursements.lister(filtre);
  }

  /** Relance un remboursement en échec ; les remboursements partent sinon tout seuls. */
  @Post('refunds/:id/retry')
  @HttpCode(204)
  @Idempotent()
  @ApiNoContentResponse()
  @ApiErreurs(404, 409, 422)
  relancerRemboursement(
    @Param('id', IdPipe) remboursementId: string,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<void> {
    return this.remboursements.relancer(remboursementId, { id, ip });
  }
}
