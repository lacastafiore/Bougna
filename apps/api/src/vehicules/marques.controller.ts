import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  type CreationMarque,
  type ModificationMarque,
  type ReponseMarque,
  Role,
  schemaCreationMarque,
  schemaModificationMarque,
  schemaReponseMarque,
} from '@bougna/shared';
import { Roles } from '../auth/gardes';
import { Connecte, Ip, type UtilisateurConnecte } from '../commun/requete';
import { ApiCorps, ApiErreurs, ApiReponse, IdPipe, ValidationZod } from '../commun/zod';
import { MarquesService } from './marques.service';

/** Les référentiels relèvent de l'administrateur seul (section 13). */
@ApiTags('back-office : marques')
@ApiBearerAuth()
@ApiErreurs(401, 403)
@Roles(Role.ADMIN)
@Controller('admin/brands')
export class MarquesController {
  constructor(private readonly marques: MarquesService) {}

  @Get()
  @ApiReponse(200, schemaReponseMarque.array())
  lister(): Promise<ReponseMarque[]> {
    return this.marques.lister();
  }

  @Post()
  @ApiCorps(schemaCreationMarque)
  @ApiReponse(201, schemaReponseMarque)
  @ApiErreurs(409, 422)
  ajouter(
    @Body(new ValidationZod(schemaCreationMarque)) saisie: CreationMarque,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<ReponseMarque> {
    return this.marques.ajouter(saisie, { id, ip });
  }

  /** Renommer corrige toutes les annonces de la marque. */
  @Patch(':id')
  @ApiCorps(schemaModificationMarque)
  @ApiReponse(200, schemaReponseMarque)
  @ApiErreurs(404, 409, 422)
  modifier(
    @Param('id', IdPipe) marqueId: string,
    @Body(new ValidationZod(schemaModificationMarque)) saisie: ModificationMarque,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<ReponseMarque> {
    return this.marques.modifier(marqueId, saisie, { id, ip });
  }
}
