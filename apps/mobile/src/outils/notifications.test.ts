import { describe, expect, it } from 'vitest';
import { anciennete, estPageLoueur, grouper, iconeNotification } from './notifications';

// 00:30 le 10 à Libreville.
const MAINTENANT = new Date('2027-01-09T23:30:00Z');

describe('notifications', () => {
  it.each([
    ['2027-01-09T23:10:00Z', 'aujourdhui'],
    ['2027-01-09T22:50:00Z', 'semaine'],
    ['2027-01-04T10:00:00Z', 'semaine'],
    ['2027-01-03T10:00:00Z', 'avant'],
  ])('classe %s dans « %s »', (date, attendu) => {
    expect(anciennete(date, MAINTENANT)).toBe(attendu);
  });

  it('donne un titre à la première de chaque groupe', () => {
    const liste = [
      { id: 'a', date: '2027-01-09T23:20:00Z' },
      { id: 'b', date: '2027-01-09T23:10:00Z' },
      { id: 'c', date: '2027-01-08T10:00:00Z' },
      { id: 'd', date: '2026-12-01T10:00:00Z' },
    ];
    expect([...grouper(liste, MAINTENANT)]).toEqual([
      ['a', 'aujourdhui'],
      ['c', 'semaine'],
      ['d', 'avant'],
    ]);
  });

  it('choisit une icône, même pour un événement inconnu', () => {
    expect(iconeNotification('RAPPEL_DEPART')).toBe('attente');
    expect(iconeNotification('VERSEMENT_EFFECTUE')).toBe('revenus');
    expect(iconeNotification('NOUVEAUTE')).toBe('calendrier');
  });

  it('reconnaît les pages du loueur', () => {
    expect(estPageLoueur('/annonces/1')).toBe(true);
    expect(estPageLoueur('/revenus')).toBe(true);
    expect(estPageLoueur('/reservations/1')).toBe(false);
    expect(estPageLoueur('/')).toBe(false);
  });
});
