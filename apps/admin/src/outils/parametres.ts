import {
  type CleParametre,
  type ReponseParametre,
  schemaParametres,
  schemaPolitiqueAnnulation,
  TypeParametre,
} from '@bougna/shared';

/** Regroupement des réglages, d'après le début de leur clé. */
export const GROUPES = {
  argent: ['commission', 'paiement', 'versement'],
  reservation: [
    'reservation',
    'annulation',
    'absence',
    'remplacement',
    'recherche',
    'similaires',
    'avis',
    'messagerie',
  ],
  comptes: ['loueur', 'conducteur', 'annonce', 'kyc', 'document', 'sanction'],
  contact: ['contact', 'cgu'],
  sms: ['otp'],
} as const;
export type Groupe = keyof typeof GROUPES | 'autres';

const groupeDe = (cle: string): Groupe => {
  const prefixe = cle.split('.')[0];
  const trouve = Object.entries(GROUPES).find(([, debuts]) =>
    (debuts as readonly (string | undefined)[]).includes(prefixe),
  );
  return (trouve?.[0] as Groupe | undefined) ?? 'autres';
};

/** Un réglage ajouté plus tard, encore inconnu ici, reste visible dans « autres ». */
export function grouper(parametres: ReponseParametre[]): [Groupe, ReponseParametre[]][] {
  return ([...Object.keys(GROUPES), 'autres'] as Groupe[])
    .map((groupe): [Groupe, ReponseParametre[]] => [
      groupe,
      parametres.filter(({ cle }) => groupeDe(cle) === groupe),
    ])
    .filter(([, lignes]) => lignes.length > 0);
}

export interface Palier {
  heures: string;
  part: string;
}

export const lirePaliers = (valeur: string): Palier[] =>
  schemaPolitiqueAnnulation
    .parse(JSON.parse(valeur))
    .map(({ delaiMinHeures, remboursementPct }) => ({
      heures: String(delaiMinHeures),
      part: String(remboursementPct),
    }));

const entier = (texte: string) => (/^\d+$/.test(texte.trim()) ? Number(texte) : Number.NaN);

/** Les paliers sont remis dans l'ordre : l'administrateur les ajoute où il veut. */
export const ecrirePaliers = (paliers: Palier[]): string =>
  JSON.stringify(
    paliers
      .map(({ heures, part }) => ({
        delaiMinHeures: entier(heures),
        remboursementPct: entier(part),
      }))
      .sort((a, b) => b.delaiMinHeures - a.delaiMinHeures),
  );

/** Valeur à montrer dans le champ de saisie. */
export function presenterValeur({ type, valeur }: ReponseParametre): string {
  if (type === TypeParametre.DECIMAL) return valeur.replace('.', ',');
  if (type !== TypeParametre.JSON) return valeur;
  const lue: unknown = JSON.parse(valeur);
  return Array.isArray(lue) && lue.every((v) => typeof v === 'number') ? lue.join(', ') : valeur;
}

/** Valeur à enregistrer, ou undefined si elle est refusée. L'API refait le contrôle. */
export function lireSaisie({ cle, type }: ReponseParametre, saisie: string): string | undefined {
  const texte = saisie.trim();
  let valeur: unknown = texte;
  let ecrite = texte;
  if (type === TypeParametre.ENTIER || type === TypeParametre.DECIMAL) {
    ecrite = texte.replace(',', '.');
    valeur = ecrite === '' ? Number.NaN : Number(ecrite);
  } else if (type === TypeParametre.JSON) {
    try {
      valeur = JSON.parse(/^[\d\s,]*$/.test(texte) ? `[${texte}]` : texte);
    } catch {
      return undefined;
    }
    ecrite = JSON.stringify(valeur);
  } else if (type === TypeParametre.BOOLEEN) {
    valeur = texte === 'true';
  }
  const schema = schemaParametres.shape[cle as CleParametre];
  return !schema || schema.safeParse(valeur).success ? ecrite : undefined;
}
