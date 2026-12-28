import { describe, expect, it } from 'vitest';
import {
  anciennete,
  estPageLoueur,
  grouper,
  iconeNotification,
  lireDonneesPush,
  pageDuLien,
} from './notifications';

// 00:30 le 10 à Libreville.
const MAINTENANT = new Date('2027-01-09T23:30:00Z');

describe('données d’un push', () => {
  it.each([
    [
      { notificationId: 'n1', lien: '/reservations/1' },
      { id: 'n1', lien: '/reservations/1' },
    ],
    [
      { notificationId: 'n1', lien: null },
      { id: 'n1', lien: null },
    ],
    [{ lien: 'https://ailleurs.test' }, { id: null, lien: null }],
    [{ lien: '//ailleurs.test' }, { id: null, lien: null }],
    [undefined, { id: null, lien: null }],
  ])('%j', (donnees, attendu) => {
    expect(lireDonneesPush(donnees)).toEqual(attendu);
  });
});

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

it('ouvre la conversation depuis le lien d’un message', () => {
  expect(pageDuLien('/reservations/r1?vue=messages')).toBe('/messages/r1');
  expect(pageDuLien('/reservations/r1')).toBe('/reservations/r1');
  expect(pageDuLien('/reservations/r1/litige')).toBe('/reservations/r1/litige');
  expect(iconeNotification('NOUVEAU_MESSAGE')).toBe('bulle');
});

it('ouvre le mois du relevé dans les statistiques, côté loueur', () => {
  expect(pageDuLien('/revenus/?mois=2026-11')).toBe('/statistiques?mois=2026-11');
  expect(pageDuLien('/revenus')).toBe('/revenus');
  expect(estPageLoueur('/revenus/?mois=2026-11')).toBe(true);
  expect(iconeNotification('RELEVE_PRET')).toBe('document');
});

it('distingue un avis d’un avertissement', () => {
  expect(iconeNotification('AVIS_RECU')).toBe('etoile');
  expect(iconeNotification('AVERTISSEMENT_LEVE')).toBe('alerte');
});
