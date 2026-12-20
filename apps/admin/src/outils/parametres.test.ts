import { type ReponseParametre, schemaParametres } from '@bougna/shared';
import { describe, expect, it } from 'vitest';
import { fr } from '@/i18n/fr';
import { ecrirePaliers, grouper, lirePaliers, lireSaisie, presenterValeur } from './parametres';

const parametre = (cle: string, valeur: string, type: ReponseParametre['type'] = 'ENTIER') => ({
  cle,
  valeur,
  type,
  description: cle,
  modifieLe: '2026-12-20T08:00:00.000Z',
});

describe('paramètres', () => {
  it('lit les nombres saisis à la française et refuse le reste', () => {
    const taux = parametre('commission.taux', '12.5', 'DECIMAL');
    expect(presenterValeur(taux)).toBe('12,5');
    expect(lireSaisie(taux, ' 10,5 ')).toBe('10.5');
    for (const saisie of ['', '101', 'dix']) expect(lireSaisie(taux, saisie)).toBeUndefined();
    expect(lireSaisie(parametre('otp.duree_minutes', '10'), '1.5')).toBeUndefined();
  });

  it('lit une liste de nombres', () => {
    const alertes = parametre('kyc.alertes_expiration_jours', '[30,15]', 'JSON');
    expect(presenterValeur(alertes)).toBe('30, 15');
    expect(lireSaisie(alertes, '45, 30')).toBe('[45,30]');
    expect(lireSaisie(alertes, 'demain')).toBeUndefined();
  });

  it('accepte un contact vide, mais pas un contact faux', () => {
    const telephone = parametre('contact.telephone', '', 'TEXTE');
    expect(lireSaisie(telephone, '')).toBe('');
    expect(lireSaisie(telephone, '077 00 00 01')).toBe('077 00 00 01');
    expect(lireSaisie(telephone, '123')).toBeUndefined();
  });

  it('remet les paliers d’annulation dans l’ordre', () => {
    const politique = (saisie: string) =>
      lireSaisie(parametre('annulation.politique', '[]', 'JSON'), saisie);
    const paliers = [
      { heures: '0', part: '0' },
      { heures: '48', part: '100' },
    ];
    const ecrits = ecrirePaliers(paliers);
    expect(politique(ecrits)).toBe(ecrits);
    expect(lirePaliers(ecrits)).toEqual([paliers[1], paliers[0]]);
    expect(politique(ecrirePaliers([{ heures: '24', part: '50' }]))).toBeUndefined();
    expect(politique(ecrirePaliers([{ heures: '0', part: '' }]))).toBeUndefined();
  });

  it('garde visible un réglage inconnu', () => {
    const groupes = grouper([parametre('nouveau.cle', '1'), parametre('commission.taux', '15')]);
    expect(groupes.map(([groupe]) => groupe)).toEqual(['argent', 'autres']);
  });
});

describe('textes', () => {
  it('nomme chaque réglage connu', () => {
    const cles = Object.keys(schemaParametres.shape).map((cle) => cle.replaceAll('.', '_'));
    expect(Object.keys(fr.parametre.noms).sort()).toEqual(cles.sort());
  });
});
