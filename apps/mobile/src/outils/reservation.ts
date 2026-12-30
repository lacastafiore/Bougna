import type {
  ConditionAnnulation,
  ReponseReservation,
  StatutPaiement,
  StatutReservation,
} from '@bougna/shared';
import { jourLocal } from './dates';

export type TonStatut = 'succes' | 'attente' | 'info' | 'erreur' | 'neutre';

export const TONS_RESERVATION: Record<StatutReservation, TonStatut> = {
  EN_ATTENTE_PAIEMENT: 'attente',
  EN_ATTENTE_LOUEUR: 'attente',
  CONFIRMEE: 'succes',
  EN_COURS: 'info',
  TERMINEE: 'neutre',
  ANNULEE_CLIENT: 'neutre',
  ANNULEE_LOUEUR: 'erreur',
  ANNULEE_ADMIN: 'erreur',
  REFUSEE: 'erreur',
  EXPIREE: 'neutre',
  EN_LITIGE: 'erreur',
};

/** Impayée, une réservation s'ouvre directement sur le paiement. */
export const adresseReservation = ({ id, statut }: Pick<ReponseReservation, 'id' | 'statut'>) => ({
  pathname:
    statut === 'EN_ATTENTE_PAIEMENT'
      ? ('/reservations/[id]/paiement' as const)
      : ('/reservations/[id]' as const),
  params: { id },
});

export type Moment = 'en_cours' | 'a_venir' | 'passee';

/** Couleur d'une location dans le calendrier du client. */
export const momentDe = (statut: StatutReservation): Moment =>
  statut === 'EN_COURS' || statut === 'EN_LITIGE'
    ? 'en_cours'
    : statut === 'TERMINEE'
      ? 'passee'
      : 'a_venir';

/** Demande envoyée sur le téléphone, sans réponse de l'opérateur pour l'instant. */
export const enAttenteOperateur = (statut: StatutPaiement | undefined): boolean =>
  statut === 'INITIE' || statut === 'EN_ATTENTE_CONFIRMATION';

/** Fins sans location : on propose de chercher un autre véhicule (10.3). */
export const estSansSuite = (statut: StatutReservation): boolean =>
  ['ANNULEE_CLIENT', 'ANNULEE_LOUEUR', 'ANNULEE_ADMIN', 'REFUSEE', 'EXPIREE'].includes(statut);

export const estAnnulable = (statut: StatutReservation): boolean =>
  ['EN_ATTENTE_PAIEMENT', 'EN_ATTENTE_LOUEUR', 'CONFIRMEE'].includes(statut);

/**
 * US-LOU-05, à partir du jour du départ : le loueur remplit l'état des lieux, puis le
 * client le contrôle. « attendue » : le client attend le loueur.
 */
export function remise(
  { statut, debut, etatsDesLieux, vuePar }: ReponseReservation,
  maintenant: Date,
): 'non' | 'attendue' | 'a_confirmer' | 'confirmee' {
  if (statut !== 'CONFIRMEE' || jourLocal(maintenant) < jourLocal(debut)) return 'non';
  const pret = etatsDesLieux.some(
    ({ type, confirmeLoueurLe }) => type === 'DEPART' && confirmeLoueurLe !== null,
  );
  if (vuePar === 'client') return pret ? 'a_confirmer' : 'attendue';
  return pret ? 'confirmee' : 'a_confirmer';
}

/** Temps restant pour répondre à une demande : « 3 h » ou « 12 min » ; null s'il est écoulé. */
export function tempsRestant(echeance: string, maintenant: Date): string | null {
  const minutes = Math.floor((Date.parse(echeance) - maintenant.getTime()) / 60_000);
  if (minutes < 0) return null;
  return minutes < 60 ? `${Math.max(1, minutes)} min` : `${Math.floor(minutes / 60)} h`;
}

/** Net du loueur : le prix moins la commission, ou sa part après une annulation. */
export const netLoueur = ({
  statut,
  montantLoueur,
  partLoueurAnnulation,
}: Pick<ReponseReservation, 'statut' | 'montantLoueur' | 'partLoueurAnnulation'>): number =>
  estSansSuite(statut) ? (partLoueurAnnulation ?? 0) : (montantLoueur ?? 0);

/** Somme rendue au client, et si elle est déjà partie. */
export function remboursement({
  statut,
  montantRembourse,
  montantTotal,
  paiement,
  remplacement,
}: ReponseReservation): { montant: number; fait: boolean } | null {
  // L'argent attend le choix du client, ou il a payé son nouveau véhicule.
  if (remplacement && remplacement.statut !== 'REMBOURSE') return null;
  const fait = paiement?.statut === 'REMBOURSE' || paiement?.statut === 'REMBOURSE_PARTIEL';
  // Débit confirmé après l'expiration : tout est rendu, sans décompte d'annulation.
  const tardif = statut === 'EXPIREE' && (fait || paiement?.statut === 'REUSSI');
  const montant = montantRembourse ?? (tardif ? montantTotal : 0);
  return montant > 0 ? { montant, fait } : null;
}

export type LignePolitique =
  | { cas: 'avant' | 'apres' | 'toujours'; heures: number; retenu: number }
  | { cas: 'entre'; heures: number; jusqua: number; retenu: number };

/** Paliers de 10.4, du plus long délai au plus court, prêts à être mis en phrases. */
export function lignesPolitique(conditions: ConditionAnnulation[]): LignePolitique[] {
  return conditions.map(({ delaiMinHeures, montantRetenu: retenu }, i): LignePolitique => {
    const precedent = conditions[i - 1]?.delaiMinHeures;
    if (precedent === undefined) {
      return { cas: delaiMinHeures === 0 ? 'toujours' : 'avant', heures: delaiMinHeures, retenu };
    }
    return delaiMinHeures === 0
      ? { cas: 'apres', heures: precedent, retenu }
      : { cas: 'entre', heures: precedent, jusqua: delaiMinHeures, retenu };
  });
}

/** La suite vient d'ailleurs (opérateur, loueur ou client) : l'écran se tient à jour seul. */
export const attendAutrePartie = (
  {
    statut,
    debut,
    litigeOuvert,
    remplacement,
  }: Pick<ReponseReservation, 'statut' | 'debut' | 'litigeOuvert' | 'remplacement'>,
  maintenant: Date,
): boolean =>
  statut === 'EN_ATTENTE_PAIEMENT' ||
  statut === 'EN_ATTENTE_LOUEUR' ||
  litigeOuvert ||
  remplacement?.statut === 'OUVERT' ||
  // Le jour du départ, l'état des lieux passe de l'un à l'autre.
  (statut === 'CONFIRMEE' && jourLocal(maintenant) >= jourLocal(debut));
