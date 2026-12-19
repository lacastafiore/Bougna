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
  {
    evenement: 'ANNONCE_PUBLIEE',
    titre: 'Votre annonce est publiée',
    contenu:
      'Bonjour {prenom}, votre annonce {vehicule} est acceptée et ses documents sont validés.',
  },
  {
    evenement: 'ANNONCE_REFUSEE',
    titre: 'Votre annonce est à corriger',
    contenu:
      "Bonjour {prenom}, votre annonce {vehicule} n'a pas été acceptée. Motif : {motif}. " +
      'Corrigez-la, puis envoyez-la à nouveau.',
  },
  {
    evenement: 'ANNONCE_SUSPENDUE',
    titre: 'Votre annonce est suspendue',
    contenu:
      "Bonjour {prenom}, votre annonce {vehicule} est suspendue et n'est plus visible. " +
      'Motif : {motif}.',
  },
  {
    evenement: 'ANNONCE_RETABLIE',
    titre: 'Votre annonce est rétablie',
    contenu: 'Bonjour {prenom}, votre annonce {vehicule} est de nouveau publiée.',
  },
  {
    evenement: 'DOCUMENT_VEHICULE_VALIDE',
    titre: 'Votre document est accepté',
    contenu: 'Bonjour {prenom}, le nouveau document de votre {vehicule} a été accepté.',
  },
  {
    evenement: 'DOCUMENT_VEHICULE_REJETE',
    titre: 'Un document est à remplacer',
    contenu:
      "Bonjour {prenom}, un document de votre {vehicule} n'a pas été accepté. " +
      "Motif : {motif}. Déposez-en un nouveau depuis l'annonce.",
  },
  {
    evenement: 'DOCUMENT_VEHICULE_BIENTOT_EXPIRE',
    titre: 'Un document expire bientôt',
    contenu:
      'Bonjour {prenom}, {document} de votre {vehicule} expire dans {jours} jours. Déposez ' +
      'le nouveau document pour que votre annonce reste visible.',
  },
  {
    evenement: 'DOCUMENT_VEHICULE_EXPIRE',
    titre: 'Votre annonce est suspendue',
    contenu:
      "Bonjour {prenom}, {document} de votre {vehicule} a expiré : l'annonce n'est plus " +
      'visible. Déposez le nouveau document pour la rétablir.',
  },
];

export const modelesNotification = messages.flatMap((message) =>
  [PUSH, EMAIL].map((canal) => ({ ...message, canal, langue: 'fr' })),
);
