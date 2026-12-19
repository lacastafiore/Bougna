import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  type RawBodyRequest,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiTags } from '@nestjs/swagger';
import {
  type InitiationPaiement,
  type ReponsePaiement,
  Role,
  schemaInitiationPaiement,
  schemaReponsePaiement,
} from '@bougna/shared';
import type { Request } from 'express';
import { Public, Roles } from '../auth/gardes';
import { introuvable, invalide } from '../commun/erreurs';
import { CleIdempotence, Idempotent } from '../commun/idempotence';
import { Connecte, type UtilisateurConnecte } from '../commun/requete';
import { ApiCorps, ApiErreurs, ApiReponse, IdPipe, ValidationZod } from '../commun/zod';
import { PaiementsService } from './paiements.service';
import { PaymentProvider } from './prestataire';

/** US-CLI-06 */
@ApiTags('paiements')
@ApiBearerAuth()
@ApiErreurs(401, 403)
@Roles(Role.CLIENT)
@Controller('payments')
export class PaiementsController {
  constructor(private readonly paiements: PaiementsService) {}

  /** Envoie la demande de paiement sur le téléphone. Le montant vient de la réservation. */
  @Post()
  @Idempotent()
  @ApiCorps(schemaInitiationPaiement)
  @ApiReponse(201, schemaReponsePaiement)
  @ApiErreurs(404, 409, 422)
  initier(
    @Connecte() { id }: UtilisateurConnecte,
    @Body(new ValidationZod(schemaInitiationPaiement)) saisie: InitiationPaiement,
    @CleIdempotence() cle: string,
  ): Promise<ReponsePaiement> {
    return this.paiements.initier(id, saisie, cle);
  }

  /** À interroger pendant l'attente. Le statut ne vient que du prestataire. */
  @Get(':id/status')
  @ApiReponse(200, schemaReponsePaiement)
  @ApiErreurs(404)
  lire(
    @Connecte() { id }: UtilisateurConnecte,
    @Param('id', IdPipe) paiementId: string,
  ): Promise<ReponsePaiement> {
    return this.paiements.lire(id, paiementId);
  }
}

@ApiTags('webhooks')
@Public()
@Controller('webhooks')
export class WebhooksController {
  constructor(
    private readonly paiements: PaiementsService,
    private readonly prestataire: PaymentProvider,
  ) {}

  /** Appelé par le prestataire de paiement, jamais par les applications. */
  @Post(':prestataire')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiErreurs(401, 404, 422)
  async recevoir(
    @Param('prestataire') prestataire: string,
    @Req() requete: RawBodyRequest<Request>,
  ): Promise<void> {
    if (prestataire.toUpperCase() !== this.prestataire.nom) {
      throw introuvable('Prestataire inconnu.');
    }
    if (!requete.rawBody) throw invalide('WEBHOOK_INVALIDE', 'Notification vide.');
    await this.paiements.recevoirWebhook(requete.rawBody, requete.headers);
  }
}
