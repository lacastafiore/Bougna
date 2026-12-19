import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiTags } from '@nestjs/swagger';
import { schemaSuppressionCompte, type SuppressionCompte } from '@bougna/shared';
import { Connecte, Ip, type UtilisateurConnecte } from '../commun/requete';
import { ApiCorps, ApiErreurs, ValidationZod } from '../commun/zod';
import { SuppressionService } from './suppression.service';

@ApiTags('profil')
@ApiBearerAuth()
@Controller('me')
export class SuppressionController {
  constructor(private readonly suppression: SuppressionService) {}

  /** Efface les données personnelles et ferme toutes les sessions. Irréversible. */
  @Post('delete')
  @HttpCode(204)
  @ApiCorps(schemaSuppressionCompte)
  @ApiNoContentResponse()
  @ApiErreurs(403, 409, 422, 429)
  supprimer(
    @Connecte() moi: UtilisateurConnecte,
    @Body(new ValidationZod(schemaSuppressionCompte)) saisie: SuppressionCompte,
    @Ip() ip: string,
  ): Promise<void> {
    return this.suppression.supprimer(moi.id, saisie, ip);
  }
}
