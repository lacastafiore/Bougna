import {
  StatutAbsence,
  StatutAnnonce,
  StatutAvis,
  StatutKyc,
  StatutLitige,
  StatutPaiement,
  StatutRemboursement,
  StatutRemplacement,
  StatutReservation,
  StatutVersement,
} from '@bougna/shared';

type Transitions<S extends string> = Readonly<Record<S, readonly S[]>>;

/** Section 11. SUSPENDU → VALIDE (arbitrage ÉTAPE 3) : rétablissement par un administrateur. */
export const TRANSITIONS_KYC: Transitions<StatutKyc> = {
  NON_SOUMIS: ['EN_ATTENTE'],
  EN_ATTENTE: ['VALIDE', 'REJETE'],
  REJETE: ['EN_ATTENTE'],
  VALIDE: ['SUSPENDU'],
  SUSPENDU: ['VALIDE'],
};

/**
 * Section 11. L'archivage exige aussi l'absence de réservation future.
 * REFUSEE → EN_MODERATION (arbitrage ÉTAPE 3) : nouvelle soumission après correction.
 */
export const TRANSITIONS_ANNONCE: Transitions<StatutAnnonce> = {
  BROUILLON: ['EN_MODERATION', 'ARCHIVEE'],
  EN_MODERATION: ['PUBLIEE', 'REFUSEE', 'ARCHIVEE'],
  PUBLIEE: ['SUSPENDUE', 'ARCHIVEE'],
  REFUSEE: ['EN_MODERATION', 'ARCHIVEE'],
  SUSPENDUE: ['PUBLIEE', 'ARCHIVEE'],
  ARCHIVEE: [],
};

/**
 * Section 11, complétée par les transitions que d'autres sections imposent :
 * - EN_ATTENTE_PAIEMENT → EXPIREE : RG-05, 21.1 et US-SYS-01 ;
 * - EN_ATTENTE_LOUEUR / CONFIRMEE → ANNULEE_CLIENT : 10.4 et US-CLI-07 ;
 * - CONFIRMEE → ANNULEE_LOUEUR : 10.4 ;
 * - EN_ATTENTE_LOUEUR / CONFIRMEE → ANNULEE_ADMIN (arbitrage ÉTAPE 4) : US-ADM-03.
 * EN_LITIGE n'est pas utilisé : un litige ne change ni la réservation, ni l'argent.
 */
export const TRANSITIONS_RESERVATION: Transitions<StatutReservation> = {
  EN_ATTENTE_PAIEMENT: ['EN_ATTENTE_LOUEUR', 'CONFIRMEE', 'EXPIREE'],
  EN_ATTENTE_LOUEUR: ['CONFIRMEE', 'REFUSEE', 'EXPIREE', 'ANNULEE_CLIENT', 'ANNULEE_ADMIN'],
  CONFIRMEE: ['EN_COURS', 'ANNULEE_CLIENT', 'ANNULEE_LOUEUR', 'ANNULEE_ADMIN', 'EN_LITIGE'],
  EN_COURS: ['TERMINEE', 'EN_LITIGE'],
  TERMINEE: [],
  ANNULEE_CLIENT: [],
  ANNULEE_LOUEUR: [],
  ANNULEE_ADMIN: [],
  REFUSEE: [],
  EXPIREE: [],
  EN_LITIGE: [],
};

/**
 * La section 11 ne donne que les statuts ; l'enchaînement suit la séquence 15.1.
 * INITIE → REUSSI couvre un webhook reçu avant la réponse du prestataire.
 * EXPIRE → REUSSI (arbitrage ÉTAPE 3) : l'opérateur confirme trop tard. Le débit
 * est enregistré, puis remboursé intégralement ; la réservation reste EXPIREE.
 */
export const TRANSITIONS_PAIEMENT: Transitions<StatutPaiement> = {
  INITIE: ['EN_ATTENTE_CONFIRMATION', 'REUSSI', 'ECHOUE', 'EXPIRE'],
  EN_ATTENTE_CONFIRMATION: ['REUSSI', 'ECHOUE', 'EXPIRE'],
  REUSSI: ['REMBOURSE', 'REMBOURSE_PARTIEL'],
  ECHOUE: [],
  EXPIRE: ['REUSSI'],
  REMBOURSE: [],
  REMBOURSE_PARTIEL: [],
};

export const TRANSITIONS_LITIGE: Transitions<StatutLitige> = {
  OUVERT: ['CLOS'],
  CLOS: [],
};

/** Refusée ou retirée, une absence peut être signalée à nouveau, sur une autre ligne. */
export const TRANSITIONS_ABSENCE: Transitions<StatutAbsence> = {
  DECLAREE: ['CONFIRMEE', 'REFUSEE', 'RETIREE', 'SANS_SUITE'],
  CONFIRMEE: [],
  REFUSEE: [],
  RETIREE: [],
  SANS_SUITE: [],
};

export const TRANSITIONS_REMPLACEMENT: Transitions<StatutRemplacement> = {
  OUVERT: ['CHOISI', 'REMBOURSE'],
  CHOISI: [],
  REMBOURSE: [],
};

/** Un texte publié peut être retiré, et un rejet corrigé. */
export const TRANSITIONS_AVIS: Transitions<StatutAvis> = {
  EN_ATTENTE: ['PUBLIE', 'REJETE'],
  PUBLIE: ['REJETE'],
  REJETE: ['PUBLIE'],
};

/** Même logique que les versements ; ECHOUE → EN_COURS est une relance. */
export const TRANSITIONS_REMBOURSEMENT: Transitions<StatutRemboursement> = {
  DEMANDE: ['EN_COURS'],
  EN_COURS: ['EFFECTUE', 'ECHOUE'],
  ECHOUE: ['EN_COURS'],
  EFFECTUE: [],
};

/** Section 11. ECHOUE → EN_COURS est la relance, limitée par versement.relances_max. */
export const TRANSITIONS_VERSEMENT: Transitions<StatutVersement> = {
  PLANIFIE: ['EN_COURS', 'BLOQUE'],
  EN_COURS: ['EFFECTUE', 'ECHOUE'],
  ECHOUE: ['EN_COURS'],
  EFFECTUE: [],
  BLOQUE: [],
};

export class TransitionInterdite extends Error {
  constructor(
    readonly ancien: string,
    readonly nouveau: string,
  ) {
    super(`Transition interdite : ${ancien} → ${nouveau}`);
    this.name = 'TransitionInterdite';
  }
}

export function transitionAutorisee<S extends string>(
  transitions: Transitions<S>,
  ancien: S,
  nouveau: S,
): boolean {
  return transitions[ancien].includes(nouveau);
}

/** À appeler avant tout changement de statut. */
export function verifierTransition<S extends string>(
  transitions: Transitions<S>,
  ancien: S,
  nouveau: S,
): void {
  if (!transitionAutorisee(transitions, ancien, nouveau)) {
    throw new TransitionInterdite(ancien, nouveau);
  }
}
