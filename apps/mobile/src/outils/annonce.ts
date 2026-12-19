import {
  DOCUMENTS_VEHICULE,
  type ReponseAnnonce,
  type ReponseDocument,
  type ReponseResumeAnnonce,
  type TypeDocument,
} from '@bougna/shared';
import type { TonStatut } from './reservation';

export type TypeDocumentVehicule = (typeof DOCUMENTS_VEHICULE)[number];
export const estDocumentVehicule = (type: TypeDocument): type is TypeDocumentVehicule =>
  (DOCUMENTS_VEHICULE as readonly TypeDocument[]).includes(type);

/** Une annonce suspendue se lit autrement selon l'auteur de la suspension. */
export type EtatAnnonce =
  Exclude<ReponseAnnonce['statut'], 'SUSPENDUE'> | 'PAUSE' | 'EXPIREE' | 'BLOQUEE';

export function etatAnnonce({
  statut,
  origineSuspension,
}: Pick<ReponseResumeAnnonce, 'statut' | 'origineSuspension'>): EtatAnnonce {
  if (statut !== 'SUSPENDUE') return statut;
  if (origineSuspension === 'LOUEUR') return 'PAUSE';
  return origineSuspension === 'SYSTEME' ? 'EXPIREE' : 'BLOQUEE';
}

export const TONS_ANNONCE: Record<EtatAnnonce, TonStatut> = {
  BROUILLON: 'neutre',
  EN_MODERATION: 'attente',
  PUBLIEE: 'succes',
  REFUSEE: 'erreur',
  PAUSE: 'neutre',
  EXPIREE: 'erreur',
  BLOQUEE: 'erreur',
  ARCHIVEE: 'neutre',
};

export const estASoumettre = (etat: EtatAnnonce): boolean =>
  etat === 'BROUILLON' || etat === 'REFUSEE';

/** Document en vigueur, et celui qui attend la décision d'un agent ou qu'il a refusé. */
export function lireDocument(documents: readonly ReponseDocument[], type: TypeDocumentVehicule) {
  const duType = documents.filter((document) => document.type === type);
  return {
    actuel: duType.find(({ statut }) => statut === 'VALIDE' || statut === 'EXPIRE') ?? null,
    nouveau: duType.find(({ statut }) => statut === 'EN_ATTENTE' || statut === 'REJETE') ?? null,
  };
}

/** Échange une photo avec sa voisine ; la première est la photo principale. */
export function deplacer(ids: readonly string[], id: string, vers: number): string[] {
  const autres = ids.filter((autre) => autre !== id);
  return [...autres.slice(0, vers), id, ...autres.slice(vers)];
}

/** Saisie d'un nombre : « 45 000 ». Vide : absent ; illisible : NaN, que le schéma refuse. */
export function lireNombre(saisie: string): number | null {
  const chiffres = saisie.replace(/\s/g, '');
  if (chiffres === '') return null;
  return /^\d+$/.test(chiffres) ? Number(chiffres) : NaN;
}
