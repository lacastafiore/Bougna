import {
  applyDecorators,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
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
  type Blocage,
  type CreationVehicule,
  DOCUMENTS_VEHICULE,
  type FiltreAnnonces,
  type ModificationVehicule,
  type OrdrePhotos,
  type PeriodeCalendrier,
  type ReponseAnnonce,
  type ReponseCalendrier,
  type ReponseDocument,
  type ReponsePaginee,
  type ReponsePhoto,
  type ReponseResumeAnnonce,
  Role,
  schemaBlocage,
  schemaCreationVehicule,
  schemaDepotDocument,
  schemaFiltreAnnonces,
  schemaModificationVehicule,
  schemaOrdrePhotos,
  schemaPage,
  schemaPeriodeCalendrier,
  schemaReponseAnnonce,
  schemaReponseCalendrier,
  schemaReponseDocument,
  schemaReponsePhoto,
  schemaReponseResumeAnnonce,
} from '@bougna/shared';
import { Roles } from '../auth/gardes';
import { invalide } from '../commun/erreurs';
import { LimiteParIp } from '../commun/limiteur';
import { Connecte, type UtilisateurConnecte } from '../commun/requete';
import { ApiCorps, ApiErreurs, ApiFiltres, ApiReponse, IdPipe, ValidationZod } from '../commun/zod';
import { TAILLE_MAX_OCTETS } from '../stockage/fichiers';
import { AnnoncesService } from './annonces.service';
import { CalendrierService } from './calendrier.service';
import { PhotosService } from './photos.service';

/** Route qui reçoit un fichier dans le champ « fichier ». */
const DepotFichier = (description: string, champs: Record<string, object> = {}) =>
  applyDecorators(
    UseInterceptors(
      FileInterceptor('fichier', { limits: { fileSize: TAILLE_MAX_OCTETS, files: 1, fields: 5 } }),
    ),
    ApiConsumes('multipart/form-data'),
    ApiBody({
      schema: {
        type: 'object',
        required: ['fichier'],
        properties: { ...champs, fichier: { type: 'string', format: 'binary', description } },
      },
    }),
  );

function exigerFichier(fichier: Express.Multer.File | undefined): Buffer {
  if (!fichier) throw invalide('FICHIER_MANQUANT', 'Ajoutez un fichier.');
  return fichier.buffer;
}

/** US-LOU-02 et US-LOU-03 : annonces du loueur connecté. */
@ApiTags('loueur : annonces')
@ApiBearerAuth()
@ApiErreurs(401, 403)
@Roles(Role.LOUEUR)
@Controller('owner/vehicles')
export class AnnoncesController {
  constructor(
    private readonly annonces: AnnoncesService,
    private readonly photos: PhotosService,
    private readonly calendrier: CalendrierService,
  ) {}

  /** Sans filtre, toutes les annonces sauf les archivées. */
  @Get()
  @ApiFiltres(schemaFiltreAnnonces)
  @ApiReponse(200, schemaPage(schemaReponseResumeAnnonce))
  lister(
    @Connecte() moi: UtilisateurConnecte,
    @Query(new ValidationZod(schemaFiltreAnnonces)) filtre: FiltreAnnonces,
  ): Promise<ReponsePaginee<ReponseResumeAnnonce>> {
    return this.annonces.lister(moi.id, filtre);
  }

  /** Enregistre un brouillon. */
  @Post()
  @ApiCorps(schemaCreationVehicule)
  @ApiReponse(201, schemaReponseAnnonce)
  @ApiErreurs(422)
  creer(
    @Connecte() moi: UtilisateurConnecte,
    @Body(new ValidationZod(schemaCreationVehicule)) saisie: CreationVehicule,
  ): Promise<ReponseAnnonce> {
    return this.annonces.creer(moi.id, saisie);
  }

  @Get(':id')
  @ApiReponse(200, schemaReponseAnnonce)
  @ApiErreurs(404)
  lire(
    @Connecte() moi: UtilisateurConnecte,
    @Param('id', IdPipe) id: string,
  ): Promise<ReponseAnnonce> {
    return this.annonces.lire(moi.id, id);
  }

  @Patch(':id')
  @ApiCorps(schemaModificationVehicule)
  @ApiReponse(200, schemaReponseAnnonce)
  @ApiErreurs(404, 409, 422)
  modifier(
    @Connecte() moi: UtilisateurConnecte,
    @Param('id', IdPipe) id: string,
    @Body(new ValidationZod(schemaModificationVehicule)) saisie: ModificationVehicule,
  ): Promise<ReponseAnnonce> {
    return this.annonces.modifier(moi.id, id, saisie);
  }

  /** Archive l'annonce, définitivement. */
  @Delete(':id')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409)
  archiver(@Connecte() moi: UtilisateurConnecte, @Param('id', IdPipe) id: string): Promise<void> {
    return this.annonces.archiver(moi.id, id);
  }

  /** Envoie l'annonce en modération, la première fois ou après un refus. */
  @Post(':id/submit')
  @HttpCode(200)
  @ApiReponse(200, schemaReponseAnnonce)
  @ApiErreurs(404, 409, 422)
  soumettre(
    @Connecte() moi: UtilisateurConnecte,
    @Param('id', IdPipe) id: string,
  ): Promise<ReponseAnnonce> {
    return this.annonces.soumettre(moi.id, id);
  }

  @Post(':id/pause')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409)
  mettreEnPause(
    @Connecte() moi: UtilisateurConnecte,
    @Param('id', IdPipe) id: string,
  ): Promise<void> {
    return this.annonces.mettreEnPause(moi.id, id);
  }

  @Post(':id/resume')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409)
  reprendre(@Connecte() moi: UtilisateurConnecte, @Param('id', IdPipe) id: string): Promise<void> {
    return this.annonces.reprendre(moi.id, id);
  }

  /** Ajoute une photo, convertie et redimensionnée par le serveur. */
  @Post(':id/photos')
  @LimiteParIp({ nom: 'depot-photo', max: 300, fenetreSecondes: 60 * 60 })
  @DepotFichier('JPEG, PNG ou WebP')
  @ApiReponse(201, schemaReponsePhoto.array())
  @ApiErreurs(404, 409, 413, 422, 429)
  ajouterPhoto(
    @Connecte() moi: UtilisateurConnecte,
    @Param('id', IdPipe) id: string,
    @UploadedFile() fichier: Express.Multer.File | undefined,
  ): Promise<ReponsePhoto[]> {
    return this.photos.ajouter(moi.id, id, exigerFichier(fichier));
  }

  /** Change l'ordre des photos ; la première est la photo principale. */
  @Patch(':id/photos')
  @ApiCorps(schemaOrdrePhotos)
  @ApiReponse(200, schemaReponsePhoto.array())
  @ApiErreurs(404, 409, 422)
  reordonnerPhotos(
    @Connecte() moi: UtilisateurConnecte,
    @Param('id', IdPipe) id: string,
    @Body(new ValidationZod(schemaOrdrePhotos)) { photoIds }: OrdrePhotos,
  ): Promise<ReponsePhoto[]> {
    return this.photos.reordonner(moi.id, id, photoIds);
  }

  @Delete(':id/photos/:photoId')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiErreurs(404, 409)
  supprimerPhoto(
    @Connecte() moi: UtilisateurConnecte,
    @Param('id', IdPipe) id: string,
    @Param('photoId', IdPipe) photoId: string,
  ): Promise<void> {
    return this.photos.supprimer(moi.id, id, photoId);
  }

  /** Carte grise, assurance, visite technique ou carte d'extincteur. */
  @Post(':id/documents')
  @LimiteParIp({ nom: 'depot-document-vehicule', max: 200, fenetreSecondes: 60 * 60 })
  @DepotFichier('JPEG, PNG, WebP ou PDF', {
    type: { type: 'string', enum: [...DOCUMENTS_VEHICULE] },
    dateExpiration: { type: 'string', format: 'date' },
  })
  @ApiReponse(201, schemaReponseDocument)
  @ApiErreurs(404, 409, 413, 422, 429)
  deposerDocument(
    @Connecte() moi: UtilisateurConnecte,
    @Param('id', IdPipe) id: string,
    @Body() corps: object,
    @UploadedFile() fichier: Express.Multer.File | undefined,
  ): Promise<ReponseDocument> {
    const validation = new ValidationZod(schemaDepotDocument);
    const saisie = validation.transform({ ...corps, vehiculeId: id });
    return this.annonces.deposerDocument(moi.id, id, saisie, exigerFichier(fichier));
  }

  @Get(':id/calendar')
  @ApiFiltres(schemaPeriodeCalendrier)
  @ApiReponse(200, schemaReponseCalendrier)
  @ApiErreurs(404, 422)
  lireCalendrier(
    @Connecte() moi: UtilisateurConnecte,
    @Param('id', IdPipe) id: string,
    @Query(new ValidationZod(schemaPeriodeCalendrier)) periode: PeriodeCalendrier,
  ): Promise<ReponseCalendrier> {
    return this.calendrier.lire(moi.id, id, periode);
  }

  @Post(':id/blocks')
  @ApiCorps(schemaBlocage)
  @ApiReponse(201, schemaReponseCalendrier.shape.blocages.element)
  @ApiErreurs(404, 409, 422)
  bloquer(
    @Connecte() moi: UtilisateurConnecte,
    @Param('id', IdPipe) id: string,
    @Body(new ValidationZod(schemaBlocage)) saisie: Blocage,
  ): Promise<ReponseCalendrier['blocages'][number]> {
    return this.calendrier.bloquer(moi.id, id, saisie);
  }

  @Delete(':id/blocks/:blocageId')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiErreurs(404)
  debloquer(
    @Connecte() moi: UtilisateurConnecte,
    @Param('id', IdPipe) id: string,
    @Param('blocageId', IdPipe) blocageId: string,
  ): Promise<void> {
    return this.calendrier.debloquer(moi.id, id, blocageId);
  }
}
