import { Controller, HttpCode, Inject, Post, type RawBodyRequest, Req } from '@nestjs/common';
import { ApiNoContentResponse, ApiTags } from '@nestjs/swagger';
import { CanalNotification, StatutEnvoi } from '@bougna/shared';
import type { Request } from 'express';
import { Public } from '../auth/gardes';
import { introuvable, nonAuthentifie } from '../commun/erreurs';
import { ApiErreurs } from '../commun/zod';
import { ENV, type Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { lireAdresseRefusee, signatureValable } from './webhook-resend';

@ApiTags('webhooks')
@Public()
@Controller('webhooks/email')
export class WebhookResendController {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
  ) {}

  /** Appelé par Resend quand un email n'arrive pas. Le rejouer ne change rien. */
  @Post('resend')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiErreurs(401, 404)
  async recevoir(@Req() requete: RawBodyRequest<Request>): Promise<void> {
    const secret = this.env.RESEND_WEBHOOK_SECRET;
    if (!secret) throw introuvable('Webhook non configuré.');
    const enTetes = {
      id: requete.header('svix-id'),
      horodatage: requete.header('svix-timestamp'),
      signature: requete.header('svix-signature'),
    };
    if (!requete.rawBody || !signatureValable(secret, enTetes, requete.rawBody, new Date())) {
      throw nonAuthentifie('SIGNATURE_INVALIDE', 'Signature invalide.');
    }
    const refus = lireAdresseRefusee(requete.body);
    if (!refus) return;
    await this.prisma.utilisateur.updateMany({
      where: { email: { in: refus.adresses }, emailRefuseLe: null },
      data: { emailRefuseLe: new Date() },
    });
    if (refus.notificationId) {
      await this.prisma.notification.updateMany({
        where: { id: refus.notificationId, canal: CanalNotification.EMAIL },
        data: { statutEnvoi: StatutEnvoi.ECHOUE, prochainEssaiLe: null, erreur: refus.raison },
      });
    }
  }
}
