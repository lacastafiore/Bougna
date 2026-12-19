import { StatutReservation } from '@bougna/shared';
import { ajouterMinutes, HEURE_MS, JOUR_MS, type Periode, verifierPeriode } from './temps';

/**
 * Statuts qui occupent le véhicule. Liste identique à celle de la contrainte
 * d'exclusion reservation_sans_chevauchement (vérifié par un test).
 */
export const STATUTS_BLOQUANTS: readonly StatutReservation[] = [
  StatutReservation.EN_ATTENTE_PAIEMENT,
  StatutReservation.EN_ATTENTE_LOUEUR,
  StatutReservation.CONFIRMEE,
  StatutReservation.EN_COURS,
  StatutReservation.EN_LITIGE,
];

export interface ReservationExistante {
  statut: StatutReservation;
  debut: Date;
  /** Fin + tampon, figée à la création. */
  finBloquee: Date;
  /** Limite de paiement, pour EN_ATTENTE_PAIEMENT. */
  expireLe?: Date | null;
}

export type MotifPeriode = 'DUREE_TROP_COURTE' | 'DUREE_TROP_LONGUE' | 'PREVENANCE_INSUFFISANTE';

/** RG-02 : deux périodes qui se touchent ne se chevauchent pas. */
export function seChevauchent(a: Periode, b: Periode): boolean {
  return a.debut.getTime() < b.fin.getTime() && b.debut.getTime() < a.fin.getTime();
}

/** Fin de location + délai de préparation du véhicule (RG-02). */
export function calculerFinBloquee(fin: Date, tamponMinutes: number): Date {
  return ajouterMinutes(fin, tamponMinutes);
}

/** RG-05 : délai de paiement écoulé, le créneau est à libérer. */
export function estPaiementEchu(
  reservation: Pick<ReservationExistante, 'statut' | 'expireLe'>,
  maintenant: Date,
): boolean {
  return (
    reservation.statut === StatutReservation.EN_ATTENTE_PAIEMENT &&
    reservation.expireLe != null &&
    reservation.expireLe.getTime() <= maintenant.getTime()
  );
}

/**
 * RG-01 et RG-02. Le tampon sépare deux locations ; il ne s'applique pas aux
 * blocages du loueur, qui choisit lui-même leurs bornes.
 */
export function estDisponible(entree: {
  periode: Periode;
  tamponMinutes: number;
  reservations: readonly ReservationExistante[];
  blocages: readonly Periode[];
  maintenant: Date;
}): boolean {
  const { periode, tamponMinutes, reservations, blocages, maintenant } = entree;
  verifierPeriode(periode);
  const occupation = {
    debut: periode.debut,
    fin: calculerFinBloquee(periode.fin, tamponMinutes),
  };

  const reservee = reservations.some(
    (r) =>
      STATUTS_BLOQUANTS.includes(r.statut) &&
      !estPaiementEchu(r, maintenant) &&
      seChevauchent(occupation, { debut: r.debut, fin: r.finBloquee }),
  );
  return !reservee && !blocages.some((blocage) => seChevauchent(periode, blocage));
}

/**
 * Réunit les périodes qui se chevauchent ou se touchent. Le calendrier public ne
 * révèle ainsi ni le nombre de réservations, ni ce qui est un blocage.
 */
export function fusionnerPeriodes(periodes: readonly Periode[]): Periode[] {
  const fusion: Periode[] = [];
  for (const { debut, fin } of [...periodes].sort((a, b) => +a.debut - +b.debut)) {
    const derniere = fusion.at(-1);
    if (derniere && debut <= derniere.fin) {
      if (fin > derniere.fin) derniere.fin = fin;
    } else {
      fusion.push({ debut, fin });
    }
  }
  return fusion;
}

/** RG-03 : liste des règles non respectées, vide si la période est valide. */
export function controlerPeriode(
  periode: Periode,
  maintenant: Date,
  regles: { dureeMinHeures: number; dureeMaxJours: number; prevenanceMinutes: number },
): MotifPeriode[] {
  verifierPeriode(periode);
  const dureeMs = periode.fin.getTime() - periode.debut.getTime();
  const motifs: MotifPeriode[] = [];
  if (dureeMs < regles.dureeMinHeures * HEURE_MS) motifs.push('DUREE_TROP_COURTE');
  if (dureeMs > regles.dureeMaxJours * JOUR_MS) motifs.push('DUREE_TROP_LONGUE');
  if (periode.debut < ajouterMinutes(maintenant, regles.prevenanceMinutes)) {
    motifs.push('PREVENANCE_INSUFFISANTE');
  }
  return motifs;
}
