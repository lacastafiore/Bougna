import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { StatutReservation } from '@bougna/shared';
import { describe, expect, it } from 'vitest';
import {
  calculerFinBloquee,
  controlerPeriode,
  estDisponible,
  fusionnerPeriodes,
  type ReservationExistante,
  seChevauchent,
  STATUTS_BLOQUANTS,
} from './disponibilite';

const d = (iso: string) => new Date(`${iso}:00Z`);
const periode = (debut: string, fin: string) => ({ debut: d(debut), fin: d(fin) });
const MAINTENANT = d('2027-01-01T09:00');

const EXISTANTE: ReservationExistante = {
  statut: 'CONFIRMEE',
  debut: d('2027-01-10T09:00'),
  finBloquee: calculerFinBloquee(d('2027-01-12T09:00'), 120),
};

function disponible(
  debut: string,
  fin: string,
  options: { reservation?: Partial<ReservationExistante>; blocage?: [string, string] } = {},
) {
  return estDisponible({
    periode: periode(debut, fin),
    tamponMinutes: 120,
    reservations: [{ ...EXISTANTE, ...options.reservation }],
    blocages: options.blocage ? [periode(...options.blocage)] : [],
    maintenant: MAINTENANT,
  });
}

describe('chevauchement (RG-02)', () => {
  const reference = periode('2027-01-10T09:00', '2027-01-12T09:00');
  it.each([
    ['identique', '2027-01-10T09:00', '2027-01-12T09:00', true],
    ['incluse', '2027-01-10T12:00', '2027-01-11T12:00', true],
    ['englobante', '2027-01-09T09:00', '2027-01-13T09:00', true],
    ['partielle', '2027-01-11T09:00', '2027-01-13T09:00', true],
    ['contiguë après', '2027-01-12T09:00', '2027-01-13T09:00', false],
    ['contiguë avant', '2027-01-09T09:00', '2027-01-10T09:00', false],
  ])('période %s', (_, debut, fin, attendu) => {
    expect(seChevauchent(reference, periode(debut, fin))).toBe(attendu);
    expect(seChevauchent(periode(debut, fin), reference)).toBe(attendu);
  });
});

describe('disponibilité (RG-01, RG-02)', () => {
  it('respecte le tampon après une réservation existante', () => {
    expect(disponible('2027-01-12T10:59', '2027-01-13T10:59')).toBe(false);
    expect(disponible('2027-01-12T11:00', '2027-01-13T11:00')).toBe(true);
  });
  it('respecte le tampon avant une réservation existante', () => {
    expect(disponible('2027-01-08T07:01', '2027-01-10T07:01')).toBe(false);
    expect(disponible('2027-01-08T07:00', '2027-01-10T07:00')).toBe(true);
  });
  it.each(Object.values(StatutReservation))('statut %s', (statut) => {
    expect(disponible('2027-01-11T09:00', '2027-01-12T09:00', { reservation: { statut } })).toBe(
      !STATUTS_BLOQUANTS.includes(statut),
    );
  });
  it("libère le créneau d'une réservation impayée échue (RG-05)", () => {
    const impayee = (expireLe: Date) =>
      disponible('2027-01-11T09:00', '2027-01-12T09:00', {
        reservation: { statut: 'EN_ATTENTE_PAIEMENT', expireLe },
      });
    expect(impayee(d('2027-01-01T09:01'))).toBe(false);
    expect(impayee(MAINTENANT)).toBe(true);
  });
  it('tient compte des blocages du loueur, sans tampon', () => {
    const blocage: [string, string] = ['2027-01-20T09:00', '2027-01-22T09:00'];
    expect(disponible('2027-01-21T09:00', '2027-01-23T09:00', { blocage })).toBe(false);
    expect(disponible('2027-01-22T09:00', '2027-01-23T09:00', { blocage })).toBe(true);
  });
  it('utilise les mêmes statuts que la contrainte PostgreSQL', () => {
    const sql = readFileSync(
      resolve(__dirname, '../../prisma/migrations/20261218175733_init/migration.sql'),
      'utf8',
    );
    const liste = /"reservation_sans_chevauchement"[\s\S]*?"statut" IN \(([^)]+)\)/.exec(sql)?.[1];
    expect(liste?.match(/\w+/g)?.sort()).toEqual([...STATUTS_BLOQUANTS].sort());
  });
});

describe('période demandée (RG-03)', () => {
  const regles = { dureeMinHeures: 24, dureeMaxJours: 30, prevenanceMinutes: 180 };
  const controler = (debut: string, fin: string) =>
    controlerPeriode(periode(debut, fin), MAINTENANT, regles);
  it('accepte les limites exactes', () => {
    expect(controler('2027-01-01T12:00', '2027-01-02T12:00')).toEqual([]);
    expect(controler('2027-01-01T12:00', '2027-01-31T12:00')).toEqual([]);
  });
  it('signale chaque règle non respectée', () => {
    expect(controler('2027-01-02T12:00', '2027-01-03T11:59')).toEqual(['DUREE_TROP_COURTE']);
    expect(controler('2027-01-02T12:00', '2027-02-01T12:01')).toEqual(['DUREE_TROP_LONGUE']);
    expect(controler('2027-01-01T11:59', '2027-01-01T13:00')).toEqual([
      'DUREE_TROP_COURTE',
      'PREVENANCE_INSUFFISANTE',
    ]);
  });
});

describe('fusionnerPeriodes', () => {
  const p = (debut: number, fin: number) => ({
    debut: new Date(Date.UTC(2027, 0, debut)),
    fin: new Date(Date.UTC(2027, 0, fin)),
  });
  it('réunit les périodes qui se chevauchent ou se touchent, dans le désordre', () => {
    expect(fusionnerPeriodes([p(10, 12), p(1, 5), p(2, 3), p(5, 6)])).toEqual([p(1, 6), p(10, 12)]);
    expect(fusionnerPeriodes([])).toEqual([]);
  });
});
