import { describe, expect, it } from 'vitest';
import type { StatutDocument, TypeDocument } from '@bougna/shared';
import {
  controlerAnnonce,
  controlerConducteur,
  controlerEcheance,
  documentsEnRegle,
  type DocumentVehicule,
  estVisible,
  finDesPapiers,
} from './eligibilite';
import { anneesRevolues } from './temps';

const MAINTENANT = new Date('2027-01-10T09:00:00Z');

describe('visibilité (RG-01)', () => {
  it('exige une annonce publiée et un loueur validé', () => {
    expect(estVisible('PUBLIEE', 'VALIDE')).toBe(true);
    expect(estVisible('SUSPENDUE', 'VALIDE')).toBe(false);
    expect(estVisible('PUBLIEE', 'SUSPENDU')).toBe(false);
  });
});

describe('conducteur (10.6)', () => {
  const regles = { ageMin: 21, anciennetePermisAns: 2 };
  const complet = {
    dateNaissance: '2006-01-10',
    datePermis: '2025-01-10',
    photoPermisDeposee: true,
  };
  const controler = (modif: object) =>
    controlerConducteur({ ...complet, ...modif }, MAINTENANT, regles);

  it('accepte 21 ans et 2 ans de permis le jour même', () => {
    expect(controler({})).toEqual([]);
  });
  it('refuse la veille de ces dates', () => {
    expect(controler({ dateNaissance: '2006-01-11' })).toEqual(['AGE_INSUFFISANT']);
    expect(controler({ datePermis: '2025-01-11' })).toEqual(['PERMIS_TROP_RECENT']);
  });
  it('signale toutes les informations manquantes', () => {
    expect(
      controler({ dateNaissance: null, datePermis: undefined, photoPermisDeposee: false }),
    ).toEqual(['DATE_NAISSANCE_MANQUANTE', 'DATE_PERMIS_MANQUANTE', 'PHOTO_PERMIS_MANQUANTE']);
  });
  it('gère une naissance un 29 février', () => {
    expect(anneesRevolues('2004-02-29', '2025-02-28')).toBe(20);
    expect(anneesRevolues('2004-02-29', '2025-03-01')).toBe(21);
  });
});

describe("soumission d'une annonce (US-LOU-02)", () => {
  const documents: DocumentVehicule[] = [
    { type: 'CARTE_GRISE', statut: 'EN_ATTENTE' },
    { type: 'ASSURANCE', statut: 'VALIDE', dateExpiration: '2027-01-10' },
    { type: 'VISITE_TECHNIQUE', statut: 'VALIDE', dateExpiration: '2027-06-30' },
    { type: 'CARTE_EXTINCTEUR', statut: 'VALIDE', dateExpiration: '2027-06-30' },
  ];
  const controler = (modif: object) =>
    controlerAnnonce({ nbPhotos: 5, tarifBasePresent: true, documents, ...modif }, MAINTENANT, {
      photosMin: 5,
      photosMax: 10,
    });
  const avecAssurance = (modif: object) =>
    controler({
      documents: documents.map((d) => (d.type === 'ASSURANCE' ? { ...d, ...modif } : d)),
    }).documentsManquants;

  it("accepte un dossier complet, assurance valable jusqu'au jour même", () => {
    expect(controler({})).toMatchObject({ documentsManquants: [], peutEtreSoumise: true });
  });
  it.each([
    [4, false],
    [10, true],
    [11, false],
  ])('%s photos : %s', (nbPhotos, attendu) =>
    expect(controler({ nbPhotos }).peutEtreSoumise).toBe(attendu),
  );
  it('exige un tarif et tous les documents', () => {
    expect(controler({ tarifBasePresent: false }).peutEtreSoumise).toBe(false);
    expect(controler({ documents: [] }).documentsManquants).toHaveLength(4);
  });
  it("n'est en règle qu'avec quatre documents validés et en cours", () => {
    const valides = documents.map((d) => ({ ...d, statut: 'VALIDE' as const }));
    expect(documentsEnRegle(valides, MAINTENANT)).toBe(true);
    expect(documentsEnRegle(documents, MAINTENANT)).toBe(false);
    expect(documentsEnRegle(valides.slice(1), MAINTENANT)).toBe(false);
    expect(documentsEnRegle(valides, new Date('2027-01-11T09:00:00Z'))).toBe(false);
  });
  it('écarte un document expiré, rejeté ou sans date', () => {
    expect(avecAssurance({ dateExpiration: '2027-01-09' })).toEqual(['ASSURANCE']);
    expect(avecAssurance({ statut: 'REJETE' })).toEqual(['ASSURANCE']);
    expect(avecAssurance({ statut: 'EXPIRE' })).toEqual(['ASSURANCE']);
    expect(avecAssurance({ dateExpiration: null })).toEqual(['ASSURANCE']);
  });
});

describe('finDesPapiers', () => {
  const papier = (
    type: TypeDocument,
    dateExpiration: string,
    statut: StatutDocument = 'VALIDE',
  ) => ({
    type,
    statut,
    dateExpiration,
  });
  const assurance = papier('ASSURANCE', '2027-03-01');
  const autres = [
    papier('VISITE_TECHNIQUE', '2027-06-01'),
    papier('CARTE_EXTINCTEUR', '2027-09-01'),
  ];
  it('retient le premier papier qui expire', () => {
    expect(finDesPapiers([assurance, ...autres])).toBe('2027-03-01');
  });
  it('compte un renouvellement une fois validé', () => {
    const nouvelle = '2028-03-01';
    expect(finDesPapiers([assurance, papier('ASSURANCE', nouvelle), ...autres])).toBe('2027-06-01');
    expect(finDesPapiers([assurance, papier('ASSURANCE', nouvelle, 'EN_ATTENTE'), ...autres])).toBe(
      '2027-03-01',
    );
  });
  it('est nul quand un papier manque', () => {
    expect(finDesPapiers(autres)).toBeNull();
  });
});

describe('échéance des documents (US-SYS-04)', () => {
  it.each([
    ['2027-02-09', { etat: 'ALERTE', joursRestants: 30 }],
    ['2027-02-08', { etat: 'VALIDE' }],
    ['2027-01-25', { etat: 'ALERTE', joursRestants: 15 }],
    ['2027-01-17', { etat: 'ALERTE', joursRestants: 7 }],
    ['2027-01-11', { etat: 'ALERTE', joursRestants: 1 }],
    ['2027-01-10', { etat: 'VALIDE' }],
    ['2027-01-09', { etat: 'EXPIRE' }],
  ])('expiration le %s', (date, attendu) =>
    expect(controlerEcheance(date, MAINTENANT, [30, 15, 7, 1])).toEqual(attendu),
  );
});
