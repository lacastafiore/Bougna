import { describe, expect, it } from 'vitest';
import { pourcentage } from './argent';
import { repartir, tauxApplicable } from './commission';
import {
  calculerNbJours,
  calculerPrix,
  joursSupplementaires,
  type Tarif,
  tarifDuJour,
} from './prix';
import { ajouterMinutes } from './temps';

// Lundi 11 janvier 2027, 10 h à Libreville
const DEBUT = new Date('2027-01-11T09:00:00Z');
const location = (heures: number, debut = DEBUT) => ({
  debut,
  fin: ajouterMinutes(debut, heures * 60),
});
const BASE: Tarif = { type: 'BASE', prixJour: 45_000 };

describe('jours facturés (10.2)', () => {
  it.each([
    [1, 1],
    [24, 1],
    [24.5, 2],
    [26, 2],
    [48, 2],
    [720, 30],
  ])('%s h = %s jour(s)', (heures, jours) => expect(calculerNbJours(location(heures))).toBe(jours));
  it('refuse une période vide ou inversée', () => {
    expect(() => calculerNbJours(location(0))).toThrow(RangeError);
    expect(() => calculerNbJours(location(-5))).toThrow(RangeError);
  });
});

describe('tolérance à la restitution (10.2)', () => {
  const retour = (minutes: number, heures = 48) =>
    joursSupplementaires(location(heures), ajouterMinutes(location(heures).fin, minutes), 60);
  it("aucun jour de plus en avance ou avec moins d'une heure de retard", () => {
    expect(retour(-30)).toBe(0);
    expect(retour(0)).toBe(0);
    expect(retour(59)).toBe(0);
  });
  it('un jour de plus dès une heure de retard', () => {
    expect(retour(60)).toBe(1);
    expect(retour(25 * 60)).toBe(2);
  });
  it('rien de plus si le retard reste dans une tranche déjà facturée', () => {
    expect(retour(4 * 60, 26)).toBe(0);
  });
});

describe('tarif du jour', () => {
  const SAISON: Tarif = {
    type: 'SAISON',
    prixJour: 60_000,
    dateDebut: '2027-01-01',
    dateFin: '2027-01-31',
  };
  const WEEKEND: Tarif = { type: 'WEEKEND', prixJour: 50_000 };
  const prix = (tarifs: Tarif[], jour: string) => tarifDuJour(tarifs, jour).prixJour;

  it('prend le tarif de base à défaut', () => {
    expect(prix([BASE, WEEKEND], '2027-01-11')).toBe(45_000);
  });
  it('applique le week-end le samedi et le dimanche seulement', () => {
    expect(prix([WEEKEND, BASE], '2027-02-05')).toBe(45_000);
    expect(prix([WEEKEND, BASE], '2027-02-06')).toBe(50_000);
    expect(prix([WEEKEND, BASE], '2027-02-07')).toBe(50_000);
  });
  it('inclut les deux bornes de la saison', () => {
    expect(prix([BASE, SAISON], '2026-12-31')).toBe(45_000);
    expect(prix([BASE, SAISON], '2027-01-01')).toBe(60_000);
    expect(prix([BASE, SAISON], '2027-01-31')).toBe(60_000);
    expect(prix([BASE, SAISON], '2027-02-01')).toBe(45_000);
  });
  it('prend le plus spécifique : week-end daté, puis saison, puis week-end', () => {
    const weekendDate: Tarif = { ...SAISON, type: 'WEEKEND', prixJour: 70_000 };
    expect(prix([BASE, WEEKEND, SAISON], '2027-01-16')).toBe(60_000);
    expect(prix([BASE, WEEKEND, SAISON, weekendDate], '2027-01-16')).toBe(70_000);
  });
  it('entre deux saisons, prend la plus courte, quel que soit leur ordre', () => {
    const fetes = { ...SAISON, dateFin: '2027-01-03', prixJour: 80_000 };
    expect(prix([SAISON, fetes], '2027-01-02')).toBe(80_000);
    expect(prix([fetes, SAISON], '2027-01-02')).toBe(80_000);
  });
  it('échoue sans tarif applicable', () => {
    expect(() => tarifDuJour([SAISON], '2027-03-01')).toThrow('Aucun tarif');
  });
});

describe('prix complet', () => {
  it("reprend l'exemple des maquettes : 45 000 × 2 jours", () => {
    expect(
      calculerPrix({ periode: location(48), tarifs: [BASE], tauxCommission: 15 }),
    ).toMatchObject({
      nbJours: 2,
      montantLocation: 90_000,
      montantOptions: 0,
      montantTotal: 90_000,
      montantCommission: 13_500,
      montantLoueur: 76_500,
    });
  });
  it('mélange les tarifs jour par jour et ajoute les options', () => {
    const vendredi = new Date('2027-02-05T09:00:00Z');
    const prix = calculerPrix({
      periode: location(72, vendredi),
      tarifs: [BASE, { type: 'WEEKEND', prixJour: 50_000 }],
      tauxCommission: 15,
      montantOptions: 5_000,
    });
    expect(prix.detail.map((l) => l.prixJour)).toEqual([45_000, 50_000, 50_000]);
    expect(prix.montantTotal).toBe(150_000);
  });
  it("utilise le jour de Libreville, pas celui de l'UTC (RG-06)", () => {
    // Vendredi 23 h 30 UTC = samedi 0 h 30 à Libreville
    const prix = calculerPrix({
      periode: location(24, new Date('2027-02-05T23:30:00Z')),
      tarifs: [BASE, { type: 'WEEKEND', prixJour: 50_000 }],
      tauxCommission: 15,
    });
    expect(prix.detail).toEqual([{ jour: '2027-02-06', type: 'WEEKEND', prixJour: 50_000 }]);
  });
  it('refuse un montant décimal ou négatif', () => {
    const calcul = (prixJour: number, montantOptions = 0) =>
      calculerPrix({
        periode: location(24),
        tarifs: [{ type: 'BASE', prixJour }],
        tauxCommission: 15,
        montantOptions,
      });
    expect(() => calcul(100.5)).toThrow(RangeError);
    expect(() => calcul(100, -1)).toThrow(RangeError);
  });
});

describe('commission', () => {
  it('arrondit au franc et conserve toujours le total', () => {
    expect(repartir(45_003, 15)).toEqual({ montantCommission: 6_750, montantLoueur: 38_253 });
    for (const taux of [0, 7.25, 12.5, 15, 33.33, 100]) {
      for (const montant of [0, 1, 3, 99_999, 1_234_567]) {
        const { montantCommission, montantLoueur } = repartir(montant, taux);
        expect(montantCommission + montantLoueur).toBe(montant);
        expect(Number.isInteger(montantCommission)).toBe(true);
      }
    }
  });
  it('arrondit la demie au franc supérieur malgré la virgule flottante', () => {
    // 100 × 1,15 % = 1,15 → 1 ; 1 000 × 1,15 % = 11,5 → 12
    expect(pourcentage(100, 1.15)).toBe(1);
    expect(pourcentage(1_000, 1.15)).toBe(12);
  });
  it("le taux du loueur l'emporte, même à 0", () => {
    expect(tauxApplicable(15)).toBe(15);
    expect(tauxApplicable(15, null)).toBe(15);
    expect(tauxApplicable(15, 10)).toBe(10);
    expect(tauxApplicable(15, 0)).toBe(0);
  });
  it('refuse un taux hors de 0 à 100', () => {
    expect(() => repartir(1_000, 101)).toThrow(RangeError);
    expect(() => repartir(1_000, -1)).toThrow(RangeError);
    expect(() => repartir(1_000, Number.NaN)).toThrow(RangeError);
  });
});
