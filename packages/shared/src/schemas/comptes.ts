import { z } from 'zod';
import { ObjetOtp, TypeDocument } from '../enums';
import { schemaEmail, schemaId, schemaJour, schemaMotDePasse, schemaTelephone } from './communs';

const schemaCodeOtp = z.string().regex(/^\d{6}$/, 'Le code contient 6 chiffres');

/** US-GEN-01. Seuls les profils client et loueur s'inscrivent eux-mêmes. */
export const schemaInscription = z.object({
  prenom: z.string().trim().min(1, 'Le prénom est obligatoire').max(100),
  nom: z.string().trim().min(1, 'Le nom est obligatoire').max(100),
  telephone: schemaTelephone,
  email: schemaEmail,
  motDePasse: schemaMotDePasse,
  profil: z.enum(['CLIENT', 'LOUEUR']),
  cguAcceptees: z.literal(true, { error: 'Vous devez accepter les CGU' }),
  cguVersion: z.string().min(1),
});

/** US-GEN-02. L'identifiant est un email ou un téléphone. */
export const schemaConnexion = z.object({
  identifiant: z.union([schemaEmail, schemaTelephone], {
    error: 'Saisissez un email ou un numéro de téléphone',
  }),
  motDePasse: z.string().min(1, 'Le mot de passe est obligatoire').max(128),
});

export const schemaEnvoiOtp = z.object({
  telephone: schemaTelephone,
  objet: z.enum(ObjetOtp),
});

export const schemaVerificationOtp = schemaEnvoiOtp.extend({ code: schemaCodeOtp });

export const schemaReinitialisationMotDePasse = z.object({
  telephone: schemaTelephone,
  code: schemaCodeOtp,
  nouveauMotDePasse: schemaMotDePasse,
});

/** US-CLI-04. La photo du permis est déposée comme document. */
export const schemaProfilConducteur = z
  .object({ dateNaissance: schemaJour, datePermis: schemaJour })
  .refine((profil) => profil.datePermis > profil.dateNaissance, {
    error: 'La date du permis doit être postérieure à la date de naissance',
    path: ['datePermis'],
  });

export const DOCUMENTS_UTILISATEUR = [
  TypeDocument.PIECE_IDENTITE,
  TypeDocument.PERMIS_CONDUIRE,
] as const;

export const DOCUMENTS_VEHICULE = [
  TypeDocument.CARTE_GRISE,
  TypeDocument.ASSURANCE,
  TypeDocument.VISITE_TECHNIQUE,
  TypeDocument.CARTE_EXTINCTEUR,
] as const;

/** Documents dont l'expiration suspend l'annonce (10.6). */
export const DOCUMENTS_A_EXPIRATION = [
  TypeDocument.ASSURANCE,
  TypeDocument.VISITE_TECHNIQUE,
  TypeDocument.CARTE_EXTINCTEUR,
] as const;

/** US-LOU-01 : métadonnées qui accompagnent le fichier. */
export const schemaDepotDocument = z
  .object({
    type: z.enum(TypeDocument),
    vehiculeId: schemaId.optional(),
    dateExpiration: schemaJour.optional(),
  })
  .superRefine((document, ctx) => {
    const estDuVehicule = (DOCUMENTS_VEHICULE as readonly string[]).includes(document.type);
    if (estDuVehicule !== (document.vehiculeId !== undefined)) {
      ctx.addIssue({
        code: 'custom',
        path: ['vehiculeId'],
        message: estDuVehicule
          ? 'Ce document doit être rattaché à un véhicule'
          : "Ce document concerne l'utilisateur, pas un véhicule",
      });
    }
    if (
      (DOCUMENTS_A_EXPIRATION as readonly string[]).includes(document.type) &&
      !document.dateExpiration
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['dateExpiration'],
        message: "La date d'expiration est obligatoire pour ce document",
      });
    }
  });

export type Inscription = z.output<typeof schemaInscription>;
export type Connexion = z.output<typeof schemaConnexion>;
export type EnvoiOtp = z.output<typeof schemaEnvoiOtp>;
export type VerificationOtp = z.output<typeof schemaVerificationOtp>;
export type ReinitialisationMotDePasse = z.output<typeof schemaReinitialisationMotDePasse>;
export type ProfilConducteur = z.output<typeof schemaProfilConducteur>;
export type DepotDocument = z.output<typeof schemaDepotDocument>;
