import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiNoContentResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  type AjoutRole,
  type AppareilSaisi,
  type RetraitAppareil,
  type DepotDocument,
  DOCUMENTS_UTILISATEUR,
  type ModificationProfil,
  type PreferencesNotification,
  type ReponseDocument,
  type ReponseMoi,
  schemaAjoutRole,
  schemaAppareil,
  schemaRetraitAppareil,
  schemaDepotDocument,
  schemaModificationProfil,
  schemaPreferencesNotification,
  schemaReponseDocument,
  schemaReponseMoi,
} from '@bougna/shared';
import { invalide } from '../commun/erreurs';
import { LimiteParIp } from '../commun/limiteur';
import { Connecte, Ip, type UtilisateurConnecte } from '../commun/requete';
import { ApiCorps, ApiErreurs, ApiReponse, ValidationZod } from '../commun/zod';
import { TAILLE_MAX_OCTETS } from '../stockage/fichiers';
import { DocumentsService } from './documents.service';
import { UtilisateursService } from './utilisateurs.service';

@ApiTags('profil')
@ApiBearerAuth()
@ApiErreurs(401)
@Controller('me')
export class MoiController {
  constructor(
    private readonly utilisateurs: UtilisateursService,
    private readonly documents: DocumentsService,
  ) {}

  @Get()
  @ApiReponse(200, schemaReponseMoi)
  lire(@Connecte() moi: UtilisateurConnecte): Promise<ReponseMoi> {
    return this.utilisateurs.lire(moi.id);
  }

  /** Modifie le profil, dont les dates du conducteur (US-CLI-04). */
  @Patch()
  @ApiCorps(schemaModificationProfil)
  @ApiReponse(200, schemaReponseMoi)
  @ApiErreurs(409, 422)
  modifier(
    @Connecte() moi: UtilisateurConnecte,
    @Body(new ValidationZod(schemaModificationProfil)) saisie: ModificationProfil,
  ): Promise<ReponseMoi> {
    return this.utilisateurs.modifier(moi.id, saisie);
  }

  /** Coupe ou rétablit le push et les emails facultatifs (section 16). */
  @Patch('notification-preferences')
  @ApiCorps(schemaPreferencesNotification)
  @ApiReponse(200, schemaReponseMoi)
  @ApiErreurs(422)
  choisirNotifications(
    @Connecte() moi: UtilisateurConnecte,
    @Body(new ValidationZod(schemaPreferencesNotification)) saisie: PreferencesNotification,
  ): Promise<ReponseMoi> {
    return this.utilisateurs.choisirNotifications(moi.id, saisie);
  }

  /** Active le profil client ou loueur sur le compte. */
  @Post('roles')
  @HttpCode(200)
  @ApiCorps(schemaAjoutRole)
  @ApiReponse(200, schemaReponseMoi)
  @ApiErreurs(422)
  ajouterRole(
    @Connecte() moi: UtilisateurConnecte,
    @Body(new ValidationZod(schemaAjoutRole)) saisie: AjoutRole,
    @Ip() ip: string,
  ): Promise<ReponseMoi> {
    return this.utilisateurs.ajouterRole(moi.id, saisie, ip);
  }

  @Get('documents')
  @ApiReponse(200, schemaReponseDocument.array())
  listerDocuments(@Connecte() moi: UtilisateurConnecte): Promise<ReponseDocument[]> {
    return this.documents.lister(moi.id);
  }

  /** Pièce d'identité du loueur (soumet le dossier KYC) ou permis du client. */
  @Post('documents')
  @LimiteParIp({ nom: 'depot-document', max: 60, fenetreSecondes: 60 * 60 })
  @UseInterceptors(
    FileInterceptor('fichier', { limits: { fileSize: TAILLE_MAX_OCTETS, files: 1, fields: 5 } }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['type', 'fichier'],
      properties: {
        type: { type: 'string', enum: [...DOCUMENTS_UTILISATEUR] },
        dateExpiration: { type: 'string', format: 'date' },
        fichier: { type: 'string', format: 'binary', description: 'JPEG, PNG, WebP ou PDF' },
      },
    },
  })
  @ApiReponse(201, schemaReponseDocument)
  @ApiErreurs(403, 409, 413, 422, 429)
  deposerDocument(
    @Connecte() moi: UtilisateurConnecte,
    @Body(new ValidationZod(schemaDepotDocument)) saisie: DepotDocument,
    @UploadedFile() fichier: Express.Multer.File | undefined,
  ): Promise<ReponseDocument> {
    if (!fichier) throw invalide('FICHIER_MANQUANT', 'Ajoutez un fichier.');
    return this.documents.deposer(moi, saisie, fichier.buffer);
  }

  /** Enregistre le jeton push du téléphone. */
  @Post('devices')
  @HttpCode(204)
  @ApiCorps(schemaAppareil)
  @ApiNoContentResponse()
  @ApiErreurs(422)
  enregistrerAppareil(
    @Connecte() moi: UtilisateurConnecte,
    @Body(new ValidationZod(schemaAppareil)) saisie: AppareilSaisi,
  ): Promise<void> {
    return this.utilisateurs.enregistrerAppareil(moi.id, saisie);
  }

  /** Oublie ce téléphone, avant la déconnexion : il ne reçoit plus rien de ce compte. */
  @Delete('devices')
  @HttpCode(204)
  @ApiCorps(schemaRetraitAppareil)
  @ApiNoContentResponse()
  @ApiErreurs(422)
  retirerAppareil(
    @Connecte() moi: UtilisateurConnecte,
    @Body(new ValidationZod(schemaRetraitAppareil)) { pushToken }: RetraitAppareil,
  ): Promise<void> {
    return this.utilisateurs.retirerAppareil(moi.id, pushToken);
  }
}
