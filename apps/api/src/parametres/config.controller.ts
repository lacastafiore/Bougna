import { Controller, Get, Inject } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { type ReponseConfig, schemaReponseConfig } from '@bougna/shared';
import { Public } from '../auth/gardes';
import { ApiReponse } from '../commun/zod';
import { ENV, type Env } from '../config/env';
import { ParametresService } from './parametres.service';

@ApiTags('configuration')
@Controller('config')
export class ConfigController {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly parametres: ParametresService,
  ) {}

  /** Valeurs dont les applications ont besoin avant toute connexion. */
  @Get()
  @Public()
  @ApiReponse(200, schemaReponseConfig)
  async lire(): Promise<ReponseConfig> {
    const parametres = await this.parametres.lire();
    return {
      cguVersion: parametres['cgu.version'],
      documentTailleMaxMo: parametres['document.taille_max_mo'],
      codesCanal: this.env.CODES_CANAL,
      // Le prestataire simulé est le seul (config/env.ts) : à relier au vrai quand il existera.
      paiementSimule: true,
      otpDelaiRenvoiSecondes: parametres['otp.delai_renvoi_secondes'],
      rechercheRayonKm: parametres['recherche.rayon_km'],
      dureeMinHeures: parametres['reservation.duree_min_heures'],
      dureeMaxJours: parametres['reservation.duree_max_jours'],
      prevenanceMinutes: parametres['reservation.prevenance_minutes'],
      photosMin: parametres['annonce.photos_min'],
      photosMax: parametres['annonce.photos_max'],
      conducteurAgeMin: parametres['conducteur.age_min'],
      annulationsAvantSuspension: parametres['loueur.annulations_avant_suspension'],
      avertissementsAvantSuspension: parametres['sanction.avertissements_avant_suspension'],
      etatPhotosMax: parametres['etat_des_lieux.photos_max'],
      alerteVidangeKm: parametres['etat_des_lieux.alerte_vidange_km'],
      avisDelaiJours: parametres['avis.delai_jours'],
      avisModificationMinutes: parametres['avis.modification_minutes'],
      contactTelephone: parametres['contact.telephone'] || null,
      contactEmail: parametres['contact.email'] || null,
    };
  }
}
