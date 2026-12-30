import { z } from 'zod';
import {
  MotifLitige,
  MoyenPaiement,
  ReponseAbsence,
  StatutAbsence,
  StatutLitige,
  StatutPaiement,
  StatutRemboursement,
  StatutRemplacement,
  StatutReservation,
  StatutVersement,
  TypeEtatDesLieux,
  TypeMoyenEncaissement,
  TypeParametre,
} from '../enums';
import { avisDonne, avisRecu } from './reponses-avis';
import { schemaCoordonnees, schemaId } from './communs';
import { schemaControle } from './etat-des-lieux';
import { schemaPage } from './reponses';
import { reponseLitige } from './reponses-litiges';

const instant = z.iso.datetime();
const personne = z.object({ id: schemaId, nom: z.string(), telephone: z.string() });

const resume = z.object({
  id: schemaId,
  reference: z.string(),
  statut: z.enum(StatutReservation),
  debut: instant,
  fin: instant,
  nbJours: z.number(),
  montantTotal: z.number(),
  vehicule: z.object({
    id: schemaId,
    marque: z.string(),
    modele: z.string(),
    annee: z.number(),
    miniature: z.string().nullable(),
  }),
  ville: z.string(),
  zone: z.string().nullable(),
  /** Fin du délai de paiement, pour le compte à rebours. */
  expireLe: instant.nullable(),
  /** Fin du délai de réponse du loueur. */
  reponseLoueurAvant: instant.nullable(),
  creeeLe: instant,
});

/** Vue du client ou du loueur ; le net du loueur n'est donné qu'au loueur. */
export const schemaReponseResumeReservation = resume.extend({
  vuePar: z.enum(['client', 'loueur']),
  /** L'autre partie. Le téléphone n'est donné qu'une fois la réservation confirmée. */
  contact: z.object({ nom: z.string(), telephone: z.string().nullable() }),
  montantLoueur: z.number().nullable(),
  /** Décompte d'annulation, null tant que la réservation n'est pas annulée. */
  montantRembourse: z.number().nullable(),
  remboursementPct: z.number().nullable(),
  /** Ce qui revient au loueur après une annulation. Donné au loueur seulement. */
  partLoueurAnnulation: z.number().nullable(),
  litigeOuvert: z.boolean(),
  /** Fin du temps donné au client pour choisir un autre véhicule ; null pour le loueur. */
  remplacerAvant: instant.nullable(),
  /** L'utilisateur peut donner son avis maintenant. */
  avisPossible: z.boolean(),
  /** Note du client, donnée au loueur seulement ; null sans avis. */
  noteClient: z.object({ note: z.number(), nbAvis: z.number() }).nullable(),
});

/** Photo d'une partie du véhicule ; les liens durent 5 minutes. */
const photoEtat = z.object({
  id: schemaId,
  auteur: z.enum(['client', 'loueur']),
  legende: z.string().nullable(),
  url: z.string(),
  miniature: z.string(),
  /** Heure de réception par le serveur, qui fait foi. */
  date: instant,
});

export const schemaReponseEtatDesLieux = z.object({
  type: z.enum(TypeEtatDesLieux),
  controles: z.array(schemaControle),
  /** Défauts de carrosserie signalés ; null tant que rien n'est indiqué. */
  defauts: z.boolean().nullable(),
  kilometrage: z.number().nullable(),
  niveauCarburant: z.number().nullable(),
  prochaineVidangeKm: z.number().nullable(),
  remarques: z.string().nullable(),
  remarquesClient: z.string().nullable(),
  /** Ce que le client a demandé de corriger ; null une fois l'état des lieux refait. */
  demandeCorrection: z.string().nullable(),
  confirmeClientLe: instant.nullable(),
  /** À renvoyer avec l'accord du client, refusé si l'état des lieux a changé. */
  confirmeLoueurLe: instant.nullable(),
  photos: z.array(photoEtat),
});

const palier = z.object({ delaiMinHeures: z.number(), remboursementPct: z.number() });

/** Conditions d'annulation chiffrées, plafond compris : c'est ce que le client doit lire. */
export const schemaConditionAnnulation = palier.extend({ montantRetenu: z.number() });

const absence = z.object({
  statut: z.enum(StatutAbsence),
  signaleeLe: instant,
  repondreAvant: instant,
  reponse: z.enum(ReponseAbsence).nullable(),
  texte: z.string().nullable(),
  repondueLe: instant.nullable(),
  /** Raison d'un refus de Bougna, lue par les deux parties. */
  motif: z.string().nullable(),
});

const lienReservation = z.object({ id: schemaId, reference: z.string() });

/** Autre véhicule proposé au client ; son paiement attend son choix. */
const remplacement = z.object({
  statut: z.enum(StatutRemplacement),
  /** Sans choix à cette heure-là, le client est remboursé. */
  expireLe: instant,
  /** Véhicule que le loueur propose lui-même. */
  propose: z.object({ id: schemaId, marque: z.string(), modele: z.string() }).nullable(),
  /** Réservation qui remplace celle-ci, si l'utilisateur peut la voir. */
  nouvelle: lienReservation.nullable(),
});

export const schemaReponseReservation = schemaReponseResumeReservation.extend({
  lieuPrise: z.string(),
  lieuRetour: z.string(),
  montantLocation: z.number(),
  montantOptions: z.number(),
  /** Réglée directement au loueur, hors du total. */
  caution: z.number(),
  /** Donnés une fois la réservation confirmée. */
  immatriculation: z.string().nullable(),
  adresse: z.string().nullable(),
  position: schemaCoordonnees.nullable(),
  politiqueAnnulation: z.array(palier),
  conditionsAnnulation: z.array(schemaConditionAnnulation),
  /** Dernier signalement d'un client absent. */
  absence: absence.nullable(),
  /** Moment où le loueur peut signaler une absence ; null si ce n'est pas possible. */
  absenceDes: instant.nullable(),
  /** Donné au client, et au loueur qui a proposé un véhicule. */
  remplacement: remplacement.nullable(),
  /** Réservation d'origine, quand celle-ci la remplace. */
  remplace: lienReservation.nullable(),
  motifAnnulation: z.string().nullable(),
  /** Donnée au loueur seulement. Après une annulation, elle porte sur la part non remboursée. */
  montantCommission: z.number().nullable(),
  etatsDesLieux: z.array(schemaReponseEtatDesLieux),
  litiges: z.array(reponseLitige),
  /** Du jour du départ au jour du retour, s'il n'y en a pas déjà un d'ouvert. */
  litigePossible: z.boolean(),
  /** Ce que l'état des lieux de départ doit couvrir, en plus des points communs. */
  aControler: z.object({
    equipements: z.array(z.object({ id: schemaId, libelle: z.string() })),
    vidange: z.boolean(),
  }),
  paiement: z.object({ id: schemaId, statut: z.enum(StatutPaiement) }).nullable(),
  messagerie: z.object({
    /** Le client et le loueur peuvent s'écrire, ou se sont écrit. */
    accessible: z.boolean(),
    nonLus: z.number(),
  }),
  avis: z.object({
    /** Dernier moment pour donner un avis ; null tant que ce n'est pas ouvert. */
    jusquAu: instant.nullable(),
    /** L'autre partie a donné le sien, encore caché ou non. */
    autreDonne: z.boolean(),
    donne: avisDonne.nullable(),
    /** Null tant qu'il n'est pas visible. */
    recu: avisRecu.nullable(),
  }),
});

/** Montants affichés avant de confirmer une annulation (US-CLI-07). */
export const schemaReponseDecompte = z.object({
  remboursementPct: z.number(),
  /** À renvoyer avec l'annulation, refusée si le montant a changé entre-temps. */
  montantRembourse: z.number(),
});

export const schemaReponsePaiement = z.object({
  id: schemaId,
  reservationId: schemaId,
  moyen: z.enum(MoyenPaiement),
  montant: z.number(),
  statut: z.enum(StatutPaiement),
  statutReservation: z.enum(StatutReservation),
  expireLe: instant.nullable(),
});

const historique = z.object({
  ancienStatut: z.string().nullable(),
  nouveauStatut: z.string(),
  auteur: z.string().nullable(),
  commentaire: z.string().nullable(),
  date: instant,
});

export const schemaReponseRemboursement = z.object({
  id: schemaId,
  montant: z.number(),
  motif: z.string(),
  statut: z.enum(StatutRemboursement),
  tentatives: z.number(),
  date: instant,
});

export const schemaReponseRemboursementAdmin = schemaReponseRemboursement.extend({
  reservation: z.object({ id: schemaId, reference: z.string() }),
});

export const schemaReponseReservationAdmin = resume.extend({
  client: personne,
  loueur: personne,
  tauxCommission: z.number(),
  montantCommission: z.number(),
  montantLoueur: z.number(),
  montantRembourse: z.number().nullable(),
  partLoueurAnnulation: z.number().nullable(),
  absence: absence.nullable(),
  /** Ce que Bougna garde, annulation comprise ; null tant que rien n'est acquis. */
  commissionReelle: z.number().nullable(),
});

/**
 * Totaux des réservations payées et acceptées, remboursements déduits :
 * volume = commission + part des loueurs.
 */
export const schemaReponseTotaux = z.object({
  volume: z.number(),
  commission: z.number(),
  partLoueurs: z.number(),
  /** Déjà dû aux loueurs, mais pas encore reçu par eux. */
  resteAVerser: z.number(),
});

export const schemaReponseDetailReservationAdmin = schemaReponseReservationAdmin.extend({
  lieuPrise: z.string(),
  lieuRetour: z.string(),
  caution: z.number(),
  motifAnnulation: z.string().nullable(),
  remplacement: remplacement.nullable(),
  remplace: lienReservation.nullable(),
  /** Ce que donnerait la confirmation de l'absence ; null s'il n'y a rien à décider. */
  decompteAbsence: z
    .object({
      decidable: z.boolean(),
      /** Équivalent en jours de la somme retenue, à une décimale. */
      joursRetenus: z.number(),
      montantRetenu: z.number(),
      montantRembourse: z.number(),
      montantLoueur: z.number(),
      montantCommission: z.number(),
    })
    .nullable(),
  etatsDesLieux: z.array(schemaReponseEtatDesLieux),
  litiges: z.array(
    z.object({
      id: schemaId,
      motif: z.enum(MotifLitige),
      statut: z.enum(StatutLitige),
      ouvertLe: instant,
    }),
  ),
  historique: z.array(historique),
  paiements: z.array(
    z.object({
      id: schemaId,
      moyen: z.enum(MoyenPaiement),
      telephonePayeur: z.string(),
      referenceExterne: z.string().nullable(),
      montant: z.number(),
      statut: z.enum(StatutPaiement),
      date: instant,
      remboursements: z.array(schemaReponseRemboursement),
    }),
  ),
  versement: z.object({ id: schemaId, statut: z.enum(StatutVersement) }).nullable(),
});

/** Le numéro complet n'est jamais renvoyé. */
export const schemaReponseMoyenEncaissement = z.object({
  id: schemaId,
  type: z.enum(TypeMoyenEncaissement),
  titulaire: z.string(),
  numeroMasque: z.string(),
  estDefaut: z.boolean(),
});

export const schemaReponseVersement = z.object({
  id: schemaId,
  montant: z.number(),
  statut: z.enum(StatutVersement),
  moyen: schemaReponseMoyenEncaissement.omit({ id: true, estDefaut: true }),
  datePrevue: instant,
  dateEffective: instant.nullable(),
  tentatives: z.number(),
  reservations: z.array(
    z.object({
      id: schemaId,
      reference: z.string(),
      vehicule: z.string(),
      debut: instant,
      fin: instant,
      statut: z.enum(StatutReservation),
      /** Part rendue au client ; null pour une location qui a eu lieu. */
      remboursementPct: z.number().nullable(),
      /** Net prévu pour la location complète. */
      montantPrevu: z.number(),
      montant: z.number(),
    }),
  ),
});
export const schemaReponseVersementAdmin = schemaReponseVersement.extend({ loueur: personne });

/** Montants dus à un loueur, pas encore versés (US-ADM-04). */
export const schemaReponseDu = z.object({
  loueur: personne,
  montant: z.number(),
  moyenEncaissement: z.boolean(),
  reservations: z.array(
    z.object({
      id: schemaId,
      reference: z.string(),
      statut: z.enum(StatutReservation),
      montant: z.number(),
    }),
  ),
});

/** Ce que la finance doit traiter à la main ; les échecs encore relancés tout seuls n'y sont pas. */
export const schemaReponseNombresVersements = z.object({
  /** Loueurs à payer, comme dans la liste des montants dus. */
  aVerser: z.number().int(),
  versementsEchoues: z.number().int(),
  remboursementsEchoues: z.number().int(),
});

export const schemaReponseRevenus = z.object({
  /** Net déjà versé. */
  totalVerse: z.number(),
  /** Net dû ou en cours de versement. */
  enAttente: z.number(),
  /** Net des réservations confirmées, pas encore commencées. */
  aVenir: z.number(),
  tauxCommission: z.number(),
});

export const schemaReponseNotification = z.object({
  id: schemaId,
  evenement: z.string(),
  titre: z.string(),
  contenu: z.string(),
  /** Page de l'application à ouvrir ; null s'il n'y a rien à faire dans l'application. */
  lien: z.string().nullable(),
  lu: z.boolean(),
  date: instant,
});
export const schemaReponseNotifications = schemaPage(schemaReponseNotification).extend({
  nonLues: z.number(),
});

export const schemaReponseParametre = z.object({
  cle: z.string(),
  valeur: z.string(),
  type: z.enum(TypeParametre),
  description: z.string(),
  modifieLe: instant,
});
/** US-ADM-05. Les valeurs sont contrôlées ensemble par schemaParametres. */
export const schemaModificationParametre = z.strictObject({ valeur: z.string().max(2000) });

export type ReponseResumeReservation = z.output<typeof schemaReponseResumeReservation>;
export type ConditionAnnulation = z.output<typeof schemaConditionAnnulation>;
export type AbsenceSignalee = z.output<typeof absence>;
export type ReponseEtatDesLieux = z.output<typeof schemaReponseEtatDesLieux>;
export type ReponsePhotoEtat = z.output<typeof photoEtat>;
export type ReponseReservation = z.output<typeof schemaReponseReservation>;
export type ReponseDecompte = z.output<typeof schemaReponseDecompte>;
export type ReponsePaiement = z.output<typeof schemaReponsePaiement>;
export type ReponseRemboursement = z.output<typeof schemaReponseRemboursement>;
export type ReponseRemboursementAdmin = z.output<typeof schemaReponseRemboursementAdmin>;
export type ReponseReservationAdmin = z.output<typeof schemaReponseReservationAdmin>;
export type ReponseDetailReservationAdmin = z.output<typeof schemaReponseDetailReservationAdmin>;
export type ReponseTotaux = z.output<typeof schemaReponseTotaux>;
export type ReponseMoyenEncaissement = z.output<typeof schemaReponseMoyenEncaissement>;
export type ReponseVersement = z.output<typeof schemaReponseVersement>;
export type ReponseVersementAdmin = z.output<typeof schemaReponseVersementAdmin>;
export type ReponseDu = z.output<typeof schemaReponseDu>;
export type ReponseNombresVersements = z.output<typeof schemaReponseNombresVersements>;
export type ReponseRevenus = z.output<typeof schemaReponseRevenus>;
export type ReponseNotification = z.output<typeof schemaReponseNotification>;
export type ReponseNotifications = z.output<typeof schemaReponseNotifications>;
export type ReponseParametre = z.output<typeof schemaReponseParametre>;
export type ModificationParametre = z.output<typeof schemaModificationParametre>;
