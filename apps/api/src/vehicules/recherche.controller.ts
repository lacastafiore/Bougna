import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import {
  type Devis,
  type PeriodeCalendrier,
  type Recherche,
  type ReponseDevis,
  type ReponseFiche,
  type ReponsePaginee,
  type ReponsePeriodes,
  type ReponseReferentiels,
  type ReponseResultat,
  schemaDevis,
  schemaPage,
  schemaPeriodeCalendrier,
  schemaRecherche,
  schemaReponseDevis,
  schemaReponseFiche,
  schemaReponsePeriodes,
  schemaReponseReferentiels,
  schemaReponseResultat,
} from '@bougna/shared';
import { Public } from '../auth/gardes';
import { LimiteParIp } from '../commun/limiteur';
import { ApiCorps, ApiErreurs, ApiFiltres, ApiReponse, IdPipe, ValidationZod } from '../commun/zod';
import { RechercheService } from './recherche.service';

/** US-CLI-01 à 03 : ouvert aux visiteurs. */
@ApiTags('recherche')
@Public()
@Controller()
export class RechercheController {
  constructor(private readonly recherche: RechercheService) {}

  /** Villes, quartiers, catégories et équipements des formulaires. */
  @Get('references')
  @ApiReponse(200, schemaReponseReferentiels)
  referentiels(): Promise<ReponseReferentiels> {
    return this.recherche.referentiels();
  }

  /** Véhicules disponibles, par ville ou autour d'une position. */
  @Get('vehicles/search')
  @LimiteParIp({ nom: 'recherche', max: 300, fenetreSecondes: 60 })
  @ApiFiltres(schemaRecherche)
  @ApiReponse(200, schemaPage(schemaReponseResultat))
  @ApiErreurs(422, 429)
  chercher(
    @Query(new ValidationZod(schemaRecherche)) recherche: Recherche,
  ): Promise<ReponsePaginee<ReponseResultat>> {
    return this.recherche.chercher(recherche);
  }

  @Get('vehicles/:id')
  @ApiReponse(200, schemaReponseFiche)
  @ApiErreurs(404)
  consulter(@Param('id', IdPipe) id: string): Promise<ReponseFiche> {
    return this.recherche.consulter(id);
  }

  /** Périodes où le véhicule n'est pas disponible. */
  @Get('vehicles/:id/availability')
  @ApiFiltres(schemaPeriodeCalendrier)
  @ApiReponse(200, schemaReponsePeriodes)
  @ApiErreurs(404, 422)
  disponibilites(
    @Param('id', IdPipe) id: string,
    @Query(new ValidationZod(schemaPeriodeCalendrier)) periode: PeriodeCalendrier,
  ): Promise<ReponsePeriodes> {
    return this.recherche.disponibilites(id, periode);
  }

  /** Véhicules proches et libres, à montrer quand celui-ci ne l'est pas. */
  @Get('vehicles/:id/similar')
  @LimiteParIp({ nom: 'similaires', max: 300, fenetreSecondes: 60 })
  @ApiFiltres(schemaDevis)
  @ApiReponse(200, z.array(schemaReponseResultat))
  @ApiErreurs(404, 422, 429)
  chercherSimilaires(
    @Param('id', IdPipe) id: string,
    @Query(new ValidationZod(schemaDevis)) periode: Devis,
  ): Promise<ReponseResultat[]> {
    return this.recherche.chercherSimilaires(id, periode);
  }

  /** Prix détaillé pour une période. Ne réserve pas le véhicule. */
  @Post('vehicles/:id/quote')
  @HttpCode(200)
  @LimiteParIp({ nom: 'devis', max: 300, fenetreSecondes: 60 })
  @ApiCorps(schemaDevis)
  @ApiReponse(200, schemaReponseDevis)
  @ApiErreurs(404, 409, 422, 429)
  etablirDevis(
    @Param('id', IdPipe) id: string,
    @Body(new ValidationZod(schemaDevis)) periode: Devis,
  ): Promise<ReponseDevis> {
    return this.recherche.etablirDevis(id, periode);
  }
}
