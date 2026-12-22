import type {
  AccessoireSecurite,
  Controle,
  GroupeControle,
  ReponseEtatDesLieux,
  ReponseReservation,
} from '@bougna/shared';
import type { TypeDocumentVehicule } from './annonce';

export const NIVEAUX = ['0', '25', '50', '75', '100'] as const;
export type Niveau = (typeof NIVEAUX)[number];

export const trouverEtat = (
  { etatsDesLieux }: Pick<ReponseReservation, 'etatsDesLieux'>,
  type: ReponseEtatDesLieux['type'],
): ReponseEtatDesLieux | undefined => etatsDesLieux.find((etat) => etat.type === type);

/** Saisie du loueur, telle qu'elle est à l'écran. */
export type SaisieDepart = {
  papiers: TypeDocumentVehicule[];
  accessoires: AccessoireSecurite[];
  equipements: string[];
  defauts: 'non' | 'oui' | undefined;
  kilometrage: string;
  niveau: Niveau | undefined;
  prochaineVidangeKm: string;
  remarques: string;
};

const texte = (nombre: number | null | undefined) => (nombre == null ? '' : String(nombre));

/** Rien n'est coché d'avance, sauf ce que le loueur avait déjà confirmé. */
export function lireSaisie(etat: ReponseEtatDesLieux | undefined): SaisieDepart {
  const presents = (groupe: GroupeControle) =>
    (etat?.controles ?? []).filter((c) => c.groupe === groupe && c.present).map(({ code }) => code);
  return {
    papiers: presents('PAPIERS') as TypeDocumentVehicule[],
    accessoires: presents('SECURITE') as AccessoireSecurite[],
    equipements: presents('EQUIPEMENTS'),
    defauts: etat?.defauts == null ? undefined : etat.defauts ? 'oui' : 'non',
    kilometrage: texte(etat?.kilometrage),
    niveau: NIVEAUX.find((niveau) => niveau === texte(etat?.niveauCarburant)),
    prochaineVidangeKm: texte(etat?.prochaineVidangeKm),
    remarques: etat?.remarques ?? '',
  };
}

export const controlesDe = (etat: ReponseEtatDesLieux, groupe: GroupeControle): Controle[] =>
  etat.controles.filter((controle) => controle.groupe === groupe);

export const basculer = <T>(liste: readonly T[], valeur: T, present: boolean): T[] => [
  ...liste.filter((autre) => autre !== valeur),
  ...(present ? [valeur] : []),
];

/** Saisie non envoyée : quitter la page pour vérifier un point ne l'efface pas. */
export const brouillons = new Map<string, SaisieDepart>();
