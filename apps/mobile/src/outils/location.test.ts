import type { ReponseReservation } from '@bougna/shared';
import { describe, expect, it } from 'vitest';
import { lireErreur } from '@/api/erreurs';
import { elargir, nombreFiltres, rayonsProposes, versParametres } from './criteres';
import {
  ajouterJours,
  decalerMois,
  formaterInstant,
  formaterMois,
  formaterPeriode,
  heureLocale,
  jourLocal,
  semainesDuMois,
  versInstant,
} from './dates';
import { messageErreur } from './messages';
import { formaterMontant } from './montants';
import {
  controlerPeriode,
  creerPeriode,
  estJourOccupe,
  periodeDesJours,
  periodeParDefaut,
  regrouperTarifs,
  trancheEntamee,
} from './periode';
import {
  adresseReservation,
  lignesPolitique,
  momentDe,
  remboursement,
  remise,
} from './reservation';

const regles = { dureeMinHeures: 24, dureeMaxJours: 30, prevenanceMinutes: 180 };

describe('heure de Libreville', () => {
  it('convertit dans les deux sens, à l’heure ronde', () => {
    expect(versInstant('2026-07-31', 9).toISOString()).toBe('2026-07-31T08:00:00.000Z');
    expect(versInstant('2026-08-01', 0).toISOString()).toBe('2026-07-31T23:00:00.000Z');
    expect(jourLocal('2026-07-31T23:30:00.000Z')).toBe('2026-08-01');
    expect(heureLocale('2026-07-31T23:30:00.000Z')).toBe(0);
  });

  it('affiche les dates et les montants en français', () => {
    expect(formaterInstant('2026-07-31T08:00:00.000Z')).toBe('ven. 31 juil. à 09:00');
    expect(formaterPeriode('2026-07-31T08:00:00.000Z', '2026-08-02T08:00:00.000Z')).toBe(
      '31 juil. → 2 août',
    );
    expect(formaterMois('2026-07')).toBe('juillet 2026');
    expect(formaterMontant(1_045_000)).toBe('1\u00a0045\u00a0000\u00a0FCFA');
  });

  it('construit le calendrier du mois', () => {
    expect(ajouterJours('2026-12-31', 1)).toBe('2027-01-01');
    expect([decalerMois('2026-12', 1), decalerMois('2026-01', -1)]).toEqual(['2027-01', '2025-12']);
    const aout = semainesDuMois('2026-08');
    expect(aout[0]).toEqual([null, null, null, null, null, '2026-08-01', '2026-08-02']);
    expect(aout.flat().filter(Boolean)).toHaveLength(31);
    expect(semainesDuMois('2027-02')).toHaveLength(4);
  });
});

describe('période de location', () => {
  const maintenant = new Date('2026-07-30T10:00:00.000Z');

  it('applique la RG-03 dès la saisie', () => {
    const controler = (debut: [string, number], fin: [string, number]) =>
      controlerPeriode(creerPeriode(debut, fin), maintenant, regles);
    expect(controler(['2026-07-31', 9], ['2026-08-01', 9])).toEqual([]);
    expect(controler(['2026-07-31', 9], ['2026-08-01', 8])).toEqual(['DUREE_TROP_COURTE']);
    expect(controler(['2026-07-31', 9], ['2026-08-31', 9])).toEqual(['DUREE_TROP_LONGUE']);
    expect(controler(['2026-07-30', 13], ['2026-08-01', 9])).toEqual(['PREVENANCE_INSUFFISANTE']);
    expect(controler(['2026-07-30', 14], ['2026-08-01', 9])).toEqual([]);
  });

  it('propose une période toujours valide', () => {
    for (const prevenanceMinutes of [0, 180, 72 * 60]) {
      const reglees = { ...regles, prevenanceMinutes };
      const periode = periodeParDefaut(maintenant, reglees);
      expect(controlerPeriode(periode, maintenant, reglees)).toEqual([]);
      expect(heureLocale(periode.debut)).toBe(9);
    }
  });

  it('ne grise que les jours occupés en entier', () => {
    const occupations = [{ debut: '2026-08-01T08:00:00.000Z', fin: '2026-08-03T23:00:00.000Z' }];
    const occupes = ['2026-08-01', '2026-08-02', '2026-08-03', '2026-08-04'].map((jour) =>
      estJourOccupe(jour, occupations),
    );
    expect(occupes).toEqual([false, true, true, false]);
  });

  it('regroupe les jours de même tarif', () => {
    const jour = (prixJour: number) => ({ jour: '2026-08-01', type: 'BASE' as const, prixJour });
    expect(regrouperTarifs([jour(100), jour(150), jour(100)])).toEqual([
      { prixJour: 100, jours: 2 },
      { prixJour: 150, jours: 1 },
    ]);
  });
});

describe('critères de recherche', () => {
  const periode = { debut: '2026-07-31T08:00:00.000Z', fin: '2026-08-02T08:00:00.000Z' };

  it('écrit les paramètres de l’API, sans les filtres vides', () => {
    const filtres = { boite: 'AUTOMATIQUE' as const, places: undefined };
    expect(nombreFiltres(filtres)).toBe(1);
    expect(
      versParametres({
        lieu: { type: 'position', lat: 0.4, lng: 9.4, rayon: 10 },
        periode,
        filtres,
        tri: 'prix_asc',
      }),
    ).toBe(
      'lat=0.4&lng=9.4&rayon=10&debut=2026-07-31T08%3A00%3A00.000Z' +
        '&fin=2026-08-02T08%3A00%3A00.000Z&boite=AUTOMATIQUE&tri=prix_asc',
    );
  });

  it('propose des rayons sous le plafond de l’API', () => {
    expect(rayonsProposes(10)).toEqual([5, 10, 20, 50]);
    expect(rayonsProposes(1)).toEqual([1, 2, 5]);
    expect(rayonsProposes(100)).toEqual([50, 100, 200]);
    expect([elargir(10), elargir(150)]).toEqual([20, 200]);
  });
});

describe('réservation', () => {
  const reservation = (modif: Partial<ReponseReservation>) =>
    ({
      vuePar: 'client',
      statut: 'CONFIRMEE',
      debut: '2026-07-31T08:00:00.000Z',
      montantTotal: 90_000,
      montantRembourse: null,
      etatsDesLieux: [],
      paiement: { id: 'p', statut: 'REUSSI' },
      ...modif,
    }) as ReponseReservation;

  it('ouvre la remise le jour du départ', () => {
    const jourJ = new Date('2026-07-30T23:00:00.000Z');
    expect(remise(reservation({}), new Date('2026-07-30T22:59:00.000Z'))).toBe('non');
    expect(remise(reservation({}), jourJ)).toBe('attendue');
    expect(remise(reservation({ statut: 'EN_COURS' }), jourJ)).toBe('non');
    const depart = {
      type: 'DEPART',
      confirmeLoueurLe: '2026-07-31T08:00:00.000Z',
    } as ReponseReservation['etatsDesLieux'][number];
    expect(remise(reservation({ etatsDesLieux: [depart] }), jourJ)).toBe('a_confirmer');
  });

  it('annonce le remboursement, paiement tardif compris', () => {
    const annulee = (montantRembourse: number) =>
      remboursement(reservation({ statut: 'ANNULEE_CLIENT', montantRembourse }));
    expect(remboursement(reservation({}))).toBeNull();
    expect(annulee(0)).toBeNull();
    expect(annulee(45_000)).toEqual({ montant: 45_000, fait: false });
    const rembourse = { id: 'p', statut: 'REMBOURSE' as const };
    expect(remboursement(reservation({ statut: 'EXPIREE', paiement: rembourse }))).toEqual({
      montant: 90_000,
      fait: true,
    });
    expect(remboursement(reservation({ statut: 'EXPIREE', paiement: null }))).toBeNull();
  });

  it("n'annonce aucun remboursement tant que le client peut choisir un autre véhicule", () => {
    const rendu = (statut: 'OUVERT' | 'REMBOURSE', montantRembourse: number | null) =>
      remboursement(
        reservation({
          statut: 'EXPIREE',
          paiement: { id: 'p', statut: 'REUSSI' },
          montantRembourse,
          remplacement: {
            statut,
            expireLe: '2026-07-31T11:00:00.000Z',
            propose: null,
            nouvelle: null,
          },
        }),
      );
    expect(rendu('OUVERT', null)).toBeNull();
    expect(rendu('REMBOURSE', 90_000)).toEqual({ montant: 90_000, fait: false });
  });

  it('décrit chaque palier d’annulation', () => {
    expect(
      lignesPolitique([
        { delaiMinHeures: 48, remboursementPct: 100, montantRetenu: 0 },
        { delaiMinHeures: 24, remboursementPct: 50, montantRetenu: 60_000 },
        { delaiMinHeures: 0, remboursementPct: 0, montantRetenu: 80_000 },
      ]),
    ).toEqual([
      { cas: 'avant', heures: 48, retenu: 0 },
      { cas: 'entre', heures: 48, jusqua: 24, retenu: 60_000 },
      { cas: 'apres', heures: 24, retenu: 80_000 },
    ]);
    const unique = { delaiMinHeures: 0, remboursementPct: 80, montantRetenu: 18_000 };
    expect(lignesPolitique([unique])[0]?.cas).toBe('toujours');
  });
});

describe('refus expliqués', () => {
  const refus = (code: string, details: object) =>
    messageErreur(lireErreur(422, { code, message: 'Message API.', details, traceId: 'abc' }));

  it('dit pourquoi la période ou le conducteur ne convient pas', () => {
    expect(refus('PERIODE_INVALIDE', { motifs: ['DUREE_TROP_LONGUE'], ...regles })).toMatch(
      /30 jours/,
    );
    const conducteur = { motifs: ['AGE_INSUFFISANT'], ageMin: 23, anciennetePermisAns: 2 };
    expect(refus('CONDUCTEUR_NON_ELIGIBLE', conducteur)).toMatch(/23 ans/);
    expect(refus('PERIODE_INVALIDE', {})).toBe('Message API.');
    expect(refus('PERIODE_INVALIDE', { motifs: ['NOUVEAU_MOTIF'] })).toBe('Message API.');
  });
});

describe('jours choisis dans le calendrier du client', () => {
  const regles = { dureeMinHeures: 24, dureeMaxJours: 30, prevenanceMinutes: 120 };
  const midi = new Date('2027-03-10T11:00:00Z');
  const jours = (premier: string, dernier = premier) =>
    periodeDesJours({ premier, dernier }, midi, regles);

  it('un seul jour va jusqu’au lendemain, plusieurs jusqu’au dernier', () => {
    expect(jours('2027-03-12')).toEqual(creerPeriode(['2027-03-12', 9], ['2027-03-13', 9]));
    expect(jours('2027-03-12', '2027-03-15')).toEqual(
      creerPeriode(['2027-03-12', 9], ['2027-03-15', 9]),
    );
  });
  it('le jour même, part à la première heure possible', () => {
    expect(jours('2027-03-10')).toEqual(creerPeriode(['2027-03-10', 14], ['2027-03-11', 14]));
    const soir = new Date('2027-03-10T21:30:00Z');
    expect(
      periodeDesJours({ premier: '2027-03-10', dernier: '2027-03-10' }, soir, regles),
    ).toBeNull();
  });
});

describe('tranche de 24 h entamée', () => {
  it('25 h : 2 jours facturés, 1 seul en rendant le véhicule une heure plus tôt', () => {
    expect(trancheEntamee(creerPeriode(['2026-12-22', 9], ['2026-12-23', 10]))).toEqual({
      heures: 25,
      nbJours: 2,
      joursPleins: 1,
      retourPlein: creerPeriode(['2026-12-22', 9], ['2026-12-23', 9]).fin,
    });
  });
  it('rien à signaler pour 24 h ou 48 h', () => {
    expect(trancheEntamee(creerPeriode(['2026-12-22', 9], ['2026-12-23', 9]))).toBeNull();
    expect(trancheEntamee(creerPeriode(['2026-12-22', 9], ['2026-12-24', 9]))).toBeNull();
  });
});

it('classe chaque réservation dans le calendrier', () => {
  expect(momentDe('EN_COURS')).toBe('en_cours');
  expect(momentDe('TERMINEE')).toBe('passee');
  expect(momentDe('EN_ATTENTE_PAIEMENT')).toBe('a_venir');
  expect(adresseReservation({ id: 'x', statut: 'EN_ATTENTE_PAIEMENT' }).pathname).toContain(
    'paiement',
  );
});
