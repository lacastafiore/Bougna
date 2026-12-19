import { createHash } from 'node:crypto';
import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  Logger,
  OnApplicationShutdown,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { Redis } from 'ioredis';
import { ENV, type Env } from '../config/env';
import { tropDeRequetes } from './erreurs';

export interface Limite {
  nom: string;
  max: number;
  fenetreSecondes: number;
}

const CLE_LIMITE = 'limite';

/**
 * Limite une route par adresse IP. Les seuils restent larges : au Gabon, de
 * nombreux abonnés mobiles partagent la même adresse. La protection fine (par
 * compte ou par numéro) se fait dans les services.
 */
export const LimiteParIp = (limite: Limite) => SetMetadata(CLE_LIMITE, limite);

/** Compteurs à fenêtre fixe dans Redis, partagés entre les instances de l'API. */
@Injectable()
export class LimiteurService implements OnApplicationShutdown {
  private readonly logger = new Logger('Limiteur');
  private readonly redis: Redis;

  constructor(@Inject(ENV) env: Env) {
    this.redis = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: true,
      connectTimeout: 2_000,
    });
    this.redis.on('error', (erreur: Error) => this.logger.error(`Redis : ${erreur.message}`));
  }

  /** Compte un appel et lève HTTP 429 au-delà du maximum. */
  async compter({ nom, max, fenetreSecondes }: Limite, sujet: string): Promise<void> {
    // Le sujet (IP, téléphone, email) n'est pas stocké en clair.
    const cle = `limite:${nom}:${createHash('sha256').update(sujet).digest('base64url')}`;
    let total: number;
    let attente: number;
    try {
      const resultats = await this.redis
        .multi()
        .set(cle, 0, 'EX', fenetreSecondes, 'NX')
        .incr(cle)
        .ttl(cle)
        .exec();
      total = Number(resultats?.[1]?.[1]);
      attente = Number(resultats?.[2]?.[1]);
    } catch (erreur) {
      // Redis en panne : le service continue, les limites OTP restent en base.
      this.logger.error(`Limite « ${nom} » non vérifiée : ${String(erreur)}`);
      return;
    }
    if (total > max) {
      throw tropDeRequetes(
        'TROP_DE_TENTATIVES',
        'Trop de tentatives. Réessayez un peu plus tard.',
        Math.max(1, attente),
      );
    }
  }

  onApplicationShutdown(): void {
    this.redis.disconnect();
  }
}

@Injectable()
export class LimiteurGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly limiteur: LimiteurService,
  ) {}

  async canActivate(contexte: ExecutionContext): Promise<boolean> {
    const limite = this.reflector.get<Limite | undefined>(CLE_LIMITE, contexte.getHandler());
    if (limite) {
      const { ip } = contexte.switchToHttp().getRequest<Request>();
      await this.limiteur.compter(limite, `ip:${ip}`);
    }
    return true;
  }
}
