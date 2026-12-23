import { HttpException, HttpStatus } from '@nestjs/common';

/** Erreur prévue, avec un code stable pour les applications et un message en français. */
export class ErreurApi extends HttpException {
  constructor(
    statut: HttpStatus,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message, statut);
  }
}

export const nonAuthentifie = (code: string, message: string) =>
  new ErreurApi(HttpStatus.UNAUTHORIZED, code, message);
export const interdit = (code: string, message: string, details?: unknown) =>
  new ErreurApi(HttpStatus.FORBIDDEN, code, message, details);
export const introuvable = (message: string) =>
  new ErreurApi(HttpStatus.NOT_FOUND, 'INTROUVABLE', message);
export const conflit = (code: string, message: string, details?: unknown) =>
  new ErreurApi(HttpStatus.CONFLICT, code, message, details);
export const invalide = (code: string, message: string, details?: unknown) =>
  new ErreurApi(HttpStatus.UNPROCESSABLE_ENTITY, code, message, details);
export const indisponible = (code: string, message: string) =>
  new ErreurApi(HttpStatus.SERVICE_UNAVAILABLE, code, message);
export const tropDeRequetes = (code: string, message: string, attendreSecondes: number) =>
  new ErreurApi(HttpStatus.TOO_MANY_REQUESTS, code, message, { attendreSecondes });
