/** Contenu d'un relevé mensuel, prêt à être dessiné. Jamais le nom d'un client. */
export interface Releve {
  mois: string;
  loueur: string;
  etabliLe: Date;
  locations: LigneLocation[];
  versements: LigneVersement[];
}

export interface LigneLocation {
  reference: string;
  vehicule: string;
  debut: Date;
  fin: Date;
  /** « Annulation par le client », par exemple ; null pour une location. */
  annulation: string | null;
  /** Payé par le client, remboursements déduits. */
  montant: number;
  commission: number;
  net: number;
}

export interface LigneVersement {
  date: Date;
  moyen: string;
  references: string[];
  montant: number;
}

export function totaux({ locations, versements }: Pick<Releve, 'locations' | 'versements'>) {
  const somme = (montants: number[]) => montants.reduce((total, montant) => total + montant, 0);
  return {
    montant: somme(locations.map((l) => l.montant)),
    commission: somme(locations.map((l) => l.commission)),
    net: somme(locations.map((l) => l.net)),
    verse: somme(versements.map((v) => v.montant)),
  };
}

export const nomFichier = (mois: string) => `releve-bougna-${mois}.pdf`;
