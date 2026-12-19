import { TypeTarif } from '@bougna/shared';
import { verifierMontant } from './argent';
import { repartir, type Repartition } from './commission';
import { estWeekend, JOUR_MS, jourLocal, MINUTE_MS, type Periode, verifierPeriode } from './temps';

export interface Tarif {
  type: TypeTarif;
  prixJour: number;
  /** AAAA-MM-JJ, bornes incluses ; absentes = sans limite. */
  dateDebut?: string | null;
  dateFin?: string | null;
}

export interface LignePrix {
  jour: string;
  type: TypeTarif;
  prixJour: number;
}

export interface Prix extends Repartition {
  nbJours: number;
  detail: LignePrix[];
  montantLocation: number;
  montantOptions: number;
  montantTotal: number;
  tauxCommission: number;
}

/** Toute tranche de 24 h commencée est due : 26 h = 2 jours (10.2). */
export function calculerNbJours(periode: Periode): number {
  verifierPeriode(periode);
  return Math.ceil((periode.fin.getTime() - periode.debut.getTime()) / JOUR_MS);
}

/**
 * Jours entamés en plus lors de la restitution. Un retard strictement inférieur
 * à la tolérance n'en crée aucun. Informatif au MVP : rien n'est facturé.
 */
export function joursSupplementaires(
  periode: Periode,
  retour: Date,
  toleranceMinutes: number,
): number {
  const nbJours = calculerNbJours(periode);
  const retardMs = retour.getTime() - periode.fin.getTime();
  if (retardMs <= 0 || retardMs < toleranceMinutes * MINUTE_MS) return 0;
  return calculerNbJours({ debut: periode.debut, fin: retour }) - nbJours;
}

function couvre(tarif: Tarif, jour: string): boolean {
  if (tarif.type === TypeTarif.WEEKEND && !estWeekend(jour)) return false;
  return (!tarif.dateDebut || tarif.dateDebut <= jour) && (!tarif.dateFin || jour <= tarif.dateFin);
}

/** Du plus au moins spécifique : week-end daté, saison, week-end permanent, base. */
function specificite(tarif: Tarif): number {
  const estDate = Boolean(tarif.dateDebut ?? tarif.dateFin);
  if (tarif.type === TypeTarif.WEEKEND) return estDate ? 3 : 1;
  return tarif.type === TypeTarif.SAISON ? 2 : 0;
}

function etendue(tarif: Tarif): number {
  if (!tarif.dateDebut || !tarif.dateFin) return Infinity;
  return Date.parse(tarif.dateFin) - Date.parse(tarif.dateDebut);
}

/** À spécificité égale, la période la plus courte l'emporte. */
export function tarifDuJour(tarifs: readonly Tarif[], jour: string): Tarif {
  let choisi: Tarif | undefined;
  for (const tarif of tarifs) {
    if (!couvre(tarif, jour)) continue;
    const ecart = choisi ? specificite(tarif) - specificite(choisi) : 1;
    if (ecart > 0 || (ecart === 0 && choisi && etendue(tarif) < etendue(choisi))) choisi = tarif;
  }
  if (!choisi) throw new Error(`Aucun tarif applicable le ${jour}`);
  return choisi;
}

/**
 * Prix complet d'une location, calculé jour par jour (10.2). Chaque tranche de
 * 24 h prend le tarif du jour, à Libreville, où elle commence. La caution
 * n'entre jamais dans ce calcul.
 */
export function calculerPrix(entree: {
  periode: Periode;
  tarifs: readonly Tarif[];
  tauxCommission: number;
  montantOptions?: number;
}): Prix {
  const { periode, tarifs, tauxCommission, montantOptions = 0 } = entree;
  verifierMontant(montantOptions, 'montantOptions');

  const nbJours = calculerNbJours(periode);
  const detail = Array.from({ length: nbJours }, (_, i): LignePrix => {
    const jour = jourLocal(new Date(periode.debut.getTime() + i * JOUR_MS));
    const { type, prixJour } = tarifDuJour(tarifs, jour);
    verifierMontant(prixJour, 'prixJour');
    return { jour, type, prixJour };
  });

  const montantLocation = detail.reduce((somme, ligne) => somme + ligne.prixJour, 0);
  const montantTotal = montantLocation + montantOptions;
  return {
    nbJours,
    detail,
    montantLocation,
    montantOptions,
    montantTotal,
    tauxCommission,
    ...repartir(montantTotal, tauxCommission),
  };
}
