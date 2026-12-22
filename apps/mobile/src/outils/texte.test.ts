import { describe, expect, it } from 'vitest';
import { afficherTelephone, simplifier } from './texte';

describe('texte', () => {
  it('espace un numéro gabonais', () => {
    expect(afficherTelephone('+24177000001')).toBe('+241 77 00 00 01');
  });
});

describe('simplifier', () => {
  it.each([
    ['Citroën', 'citroen'],
    ['Nzeng-Ayong', 'nzeng ayong'],
    ['PK 5', 'pk5'],
    ['Derrière l’Hôpital', "derriere l'hopital"],
  ])('rapproche « %s » de « %s »', (nom, saisie) => {
    expect(simplifier(nom)).toBe(simplifier(saisie));
  });
});
