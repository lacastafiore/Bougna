import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { ErreurApi as ReponseErreur } from '@bougna/shared';
import type { Request, Response } from 'express';
import { TransitionInterdite } from '../domaine/transitions';
import { ErreurApi } from './erreurs';

const PAR_STATUT: Record<number, [code: string, message: string]> = {
  400: ['REQUETE_INVALIDE', 'La requête est mal formée.'],
  401: ['NON_AUTHENTIFIE', 'Connexion requise.'],
  403: ['ACCES_INTERDIT', "Vous n'avez pas accès à cette ressource."],
  404: ['INTROUVABLE', 'Ressource introuvable.'],
  413: ['FICHIER_TROP_VOLUMINEUX', 'Le fichier envoyé est trop volumineux.'],
  415: ['FORMAT_NON_SUPPORTE', 'Format de données non pris en charge.'],
};

/** Statut HTTP d'une erreur levée par Express (JSON illisible, corps trop gros). */
function statutExpress(erreur: unknown): number | undefined {
  const statut = (erreur as { status?: unknown } | null)?.status;
  return typeof statut === 'number' && statut >= 400 && statut < 500 ? statut : undefined;
}

/** Met toutes les erreurs au format { code, message, details, traceId } (14.1). */
@Catch()
export class FiltreErreurs implements ExceptionFilter {
  private readonly logger = new Logger('Erreur');

  catch(erreur: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const requete = http.getRequest<Request>();
    const reponse = http.getResponse<Response>();
    const { statut, ...corps } = this.convertir(erreur);

    if (statut >= 500) {
      // L'adresse est journalisée sans ses paramètres, qui peuvent être personnels.
      this.logger.error(
        `[${requete.traceId}] ${requete.method} ${requete.path}`,
        erreur instanceof Error ? erreur.stack : String(erreur),
      );
    }
    const attente = (corps.details as { attendreSecondes?: number } | undefined)?.attendreSecondes;
    if (statut === 429 && attente) reponse.setHeader('Retry-After', attente);
    reponse.status(statut).json({ ...corps, traceId: requete.traceId } satisfies ReponseErreur);
  }

  private convertir(erreur: unknown): Omit<ReponseErreur, 'traceId'> & { statut: number } {
    if (erreur instanceof ErreurApi) {
      const { code, message, details } = erreur;
      return { statut: erreur.getStatus(), code, message, details };
    }
    if (erreur instanceof TransitionInterdite) {
      return {
        statut: 409,
        code: 'TRANSITION_INTERDITE',
        message: "Cette action n'est pas possible dans l'état actuel.",
        details: { ancien: erreur.ancien, nouveau: erreur.nouveau },
      };
    }
    const statut = erreur instanceof HttpException ? erreur.getStatus() : statutExpress(erreur);
    const connu = statut === undefined ? undefined : PAR_STATUT[statut];
    if (statut !== undefined && statut < 500) {
      const [code, message] = connu ?? ['REQUETE_REFUSEE', 'La requête a été refusée.'];
      return { statut, code, message };
    }
    return {
      statut: 500,
      code: 'ERREUR_INTERNE',
      message: 'Une erreur est survenue. Réessayez dans un instant.',
    };
  }
}
