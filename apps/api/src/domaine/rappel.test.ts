import { describe, expect, it } from 'vitest';
import { rappelDu } from './rappel';

const echeance = new Date('2027-01-10T09:00:00Z');
const AVANCES = [1440, 120];
const a = (heure: string) => new Date(`2027-01-${heure}:00Z`);
const situation = (dernier: string | null = null, connu: string | null = '01T09:00') => ({
  echeance,
  dernierRappelLe: dernier ? a(dernier) : null,
  connuLe: connu ? a(connu) : null,
});

describe('rappelDu', () => {
  it.each([
    ['trop tôt', '09T08:59', null, null],
    ['la veille', '09T09:00', null, '09T09:00'],
    ['veille déjà envoyée', '09T12:00', '09T09:00', null],
    ['deux heures avant', '10T07:00', '09T09:00', '10T07:00'],
    ['deux heures avant, déjà envoyé', '10T08:00', '10T07:00', null],
    ['après une panne : le plus proche seulement', '10T07:30', null, '10T07:00'],
    ['échéance passée', '10T09:00', null, null],
  ])('%s', (_, maintenant, dernier, attendu) => {
    expect(rappelDu(situation(dernier), AVANCES, a(maintenant))).toEqual(
      attendu ? a(attendu) : null,
    );
  });

  it('ne rappelle pas une réservation confirmée après le palier', () => {
    const recente = situation(null, '09T15:00');
    expect(rappelDu(recente, AVANCES, a('09T15:01'))).toBeNull();
    expect(rappelDu(recente, AVANCES, a('10T07:00'))).toEqual(a('10T07:00'));
    expect(rappelDu(situation(null, '10T08:00'), AVANCES, a('10T08:01'))).toBeNull();
  });

  it('sans palier, aucun rappel', () => {
    expect(rappelDu(situation(), [], a('10T08:00'))).toBeNull();
    expect(rappelDu(situation(null, null), [120], a('10T08:00'))).toEqual(a('10T07:00'));
  });
});
