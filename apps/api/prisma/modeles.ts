import { CanalNotification } from '../src/generated/prisma/enums';

const { PUSH, EMAIL } = CanalNotification;

/** Textes par défaut des notifications (section 16), modifiables en base. */
const messages: { evenement: string; titre: string; contenu: string }[] = [
  {
    evenement: 'KYC_VALIDE',
    titre: 'Votre dossier est validé',
    contenu: 'Bonjour {prenom}, votre identité est vérifiée. Vos annonces peuvent être publiées.',
  },
  {
    evenement: 'KYC_REJETE',
    titre: 'Votre dossier est à compléter',
    contenu:
      "Bonjour {prenom}, votre pièce d'identité n'a pas été acceptée. Motif : {motif}. " +
      'Vous pouvez en déposer une nouvelle depuis votre profil.',
  },
  {
    evenement: 'KYC_SUSPENDU',
    titre: 'Votre compte loueur est suspendu',
    contenu:
      'Bonjour {prenom}, votre compte loueur est suspendu et vos annonces ne sont plus ' +
      'visibles. Motif : {motif}.',
  },
  {
    evenement: 'KYC_RETABLI',
    titre: 'Votre compte loueur est rétabli',
    contenu: 'Bonjour {prenom}, votre compte loueur est de nouveau actif.',
  },
  {
    evenement: 'IDENTITE_RENOUVELEE',
    titre: "Votre pièce d'identité est à jour",
    contenu: "Bonjour {prenom}, votre nouvelle pièce d'identité a été acceptée.",
  },
  {
    evenement: 'IDENTITE_BIENTOT_EXPIREE',
    titre: "Votre pièce d'identité expire bientôt",
    contenu:
      "Bonjour {prenom}, votre pièce d'identité expire dans {jours} jours. Déposez la " +
      'nouvelle depuis votre profil pour que vos annonces restent visibles.',
  },
  {
    evenement: 'IDENTITE_EXPIREE',
    titre: "Votre pièce d'identité a expiré",
    contenu:
      "Bonjour {prenom}, votre pièce d'identité a expiré : vos annonces ne sont plus " +
      'visibles. Déposez la nouvelle depuis votre profil pour les rétablir.',
  },
];

export const modelesNotification = messages.flatMap((message) =>
  [PUSH, EMAIL].map((canal) => ({ ...message, canal, langue: 'fr' })),
);
