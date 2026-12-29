import * as partage from '@bougna/shared';
import { describe, expect, it } from 'vitest';
import { parametres as seed } from '../../prisma/parametres';
import * as prisma from '../generated/prisma/enums';
import { lireParametres } from './parametres';

const avec = (cle: string, valeur: string) =>
  seed.map((ligne) => (ligne.cle === cle ? { ...ligne, valeur } : ligne));

describe('paramètres métier', () => {
  it('lit les valeurs par défaut du seed', () => {
    expect(lireParametres(seed)).toMatchObject({
      'commission.taux': 15,
      'reservation.tampon_minutes': 120,
      'kyc.alertes_expiration_jours': [30, 15, 7, 1],
      'cgu.version': '1.0',
    });
  });
  it('connaît toutes les clés du seed', () => {
    expect(Object.keys(lireParametres(seed)).sort()).toEqual(seed.map((l) => l.cle).sort());
  });
  it('refuse une clé absente', () => {
    expect(() => lireParametres(seed.slice(1))).toThrow('commission.taux');
  });
  it.each([
    ['commission.taux', ''],
    ['commission.taux', '101'],
    ['reservation.tampon_minutes', 'abc'],
    ['reservation.delai_paiement_minutes', '1.5'],
    ['annonce.photos_min', '11'],
    ['annulation.politique', '{'],
    ['annulation.politique', '[]'],
  ])('refuse %s = « %s »', (cle, valeur) =>
    expect(() => lireParametres(avec(cle, valeur))).toThrow(),
  );
});

describe('énumérations', () => {
  it.each(Object.keys(prisma))('%s est identique dans Prisma et dans @bougna/shared', (nom) => {
    expect((partage as Record<string, unknown>)[nom]).toEqual(
      (prisma as Record<string, unknown>)[nom],
    );
  });
});
