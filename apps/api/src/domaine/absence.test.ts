import { describe, expect, it } from 'vitest';
import { absenceDecidable, debutDeclaration } from './absence';
import { ajouterMinutes } from './temps';

const DEPART = new Date('2027-01-10T09:00:00Z');

describe('client absent', () => {
  it('se signale 2 h après le départ prévu', () => {
    const debut = debutDeclaration(DEPART, { 'absence.declaration_minutes': 120 });
    expect(debut).toEqual(new Date('2027-01-10T11:00:00Z'));
  });
  it('se décide après la réponse du client, ou à la fin de son délai', () => {
    const repondreAvant = ajouterMinutes(DEPART, 300);
    const avant = ajouterMinutes(repondreAvant, -1);
    expect(absenceDecidable({ repondueLe: null, repondreAvant }, avant)).toBe(false);
    expect(absenceDecidable({ repondueLe: null, repondreAvant }, repondreAvant)).toBe(true);
    expect(absenceDecidable({ repondueLe: DEPART, repondreAvant }, avant)).toBe(true);
  });
});
