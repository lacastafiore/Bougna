import type { ReponseNotification } from '@bougna/shared';
import type { NomIcone } from '@/composants/Icone';
import { ajouterJours, jourLocal } from './dates';

export type Anciennete = 'aujourdhui' | 'semaine' | 'avant';

/** Groupes de la maquette, en jours de Libreville. */
export function anciennete(date: string, maintenant: Date): Anciennete {
  const jour = jourLocal(date);
  const aujourdhui = jourLocal(maintenant);
  if (jour >= aujourdhui) return 'aujourdhui';
  return jour > ajouterJours(aujourdhui, -7) ? 'semaine' : 'avant';
}

/** Indique la première notification de chaque groupe, qui en porte le titre. */
export function grouper<T extends { id: string; date: string }>(
  notifications: readonly T[],
  maintenant: Date,
): Map<string, Anciennete> {
  const titres = new Map<string, Anciennete>();
  let precedent: Anciennete | undefined;
  for (const { id, date } of notifications) {
    const groupe = anciennete(date, maintenant);
    if (groupe !== precedent) titres.set(id, groupe);
    precedent = groupe;
  }
  return titres;
}

/** Icône selon le sujet : le début du nom de l'événement. */
export function iconeNotification(evenement: ReponseNotification['evenement']): NomIcone {
  const icones: [RegExp, NomIcone][] = [
    [/^RAPPEL/, 'attente'],
    [/^(KYC|IDENTITE)/, 'identite'],
    [/^ANNONCE/, 'voiture'],
    [/^DOCUMENT/, 'document'],
    [/MESSAGE$/, 'bulle'],
    [/^LITIGE/, 'message'],
    [/^AVIS/, 'etoile'],
    [/^(SANCTION|AVERTISSEMENT|ALERTE)/, 'alerte'],
    [/^RELEVE/, 'document'],
    [/^(PAIEMENT|VERSEMENT|MOYEN)/, 'revenus'],
    [/^(ETAT_DES_LIEUX|RETOUR)/, 'valide'],
  ];
  return icones.find(([motif]) => motif.test(evenement))?.[1] ?? 'calendrier';
}

/** Données jointes au push par l'API. Seule une page de l'application peut être ouverte. */
export function lireDonneesPush(donnees: unknown): { id: string | null; lien: string | null } {
  const { notificationId, lien } = (donnees ?? {}) as Record<string, unknown>;
  return {
    id: typeof notificationId === 'string' ? notificationId : null,
    lien: typeof lien === 'string' && /^\/(?!\/)/.test(lien) ? lien : null,
  };
}

/** L'API garde des liens que les anciennes versions savent ouvrir. */
export const pageDuLien = (lien: string): string =>
  lien
    .replace(/^\/reservations\/([^/?]+)\?vue=messages$/, '/messages/$1')
    .replace(/^\/revenus\/\?mois=/, '/statistiques?mois=');

/** Pages du loueur : l'application change d'espace avant de les ouvrir. */
export const estPageLoueur = (lien: string): boolean =>
  /^\/(annonces|revenus|statistiques|profil\/identite)(\/|$)/.test(lien);
