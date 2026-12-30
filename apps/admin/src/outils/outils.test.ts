import { Role, type StatutReservation } from '@bougna/shared';
import { describe, expect, it } from 'vitest';
import { ErreurApi, ErreurReseau } from '@/api/client';
import { ECRANS, ecranDe, ecransPermis, estAgent } from './acces';
import {
  absenceDecidable,
  actionsAnnonce,
  actionsAvis,
  actionsDocument,
  actionsKyc,
  annulationPossible,
  documentsEnAttente,
  etatAbsence,
  etatCaution,
} from './actions';
import { ecrireFiltre, lireFiltre } from './filtre';
import {
  debutDuJour,
  estPdf,
  finDuJour,
  formaterInstant,
  formaterJour,
  formaterMontant,
  initiales,
  simplifier,
} from './formats';
import { messageErreur } from './messages';

const document = (statut: 'EN_ATTENTE' | 'VALIDE' | 'REJETE' | 'EXPIRE', id = statut) => ({
  id,
  type: 'PIECE_IDENTITE' as const,
  statut,
  motifRejet: null,
  dateExpiration: null,
  deposeLe: '2026-12-19T08:00:00.000Z',
  url: 'http://stockage/x.pdf?signature=1',
});

describe('accès par rôle', () => {
  it('ne montre à chacun que ses écrans', () => {
    expect(ecransPermis([Role.MODERATEUR]).map(({ cle }) => cle)).toEqual([
      'identites',
      'annonces',
      'avis',
    ]);
    expect(ecransPermis([Role.ADMIN]).map(({ cle }) => cle)).toContain('marques');
    expect(ecransPermis([Role.FINANCE]).map(({ cle }) => cle)).toEqual([
      'transactions',
      'versements',
    ]);
    expect(ecransPermis([Role.ADMIN])).toHaveLength(ECRANS.length);
    expect(estAgent([Role.FINANCE])).toBe(true);
    expect(estAgent([Role.CLIENT, Role.LOUEUR])).toBe(false);
  });

  it('reconnaît l’écran d’une adresse', () => {
    expect(ecranDe('/annonces')?.cle).toBe('annonces');
    expect(ecranDe('/annonces-x')).toBeUndefined();
  });
});

it('propose de publier ou de retirer un texte selon son état', () => {
  expect(actionsAvis('EN_ATTENTE')).toEqual(['rejeter', 'publier']);
  expect(actionsAvis('PUBLIE')).toEqual(['retirer']);
  expect(actionsAvis('REJETE')).toEqual(['publier']);
});

describe('filtre dans l’adresse', () => {
  const STATUTS = ['EN_ATTENTE', 'VALIDE'] as const;
  const dossier = '0193f8a0-0000-7000-8000-000000000001';

  it('se relit à l’identique', () => {
    const filtre = { statut: 'VALIDE' as const, page: 3, dossier };
    expect(lireFiltre(new URLSearchParams(ecrireFiltre(filtre, 'EN_ATTENTE')), STATUTS)).toEqual(
      filtre,
    );
    expect(ecrireFiltre({ statut: 'EN_ATTENTE', page: 1, dossier: null }, 'EN_ATTENTE')).toBe('?');
    const periode = { ...filtre, du: '2026-12-01', au: '2026-12-31' };
    expect(lireFiltre(new URLSearchParams(ecrireFiltre(periode, 'EN_ATTENTE')), STATUTS)).toEqual(
      periode,
    );
  });

  it('ignore une valeur inconnue', () => {
    const parametres = new URLSearchParams('statut=X&page=-2&dossier=../../me');
    expect(lireFiltre(parametres, STATUTS)).toEqual({
      statut: 'EN_ATTENTE',
      page: 1,
      dossier: null,
    });
  });
});

describe('décisions proposées', () => {
  it('sur une pièce en attente', () => {
    const dossier = { statutKyc: 'EN_ATTENTE' as const, documents: [document('EN_ATTENTE')] };
    expect(actionsKyc(dossier, [Role.MODERATEUR])).toEqual(['rejeter', 'valider']);
  });

  it('sur un loueur validé qui renouvelle sa pièce', () => {
    const documents = [document('EN_ATTENTE'), document('VALIDE')];
    expect(actionsKyc({ statutKyc: 'VALIDE', documents }, [Role.MODERATEUR])).toEqual([
      'suspendre',
      'rejeter',
      'valider',
    ]);
  });

  it('réserve le rétablissement à l’administrateur, avec une pièce valable', () => {
    const dossier = { statutKyc: 'SUSPENDU' as const, documents: [document('VALIDE')] };
    expect(actionsKyc(dossier, [Role.MODERATEUR])).toEqual([]);
    expect(actionsKyc(dossier, [Role.ADMIN])).toEqual(['retablir']);
    expect(actionsKyc({ ...dossier, documents: [document('EXPIRE')] }, [Role.ADMIN])).toEqual([]);
  });

  it('selon l’état de l’annonce', () => {
    const actions = (
      statut: 'EN_MODERATION' | 'PUBLIEE' | 'REFUSEE' | 'SUSPENDUE',
      origineSuspension: 'LOUEUR' | 'BOUGNA' | null = null,
    ) => actionsAnnonce({ statut, origineSuspension });
    expect(actions('EN_MODERATION')).toEqual(['refuser', 'publier']);
    expect(actions('PUBLIEE')).toEqual(['suspendre']);
    expect(actions('REFUSEE')).toEqual([]);
    expect(actions('SUSPENDUE', 'LOUEUR')).toEqual(['suspendre']);
    expect(actions('SUSPENDUE', 'BOUGNA')).toEqual(['retablir']);
  });

  it('réserve l’annulation d’une réservation à l’administrateur', () => {
    const choix = (statut: StatutReservation, role: Role = Role.ADMIN) =>
      annulationPossible({ statut, absence: null }, [role]);
    expect(choix('CONFIRMEE')).toBe('libre');
    expect(choix('EN_ATTENTE_LOUEUR')).toBe('integrale');
    expect(choix('EN_COURS')).toBeNull();
    expect(choix('CONFIRMEE', Role.FINANCE)).toBeNull();
  });

  it('remplace l’annulation libre par la décision quand une absence est signalée', () => {
    const maintenant = new Date('2026-12-28T20:00:00Z');
    const absence = {
      statut: 'DECLAREE' as const,
      signaleeLe: '2026-12-28T18:00:00Z',
      repondreAvant: '2026-12-28T21:00:00Z',
      reponse: null,
      texte: null,
      repondueLe: null,
      motif: null,
    };
    expect(annulationPossible({ statut: 'CONFIRMEE', absence }, [Role.ADMIN])).toBeNull();
    const refusee = { ...absence, statut: 'REFUSEE' as const };
    expect(annulationPossible({ statut: 'CONFIRMEE', absence: refusee }, [Role.ADMIN])).toBe(
      'libre',
    );
    expect(etatAbsence(refusee, maintenant)).toBe('REFUSEE');
    expect(etatAbsence(absence, maintenant)).toBe('EN_ATTENTE');
    expect(etatAbsence(absence, new Date('2026-12-28T21:00:00Z'))).toBe('A_DECIDER');
    const repondue = { ...absence, repondueLe: '2026-12-28T19:00:00Z' };
    expect(etatAbsence(repondue, maintenant)).toBe('A_DECIDER');
  });

  it('réserve la décision sur une absence à l’administrateur, le moment venu', () => {
    const dossier = (decidable: boolean) => ({
      decompteAbsence: {
        decidable,
        joursRetenus: 2,
        montantRetenu: 80_000,
        montantRembourse: 200_000,
        montantLoueur: 68_000,
        montantCommission: 12_000,
      },
    });
    expect(absenceDecidable(dossier(true), [Role.ADMIN])).toBe(true);
    expect(absenceDecidable(dossier(false), [Role.ADMIN])).toBe(false);
    expect(absenceDecidable(dossier(true), [Role.FINANCE])).toBe(false);
    expect(absenceDecidable({ decompteAbsence: null }, [Role.ADMIN])).toBe(false);
  });

  it('valide un document seul uniquement après la publication', () => {
    const attente = document('EN_ATTENTE');
    expect(actionsDocument({ statut: 'EN_MODERATION' }, attente)).toEqual(['rejeter']);
    expect(actionsDocument({ statut: 'PUBLIEE' }, attente)).toEqual(['rejeter', 'valider']);
    expect(actionsDocument({ statut: 'REFUSEE' }, attente)).toEqual([]);
    expect(actionsDocument({ statut: 'PUBLIEE' }, document('VALIDE'))).toEqual([]);
    expect(documentsEnAttente({ documents: [attente, document('VALIDE')] })).toEqual([attente]);
  });
});

describe('caution', () => {
  it('n’est réglée qu’une fois le véhicule remis', () => {
    const etats = (statuts: StatutReservation[]) => statuts.map(etatCaution);
    expect(etats(['EN_COURS', 'TERMINEE'])).toEqual(['REGLEE', 'REGLEE']);
    expect(etats(['EN_ATTENTE_LOUEUR', 'CONFIRMEE'])).toEqual(['PREVUE', 'PREVUE']);
    expect(etats(['ANNULEE_ADMIN', 'ANNULEE_CLIENT', 'REFUSEE', 'EXPIREE'])).toEqual(
      Array(4).fill('AUCUNE'),
    );
  });
});

describe('affichage', () => {
  it('donne les dates à l’heure de Libreville', () => {
    expect(formaterJour('2026-07-26T23:30:00.000Z')).toBe('27/07/2026');
    expect(formaterInstant('2026-07-26T23:30:00.000Z')).toContain('00:30');
    // Une date sans heure, comme une échéance, reste la même.
    expect(formaterJour('2026-07-26')).toBe('26/07/2026');
  });

  it('couvre un jour entier de Libreville', () => {
    expect(debutDuJour('2026-12-20')).toBe('2026-12-19T23:00:00.000Z');
    expect(finDuJour('2026-12-20')).toBe('2026-12-20T22:59:59.999Z');
  });

  it('met en forme les montants, les initiales et les documents', () => {
    expect(formaterMontant(45000).replace(/\s/g, ' ')).toBe('45 000 FCFA');
    expect(simplifier('Citroën')).toBe('citroen');
    expect(initiales('Jean  Ndong Mba')).toBe('JN');
    expect(estPdf(document('VALIDE').url)).toBe(true);
    expect(estPdf('http://stockage/x.jpg?nom=a.pdf')).toBe(false);
  });

  it('explique les erreurs', () => {
    expect(messageErreur(new ErreurReseau())).toContain('réseau');
    expect(messageErreur(new Error('x'))).toContain('Une erreur');
    expect(messageErreur(new ErreurApi(409, 'X', 'Déjà traité.'))).toBe('Déjà traité.');
    expect(messageErreur(new ErreurApi(500, 'X', 'interne', null, 'abc'))).toContain('abc');
    expect(messageErreur(new ErreurApi(429, 'X', '', { attendreSecondes: 90 }))).toContain('2 min');
  });
});
