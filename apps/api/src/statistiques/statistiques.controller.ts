import { Controller, Get, Header, Param, Query, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiProduces, ApiTags } from '@nestjs/swagger';
import {
  type FiltreTableauDeBord,
  type ReponseTableauDeBord,
  Role,
  schemaFiltreTableauDeBord,
  schemaMois,
  schemaReponseTableauDeBord,
} from '@bougna/shared';
import { Roles } from '../auth/gardes';
import { Connecte, type UtilisateurConnecte } from '../commun/requete';
import { ApiErreurs, ApiFiltres, ApiReponse, ValidationZod } from '../commun/zod';
import { nomFichier } from './releve';
import { RelevesService } from './releves.service';
import { TableauDeBordService } from './tableau-de-bord.service';

/** LOU-01 : tableau de bord et relevés mensuels. */
@ApiTags('loueur : statistiques')
@ApiBearerAuth()
@ApiErreurs(401, 403, 422)
@Roles(Role.LOUEUR)
@Controller('owner')
export class StatistiquesController {
  constructor(
    private readonly tableau: TableauDeBordService,
    private readonly releves: RelevesService,
  ) {}

  @Get('dashboard')
  @ApiFiltres(schemaFiltreTableauDeBord)
  @ApiReponse(200, schemaReponseTableauDeBord)
  lire(
    @Connecte() { id }: UtilisateurConnecte,
    @Query(new ValidationZod(schemaFiltreTableauDeBord)) { mois }: FiltreTableauDeBord,
  ): Promise<ReponseTableauDeBord> {
    return this.tableau.lire(id, mois);
  }

  /** Pour un mois terminé (AAAA-MM). */
  @Get('statements/:mois.pdf')
  @Header('Cache-Control', 'no-store')
  @ApiProduces('application/pdf')
  @ApiErreurs(404)
  async lireReleve(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('mois', new ValidationZod(schemaMois)) mois: string,
  ): Promise<StreamableFile> {
    return new StreamableFile(await this.releves.pdf(id, mois), {
      type: 'application/pdf',
      disposition: `attachment; filename="${nomFichier(mois)}"`,
    });
  }
}
