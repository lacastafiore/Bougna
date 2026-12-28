import {
  OrigineSuspension,
  type ReponseDetailReservationAdmin,
  type ReponseDetailKyc,
  type ReponseDetailModeration,
  Role,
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

/** Client signalé absent : il a répondu, ou son temps est écoulé. */
export const absenceDecidable = (
  { decompteAbsence }: Pick<ReponseDetailReservationAdmin, 'decompteAbsence'>,
  roles: readonly Role[],
): boolean => roles.includes(Role.ADMIN) && decompteAbsence?.decidable === true;

/**
 * Annulation exceptionnelle, réservée à l'administrateur. « libre » : il choisit la
 * part remboursée. Tant que le loueur n'a pas accepté, elle est de 100 %.
 */
export function annulationPossible(
  { statut }: Pick<ReponseDetailReservationAdmin, 'statut'>,
  roles: readonly Role[],
): 'libre' | 'integrale' | null {
  if (!roles.includes(Role.ADMIN)) return null;
  if (statut === StatutReservation.CONFIRMEE) return 'libre';
  return statut === StatutReservation.EN_ATTENTE_LOUEUR ? 'integrale' : null;
}
