import { StatutReservation } from '@bougna/shared';
import { describe, expect, it } from 'vitest';
import {
  annulationAdmin,
  annulationClient,
  commissionReelle,
  montantAVerser,
  partRemboursee,
  penaliteLoueur,
  remboursementIntegral,
} from './annulation';
import { ajouterMinutes } from './temps';

const DEBUT = new Date('2027-01-10T09:00:00Z');
const politique = [
  { delaiMinHeures: 48, remboursementPct: 100 },
  { delaiMinHeures: 24, remboursementPct: 50 },
  { delaiMinHeures: 0, remboursementPct: 0 },
];
const annuler = (minutesAvant: number, montantTotal = 90_000) =>
  annulationClient({
    montantTotal,
    tauxCommission: 15,
    debut: DEBUT,
    maintenant: ajouterMinutes(DEBUT, -minutesAvant),
    politique,
  });

describe('annulation par le client (10.4)', () => {
  it('rembourse tout à 48 h ou plus', () => {
    const integral = { montantRembourse: 90_000, montantCommission: 0, montantLoueur: 0 };
    expect(annuler(72 * 60)).toMatchObject(integral);
    expect(annuler(48 * 60)).toMatchObject(integral);
  });
  it('rembourse la moitié entre 48 h et 24 h et partage le reste 85/15', () => {
    const moitie = {
      remboursementPct: 50,
      montantRembourse: 45_000,
      montantCommission: 6_750,
      montantLoueur: 38_250,
    };
    expect(annuler(48 * 60 - 1)).toEqual(moitie);
    expect(annuler(24 * 60)).toEqual(moitie);
  });
  it('ne rembourse rien à moins de 24 h ni en cas de non-présentation', () => {
    const rien = { montantRembourse: 0, montantCommission: 13_500, montantLoueur: 76_500 };
    expect(annuler(24 * 60 - 1)).toMatchObject(rien);
    expect(annuler(-120)).toMatchObject(rien);
  });
  it('répartit toujours exactement le montant payé', () => {
    for (const total of [1, 45_001, 99_999]) {
      const r = annuler(30 * 60, total);
      expect(r.montantRembourse + r.montantCommission + r.montantLoueur).toBe(total);
    }
  });
  it('échoue si aucun palier ne correspond', () => {
    expect(() =>
      annulationClient({
        montantTotal: 1_000,
        tauxCommission: 15,
        debut: DEBUT,
        maintenant: DEBUT,
        politique: [{ delaiMinHeures: 48, remboursementPct: 100 }],
      }),
    ).toThrow('ne couvre pas');
  });
});

describe('côté loueur', () => {
  it("rembourse tout en cas d'annulation, de refus ou d'expiration", () => {
    expect(remboursementIntegral(90_000)).toEqual({
      remboursementPct: 100,
      montantRembourse: 90_000,
      montantCommission: 0,
      montantLoueur: 0,
    });
  });
  it('avertit puis suspend au 3e cas', () => {
    expect([1, 2, 3, 4].map((n) => penaliteLoueur(n, 3))).toEqual([
      'AVERTISSEMENT',
      'AVERTISSEMENT',
      'SUSPENSION',
      'SUSPENSION',
    ]);
  });
});

describe('montant à verser (10.5)', () => {
  it.each(Object.values(StatutReservation))('statut %s', (statut) => {
    const prisEnCharge = statut === 'EN_COURS' || statut === 'TERMINEE';
    expect(montantAVerser({ statut, montantLoueur: 76_500 })).toBe(prisEnCharge ? 76_500 : 0);
  });
  it('verse la part conservée après une annulation tardive du client', () => {
    expect(
      montantAVerser({
        statut: 'ANNULEE_CLIENT',
        montantLoueur: 76_500,
        partLoueurAnnulation: 38_250,
      }),
    ).toBe(38_250);
  });
});

describe('annulationAdmin', () => {
  const annuler = (remboursementPct: number) =>
    annulationAdmin({ montantTotal: 90_000, tauxCommission: 15, remboursementPct });
  it('partage la part conservée entre le loueur et Bougna', () => {
    expect(annuler(100)).toMatchObject({ montantRembourse: 90_000, montantLoueur: 0 });
    expect(annuler(0)).toMatchObject({
      montantRembourse: 0,
      montantLoueur: 76_500,
      montantCommission: 13_500,
    });
    expect(annuler(30)).toMatchObject({ montantRembourse: 27_000, montantLoueur: 53_550 });
  });
  it('donne au loueur la part prévue', () => {
    const statut = 'ANNULEE_ADMIN' as const;
    expect(montantAVerser({ statut, montantLoueur: 76_500, partLoueurAnnulation: 53_550 })).toBe(
      53_550,
    );
  });
});

describe('commissionReelle', () => {
  const calculer = (
    statut: StatutReservation,
    montantRembourse: number | null = null,
    partLoueurAnnulation: number | null = null,
  ) =>
    commissionReelle({
      statut,
      montantTotal: 90_000,
      montantCommission: 13_500,
      montantRembourse,
      partLoueurAnnulation,
    });
  it.each(['CONFIRMEE', 'EN_COURS', 'TERMINEE'] as const)('%s : commission prévue', (statut) => {
    expect(calculer(statut)).toBe(13_500);
  });
  it.each(['EN_ATTENTE_PAIEMENT', 'EN_ATTENTE_LOUEUR', 'EN_LITIGE'] as const)(
    '%s : pas encore connue',
    (statut) => {
      expect(calculer(statut)).toBeNull();
    },
  );
  it('suit la part gardée après une annulation', () => {
    expect(calculer('ANNULEE_CLIENT', 0, 76_500)).toBe(13_500);
    expect(calculer('ANNULEE_CLIENT', 45_000, 38_250)).toBe(6_750);
    expect(calculer('ANNULEE_ADMIN', 90_000, 0)).toBe(0);
    expect(calculer('ANNULEE_LOUEUR', 90_000, 0)).toBe(0);
    expect(calculer('REFUSEE', 90_000, 0)).toBe(0);
  });
  it('est nulle pour une réservation expirée sans paiement', () => {
    expect(calculer('EXPIREE')).toBe(0);
  });
});

describe('partRemboursee', () => {
  it('retrouve le pourcentage figé, même arrondi', () => {
    expect(partRemboursee(90_000, null)).toBeNull();
    expect(partRemboursee(90_000, 0)).toBe(0);
    expect(partRemboursee(45_003, 22_502)).toBe(50);
    expect(partRemboursee(90_000, 90_000)).toBe(100);
  });
});
