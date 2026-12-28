import {
  DOCUMENTS_A_EXPIRATION,
  DOCUMENTS_VEHICULE,
  StatutAnnonce,
  StatutDocument,
  StatutKyc,
  type TypeDocument,
} from '@bougna/shared';
import { anneesRevolues, ecartEnJours, jourLocal } from './temps';

/** RG-01, hors lieu et disponibilité : l'annonce est visible du public. */
export function estVisible(statutAnnonce: StatutAnnonce, statutKycLoueur: StatutKyc): boolean {
  return statutAnnonce === StatutAnnonce.PUBLIEE && statutKycLoueur === StatutKyc.VALIDE;
}

export interface Conducteur {
  /** AAAA-MM-JJ */
  dateNaissance?: string | null;
  datePermis?: string | null;
  photoPermisDeposee: boolean;
}

export type MotifConducteur =
  | 'DATE_NAISSANCE_MANQUANTE'
  | 'AGE_INSUFFISANT'
  | 'DATE_PERMIS_MANQUANTE'
  | 'PERMIS_TROP_RECENT'
  | 'PHOTO_PERMIS_MANQUANTE';

/**
 * 10.6 et US-CLI-04 : motifs qui bloquent la réservation, vide si tout va bien.
 * L'âge et l'ancienneté du permis sont évalués au jour de la prise en charge.
 */
export function controlerConducteur(
  conducteur: Conducteur,
  debut: Date,
  regles: { ageMin: number; anciennetePermisAns: number },
): MotifConducteur[] {
  const jour = jourLocal(debut);
  const motifs: MotifConducteur[] = [];
  if (!conducteur.dateNaissance) motifs.push('DATE_NAISSANCE_MANQUANTE');
  else if (anneesRevolues(conducteur.dateNaissance, jour) < regles.ageMin) {
    motifs.push('AGE_INSUFFISANT');
  }
  if (!conducteur.datePermis) motifs.push('DATE_PERMIS_MANQUANTE');
  else if (anneesRevolues(conducteur.datePermis, jour) < regles.anciennetePermisAns) {
    motifs.push('PERMIS_TROP_RECENT');
  }
  if (!conducteur.photoPermisDeposee) motifs.push('PHOTO_PERMIS_MANQUANTE');
  return motifs;
}

export interface DocumentVehicule {
  type: TypeDocument;
  statut: StatutDocument;
  /** AAAA-MM-JJ, dernier jour de validité inclus. */
  dateExpiration?: string | null;
}

function aUneExpiration(type: TypeDocument): boolean {
  return (DOCUMENTS_A_EXPIRATION as readonly TypeDocument[]).includes(type);
}

function estExpire(document: DocumentVehicule, jour: string): boolean {
  if (document.statut === StatutDocument.EXPIRE) return true;
  if (!aUneExpiration(document.type)) return false;
  return !document.dateExpiration || document.dateExpiration < jour;
}

/** Les quatre documents sont validés et en cours : condition pour rester publiée (10.6). */
export function documentsEnRegle(
  documents: readonly DocumentVehicule[],
  maintenant: Date,
): boolean {
  const jour = jourLocal(maintenant);
  return DOCUMENTS_VEHICULE.every((type) =>
    documents.some(
      (d) => d.type === type && d.statut === StatutDocument.VALIDE && !estExpire(d, jour),
    ),
  );
}

/**
 * Dernier jour où l'assurance, la visite technique et la carte d'extincteur sont
 * toutes valables (AAAA-MM-JJ) ; null s'il en manque une. Le véhicule peut être
 * rendu ce jour-là, pas après.
 */
export function finDesPapiers(documents: readonly DocumentVehicule[]): string | null {
  const fins = DOCUMENTS_A_EXPIRATION.map((type) =>
    documents
      .filter((d) => d.type === type && d.statut === StatutDocument.VALIDE)
      .map(({ dateExpiration }) => dateExpiration ?? '')
      .reduce((derniere, date) => (date > derniere ? date : derniere), ''),
  );
  const premiere = fins.reduce((a, b) => (a < b ? a : b));
  return premiere || null;
}

export interface ControleAnnonce {
  nbPhotosValide: boolean;
  tarifBasePresent: boolean;
  documentsManquants: TypeDocument[];
  peutEtreSoumise: boolean;
}

/**
 * US-LOU-02 et arbitrage KYC : une annonce se soumet avec 5 à 10 photos, un
 * tarif de base et les quatre documents du véhicule, ni rejetés ni expirés.
 */
export function controlerAnnonce(
  annonce: { nbPhotos: number; tarifBasePresent: boolean; documents: readonly DocumentVehicule[] },
  maintenant: Date,
  regles: { photosMin: number; photosMax: number },
): ControleAnnonce {
  const jour = jourLocal(maintenant);
  const documentsManquants = DOCUMENTS_VEHICULE.filter(
    (type) =>
      !annonce.documents.some(
        (d) => d.type === type && d.statut !== StatutDocument.REJETE && !estExpire(d, jour),
      ),
  );
  const nbPhotosValide =
    annonce.nbPhotos >= regles.photosMin && annonce.nbPhotos <= regles.photosMax;
  return {
    nbPhotosValide,
    tarifBasePresent: annonce.tarifBasePresent,
    documentsManquants,
    peutEtreSoumise: nbPhotosValide && annonce.tarifBasePresent && documentsManquants.length === 0,
  };
}

export type EcheanceDocument =
  { etat: 'VALIDE' } | { etat: 'ALERTE'; joursRestants: number } | { etat: 'EXPIRE' };

/**
 * US-SYS-04, pour un traitement quotidien : une alerte chaque jour réglé, puis
 * expiration le lendemain du dernier jour de validité (l'annonce est suspendue).
 */
export function controlerEcheance(
  dateExpiration: string,
  maintenant: Date,
  alertesJours: readonly number[],
): EcheanceDocument {
  const joursRestants = ecartEnJours(jourLocal(maintenant), dateExpiration);
  if (joursRestants < 0) return { etat: 'EXPIRE' };
  return alertesJours.includes(joursRestants)
    ? { etat: 'ALERTE', joursRestants }
    : { etat: 'VALIDE' };
}
