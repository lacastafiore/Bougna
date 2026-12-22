import { describe, expect, it } from 'vitest';
import { DOCUMENTS_VEHICULE } from './comptes';
import { etatVidange, schemaEtatDepart } from './etat-des-lieux';

const etat = {
  papiers: [...DOCUMENTS_VEHICULE],
  accessoires: ['CRIC'],
  equipements: [],
  defauts: false,
  kilometrage: 42_000,
  niveauCarburant: 75,
  prochaineVidangeKm: 45_000,
};

describe('état des lieux de départ', () => {
  it('exige tous les papiers, mais accepte un accessoire absent', () => {
    expect(schemaEtatDepart.safeParse(etat).success).toBe(true);
    expect(schemaEtatDepart.safeParse({ ...etat, accessoires: [] }).success).toBe(true);
    const sansAssurance = DOCUMENTS_VEHICULE.filter((papier) => papier !== 'ASSURANCE');
    expect(schemaEtatDepart.safeParse({ ...etat, papiers: sansAssurance }).success).toBe(false);
  });

  it.each(['kilometrage', 'niveauCarburant', 'defauts'])('exige %s', (champ) => {
    expect(schemaEtatDepart.safeParse({ ...etat, [champ]: undefined }).success).toBe(false);
  });
});

describe('etatVidange', () => {
  it.each([
    [45_000, { reste: 3_000, alerte: null }],
    [43_000, { reste: 1_000, alerte: 'PROCHE' }],
    [42_000, { reste: 0, alerte: 'DEPASSEE' }],
    [41_500, { reste: -500, alerte: 'DEPASSEE' }],
  ])('vidange à %i km', (vidange, attendu) => {
    expect(etatVidange(42_000, vidange, 1_000)).toEqual(attendu);
  });
});
