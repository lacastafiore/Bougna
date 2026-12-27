import { type Parametres, StatutReservation } from '@bougna/shared';
import { ajouterMinutes } from './temps';

const S = StatutReservation;

export interface LocationDiscutee {
  statut: StatutReservation;
  /** Rempli dès qu'une demande payée attend l'accord du loueur. */
  reponseLoueurAvant: Date | null;
  dateFin: Date;
  /** Retour confirmé par le loueur. */
  retourLe: Date | null;
  /** Dernier changement de statut : la date d'une annulation ou d'un refus. */
  statutLe: Date;
}

/** Avant le paiement, le loueur ne voit pas la réservation : personne ne peut s'écrire. */
export const estPayee = ({
  statut,
  reponseLoueurAvant,
}: Pick<LocationDiscutee, 'statut' | 'reponseLoueurAvant'>): boolean =>
  statut !== S.EN_ATTENTE_PAIEMENT && (statut !== S.EXPIREE || reponseLoueurAvant !== null);

/**
 * Dernier moment pour écrire : 48 h après le retour, ou après une fin sans
 * location. Null tant que la location continue, même en retard.
 */
export function finEchanges(
  { statut, dateFin, retourLe, statutLe }: LocationDiscutee,
  regles: Pick<Parametres, 'messagerie.fermeture_heures'>,
): Date | null {
  switch (statut) {
    case S.EN_ATTENTE_PAIEMENT:
    case S.EN_ATTENTE_LOUEUR:
    case S.CONFIRMEE:
    case S.EN_COURS:
    case S.EN_LITIGE:
      return null;
    default: {
      const fin = statut === S.TERMINEE ? (retourLe ?? dateFin) : statutLe;
      return ajouterMinutes(fin, regles['messagerie.fermeture_heures'] * 60);
    }
  }
}

export function peutEcrire(
  location: LocationDiscutee,
  regles: Pick<Parametres, 'messagerie.fermeture_heures'>,
  maintenant: Date,
): boolean {
  const fin = finEchanges(location, regles);
  return estPayee(location) && (fin === null || maintenant < fin);
}

export const MASQUE = '[masqué]';

/** Les numéros gabonais ont 8 ou 9 chiffres, sans l'indicatif. */
const CHIFFRES_NUMERO = 8;
const NUMERO = new RegExp(`[+(]?\\d(?:[\\s.,\\-/()_*+]*\\d){${CHIFFRES_NUMERO - 1},}`, 'g');
/** « x@y.com. Rendez-vous » : le point suivi d'une espace finit la phrase, sauf devant « com ». */
const EMAIL =
  /[\p{L}\d._%+-]+\s*(?:@|\(at\)|\[at\]|\sarobase\s)\s*[\p{L}\d-]+(?:\s?\.[\p{L}\d-]+|\s\.\s[\p{L}\d-]+|\.\s(?:com|net|org|fr|ga)(?![\p{L}\d-])|\s+point\s+[\p{L}\d-]+)+/giu;
/** Ce qui ressemble à un numéro sans en être un : date, référence, montant. */
const A_GARDER = new RegExp(
  [
    '(?<!\\d)(?:0?[1-9]|[12]\\d|3[01])[/.-](?:0?[1-9]|1[0-2])[/.-](?:19|20)\\d{2}(?!\\d)',
    'BGN-\\d{4}-\\d{6}(?!\\d)',
    '(?<!\\d[\\s.]?)\\d{1,3}(?:[\\s.]\\d{3})+(?=\\s?(?:f\\s?cfa|xaf|francs?)(?!\\p{L}))',
  ].join('|'),
  'giu',
);
/** Caractère privé, jamais tapé : sépare les chiffres qui l'entourent. */
const REPERE = '\uE000';

/**
 * Retire les numéros de téléphone et les adresses email d'un texte (section 12).
 * Un numéro écrit en lettres passe : ce filtre décourage, il ne garantit rien.
 */
export function masquerCoordonnees(texte: string): { texte: string; masque: boolean } {
  const gardes: string[] = [];
  const garder = (morceau: string) => {
    gardes.push(morceau);
    return REPERE;
  };
  // NFKC ramène les chiffres « ０７７ » ou « ⁰⁷⁷ » à des chiffres ordinaires.
  const net = texte.normalize('NFKC').replaceAll(REPERE, '');
  const filtre = net
    .replace(EMAIL, MASQUE)
    .replace(A_GARDER, garder)
    .replace(NUMERO, MASQUE)
    .replaceAll(REPERE, () => gardes.shift() ?? '');
  const masque = filtre !== net;
  return { texte: masque ? filtre : texte, masque };
}
