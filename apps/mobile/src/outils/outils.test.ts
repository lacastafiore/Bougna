import { schemaConnexion } from '@bougna/shared';
import { describe, expect, it } from 'vitest';
import { ErreurApi, erreursDeChamps, ErreurReseau, lireErreur } from '@/api/erreurs';
import { espaceInitial } from '@/api/espace';
import { depuisIso, formaterSaisieDate, versIso } from './dates';
import { controler } from './formulaire';
import { formaterDuree, messageErreur } from './messages';

describe('dates', () => {
  it('met en forme pendant la saisie', () => {
    expect(['1', '140', '14051992', '14/05/19923'].map(formaterSaisieDate)).toEqual([
      '1',
      '14/0',
      '14/05/1992',
      '14/05/1992',
    ]);
  });

  it('convertit les dates qui existent', () => {
    expect(versIso('29/02/2024')).toBe('2024-02-29');
    for (const fausse of ['29/02/2023', '31/04/2024', '01/13/2024', '1/1/2024', '01/01/0024', '']) {
      expect(versIso(fausse)).toBeNull();
    }
    expect(depuisIso('2024-02-29')).toBe('29/02/2024');
    expect(depuisIso('2024-02-29T10:00:00.000Z')).toBe('29/02/2024');
    expect(depuisIso(null)).toBe('');
  });
});

describe('formulaires', () => {
  it('donne un message par champ refusé', () => {
    const vide = controler(schemaConnexion, { identifiant: '', motDePasse: '' });
    expect(vide.donnees).toBeNull();
    expect(Object.keys(vide.erreurs)).toEqual(['identifiant', 'motDePasse']);
    const saisie = { identifiant: 'awa@example.test', motDePasse: 'x' };
    expect(controler(schemaConnexion, saisie)).toEqual({ donnees: saisie, erreurs: {} });
  });
});

describe('espace affiché', () => {
  it('suit le profil, puis le dernier choix', () => {
    expect(espaceInitial(['CLIENT'], 'loueur')).toBe('client');
    expect(espaceInitial(['LOUEUR'], null)).toBe('loueur');
    expect(espaceInitial(['CLIENT', 'LOUEUR'], 'loueur')).toBe('loueur');
    expect(espaceInitial(['CLIENT', 'LOUEUR'], null)).toBe('client');
    expect(espaceInitial(['ADMIN'], null)).toBe('client');
  });
});

describe("messages d'erreur", () => {
  const erreur = (statut: number, code: string, details?: unknown) =>
    lireErreur(statut, { code, message: 'Message API.', details, traceId: 'abc' });

  it('reprend le message de l’API, ou le nôtre', () => {
    expect(messageErreur(erreur(409, 'AUTRE'))).toBe('Message API.');
    expect(messageErreur(erreur(413, 'FICHIER_TROP_VOLUMINEUX'))).toMatch(/trop volumineux/);
    expect(messageErreur(erreur(500, 'ERREUR_INTERNE'))).toMatch(/Référence : abc$/);
    expect(messageErreur(new ErreurReseau())).toMatch(/réseau/);
    expect(messageErreur(new Error('x'))).toMatch(/Une erreur/);
    expect(messageErreur(lireErreur(404, '<html>'))).toMatch(/Une erreur/);
  });

  it("indique l'attente après trop de tentatives", () => {
    expect(messageErreur(erreur(429, 'TROP', { attendreSecondes: 600 }))).toMatch(/10 min/);
    expect(messageErreur(erreur(429, 'TROP'))).toBe('Message API.');
    expect(formaterDuree(45)).toBe('45 s');
  });

  it('range les refus par champ', () => {
    const details = [
      { champ: 'email', message: 'Invalide' },
      { champ: 'email', message: 'Second' },
      { autre: 1 },
    ];
    expect(erreursDeChamps(erreur(422, 'DONNEES_INVALIDES', details))).toEqual({
      email: 'Invalide',
    });
    expect(erreursDeChamps(new ErreurApi(409, 'X', ''))).toEqual({});
  });
});
