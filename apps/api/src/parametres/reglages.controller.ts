import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  type ModificationParametre,
  type ReponseParametre,
  Role,
  schemaModificationParametre,
  schemaReponseParametre,
} from '@bougna/shared';
import { Roles } from '../auth/gardes';
import { Connecte, Ip, type UtilisateurConnecte } from '../commun/requete';
import { ApiCorps, ApiErreurs, ApiReponse, ValidationZod } from '../commun/zod';
import { ParametresService } from './parametres.service';

/** US-ADM-05 : commission, délais et politique d'annulation. */
@ApiTags('back-office : paramètres')
@ApiBearerAuth()
@ApiErreurs(401, 403)
@Roles(Role.ADMIN)
@Controller('admin/settings')
export class ReglagesController {
  constructor(private readonly parametres: ParametresService) {}

  @Get()
  @ApiReponse(200, schemaReponseParametre.array())
  lister(): Promise<ReponseParametre[]> {
    return this.parametres.lister();
  }

  /** Les réservations existantes gardent les montants et conditions de leur création. */
  @Patch(':cle')
  @ApiCorps(schemaModificationParametre)
  @ApiReponse(200, schemaReponseParametre)
  @ApiErreurs(404, 422)
  modifier(
    @Param('cle') cle: string,
    @Body(new ValidationZod(schemaModificationParametre)) { valeur }: ModificationParametre,
    @Connecte() { id }: UtilisateurConnecte,
    @Ip() ip: string,
  ): Promise<ReponseParametre> {
    return this.parametres.modifier(cle, valeur, { id, ip });
  }
}
