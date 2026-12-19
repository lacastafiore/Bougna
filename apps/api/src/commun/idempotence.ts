import { createHash } from 'node:crypto';
import {
  applyDecorators,
  type CallHandler,
  createParamDecorator,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  UseInterceptors,
} from '@nestjs/common';
import { ApiHeader } from '@nestjs/swagger';
import { EN_TETE_IDEMPOTENCE } from '@bougna/shared';
import type { Request, Response } from 'express';
import { from, lastValueFrom, type Observable } from 'rxjs';
import { ajouterMinutes } from '../domaine/temps';
import type { Prisma } from '../generated/prisma/client';
import { estDoublon, PrismaService } from '../prisma/prisma.service';
import { conflit, invalide } from './erreurs';

const CONSERVATION_MINUTES = 24 * 60;
/** Au-delà, une requête sans réponse est considérée comme interrompue. */
const ABANDON_MINUTES = 2;

function lireCle(requete: Request): string {
  const cle = requete.header(EN_TETE_IDEMPOTENCE);
  if (!cle || !/^[\w-]{16,100}$/.test(cle)) {
    throw invalide(
      'CLE_IDEMPOTENCE_REQUISE',
      `L'en-tête ${EN_TETE_IDEMPOTENCE} est obligatoire (16 à 100 caractères, un UUID par exemple).`,
    );
  }
  return cle;
}

/**
 * 14.1 : la même requête envoyée deux fois n'a qu'un effet, et reçoit la même
 * réponse. Une requête en erreur libère sa clé : elle peut être renvoyée.
 */
@Injectable()
export class IdempotenceInterceptor implements NestInterceptor {
  constructor(private readonly prisma: PrismaService) {}

  intercept(contexte: ExecutionContext, suite: CallHandler): Observable<unknown> {
    return from(this.executer(contexte, suite));
  }

  private async executer(contexte: ExecutionContext, suite: CallHandler): Promise<unknown> {
    const requete = contexte.switchToHttp().getRequest<Request>();
    const { utilisateur } = requete;
    if (!utilisateur) throw new Error('@Idempotent utilisé sur une route publique');
    const cle = lireCle(requete);
    const route = `${requete.method} ${requete.path}`;
    const empreinteRequete = createHash('sha256')
      .update(JSON.stringify(requete.body ?? null))
      .digest('base64url');

    const maintenant = new Date();
    const unique = { utilisateurId: utilisateur.id, cle };
    await this.prisma.cleIdempotence.deleteMany({
      where: {
        ...unique,
        OR: [
          { expireLe: { lte: maintenant } },
          { codeHttp: null, createdAt: { lte: ajouterMinutes(maintenant, -ABANDON_MINUTES) } },
        ],
      },
    });
    let id: string;
    try {
      const expireLe = ajouterMinutes(maintenant, CONSERVATION_MINUTES);
      const creee = await this.prisma.cleIdempotence.create({
        data: { ...unique, route, empreinteRequete, expireLe },
      });
      id = creee.id;
    } catch (erreur) {
      if (!estDoublon(erreur)) throw erreur;
      return this.rejouer(unique, route, empreinteRequete);
    }

    let corps: unknown;
    try {
      corps = await lastValueFrom(suite.handle(), { defaultValue: undefined });
    } catch (erreur) {
      await this.prisma.cleIdempotence.deleteMany({ where: { id } });
      throw erreur;
    }
    const { statusCode } = contexte.switchToHttp().getResponse<Response>();
    await this.prisma.cleIdempotence.updateMany({
      where: { id },
      data: { codeHttp: statusCode, reponse: { corps } as Prisma.InputJsonObject },
    });
    return corps;
  }

  private async rejouer(
    unique: { utilisateurId: string; cle: string },
    route: string,
    empreinteRequete: string,
  ): Promise<unknown> {
    const connue = await this.prisma.cleIdempotence.findUnique({
      where: { utilisateurId_cle: unique },
    });
    if (connue && (connue.route !== route || connue.empreinteRequete !== empreinteRequete)) {
      throw invalide('CLE_IDEMPOTENCE_REUTILISEE', 'Cette clé a servi à une autre requête.');
    }
    if (!connue || connue.codeHttp === null) {
      throw conflit('REQUETE_EN_COURS', 'Cette demande est déjà en cours de traitement.');
    }
    return (connue.reponse as { corps?: unknown } | null)?.corps;
  }
}

/** Exige l'en-tête Idempotency-Key. */
export const Idempotent = () =>
  applyDecorators(
    UseInterceptors(IdempotenceInterceptor),
    ApiHeader({
      name: EN_TETE_IDEMPOTENCE,
      required: true,
      description: 'Clé unique par action ; la garder en cas de nouvel envoi.',
    }),
  );

export const CleIdempotence = createParamDecorator((_: unknown, contexte: ExecutionContext) =>
  lireCle(contexte.switchToHttp().getRequest<Request>()),
);
