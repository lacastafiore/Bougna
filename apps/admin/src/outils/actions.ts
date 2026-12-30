import {
  type AbsenceSignalee,
  OrigineSuspension,
  type ReponseDetailReservationAdmin,
  type ReponseDetailKyc,
  type ReponseDetailModeration,
  Role,
  type StatutAbsence,
  StatutAnnonce,
  type StatutAvis,
  StatutDocument,
  StatutKyc,
  StatutReservation,
} from '@bougna/shared';

/**
 * Décisions proposées selon l'état du dossier, pour ne pas afficher un bouton
 * que l'API refuserait. Elle refait tous ces contrôles.
 */
export type ActionKyc = 'valider' | 'rejeter' | 'suspendre' | 'retablir';

/** Seule la pièce la plus récente se décide ; l'ancienne reste valable en attendant. */
export const pieceADecider = ({ documents }: Pick<ReponseDetailKyc, 'documents'>) =>
  documents[0]?.statut === StatutDocument.EN_ATTENTE ? documents[0] : undefined;

export function actionsKyc(
  dossier: Pick<ReponseDetailKyc, 'statutKyc' | 'documents'>,
  roles: readonly Role[],
): ActionKyc[] {
  const actions: ActionKyc[] = [];
  if (pieceADecider(dossier)) actions.push('rejeter', 'valider');
  if (dossier.statutKyc === StatutKyc.VALIDE) actions.unshift('suspendre');
  // Réservé à l'administrateur, et seulement avec une pièce en cours de validité.
  if (
    dossier.statutKyc === StatutKyc.SUSPENDU &&
    roles.includes(Role.ADMIN) &&
    dossier.documents.some(({ statut }) => statut === StatutDocument.VALIDE)
  ) {
    actions.unshift('retablir');
  }
  return actions;
}

export type ActionAnnonce = 'publier' | 'refuser' | 'suspendre' | 'retablir';

export const documentsEnAttente = ({ documents }: Pick<ReponseDetailModeration, 'documents'>) =>
  documents.filter(({ statut }) => statut === StatutDocument.EN_ATTENTE);

export function actionsAnnonce({
  statut,
  origineSuspension,
}: Pick<ReponseDetailModeration, 'statut' | 'origineSuspension'>): ActionAnnonce[] {
  if (statut === StatutAnnonce.EN_MODERATION) return ['refuser', 'publier'];
  if (statut === StatutAnnonce.PUBLIEE) return ['suspendre'];
  if (statut !== StatutAnnonce.SUSPENDUE) return [];
  // Une pause du loueur peut devenir une suspension de Bougna, jamais l'inverse.
  return origineSuspension === OrigineSuspension.BOUGNA ? ['retablir'] : ['suspendre'];
}

/** Pendant la modération, valider un document se fait en publiant l'annonce. */
export function actionsDocument(
  { statut: statutAnnonce }: Pick<ReponseDetailModeration, 'statut'>,
  { statut }: { statut: StatutDocument },
): ('valider' | 'rejeter')[] {
  if (statut !== StatutDocument.EN_ATTENTE) return [];
  if (statutAnnonce === StatutAnnonce.EN_MODERATION) return ['rejeter'];
  const enLigne =
    statutAnnonce === StatutAnnonce.PUBLIEE || statutAnnonce === StatutAnnonce.SUSPENDUE;
  return enLigne ? ['rejeter', 'valider'] : [];
}

export type ActionAvis = 'publier' | 'rejeter' | 'retirer';

/** Commentaire ou réponse. Une erreur se corrige dans les deux sens. */
export const actionsAvis = (statut: StatutAvis): ActionAvis[] =>
  statut === 'EN_ATTENTE'
    ? ['rejeter', 'publier']
    : statut === 'PUBLIE'
      ? ['retirer']
      : ['publier'];

export type EtatAbsence = Exclude<StatutAbsence, 'DECLAREE'> | 'A_DECIDER' | 'EN_ATTENTE';

/** Une absence signalée se décide quand le client a répondu, ou que son temps est écoulé. */
export function etatAbsence(
  { statut, repondueLe, repondreAvant }: AbsenceSignalee,
  maintenant = new Date(),
): EtatAbsence {
  if (statut !== 'DECLAREE') return statut;
  return repondueLe || new Date(repondreAvant) <= maintenant ? 'A_DECIDER' : 'EN_ATTENTE';
}

/** Client signalé absent : il a répondu, ou son temps est écoulé. */
export const absenceDecidable = (
  { decompteAbsence }: Pick<ReponseDetailReservationAdmin, 'decompteAbsence'>,
  roles: readonly Role[],
): boolean => roles.includes(Role.ADMIN) && decompteAbsence?.decidable === true;

/**
 * La caution se remet au loueur en prenant le véhicule. Sans remise, elle n'a pas pu
 * être versée : le dossier ne doit pas laisser croire le contraire en cas de litige.
 */
export function etatCaution(statut: StatutReservation): 'REGLEE' | 'PREVUE' | 'AUCUNE' {
  if (['EN_COURS', 'TERMINEE', 'EN_LITIGE'].includes(statut)) return 'REGLEE';
  return ['EN_ATTENTE_PAIEMENT', 'EN_ATTENTE_LOUEUR', 'CONFIRMEE'].includes(statut)
    ? 'PREVUE'
    : 'AUCUNE';
}

/**
 * Annulation exceptionnelle, réservée à l'administrateur. « libre » : il choisit la
 * part remboursée. Tant que le loueur n'a pas accepté, elle est de 100 %.
 */
export function annulationPossible(
  { statut, absence }: Pick<ReponseDetailReservationAdmin, 'statut' | 'absence'>,
  roles: readonly Role[],
): 'libre' | 'integrale' | null {
  // Pour une absence signalée, la somme retenue est calculée, jamais saisie.
  if (!roles.includes(Role.ADMIN) || absence?.statut === 'DECLAREE') return null;
  if (statut === StatutReservation.CONFIRMEE) return 'libre';
  return statut === StatutReservation.EN_ATTENTE_LOUEUR ? 'integrale' : null;
}
