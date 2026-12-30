/**
 * Énumérations partagées (section 11 et 12). Elles doivent rester identiques à
 * celles du schéma Prisma : un test de l'API compare les deux listes.
 * Les valeurs n'ont pas d'accents ; les libellés affichés viennent de l'i18n.
 */
export const Role = {
  CLIENT: 'CLIENT',
  LOUEUR: 'LOUEUR',
  ADMIN: 'ADMIN',
  MODERATEUR: 'MODERATEUR',
  FINANCE: 'FINANCE',
} as const;

export type Role = (typeof Role)[keyof typeof Role];

export const StatutKyc = {
  NON_SOUMIS: 'NON_SOUMIS',
  EN_ATTENTE: 'EN_ATTENTE',
  VALIDE: 'VALIDE',
  REJETE: 'REJETE',
  SUSPENDU: 'SUSPENDU',
} as const;

export type StatutKyc = (typeof StatutKyc)[keyof typeof StatutKyc];

export const TypeLoueur = {
  PARTICULIER: 'PARTICULIER',
  PROFESSIONNEL: 'PROFESSIONNEL',
} as const;

export type TypeLoueur = (typeof TypeLoueur)[keyof typeof TypeLoueur];

export const ModeReservation = {
  INSTANTANEE: 'INSTANTANEE',
  SUR_DEMANDE: 'SUR_DEMANDE',
} as const;

export type ModeReservation = (typeof ModeReservation)[keyof typeof ModeReservation];

export const TypeDocument = {
  PIECE_IDENTITE: 'PIECE_IDENTITE',
  PERMIS_CONDUIRE: 'PERMIS_CONDUIRE',
  CARTE_GRISE: 'CARTE_GRISE',
  ASSURANCE: 'ASSURANCE',
  VISITE_TECHNIQUE: 'VISITE_TECHNIQUE',
  CARTE_EXTINCTEUR: 'CARTE_EXTINCTEUR',
} as const;

export type TypeDocument = (typeof TypeDocument)[keyof typeof TypeDocument];

export const StatutDocument = {
  EN_ATTENTE: 'EN_ATTENTE',
  VALIDE: 'VALIDE',
  REJETE: 'REJETE',
  EXPIRE: 'EXPIRE',
} as const;

export type StatutDocument = (typeof StatutDocument)[keyof typeof StatutDocument];

export const Boite = {
  MANUELLE: 'MANUELLE',
  AUTOMATIQUE: 'AUTOMATIQUE',
} as const;

export type Boite = (typeof Boite)[keyof typeof Boite];

export const Carburant = {
  ESSENCE: 'ESSENCE',
  DIESEL: 'DIESEL',
  HYBRIDE: 'HYBRIDE',
  ELECTRIQUE: 'ELECTRIQUE',
} as const;

export type Carburant = (typeof Carburant)[keyof typeof Carburant];

export const StatutAnnonce = {
  BROUILLON: 'BROUILLON',
  EN_MODERATION: 'EN_MODERATION',
  PUBLIEE: 'PUBLIEE',
  REFUSEE: 'REFUSEE',
  SUSPENDUE: 'SUSPENDUE',
  ARCHIVEE: 'ARCHIVEE',
} as const;

export type StatutAnnonce = (typeof StatutAnnonce)[keyof typeof StatutAnnonce];

export const TypeTarif = {
  BASE: 'BASE',
  SAISON: 'SAISON',
  WEEKEND: 'WEEKEND',
} as const;

export type TypeTarif = (typeof TypeTarif)[keyof typeof TypeTarif];

export const MotifIndisponibilite = {
  BLOCAGE_LOUEUR: 'BLOCAGE_LOUEUR',
  ENTRETIEN: 'ENTRETIEN',
} as const;

export type MotifIndisponibilite = (typeof MotifIndisponibilite)[keyof typeof MotifIndisponibilite];

export const StatutReservation = {
  EN_ATTENTE_PAIEMENT: 'EN_ATTENTE_PAIEMENT',
  EN_ATTENTE_LOUEUR: 'EN_ATTENTE_LOUEUR',
  CONFIRMEE: 'CONFIRMEE',
  EN_COURS: 'EN_COURS',
  TERMINEE: 'TERMINEE',
  ANNULEE_CLIENT: 'ANNULEE_CLIENT',
  ANNULEE_LOUEUR: 'ANNULEE_LOUEUR',
  ANNULEE_ADMIN: 'ANNULEE_ADMIN',
  REFUSEE: 'REFUSEE',
  EXPIREE: 'EXPIREE',
  EN_LITIGE: 'EN_LITIGE',
} as const;

export type StatutReservation = (typeof StatutReservation)[keyof typeof StatutReservation];

export const TypeEtatDesLieux = {
  DEPART: 'DEPART',
  RETOUR: 'RETOUR',
} as const;

export type TypeEtatDesLieux = (typeof TypeEtatDesLieux)[keyof typeof TypeEtatDesLieux];

export const PrestatairePaiement = {
  MOCK: 'MOCK',
} as const;

export type PrestatairePaiement = (typeof PrestatairePaiement)[keyof typeof PrestatairePaiement];

export const MoyenPaiement = {
  AIRTEL_MONEY: 'AIRTEL_MONEY',
  MOOV_MONEY: 'MOOV_MONEY',
} as const;

export type MoyenPaiement = (typeof MoyenPaiement)[keyof typeof MoyenPaiement];

export const StatutPaiement = {
  INITIE: 'INITIE',
  EN_ATTENTE_CONFIRMATION: 'EN_ATTENTE_CONFIRMATION',
  REUSSI: 'REUSSI',
  ECHOUE: 'ECHOUE',
  EXPIRE: 'EXPIRE',
  REMBOURSE: 'REMBOURSE',
  REMBOURSE_PARTIEL: 'REMBOURSE_PARTIEL',
} as const;

export type StatutPaiement = (typeof StatutPaiement)[keyof typeof StatutPaiement];

export const StatutRemboursement = {
  DEMANDE: 'DEMANDE',
  EN_COURS: 'EN_COURS',
  EFFECTUE: 'EFFECTUE',
  ECHOUE: 'ECHOUE',
} as const;

export type StatutRemboursement = (typeof StatutRemboursement)[keyof typeof StatutRemboursement];

export const TypeMoyenEncaissement = {
  BANQUE: 'BANQUE',
  AIRTEL: 'AIRTEL',
  MOOV: 'MOOV',
} as const;

export type TypeMoyenEncaissement =
  (typeof TypeMoyenEncaissement)[keyof typeof TypeMoyenEncaissement];

export const StatutVersement = {
  PLANIFIE: 'PLANIFIE',
  BLOQUE: 'BLOQUE',
  EN_COURS: 'EN_COURS',
  EFFECTUE: 'EFFECTUE',
  ECHOUE: 'ECHOUE',
} as const;

export type StatutVersement = (typeof StatutVersement)[keyof typeof StatutVersement];

export const CanalNotification = {
  PUSH: 'PUSH',
  EMAIL: 'EMAIL',
  SMS: 'SMS',
} as const;

export type CanalNotification = (typeof CanalNotification)[keyof typeof CanalNotification];

export const StatutEnvoi = {
  EN_ATTENTE: 'EN_ATTENTE',
  ENVOYE: 'ENVOYE',
  ECHOUE: 'ECHOUE',
} as const;

export type StatutEnvoi = (typeof StatutEnvoi)[keyof typeof StatutEnvoi];

export const Plateforme = {
  IOS: 'IOS',
  ANDROID: 'ANDROID',
  WEB: 'WEB',
} as const;

export type Plateforme = (typeof Plateforme)[keyof typeof Plateforme];

export const TypeParametre = {
  ENTIER: 'ENTIER',
  DECIMAL: 'DECIMAL',
  BOOLEEN: 'BOOLEEN',
  TEXTE: 'TEXTE',
  JSON: 'JSON',
} as const;

export type TypeParametre = (typeof TypeParametre)[keyof typeof TypeParametre];

export const EntiteHistorisee = {
  UTILISATEUR_KYC: 'UTILISATEUR_KYC',
  DOCUMENT_KYC: 'DOCUMENT_KYC',
  VEHICULE: 'VEHICULE',
  PAIEMENT: 'PAIEMENT',
  REMBOURSEMENT: 'REMBOURSEMENT',
  VERSEMENT: 'VERSEMENT',
  LITIGE: 'LITIGE',
  AVIS: 'AVIS',
  REPONSE_AVIS: 'REPONSE_AVIS',
  ABSENCE: 'ABSENCE',
  REMPLACEMENT: 'REMPLACEMENT',
} as const;

export const StatutRemplacement = {
  OUVERT: 'OUVERT',
  CHOISI: 'CHOISI',
  REMBOURSE: 'REMBOURSE',
} as const;

export type StatutRemplacement = (typeof StatutRemplacement)[keyof typeof StatutRemplacement];

export const StatutAbsence = {
  DECLAREE: 'DECLAREE',
  CONFIRMEE: 'CONFIRMEE',
  REFUSEE: 'REFUSEE',
  RETIREE: 'RETIREE',
  SANS_SUITE: 'SANS_SUITE',
} as const;

export type StatutAbsence = (typeof StatutAbsence)[keyof typeof StatutAbsence];

export const ReponseAbsence = {
  ARRIVE: 'ARRIVE',
  CONTESTE: 'CONTESTE',
} as const;

export type ReponseAbsence = (typeof ReponseAbsence)[keyof typeof ReponseAbsence];

export type EntiteHistorisee = (typeof EntiteHistorisee)[keyof typeof EntiteHistorisee];

export const StatutAvis = {
  EN_ATTENTE: 'EN_ATTENTE',
  PUBLIE: 'PUBLIE',
  REJETE: 'REJETE',
} as const;

export type StatutAvis = (typeof StatutAvis)[keyof typeof StatutAvis];

export const ObjetOtp = {
  INSCRIPTION: 'INSCRIPTION',
  REINITIALISATION_MOT_DE_PASSE: 'REINITIALISATION_MOT_DE_PASSE',
  CHANGEMENT_EMAIL: 'CHANGEMENT_EMAIL',
} as const;

export type ObjetOtp = (typeof ObjetOtp)[keyof typeof ObjetOtp];

export const OrigineSuspension = {
  LOUEUR: 'LOUEUR',
  SYSTEME: 'SYSTEME',
  BOUGNA: 'BOUGNA',
} as const;

export type OrigineSuspension = (typeof OrigineSuspension)[keyof typeof OrigineSuspension];

export const MotifLitige = {
  DEGAT: 'DEGAT',
  PANNE: 'PANNE',
  NON_CONFORME: 'NON_CONFORME',
  RETARD: 'RETARD',
  CAUTION: 'CAUTION',
  COMPORTEMENT: 'COMPORTEMENT',
  AUTRE: 'AUTRE',
} as const;

export type MotifLitige = (typeof MotifLitige)[keyof typeof MotifLitige];

export const StatutLitige = {
  OUVERT: 'OUVERT',
  CLOS: 'CLOS',
} as const;

export type StatutLitige = (typeof StatutLitige)[keyof typeof StatutLitige];

export const IssueLitige = {
  ACCORD: 'ACCORD',
  SANS_ACCORD: 'SANS_ACCORD',
} as const;

export type IssueLitige = (typeof IssueLitige)[keyof typeof IssueLitige];

export const TypeSanction = {
  AVERTISSEMENT: 'AVERTISSEMENT',
  SUSPENSION: 'SUSPENSION',
  EXCLUSION: 'EXCLUSION',
} as const;

export type TypeSanction = (typeof TypeSanction)[keyof typeof TypeSanction];
