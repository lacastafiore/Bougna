import { z } from 'zod';
import { Plateforme, Role, TypeDocument } from '../enums';
import { schemaEmail, schemaId, schemaJour, schemaMotDePasse, schemaTelephone } from './communs';

const schemaPrenom = z.string().trim().min(1, 'Le prénom est obligatoire').max(100);
const schemaNom = z.string().trim().min(1, 'Le nom est obligatoire').max(100);
const schemaCodeOtp = z.string().regex(/^\d{6}$/, 'Le code contient 6 chiffres');

/** US-GEN-01. Seuls les profils client et loueur s'inscrivent eux-mêmes. */
export const schemaInscription = z.object({
  prenom: schemaPrenom,
  nom: schemaNom,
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

/** Renvoi du code d'inscription, ou demande de réinitialisation. */
export const schemaDemandeOtp = z.object({ telephone: schemaTelephone });

/**
 * L'identifiant vient de la réponse à l'inscription : un code reçu ne peut pas
 * activer un compte créé par quelqu'un d'autre avec le même numéro.
 */
export const schemaVerificationOtp = z.object({ inscriptionId: schemaId, code: schemaCodeOtp });

export const schemaReinitialisationMotDePasse = z.object({
  telephone: schemaTelephone,
  code: schemaCodeOtp,
  nouveauMotDePasse: schemaMotDePasse,
});

/** Sur mobile, le jeton est dans le corps ; sur le web, dans un cookie httpOnly. */
export const schemaRafraichissement = z.object({ refreshToken: z.string().min(1).optional() });

/** Un client peut devenir loueur, et inversement. */
export const schemaAjoutRole = z.object({ role: z.enum(['CLIENT', 'LOUEUR']) });

/**
 * PATCH /me, dont le profil conducteur (US-CLI-04). Les champs absents ne
 * changent pas ; la cohérence des deux dates est vérifiée avec les données
 * enregistrées. La photo du permis est déposée comme document.
 */
export const schemaModificationProfil = z
  .object({
    prenom: schemaPrenom,
    nom: schemaNom,
    dateNaissance: schemaJour,
    datePermis: schemaJour,
  })
  .partial()
  .refine((profil) => Object.values(profil).some((valeur) => valeur !== undefined), {
    error: 'Aucune modification demandée',
  });

/** Un canal absent ne change pas. Les emails obligatoires partent toujours. */
export const schemaPreferencesNotification = z
  .strictObject({ push: z.boolean(), emails: z.boolean() })
  .partial()
  .refine((choix) => Object.values(choix).some((valeur) => valeur !== undefined), {
    error: 'Aucune modification demandée',
  });

/** Le code part à la nouvelle adresse ; le mot de passe protège une session volée. */
export const schemaChangementEmail = z.object({
  email: schemaEmail,
  motDePasse: z.string().min(1, 'Le mot de passe est obligatoire').max(128),
});
export const schemaConfirmationEmail = z.object({ email: schemaEmail, code: schemaCodeOtp });

/** Rôles du back-office (arbitrage ÉTAPE 0). */
export const ROLES_AGENT = [Role.ADMIN, Role.MODERATEUR, Role.FINANCE] as const;
export type RoleAgent = (typeof ROLES_AGENT)[number];
const schemaRolesAgent = z.array(z.enum(ROLES_AGENT)).max(ROLES_AGENT.length);

export const schemaAjoutAgent = z.object({
  prenom: schemaPrenom,
  nom: schemaNom,
  email: schemaEmail,
  telephone: schemaTelephone,
  roles: schemaRolesAgent.min(1, 'Choisissez au moins un rôle'),
});
/** Une liste vide retire l'accès au back-office. */
export const schemaModificationAgent = z.object({ roles: schemaRolesAgent });

export const schemaReponseAgent = z.object({
  id: schemaId,
  prenom: z.string(),
  nom: z.string(),
  email: z.string(),
  telephone: z.string(),
  roles: z.array(z.enum(ROLES_AGENT)),
  derniereConnexion: z.iso.datetime().nullable(),
  doubleAuthentification: z.boolean(),
});

export type AjoutAgent = z.output<typeof schemaAjoutAgent>;
export type ModificationAgent = z.output<typeof schemaModificationAgent>;
export type ReponseAgent = z.output<typeof schemaReponseAgent>;

/** Saisi avec ou sans espace, tiret ou majuscule. */
const codeSaisi = z.string().transform((saisie) => saisie.replace(/[\s-]/g, '').toUpperCase());

export const schemaActivationDoubleAuthentification = z.object({
  code: codeSaisi.pipe(z.string().regex(/^\d{6}$/, 'Le code contient 6 chiffres')),
});
/** Code de l'application (6 chiffres) ou code de secours (10 caractères). */
export const schemaCodeDoubleAuthentification = z.object({
  code: codeSaisi.pipe(
    z
      .string()
      .regex(/^(\d{6}|[A-Z2-7]{10})$/, 'Saisissez les 6 chiffres, ou un code de secours complet'),
  ),
});

export type ActivationDoubleAuthentification = z.output<
  typeof schemaActivationDoubleAuthentification
>;
export type CodeDoubleAuthentification = z.output<typeof schemaCodeDoubleAuthentification>;

/** Section 20. Le mot de passe est redemandé : l'opération est irréversible. */
export const schemaSuppressionCompte = z.object({
  motDePasse: z.string().min(1, 'Le mot de passe est obligatoire').max(128),
});

/** Détail de l'erreur SUPPRESSION_IMPOSSIBLE. */
export type MotifRefusSuppression =
  | 'RESERVATION_EN_COURS'
  | 'REMBOURSEMENT_EN_COURS'
  | 'VERSEMENT_EN_COURS'
  | 'LITIGE_OUVERT'
  | 'COMPTE_SANCTIONNE';

export const schemaAppareil = z.object({
  plateforme: z.enum(Plateforme),
  pushToken: z.string().trim().min(1).max(500),
});
export const schemaRetraitAppareil = schemaAppareil.pick({ pushToken: true });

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
      (document.type === TypeDocument.PIECE_IDENTITE ||
        (DOCUMENTS_A_EXPIRATION as readonly string[]).includes(document.type)) &&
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
export type DemandeOtp = z.output<typeof schemaDemandeOtp>;
export type VerificationOtp = z.output<typeof schemaVerificationOtp>;
export type ReinitialisationMotDePasse = z.output<typeof schemaReinitialisationMotDePasse>;
export type Rafraichissement = z.output<typeof schemaRafraichissement>;
export type AjoutRole = z.output<typeof schemaAjoutRole>;
export type ModificationProfil = z.output<typeof schemaModificationProfil>;
export type PreferencesNotification = z.output<typeof schemaPreferencesNotification>;
export type ChangementEmail = z.output<typeof schemaChangementEmail>;
export type ConfirmationEmail = z.output<typeof schemaConfirmationEmail>;
export type SuppressionCompte = z.output<typeof schemaSuppressionCompte>;
export type RetraitAppareil = z.output<typeof schemaRetraitAppareil>;
export type AppareilSaisi = z.output<typeof schemaAppareil>;
export type DepotDocument = z.output<typeof schemaDepotDocument>;
