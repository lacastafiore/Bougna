import { describe, expect, it } from 'vitest';
import {
  dansPeriode,
  estDecouvert,
  finModification,
  type LocationNotee,
  nomPublic,
  periodeAvis,
} from './avis';

const regles = {
  'avis.delai_jours': 14,
  'avis.modification_minutes': 5,
  'avis.ouverture_sans_retour_heures': 24,
};
const d = (iso: string) => new Date(iso);
const FIN = d('2027-03-10T09:00:00Z');
const location = (modif: Partial<LocationNotee> = {}): LocationNotee => ({
  statut: 'TERMINEE',
  dateFin: FIN,
  retourLe: d('2027-03-10T15:00:00Z'),
  ...modif,
});

describe('période des avis', () => {
  it('dure 14 jours après la restitution réelle', () => {
    const periode = periodeAvis(location(), regles);
    expect(periode).toEqual({ debut: d('2027-03-10T15:00:00Z'), fin: d('2027-03-24T15:00:00Z') });
    expect(dansPeriode(periode, d('2027-03-10T14:59:59Z'))).toBe(false);
    expect(dansPeriode(periode, d('2027-03-10T15:00:00Z'))).toBe(true);
    expect(dansPeriode(periode, d('2027-03-24T14:59:59Z'))).toBe(true);
    expect(dansPeriode(periode, d('2027-03-24T15:00:00Z'))).toBe(false);
  });

  it("s'ouvre 24 h après la fin prévue si le loueur ne confirme pas le retour", () => {
    const periode = periodeAvis(location({ statut: 'EN_COURS', retourLe: null }), regles);
    expect(periode).toEqual({ debut: d('2027-03-11T09:00:00Z'), fin: d('2027-03-25T09:00:00Z') });
  });

  it.each(['CONFIRMEE', 'ANNULEE_CLIENT', 'EXPIREE'] as const)('reste fermée : %s', (statut) => {
    const periode = periodeAvis(location({ statut, retourLe: null }), regles);
    expect(periode).toBeNull();
    expect(dansPeriode(periode, d('2027-03-12T09:00:00Z'))).toBe(false);
  });
});

describe('modification', () => {
  const createdAt = d('2027-03-12T10:00:00Z');
  it("est possible 5 minutes, sauf décision d'un agent", () => {
    const fin = d('2027-03-12T10:05:00Z');
    expect(finModification({ createdAt, modereLe: null }, regles, createdAt)).toEqual(fin);
    expect(finModification({ createdAt, modereLe: null }, regles, fin)).toBeNull();
    expect(finModification({ createdAt, modereLe: createdAt }, regles, createdAt)).toBeNull();
  });
});

describe('découverte', () => {
  const periode = periodeAvis(location(), regles);
  const mien = { createdAt: d('2027-03-12T10:00:00Z') };
  const decouvert = (maintenant: string, autre?: { createdAt: Date }) =>
    estDecouvert(mien, autre, periode, regles, d(maintenant));

  it("attend l'autre avis, ou la fin du délai", () => {
    expect(decouvert('2027-03-20T10:00:00Z')).toBe(false);
    expect(decouvert('2027-03-24T15:00:00Z')).toBe(true);
  });
  it('attend que plus personne ne puisse modifier le sien', () => {
    const autre = { createdAt: d('2027-03-13T10:00:00Z') };
    expect(decouvert('2027-03-13T10:04:59Z', autre)).toBe(false);
    expect(decouvert('2027-03-13T10:05:00Z', autre)).toBe(true);
    const tardif = { createdAt: d('2027-03-24T14:58:00Z') };
    expect(decouvert('2027-03-24T15:01:00Z', tardif)).toBe(false);
    expect(decouvert('2027-03-24T15:03:00Z', tardif)).toBe(true);
  });
});

it("n'affiche que l'initiale du nom", () => {
  expect(nomPublic({ prenom: 'Sarah', nom: 'mabika' })).toBe('Sarah M.');
  expect(nomPublic({ prenom: 'Élie ', nom: ' Éyéghé' })).toBe('Élie É.');
  expect(nomPublic({ prenom: 'Awa', nom: '' })).toBe('Awa');
});
