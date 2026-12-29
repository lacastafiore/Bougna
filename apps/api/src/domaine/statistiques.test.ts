import type { StatutDocument } from '@bougna/shared';
import { describe, expect, it } from 'vitest';
import {
  additionner,
  bornesMois,
  calculerOccupation,
  decalerMois,
  derniersMois,
  evolution,
  moisLocal,
  papierARenouveler,
  periodesPubliees,
  presenterOccupation,
} from './statistiques';

const le = (texte: string) => new Date(`${texte}:00+01:00`);
const periode = (debut: string, fin: string) => ({ debut: le(debut), fin: le(fin) });
const NOVEMBRE = bornesMois('2026-11');

describe('mois de Libreville', () => {
  it('change à minuit, heure de Libreville', () => {
    expect(moisLocal(new Date('2026-11-30T22:59:59Z'))).toBe('2026-11');
    expect(moisLocal(new Date('2026-11-30T23:00:00Z'))).toBe('2026-12');
    expect(bornesMois('2026-12')).toEqual({
      debut: new Date('2026-11-30T23:00:00Z'),
      fin: new Date('2026-12-31T23:00:00Z'),
    });
  });

  it("passe d'une année à l'autre", () => {
    expect(decalerMois('2026-12', 1)).toBe('2027-01');
    expect(derniersMois('2027-02', 4)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
  });
});

describe('evolution', () => {
  it.each([
    [150, 100, 50],
    [80, 100, -20],
    [0, 100, -100],
    [100, 0, null],
    [0, 0, null],
  ])('%i après %i : %s', (montant, precedent, attendu) => {
    expect(evolution(montant, precedent)).toBe(attendu);
  });
});

describe('periodesPubliees', () => {
  const creation = le('2026-10-01T00:00');
  const maintenant = le('2026-12-01T00:00');

  it("suit les publications et les pauses de l'historique", () => {
    expect(
      periodesPubliees({
        creation,
        maintenant,
        statut: 'PUBLIEE',
        changements: [
          { ancien: 'PUBLIEE', nouveau: 'SUSPENDUE', date: le('2026-11-10T00:00') },
          { ancien: 'EN_MODERATION', nouveau: 'PUBLIEE', date: le('2026-11-01T00:00') },
          { ancien: 'SUSPENDUE', nouveau: 'PUBLIEE', date: le('2026-11-20T00:00') },
        ],
      }),
    ).toEqual([
      periode('2026-11-01T00:00', '2026-11-10T00:00'),
      periode('2026-11-20T00:00', '2026-12-01T00:00'),
    ]);
  });

  it("garde le statut actuel sans historique, et l'ancien avant le premier changement", () => {
    expect(periodesPubliees({ creation, maintenant, statut: 'PUBLIEE', changements: [] })).toEqual([
      { debut: creation, fin: maintenant },
    ]);
    expect(
      periodesPubliees({ creation, maintenant, statut: 'BROUILLON', changements: [] }),
    ).toEqual([]);
    expect(
      periodesPubliees({
        creation,
        maintenant,
        statut: 'ARCHIVEE',
        changements: [{ ancien: 'PUBLIEE', nouveau: 'ARCHIVEE', date: le('2026-11-05T00:00') }],
      }),
    ).toEqual([periode('2026-10-01T00:00', '2026-11-05T00:00')]);
  });
});

describe('calculerOccupation', () => {
  const publications = [periode('2026-10-01T00:00', '2027-01-01T00:00')];
  const calculer = (modif: object) =>
    presenterOccupation(
      calculerOccupation({
        bornes: NOVEMBRE,
        locations: [],
        publications,
        blocages: [],
        ...modif,
      }),
    );

  it('rapporte les jours loués aux jours du mois', () => {
    expect(calculer({ locations: [periode('2026-11-10T09:00', '2026-11-16T09:00')] })).toEqual({
      taux: 20,
      joursLoues: 6,
      joursLouables: 30,
    });
  });

  it('ne garde que la partie du mois, sans compter deux fois un même moment', () => {
    expect(
      calculer({
        locations: [
          periode('2026-10-29T00:00', '2026-11-04T00:00'),
          periode('2026-11-03T00:00', '2026-11-07T00:00'),
        ],
      }),
    ).toMatchObject({ taux: 20, joursLoues: 6 });
  });

  it('retire les jours bloqués et les pauses', () => {
    expect(
      calculer({
        locations: [periode('2026-11-01T00:00', '2026-11-06T00:00')],
        publications: [periode('2026-10-01T00:00', '2026-11-16T00:00')],
        // Le blocage dépasse la publication : seule la partie publiée est retirée.
        blocages: [periode('2026-11-11T00:00', '2026-11-20T00:00')],
      }),
    ).toEqual({ taux: 50, joursLoues: 5, joursLouables: 10 });
  });

  it("ne dépasse jamais 100 %, même si l'annonce est en pause ou bloquée pendant la location", () => {
    const location = periode('2026-11-10T00:00', '2026-11-12T00:00');
    expect(calculer({ locations: [location], publications: [], blocages: [location] })).toEqual({
      taux: 100,
      joursLoues: 2,
      joursLouables: 2,
    });
  });

  it("n'a pas de taux quand rien n'était à louer, ou avant le début du mois", () => {
    expect(calculer({ publications: [] })).toEqual({
      taux: null,
      joursLoues: 0,
      joursLouables: 0,
    });
    expect(calculer({ bornes: { debut: NOVEMBRE.debut, fin: NOVEMBRE.debut } }).taux).toBeNull();
  });

  it('affiche au moins un jour pour quelques heures, et additionne avant d’arrondir', () => {
    expect(
      calculer({ locations: [periode('2026-11-10T09:00', '2026-11-10T15:00')] }).joursLoues,
    ).toBe(1);
    expect(
      presenterOccupation(
        additionner([
          { loue: 1, louable: 4 },
          { loue: 3, louable: 4 },
        ]),
      ).taux,
    ).toBe(50);
  });
});

describe('papierARenouveler', () => {
  const papier = (versions: [StatutDocument, string | null][]) =>
    papierARenouveler(
      versions.map(([statut, dateExpiration]) => ({ statut, dateExpiration })),
      '2026-12-01',
      30,
    );

  it('signale un papier expiré ou proche de sa fin', () => {
    expect(papier([['VALIDE', '2026-12-31']])).toEqual({
      dateExpiration: '2026-12-31',
      expire: false,
    });
    expect(papier([['VALIDE', '2026-12-01']])?.expire).toBe(false);
    expect(papier([['EXPIRE', '2026-11-30']])?.expire).toBe(true);
  });

  it('ne signale ni un papier en règle, ni un renouvellement déjà envoyé', () => {
    expect(papier([])).toBeNull();
    expect(papier([['VALIDE', '2027-01-01']])).toBeNull();
    expect(papier([['VALIDE', null]])).toBeNull();
    expect(papier([['REJETE', '2026-12-10']])).toBeNull();
    expect(
      papier([
        ['EXPIRE', '2026-11-30'],
        ['VALIDE', '2027-11-30'],
      ]),
    ).toBeNull();
    expect(
      papier([
        ['VALIDE', '2026-12-10'],
        ['EN_ATTENTE', '2027-12-10'],
      ]),
    ).toBeNull();
  });
});
