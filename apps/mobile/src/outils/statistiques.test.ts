import { describe, expect, it } from 'vitest';
import { formaterMontantCourt } from './montants';
import { formaterEvolution, hauteurBarre, moisDemande } from './statistiques';

describe('statistiques', () => {
  it.each([
    ['2026-11', '2026-11'],
    ['2026-12', '2026-12'],
    ['2027-01', '2026-12'],
    ['2026-13', '2026-12'],
    ['x', '2026-12'],
    [undefined, '2026-12'],
  ])('mois demandé %s : %s', (demande, attendu) => {
    expect(moisDemande(demande, '2026-12')).toBe(attendu);
  });

  it('écrit toujours le signe de l’évolution', () => {
    expect([12, -20, 0].map(formaterEvolution)).toEqual(['+12', '−20', '0']);
  });

  it('garde visible une petite barre', () => {
    expect(hauteurBarre(50, 100)).toBe(0.5);
    expect(hauteurBarre(1, 1000)).toBe(0.03);
    expect(hauteurBarre(0, 100)).toBe(0);
    expect(hauteurBarre(0, 0)).toBe(0);
  });

  it.each([
    [0, '0'],
    [850, '850'],
    [85_000, '85\u00a0k'],
    [999_600, '1\u00a0M'],
    [1_250_000, '1,3\u00a0M'],
  ])('abrège %i en %s', (montant, attendu) => {
    expect(formaterMontantCourt(montant)).toBe(attendu);
  });
});
