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
];

export const modelesNotification = messages.flatMap((message) =>
  [PUSH, EMAIL].map((canal) => ({ ...message, canal, langue: 'fr' })),
);
