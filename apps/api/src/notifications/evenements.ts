type Page =
  | 'reservation'
  | 'etat'
  | 'litige'
  | 'messages'
  | 'annonce'
  | 'identite'
  | 'compte'
  | 'revenus'
  | 'releve'
  | 'accueil'
  /** Alertes des agents : elles se traitent dans le back-office. */
  | 'aucune';

/** Valeurs d'essai de chaque variable, pour l'aperçu d'un modèle au back-office. */
export const EXEMPLES = {
  prenom: 'Awa',
  auteur: 'Paul Obiang',
  reference: 'BGN-2026-000123',
  vehicule: 'Toyota RAV4',
  date_debut: '12/01/2027 à 09:00',
  date_fin: '15/01/2027 à 09:00',
  echeance: '10/01/2027 à 18:00',
  montant: '105 000 FCFA',
  motif: 'photo illisible',
  numero: '•••• 45 67',
  operation: 'ajouté',
  identifiant: '0193f2a1',
  document: "l'assurance",
  jours: '15',
  delai: '15 jours',
  nombre: '2',
  seuil: '3',
  date: '31/01/2027 à 18:00',
  conclusion: 'accord trouvé entre les parties.',
  adresse: 'a•••@exemple.com',
  note: '5',
  mois: 'novembre 2026',
} as const;
export type Variable = keyof typeof EXEMPLES;

interface Definition {
  /** Rubrique au back-office. */
  groupe: 'compte' | 'annonce' | 'reservation' | 'rappel' | 'argent' | 'litige' | 'equipe';
  /** Page de l'application où agir. */
  page: Page;
  /**
   * Email envoyé même à qui a coupé les emails : sécurité, argent, réservations,
   * litiges et sanctions.
   */
  emailObligatoire: boolean;
  /** Trop fréquent pour un email. */
  pushSeul?: true;
  /** Variables fournies avec l'événement, en plus de {prenom}. */
  variables: readonly Variable[];
}

const LOCATION = ['reference', 'vehicule', 'date_debut', 'date_fin'] as const;

/** Tout ce que l'application peut annoncer (section 16). */
export const EVENEMENTS = {
  KYC_VALIDE: { groupe: 'compte', page: 'identite', emailObligatoire: false, variables: [] },
  KYC_REJETE: {
    groupe: 'compte',
    page: 'identite',
    emailObligatoire: false,
    variables: ['motif'],
  },
  KYC_SUSPENDU: {
    groupe: 'compte',
    page: 'identite',
    emailObligatoire: true,
    variables: ['motif'],
  },
  KYC_RETABLI: { groupe: 'compte', page: 'identite', emailObligatoire: true, variables: [] },
  IDENTITE_RENOUVELEE: {
    groupe: 'compte',
    page: 'identite',
    emailObligatoire: false,
    variables: [],
  },
  IDENTITE_BIENTOT_EXPIREE: {
    groupe: 'compte',
    page: 'identite',
    emailObligatoire: false,
    variables: ['jours', 'delai'],
  },
  IDENTITE_EXPIREE: { groupe: 'compte', page: 'identite', emailObligatoire: false, variables: [] },
  EMAIL_MODIFIE: {
    groupe: 'compte',
    page: 'compte',
    emailObligatoire: true,
    variables: ['adresse'],
  },
  ANNONCE_PUBLIEE: {
    groupe: 'annonce',
    page: 'annonce',
    emailObligatoire: false,
    variables: ['vehicule'],
  },
  ANNONCE_REFUSEE: {
    groupe: 'annonce',
    page: 'annonce',
    emailObligatoire: false,
    variables: ['vehicule', 'motif'],
  },
  ANNONCE_SUSPENDUE: {
    groupe: 'annonce',
    page: 'annonce',
    emailObligatoire: true,
    variables: ['vehicule', 'motif'],
  },
  ANNONCE_RETABLIE: {
    groupe: 'annonce',
    page: 'annonce',
    emailObligatoire: false,
    variables: ['vehicule'],
  },
  DOCUMENT_VEHICULE_VALIDE: {
    groupe: 'annonce',
    page: 'annonce',
    emailObligatoire: false,
    variables: ['vehicule'],
  },
  DOCUMENT_VEHICULE_REJETE: {
    groupe: 'annonce',
    page: 'annonce',
    emailObligatoire: false,
    variables: ['vehicule', 'motif'],
  },
  DOCUMENT_VEHICULE_BIENTOT_EXPIRE: {
    groupe: 'annonce',
    page: 'annonce',
    emailObligatoire: false,
    variables: ['vehicule', 'document', 'jours', 'delai'],
  },
  DOCUMENT_VEHICULE_EXPIRE: {
    groupe: 'annonce',
    page: 'annonce',
    emailObligatoire: false,
    variables: ['vehicule', 'document'],
  },
  NOUVELLE_DEMANDE: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: true,
    variables: [...LOCATION, 'echeance'],
  },
  RAPPEL_DEMANDE: {
    groupe: 'rappel',
    page: 'reservation',
    emailObligatoire: false,
    variables: [...LOCATION, 'echeance'],
  },
  RAPPEL_DEPART: {
    groupe: 'rappel',
    page: 'reservation',
    emailObligatoire: false,
    variables: LOCATION,
  },
  RAPPEL_DEPART_LOUEUR: {
    groupe: 'rappel',
    page: 'reservation',
    emailObligatoire: false,
    variables: LOCATION,
  },
  RAPPEL_RETOUR: {
    groupe: 'rappel',
    page: 'reservation',
    emailObligatoire: false,
    variables: LOCATION,
  },
  RAPPEL_RETOUR_LOUEUR: {
    groupe: 'rappel',
    page: 'reservation',
    emailObligatoire: false,
    variables: LOCATION,
  },
  RESERVATION_RECUE: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: true,
    variables: LOCATION,
  },
  RESERVATION_CONFIRMEE: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: true,
    variables: LOCATION,
  },
  RESERVATION_REFUSEE: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: true,
    variables: [...LOCATION, 'motif', 'montant'],
  },
  REMPLACEMENT_PROPOSE: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: true,
    variables: [...LOCATION, 'motif', 'montant', 'echeance'],
  },
  REMPLACEMENT_REMBOURSE: {
    groupe: 'argent',
    page: 'reservation',
    emailObligatoire: true,
    variables: [...LOCATION, 'montant'],
  },
  PROPOSITION_SANS_SUITE: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: false,
    variables: LOCATION,
  },
  RESERVATION_EXPIREE: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: true,
    variables: LOCATION,
  },
  DEMANDE_EXPIREE: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: true,
    variables: [...LOCATION, 'montant'],
  },
  DEMANDE_EXPIREE_LOUEUR: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: true,
    variables: LOCATION,
  },
  PAIEMENT_REUSSI: {
    groupe: 'argent',
    page: 'reservation',
    emailObligatoire: true,
    variables: [...LOCATION, 'montant', 'echeance'],
  },
  PAIEMENT_ECHOUE: {
    groupe: 'argent',
    page: 'reservation',
    emailObligatoire: true,
    variables: LOCATION,
  },
  PAIEMENT_TARDIF: {
    groupe: 'argent',
    page: 'reservation',
    emailObligatoire: true,
    variables: [...LOCATION, 'montant'],
  },
  ANNULATION_ENREGISTREE: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: true,
    variables: [...LOCATION, 'montant'],
  },
  ANNULATION_PAR_CLIENT: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: true,
    variables: LOCATION,
  },
  ANNULATION_PAR_LOUEUR: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: true,
    variables: [...LOCATION, 'motif', 'montant'],
  },
  ANNULATION_PAR_BOUGNA: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: true,
    variables: [...LOCATION, 'motif', 'montant'],
  },
  ANNULATION_PAR_BOUGNA_LOUEUR: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: true,
    variables: [...LOCATION, 'motif'],
  },
  ABSENCE_SIGNALEE: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: true,
    variables: [...LOCATION, 'echeance'],
  },
  ABSENCE_RETIREE: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: true,
    variables: [...LOCATION],
  },
  ABSENCE_CLIENT_ARRIVE: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: true,
    variables: [...LOCATION],
  },
  ABSENCE_CONTESTEE: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: true,
    variables: [...LOCATION],
  },
  ABSENCE_CONFIRMEE: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: true,
    variables: [...LOCATION, 'montant'],
  },
  ABSENCE_CONFIRMEE_LOUEUR: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: true,
    variables: [...LOCATION, 'montant'],
  },
  ABSENCE_REFUSEE: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: true,
    variables: [...LOCATION, 'motif'],
  },
  AVERTISSEMENT_ANNULATION: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: true,
    variables: [...LOCATION, 'nombre', 'seuil'],
  },
  ETAT_DES_LIEUX_PRET: {
    groupe: 'reservation',
    page: 'etat',
    emailObligatoire: false,
    variables: LOCATION,
  },
  ETAT_DES_LIEUX_A_CORRIGER: {
    groupe: 'reservation',
    page: 'etat',
    emailObligatoire: false,
    variables: [...LOCATION, 'motif'],
  },
  RETOUR_CONFIRME: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: false,
    variables: LOCATION,
  },
  NOUVEAU_MESSAGE: {
    groupe: 'reservation',
    page: 'messages',
    emailObligatoire: false,
    pushSeul: true,
    variables: [...LOCATION, 'auteur'],
  },
  AVIS_INVITATION: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: false,
    variables: [...LOCATION, 'echeance'],
  },
  AVIS_RECU: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: false,
    variables: [...LOCATION, 'note'],
  },
  AVIS_REPONSE: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: false,
    variables: LOCATION,
  },
  AVIS_REJETE: {
    groupe: 'reservation',
    page: 'reservation',
    emailObligatoire: false,
    variables: [...LOCATION, 'motif'],
  },
  VERSEMENT_EFFECTUE: {
    groupe: 'argent',
    page: 'revenus',
    emailObligatoire: true,
    variables: ['montant', 'numero'],
  },
  VERSEMENT_ECHOUE: {
    groupe: 'argent',
    page: 'revenus',
    emailObligatoire: true,
    variables: ['montant', 'numero'],
  },
  MOYEN_ENCAISSEMENT_MODIFIE: {
    groupe: 'argent',
    page: 'revenus',
    emailObligatoire: true,
    variables: ['numero', 'operation'],
  },
  RELEVE_PRET: {
    groupe: 'argent',
    page: 'releve',
    emailObligatoire: false,
    pushSeul: true,
    variables: ['mois'],
  },
  LITIGE_OUVERT: {
    groupe: 'litige',
    page: 'litige',
    emailObligatoire: true,
    variables: LOCATION,
  },
  LITIGE_MESSAGE: {
    groupe: 'litige',
    page: 'litige',
    emailObligatoire: false,
    variables: LOCATION,
  },
  LITIGE_MESSAGE_BOUGNA: {
    groupe: 'litige',
    page: 'litige',
    emailObligatoire: true,
    variables: LOCATION,
  },
  LITIGE_CLOS: {
    groupe: 'litige',
    page: 'litige',
    emailObligatoire: true,
    variables: [...LOCATION, 'conclusion'],
  },
  // L'accueil affiche les sanctions en cours et le contact de Bougna.
  SANCTION_AVERTISSEMENT: {
    groupe: 'litige',
    page: 'accueil',
    emailObligatoire: true,
    variables: [...LOCATION, 'motif', 'nombre', 'seuil'],
  },
  SANCTION_SUSPENSION: {
    groupe: 'litige',
    page: 'accueil',
    emailObligatoire: true,
    variables: [...LOCATION, 'motif', 'date'],
  },
  SANCTION_SUSPENSION_AUTO: {
    groupe: 'litige',
    page: 'accueil',
    emailObligatoire: true,
    variables: [...LOCATION, 'motif', 'nombre', 'seuil'],
  },
  SANCTION_EXCLUSION: {
    groupe: 'litige',
    page: 'accueil',
    emailObligatoire: true,
    variables: [...LOCATION, 'motif'],
  },
  AVERTISSEMENT_RETIRE: {
    groupe: 'litige',
    page: 'accueil',
    emailObligatoire: true,
    variables: ['motif'],
  },
  SANCTION_LEVEE: { groupe: 'litige', page: 'accueil', emailObligatoire: true, variables: [] },
  ALERTE_FINANCE: {
    groupe: 'equipe',
    page: 'aucune',
    emailObligatoire: true,
    variables: ['operation', 'identifiant'],
  },
  MESSAGE_SIGNALE: {
    groupe: 'equipe',
    page: 'aucune',
    emailObligatoire: true,
    variables: ['reference'],
  },
  ABSENCE_A_TRAITER: {
    groupe: 'equipe',
    page: 'aucune',
    emailObligatoire: true,
    variables: ['reference'],
  },
  LITIGE_A_TRAITER: {
    groupe: 'equipe',
    page: 'aucune',
    emailObligatoire: true,
    variables: ['reference'],
  },
} as const satisfies Record<string, Definition>;

export type Evenement = keyof typeof EVENEMENTS;

/** Ce qu'il faut fournir avec un événement ; les identifiants et le mois AAAA-MM servent au lien. */
export type VariablesDe<E extends Evenement> = Record<
  (typeof EVENEMENTS)[E]['variables'][number],
  string
> & { reservation_id?: string; vehicule_id?: string; mois_releve?: string };

/** Définition d'un événement lu en base : absent s'il n'existe plus dans le code. */
export const trouverEvenement = (code: string): Definition | undefined =>
  Object.hasOwn(EVENEMENTS, code) ? EVENEMENTS[code as Evenement] : undefined;

/** Variables utilisables dans le modèle d'un événement. */
export const variablesModele = ({ variables }: Definition): Variable[] => ['prenom', ...variables];
