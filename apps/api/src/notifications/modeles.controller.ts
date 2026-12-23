import { Body, Controller, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  type CanalModele,
  type Modele,
  type ReponseApercu,
  type ReponseModele,
  Role,
  schemaCanalModele,
  schemaModele,
  schemaReponseApercu,
  schemaReponseModele,
} from '@bougna/shared';
import { Roles } from '../auth/gardes';
import { Connecte, Ip, type UtilisateurConnecte } from '../commun/requete';
import { ApiCorps, ApiErreurs, ApiReponse, ValidationZod } from '../commun/zod';
import { ModelesService } from './modeles.service';

@ApiTags('back-office : modèles de messages')
@ApiBearerAuth()
@ApiErreurs(401, 403)
@Roles(Role.ADMIN)
@Controller('admin/message-templates')
export class ModelesController {
  constructor(private readonly modeles: ModelesService) {}

  @Get()
  @ApiReponse(200, schemaReponseModele.array())
  lister(): Promise<ReponseModele[]> {
    return this.modeles.lister();
  }

  /** S'applique aux prochains messages ; ceux déjà enregistrés gardent leur texte. */
  @Patch(':evenement/:canal')
  @ApiCorps(schemaModele)
  @ApiReponse(200, schemaReponseModele)
  @ApiErreurs(404, 422)
  modifier(
    @Param('evenement') evenement: string,
    @Param('canal', new ValidationZod(schemaCanalModele)) canal: CanalModele,
    @Body(new ValidationZod(schemaModele)) saisie: Modele,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<ReponseModele> {
    return this.modeles.modifier(evenement, canal, saisie, { id, ip });
  }

  /** N'enregistre rien et n'envoie rien. */
  @Post(':evenement/:canal/preview')
  @HttpCode(200)
  @ApiCorps(schemaModele)
  @ApiReponse(200, schemaReponseApercu)
  @ApiErreurs(404, 422)
  apercevoir(
    @Param('evenement') evenement: string,
    @Param('canal', new ValidationZod(schemaCanalModele)) canal: CanalModele,
    @Body(new ValidationZod(schemaModele)) saisie: Modele,
  ): Promise<ReponseApercu> {
    return this.modeles.apercevoir(evenement, canal, saisie);
  }
}
