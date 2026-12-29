import type { ReponseCalendrier, ReponseDocument, ReponseReservation } from '@bougna/shared';
import { describe, expect, it } from 'vitest';
import { deplacer, estASoumettre, etatAnnonce, lireDocument, lireNombre } from './annonce';
import { choisirJour, estLibre, lireJour, versJours, versPlage } from './calendrier';
import { attendAutrePartie, netLoueur, remise, tempsRestant } from './reservation';

describe('annonce', () => {
  it('distingue les suspensions selon leur auteur', () => {
    const suspendue = (origineSuspension: 'LOUEUR' | 'SYSTEME' | 'BOUGNA') =>
      etatAnnonce({ statut: 'SUSPENDUE', origineSuspension });
    expect((['LOUEUR', 'SYSTEME', 'BOUGNA'] as const).map(suspendue)).toEqual([
      'PAUSE',
      'EXPIREE',
      'BLOQUEE',
    ]);
    expect(etatAnnonce({ statut: 'PUBLIEE', origineSuspension: null })).toBe('PUBLIEE');
    expect((['BROUILLON', 'REFUSEE', 'PAUSE'] as const).map(estASoumettre)).toEqual([
      true,
      true,
      false,
    ]);
  });

  it('garde le document valable à côté de celui qui attend', () => {
    const document = (type: string, statut: string) => ({ type, statut }) as ReponseDocument;
    const valide = document('ASSURANCE', 'VALIDE');
    const nouveau = document('ASSURANCE', 'EN_ATTENTE');
    const documents = [nouveau, document('CARTE_GRISE', 'REJETE'), valide];
    expect(lireDocument(documents, 'ASSURANCE')).toEqual({ actuel: valide, nouveau });
    expect(lireDocument(documents, 'VISITE_TECHNIQUE')).toEqual({ actuel: null, nouveau: null });
  });

  it('déplace une photo', () => {
    expect(deplacer(['a', 'b', 'c'], 'c', 0)).toEqual(['c', 'a', 'b']);
    expect(deplacer(['a', 'b', 'c'], 'a', 1)).toEqual(['b', 'a', 'c']);
  });

  it('lit les nombres saisis', () => {
    expect(['45 000', '45\u00a0000', '', ' ', '0'].map(lireNombre)).toEqual([
      45_000,
      45_000,
      null,
      null,
      0,
    ]);
    expect(['12,5', '-3', 'abc'].map(lireNombre)).toEqual([NaN, NaN, NaN]);
  });
});

describe('calendrier du loueur', () => {
  // Minuit à Libreville = 23:00 UTC la veille.
  const calendrier = {
    reservations: [{ id: 'r', debut: '2027-03-10T08:00:00.000Z', fin: '2027-03-12T08:00:00.000Z' }],
    blocages: [{ id: 'b', debut: '2027-03-19T23:00:00.000Z', fin: '2027-03-21T23:00:00.000Z' }],
  } as ReponseCalendrier;

  it('couvre des journées entières à Libreville', () => {
    const jours = { premier: '2027-03-20', dernier: '2027-03-21' };
    const { debut, fin } = calendrier.blocages[0]!;
    expect(versPlage(jours)).toEqual({ debut, fin });
    expect(versJours({ debut, fin })).toEqual(jours);
  });

  it('marque chaque jour touché, même en partie', () => {
    const occupes = ['09', '10', '11', '12', '13', '19', '20', '21', '22'].filter(
      (jour) => !estLibre(`2027-03-${jour}`, calendrier, '2027-03-01'),
    );
    expect(occupes).toEqual(['10', '11', '12', '20', '21']);
    expect(lireJour('2027-03-12', calendrier, '2027-03-01')).toMatchObject({
      reservations: [{ id: 'r' }],
      blocages: [],
    });
  });

  it('étend le choix au deuxième toucher, sans traverser un jour pris', () => {
    const seul = (jour: string) => ({ premier: jour, dernier: jour });
    const choisir = (premier: string, second: string) =>
      choisirJour(
        choisirJour(null, premier, calendrier, '2027-03-01'),
        second,
        calendrier,
        '2027-03-01',
      );
    expect(choisir('2027-03-14', '2027-03-17')).toEqual({
      premier: '2027-03-14',
      dernier: '2027-03-17',
    });
    expect(choisir('2027-03-17', '2027-03-14')).toEqual({
      premier: '2027-03-14',
      dernier: '2027-03-17',
    });
    expect(choisir('2027-03-08', '2027-03-14')).toEqual(seul('2027-03-14'));
    expect(choisir('2027-03-14', '2027-03-20')).toEqual(seul('2027-03-20'));
    const plage = choisir('2027-03-14', '2027-03-17');
    expect(choisirJour(plage, '2027-03-15', calendrier, '2027-03-01')).toEqual(seul('2027-03-15'));
  });
});

describe('calendrier : cas limites', () => {
  const vide: ReponseCalendrier = { reservations: [], blocages: [] };

  it('libère les jours restants après un retour en avance', () => {
    const rendu = {
      reservations: [
        {
          statut: 'TERMINEE',
          debut: '2027-03-10T08:00:00.000Z',
          fin: '2027-03-14T08:00:00.000Z',
        },
      ],
      blocages: [],
    } as unknown as ReponseCalendrier;
    const libres = ['10', '11', '12', '13', '14'].filter((jour) =>
      estLibre(`2027-03-${jour}`, rendu, '2027-03-12'),
    );
    expect(libres).toEqual(['12', '13', '14']);
  });

  it('étend une période sur deux mois, mais pas depuis un jour passé', () => {
    const choisir = (premier: string, dernier: string) =>
      choisirJour({ premier, dernier: premier }, dernier, vide, '2027-03-15');
    expect(choisir('2027-03-30', '2027-04-02')).toEqual({
      premier: '2027-03-30',
      dernier: '2027-04-02',
    });
    expect(choisir('2027-03-14', '2027-03-16').premier).toBe('2027-03-16');
    expect(choisir('2027-03-16', '2027-03-14').dernier).toBe('2027-03-14');
  });
});

describe('réservation reçue', () => {
  it("surveille ce qui dépend de l'autre partie", () => {
    const attend = (
      statut: ReponseReservation['statut'],
      maintenant = '2027-03-10T09:00:00Z',
      remplacement: ReponseReservation['remplacement'] = null,
    ) =>
      attendAutrePartie(
        { statut, debut: '2027-03-10T08:00:00Z', litigeOuvert: false, remplacement },
        new Date(maintenant),
      );
    expect(attend('EN_ATTENTE_LOUEUR')).toBe(true);
    expect(attend('CONFIRMEE', '2027-03-09T09:00:00Z')).toBe(false);
    expect(attend('CONFIRMEE')).toBe(true);
    expect(attend('EN_COURS')).toBe(false);
    expect(attend('REFUSEE')).toBe(false);
    const ouvert = {
      statut: 'OUVERT' as const,
      expireLe: '2027-03-10T12:00:00Z',
      propose: null,
      nouvelle: null,
    };
    expect(attend('REFUSEE', undefined, ouvert)).toBe(true);
    expect(attend('REFUSEE', undefined, { ...ouvert, statut: 'CHOISI' })).toBe(false);
  });

  it('compte le temps restant pour répondre', () => {
    const maintenant = new Date('2027-03-10T08:00:00Z');
    expect(
      ['2027-03-10T19:59:00Z', '2027-03-10T08:12:30Z', '2027-03-10T08:00:20Z'].map((echeance) =>
        tempsRestant(echeance, maintenant),
      ),
    ).toEqual(['11 h', '12 min', '1 min']);
    expect(tempsRestant('2027-03-10T07:59:00Z', maintenant)).toBeNull();
  });

  it('donne le net, ou la part après une annulation', () => {
    expect(
      netLoueur({ statut: 'CONFIRMEE', montantLoueur: 76_500, partLoueurAnnulation: null }),
    ).toBe(76_500);
    expect(
      netLoueur({ statut: 'ANNULEE_CLIENT', montantLoueur: 76_500, partLoueurAnnulation: 38_250 }),
    ).toBe(38_250);
    expect(
      netLoueur({ statut: 'REFUSEE', montantLoueur: 76_500, partLoueurAnnulation: null }),
    ).toBe(0);
  });

  it('passe l’état des lieux du loueur au client', () => {
    const vue = (vuePar: 'client' | 'loueur', confirmeLoueurLe: string | null) =>
      remise(
        {
          vuePar,
          statut: 'CONFIRMEE',
          debut: '2027-03-10T08:00:00Z',
          etatsDesLieux: [{ type: 'DEPART', confirmeLoueurLe }],
        } as ReponseReservation,
        new Date('2027-03-10T09:00:00Z'),
      );
    // Des photos seules, ou une correction demandée : le loueur doit encore confirmer.
    expect([vue('client', null), vue('loueur', null)]).toEqual(['attendue', 'a_confirmer']);
    const rempli = '2027-03-10T08:00:00Z';
    expect([vue('client', rempli), vue('loueur', rempli)]).toEqual(['a_confirmer', 'confirmee']);
  });
});
