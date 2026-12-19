/**
 * Constantes techniques communes à l'API et aux applications.
 * Les paramètres métier (commission, délais…) ne sont pas ici : ils sont lus
 * depuis la table `parametre` (voir CLAUDE.md, « Règles non négociables »).
 */

/** Préfixe de toutes les routes de l'API REST. */
export const API_PREFIX = '/api/v1';

/** Fuseau d'affichage (RG-06). Les dates sont stockées en UTC. */
export const FUSEAU_HORAIRE = 'Africa/Libreville';

/** Devise de référence (10.2). Montants en entiers, sans décimales. */
export const DEVISE = 'XAF';

/** Taille maximale d'une page de résultats (14.1). */
export const PAGINATION_LIMITE_MAX = 50;

/** Clé choisie par l'application : une requête répétée n'a qu'un seul effet (14.1). */
export const EN_TETE_IDEMPOTENCE = 'Idempotency-Key';

/**
 * En-tête envoyé par chaque application. « web » et « admin » reçoivent leur
 * jeton de rafraîchissement dans un cookie httpOnly propre à chacune (14.1).
 */
export const EN_TETE_CLIENT = 'X-Bougna-Client';
export const CLIENTS = ['mobile', 'web', 'admin'] as const;
export type ClientApi = (typeof CLIENTS)[number];
