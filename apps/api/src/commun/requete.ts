import { randomUUID } from 'node:crypto';
import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { CLIENTS, type ClientApi, EN_TETE_CLIENT, type Role, type StatutKyc } from '@bougna/shared';
import type { NextFunction, Request, Response } from 'express';

/** Utilisateur de la requête, relu en base par la garde d'authentification. */
export interface UtilisateurConnecte {
  id: string;
  /** Sans les rôles d'agent si la session n'a pas passé la double authentification. */
  roles: Role[];
  statutKyc: StatutKyc;
  doubleAuthentification: boolean;
}

/** Agent du back-office qui prend une décision. */
export interface Agent {
  id: string;
  ip: string;
}

declare global {
  // Seul moyen d'étendre la requête d'Express.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      traceId: string;
      utilisateur?: UtilisateurConnecte;
    }
  }
}

/** Identifiant de suivi, renvoyé dans X-Trace-Id et dans les erreurs. */
export function tracer(requete: Request, reponse: Response, suite: NextFunction): void {
  requete.traceId = randomUUID();
  reponse.setHeader('X-Trace-Id', requete.traceId);
  suite();
}

export const Connecte = createParamDecorator(
  (_: unknown, contexte: ExecutionContext): UtilisateurConnecte => {
    const { utilisateur } = contexte.switchToHttp().getRequest<Request>();
    if (!utilisateur) throw new Error('@Connecte utilisé sur une route publique');
    return utilisateur;
  },
);

export const Ip = createParamDecorator(
  (_: unknown, contexte: ExecutionContext) =>
    contexte.switchToHttp().getRequest<Request>().ip ?? 'inconnue',
);

/** Application appelante. Toute valeur inconnue est traitée comme « mobile ». */
export function lireClient(requete: Request): ClientApi {
  const valeur = requete.header(EN_TETE_CLIENT);
  return CLIENTS.find((client) => client === valeur) ?? 'mobile';
}
