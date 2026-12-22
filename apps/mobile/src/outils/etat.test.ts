import type { ReponseEtatDesLieux } from '@bougna/shared';
import { describe, expect, it } from 'vitest';
import { basculer, lireSaisie } from './etat';

const etat = {
  type: 'DEPART',
  controles: [
    { groupe: 'PAPIERS', code: 'CARTE_GRISE', libelle: null, present: true },
    { groupe: 'SECURITE', code: 'CRIC', libelle: null, present: false },
    { groupe: 'EQUIPEMENTS', code: 'e1', libelle: 'Sièges enfant', present: true },
  ],
  defauts: true,
  kilometrage: 42_000,
  niveauCarburant: 75,
  prochaineVidangeKm: null,
  remarques: null,
} as unknown as ReponseEtatDesLieux;

describe('saisie de l’état des lieux', () => {
  it('ne coche rien d’avance', () => {
    expect(lireSaisie(undefined)).toMatchObject({
      papiers: [],
      accessoires: [],
      equipements: [],
      defauts: undefined,
      niveau: undefined,
      kilometrage: '',
    });
  });

  it('reprend ce que le loueur avait confirmé', () => {
    expect(lireSaisie(etat)).toEqual({
      papiers: ['CARTE_GRISE'],
      accessoires: [],
      equipements: ['e1'],
      defauts: 'oui',
      kilometrage: '42000',
      niveau: '75',
      prochaineVidangeKm: '',
      remarques: '',
    });
  });

  it('coche et décoche sans doublon', () => {
    expect(basculer(['a', 'b'], 'a', true)).toEqual(['b', 'a']);
    expect(basculer(['a', 'b'], 'a', false)).toEqual(['b']);
  });
});
