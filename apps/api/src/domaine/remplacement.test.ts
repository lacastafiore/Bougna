import { describe, expect, it } from 'vitest';
import { echeanceRemplacement, fourchettePrix } from './remplacement';

const regles = { 'remplacement.delai_minutes': 180, 'reservation.prevenance_minutes': 120 };
const maintenant = new Date('2027-01-10T08:00:00Z');
const echeance = (depart: string, proposeParLoueur = false) =>
  echeanceRemplacement({ dateDebut: new Date(depart), proposeParLoueur }, maintenant, regles);

describe('echeanceRemplacement', () => {
  it('laisse 3 h au client', () => {
    expect(echeance('2027-01-12T08:00:00Z')).toEqual(new Date('2027-01-10T11:00:00Z'));
  });

  it("s'arrête au départ pour le véhicule proposé par le loueur", () => {
    expect(echeance('2027-01-10T10:00:00Z', true)).toEqual(new Date('2027-01-10T10:00:00Z'));
  });

  it('laisse aux autres loueurs le temps de se préparer', () => {
    expect(echeance('2027-01-10T12:00:00Z')).toEqual(new Date('2027-01-10T10:00:00Z'));
    expect(echeance('2027-01-10T10:00:00Z')).toBeNull();
  });

  it('ne propose rien une fois la date de départ passée', () => {
    expect(echeance('2027-01-10T08:00:00Z', true)).toBeNull();
    expect(echeance('2027-01-09T08:00:00Z', true)).toBeNull();
  });
});

describe('fourchettePrix', () => {
  it('encadre le prix par jour', () => {
    expect(fourchettePrix(45_000, 30)).toEqual({ min: 31_500, max: 58_500 });
    expect(fourchettePrix(45_000, 0)).toEqual({ min: 45_000, max: 45_000 });
  });
});
