import { StatutReservation } from '@bougna/shared';
import { describe, expect, it } from 'vitest';
import {
  annulationAdmin,
  annulationClient,
  chiffrerConditions,
  commissionReelle,
  montantAVerser,
  partRemboursee,
  penaliteLoueur,
  plafonnerRetenue,
  remboursementIntegral,
} from './annulation';
import { ajouterMinutes } from './temps';

const DEBUT = new Date('2027-01-10T09:00:00Z');
const politique = [
  { delaiMinHeures: 48, remboursementPct: 100 },
  { delaiMinHeures: 24, remboursementPct: 50 },
  { delaiMinHeures: 0, remboursementPct: 0 },
];
const annuler = (
  minutesAvant: number,
  montantTotal = 90_000,
  plafondRetenue: number | null = null,
) =>
  annulationClient({
    montantTotal,
    tauxCommission: 15,
    debut: DEBUT,
    maintenant: ajouterMinutes(DEBUT, -minutesAvant),
    politique,
    plafondRetenue,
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
  it('ne retient jamais plus que le plafond', () => {
    // 7 jours à 40 000 : 2 jours retenus.
    expect(annuler(-120, 280_000, 80_000)).toEqual({
      remboursementPct: 71,
      montantRembourse: 200_000,
      montantCommission: 12_000,
      montantLoueur: 68_000,
    });
    expect(annuler(30 * 60, 280_000, 80_000)).toMatchObject({ montantRembourse: 200_000 });
    // Le pourcentage reste plus favorable quand il retient moins.
    expect(annuler(30 * 60, 120_000, 80_000)).toMatchObject({ montantRembourse: 60_000 });
    expect(annuler(72 * 60, 280_000, 80_000)).toMatchObject({ montantRembourse: 280_000 });
  });
  it('fixe le plafond selon la durée', () => {
    const regles = {
      'annulation.jours_retenus_max': 2,
      'annulation.courte_location_jours': 2,
      'annulation.jours_retenus_max_courte': 1,
    };
    const plafond = (nbJours: number) =>
      plafonnerRetenue({ montantTotal: nbJours * 40_000, nbJours }, regles);
    expect([1, 2, 3, 7].map(plafond)).toEqual([40_000, 40_000, 80_000, 80_000]);
    expect(plafonnerRetenue({ montantTotal: 100_000, nbJours: 3 }, regles)).toBe(66_667);
  });
  it('chiffre chaque palier pour le client', () => {
    const montants = (plafondRetenue: number | null) =>
      chiffrerConditions(politique, { montantTotal: 280_000, plafondRetenue }).map(
        ({ montantRetenu }) => montantRetenu,
      );
    expect(montants(80_000)).toEqual([0, 80_000, 80_000]);
    expect(montants(null)).toEqual([0, 140_000, 280_000]);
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
        plafondRetenue: null,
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
