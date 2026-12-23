import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiTags } from '@nestjs/swagger';
import {
  type ChangementEmail,
  type ConfirmationEmail,
  type ReponseMoi,
  schemaChangementEmail,
  schemaConfirmationEmail,
  schemaReponseMoi,
} from '@bougna/shared';
import { Connecte, Ip, type UtilisateurConnecte } from '../commun/requete';
import { ApiCorps, ApiErreurs, ApiReponse, ValidationZod } from '../commun/zod';
import { EmailService } from './email.service';

@ApiTags('profil')
@ApiBearerAuth()
@ApiErreurs(401)
@Controller('me/email')
export class EmailController {
  constructor(private readonly emails: EmailService) {}

  /** Envoie un code à la nouvelle adresse. L'adresse du compte ne change pas encore. */
  @Post()
  @HttpCode(204)
  @ApiCorps(schemaChangementEmail)
  @ApiNoContentResponse()
  @ApiErreurs(409, 422, 429, 503)
  demander(
    @Connecte() { id }: UtilisateurConnecte,
    @Body(new ValidationZod(schemaChangementEmail)) saisie: ChangementEmail,
  ): Promise<void> {
    return this.emails.demander(id, saisie);
  }

  /** Change l'adresse avec le code reçu, et prévient l'ancienne. */
  @Post('verify')
  @HttpCode(200)
  @ApiCorps(schemaConfirmationEmail)
  @ApiReponse(200, schemaReponseMoi)
  @ApiErreurs(409, 422)
  confirmer(
    @Connecte() { id }: UtilisateurConnecte,
    @Body(new ValidationZod(schemaConfirmationEmail)) saisie: ConfirmationEmail,
    @Ip() ip: string,
  ): Promise<ReponseMoi> {
    return this.emails.confirmer(id, saisie, ip);
  }
}
