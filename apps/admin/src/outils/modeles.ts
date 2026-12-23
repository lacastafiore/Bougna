import type { ReponseModele } from '@bougna/shared';

type Ligne = [ReponseModele, ...ReponseModele[]];

/** Les deux textes d'un événement sur une ligne, rangés par rubrique, dans l'ordre reçu. */
export function grouperModeles(modeles: readonly ReponseModele[]): [string, Ligne[]][] {
  const groupes = new Map<string, Map<string, Ligne>>();
  for (const modele of modeles) {
    const lignes = groupes.get(modele.groupe) ?? new Map<string, Ligne>();
    groupes.set(modele.groupe, lignes);
    const ligne = lignes.get(modele.evenement);
    if (ligne) ligne.push(modele);
    else lignes.set(modele.evenement, [modele]);
  }
  return [...groupes].map(([groupe, lignes]) => [groupe, [...lignes.values()]]);
}

export const estModifie = ({ titre, contenu, origine }: ReponseModele): boolean =>
  origine !== null && (titre !== origine.titre || contenu !== origine.contenu);
