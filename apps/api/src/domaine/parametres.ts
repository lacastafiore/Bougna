import { type Parametres, schemaParametres, TypeParametre } from '@bougna/shared';
import { z } from 'zod';

export interface LigneParametre {
  cle: string;
  valeur: string;
  type: TypeParametre;
}

function convertir({ cle, valeur, type }: LigneParametre): unknown {
  switch (type) {
    case TypeParametre.ENTIER:
    case TypeParametre.DECIMAL:
      // Number('') vaut 0 : une valeur vide doit être refusée, pas devenir 0.
      return valeur.trim() === '' ? Number.NaN : Number(valeur);
    case TypeParametre.BOOLEEN:
      return valeur === 'true' ? true : valeur === 'false' ? false : valeur;
    case TypeParametre.JSON:
      try {
        return JSON.parse(valeur);
      } catch {
        throw new Error(`Paramètre ${cle} : JSON invalide`);
      }
    case TypeParametre.TEXTE:
      return valeur;
  }
}

/**
 * Convertit les lignes de la table parametre en valeurs typées. Une clé absente
 * ou invalide lève une erreur : aucune valeur de repli n'est cachée dans le code.
 */
export function lireParametres(lignes: readonly LigneParametre[]): Parametres {
  const valeurs = Object.fromEntries(lignes.map((ligne) => [ligne.cle, convertir(ligne)]));
  const resultat = schemaParametres.safeParse(valeurs);
  if (!resultat.success) {
    throw new Error(`Paramètres métier invalides :\n${z.prettifyError(resultat.error)}`);
  }
  return resultat.data;
}
