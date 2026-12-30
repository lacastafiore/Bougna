import { z } from 'zod';
import {
  Boite,
  Carburant,
  ModeReservation,
  MotifIndisponibilite,
  OrigineSuspension,
  StatutAnnonce,
  StatutKyc,
  StatutReservation,
  TypeDocument,
  TypeTarif,
} from '../enums';
import { schemaCoordonnees, schemaId } from './communs';
import { schemaReponseDocument } from './reponses';
import { schemaConditionAnnulation } from './reponses-reservations';

const instant = z.iso.datetime();
const reference = z.object({ id: schemaId, nom: z.string() });

export const schemaReponseReferentiels = z.object({
  villes: z.array(reference.extend({ zones: z.array(reference) })),
  categories: z.array(z.object({ id: schemaId, code: z.string(), libelle: z.string() })),
  marques: z.array(reference),
  equipements: z.array(
    z.object({ id: schemaId, libelle: z.string(), icone: z.string().nullable() }),
  ),
});

/** Marque vue par l'administrateur : masquée, elle n'est plus proposée. */
export const schemaReponseMarque = reference.extend({
  actif: z.boolean(),
  nbAnnonces: z.number(),
});

export const schemaReponsePhoto = z.object({
  id: schemaId,
  url: z.string(),
  miniature: z.string(),
  estPrincipale: z.boolean(),
});

/** Caractéristiques communes à toutes les vues d'un véhicule. */
const vehicule = z.object({
  id: schemaId,
  marque: z.string(),
  modele: z.string(),
  annee: z.number(),
  categorie: z.string(),
  boite: z.enum(Boite),
  carburant: z.enum(Carburant),
  nbPlaces: z.number(),
  modeReservation: z.enum(ModeReservation),
  ville: z.string(),
  zone: z.string().nullable(),
  prixJour: z.number(),
  note: z.number().nullable(),
  nbAvis: z.number(),
});

const details = z.object({
  description: z.string().nullable(),
  nbPortes: z.number(),
  climatisation: z.boolean(),
  kilometrageInclusJour: z.number().nullable(),
  prixKmSupp: z.number().nullable(),
  caution: z.number(),
  photos: z.array(schemaReponsePhoto),
});

/** Carte du catalogue (US-CLI-02). */
export const schemaReponseResultat = vehicule.extend({
  miniature: z.string().nullable(),
  /** Absente pour une recherche par ville. */
  distanceKm: z.number().nullable(),
  nbJours: z.number(),
  montantTotal: z.number(),
});

/** Ce que le client peut choisir maintenant, sans rien payer de plus. */
export const schemaReponseRemplacement = z.object({
  expireLe: instant,
  /** Prix de la réservation d'origine, qui ne change pas. */
  montantTotal: z.number(),
  /** Null si le loueur n'a rien proposé, ou si son véhicule vient d'être pris. */
  propose: schemaReponseResultat.nullable(),
  similaires: z.array(schemaReponseResultat),
});

/** Fiche publique (US-CLI-03) : ni adresse, ni immatriculation, ni coordonnées. */
export const schemaReponseFiche = vehicule.extend(details.shape).extend({
  equipements: z.array(z.object({ libelle: z.string(), icone: z.string().nullable() })),
  ageMin: z.number(),
  anciennetePermisAns: z.number(),
  positionApproximative: schemaCoordonnees,
  loueur: z.object({
    nom: z.string(),
    professionnel: z.boolean(),
    note: z.number().nullable(),
    nbAvis: z.number(),
  }),
});

export const schemaReponseDevis = z.object({
  nbJours: z.number(),
  detail: z.array(z.object({ jour: z.iso.date(), type: z.enum(TypeTarif), prixJour: z.number() })),
  montantLocation: z.number(),
  montantOptions: z.number(),
  montantTotal: z.number(),
  /** Réglée directement au loueur, hors du total. */
  caution: z.number(),
  politiqueAnnulation: z.array(
    z.object({ delaiMinHeures: z.number(), remboursementPct: z.number() }),
  ),
  conditionsAnnulation: z.array(schemaConditionAnnulation),
});

export const schemaReponsePeriodes = z.array(z.object({ debut: instant, fin: instant }));

/** Annonce vue par son propriétaire. */
export const schemaReponseAnnonce = vehicule.extend(details.shape).extend({
  statut: z.enum(StatutAnnonce),
  motifRefus: z.string().nullable(),
  origineSuspension: z.enum(OrigineSuspension).nullable(),
  immatriculation: z.string(),
  categorieId: schemaId,
  villeId: schemaId,
  zoneId: schemaId.nullable(),
  adresse: z.string().nullable(),
  position: schemaCoordonnees,
  ageMin: z.number().nullable(),
  equipementIds: z.array(schemaId),
  documents: z.array(schemaReponseDocument),
  /** Ce qu'il reste à compléter avant de soumettre l'annonce. */
  aCompleter: z.object({
    nbPhotosValide: z.boolean(),
    documentsManquants: z.array(z.enum(TypeDocument)),
  }),
});

export const schemaReponseResumeAnnonce = vehicule.extend({
  miniature: z.string().nullable(),
  statut: z.enum(StatutAnnonce),
  origineSuspension: z.enum(OrigineSuspension).nullable(),
});

/** Calendrier du loueur (US-LOU-03). */
export const schemaReponseCalendrier = z.object({
  reservations: z.array(
    z.object({
      id: schemaId,
      reference: z.string(),
      statut: z.enum(StatutReservation),
      debut: instant,
      fin: instant,
    }),
  ),
  blocages: z.array(
    z.object({
      id: schemaId,
      motif: z.enum(MotifIndisponibilite),
      commentaire: z.string().nullable(),
      debut: instant,
      fin: instant,
    }),
  ),
});

const loueur = z.object({ id: schemaId, nom: z.string(), telephone: z.string() });
export const schemaReponseAnnonceModeration = schemaReponseResumeAnnonce.extend({
  loueur: loueur.pick({ id: true, nom: true }),
  documentsEnAttente: z.number(),
});
/** Une annonce publiée reste hors de la recherche tant que le loueur n'est pas validé. */
export const schemaReponseDetailModeration = schemaReponseAnnonce.extend({
  loueur: loueur.extend({ statutKyc: z.enum(StatutKyc) }),
});

export type ReponseReferentiels = z.output<typeof schemaReponseReferentiels>;
export type ReponseMarque = z.output<typeof schemaReponseMarque>;
export type ReponsePhoto = z.output<typeof schemaReponsePhoto>;
export type ReponseResultat = z.output<typeof schemaReponseResultat>;
export type ReponseRemplacement = z.output<typeof schemaReponseRemplacement>;
export type ReponseFiche = z.output<typeof schemaReponseFiche>;
export type ReponseDevis = z.output<typeof schemaReponseDevis>;
export type ReponsePeriodes = z.output<typeof schemaReponsePeriodes>;
export type ReponseAnnonce = z.output<typeof schemaReponseAnnonce>;
export type ReponseResumeAnnonce = z.output<typeof schemaReponseResumeAnnonce>;
export type ReponseCalendrier = z.output<typeof schemaReponseCalendrier>;
export type ReponseAnnonceModeration = z.output<typeof schemaReponseAnnonceModeration>;
export type ReponseDetailModeration = z.output<typeof schemaReponseDetailModeration>;
