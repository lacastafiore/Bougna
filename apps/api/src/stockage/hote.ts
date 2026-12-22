import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextFunction, Request, Response } from 'express';

const demande = new AsyncLocalStorage<string>();

/** Retient par quelle adresse l'appareil a joint l'API, le temps de la requête. */
export const retenirHote = ({ hostname }: Request, _reponse: Response, suite: NextFunction) =>
  demande.run(hostname, suite);

/**
 * Stockage vu de l'appareil. En développement, « localhost » désigne le téléphone
 * lui-même : le stockage est sur le même ordinateur que l'API. L'adresse doit être la
 * bonne dès la signature d'un lien, car la changer ensuite le rend invalide.
 */
export function adresseVueDeLAppareil(endpoint: string): string {
  const hote = demande.getStore();
  const adresse = new URL(endpoint);
  if (!hote || adresse.hostname !== 'localhost') return endpoint;
  adresse.hostname = hote;
  return adresse.origin;
}
