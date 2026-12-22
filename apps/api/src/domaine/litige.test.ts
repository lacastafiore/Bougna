import { describe, expect, it } from 'vitest';
import { litigePossible } from './litige';

const dateDebut = new Date('2027-03-10T08:00:00Z');
const possible = (
  statut: Parameters<typeof litigePossible>[0]['statut'],
  maintenant: string,
  retourLe: string | null = null,
) =>
  litigePossible(
    { statut, dateDebut, retourLe: retourLe === null ? null : new Date(retourLe) },
    new Date(maintenant),
  );

describe('signalement d’un problème', () => {
  it('ouvre le jour du départ, heure de Libreville', () => {
    expect(possible('CONFIRMEE', '2027-03-09T22:59:00Z')).toBe(false);
    expect(possible('CONFIRMEE', '2027-03-09T23:00:00Z')).toBe(true);
  });

  it('reste ouvert pendant la location, même en retard', () => {
    expect(possible('EN_COURS', '2027-04-30T10:00:00Z')).toBe(true);
  });

  it('se ferme à la fin du jour du retour', () => {
    const retour = '2027-03-12T09:00:00Z';
    expect(possible('TERMINEE', '2027-03-12T22:59:00Z', retour)).toBe(true);
    expect(possible('TERMINEE', '2027-03-12T23:00:00Z', retour)).toBe(false);
    expect(possible('TERMINEE', '2027-03-12T10:00:00Z')).toBe(false);
  });

  it('ne concerne pas une réservation sans location', () => {
    expect(possible('EN_ATTENTE_LOUEUR', '2027-03-10T09:00:00Z')).toBe(false);
    expect(possible('ANNULEE_CLIENT', '2027-03-10T09:00:00Z')).toBe(false);
  });
});
