import { describe, expect, it } from 'vitest';
import {
  estPayee,
  finEchanges,
  type LocationDiscutee,
  masquerCoordonnees,
  peutEcrire,
} from './messagerie';

const regles = { 'messagerie.fermeture_heures': 48 };
const d = (iso: string) => new Date(iso);
const location = (modif: Partial<LocationDiscutee> = {}): LocationDiscutee => ({
  statut: 'CONFIRMEE',
  reponseLoueurAvant: null,
  dateFin: d('2027-03-10T09:00:00Z'),
  retourLe: null,
  statutLe: d('2027-03-01T09:00:00Z'),
  ...modif,
});

describe('durée des échanges', () => {
  it('commence au paiement', () => {
    expect(estPayee(location({ statut: 'EN_ATTENTE_PAIEMENT' }))).toBe(false);
    expect(estPayee(location({ statut: 'EXPIREE' }))).toBe(false);
    expect(estPayee(location({ statut: 'EN_ATTENTE_LOUEUR' }))).toBe(true);
    const sansReponse = { reponseLoueurAvant: d('2027-03-01T09:00:00Z') };
    expect(estPayee(location({ statut: 'EXPIREE', ...sansReponse }))).toBe(true);
  });

  it('continue tant que le véhicule n’est pas rendu', () => {
    const enRetard = location({ statut: 'EN_COURS' });
    expect(finEchanges(enRetard, regles)).toBeNull();
    expect(peutEcrire(enRetard, regles, d('2027-06-01T09:00:00Z'))).toBe(true);
  });

  it('s’arrête 48 h après le retour réel', () => {
    const rendue = location({ statut: 'TERMINEE', retourLe: d('2027-03-10T15:00:00Z') });
    expect(finEchanges(rendue, regles)).toEqual(d('2027-03-12T15:00:00Z'));
    expect(peutEcrire(rendue, regles, d('2027-03-12T14:59:59Z'))).toBe(true);
    expect(peutEcrire(rendue, regles, d('2027-03-12T15:00:00Z'))).toBe(false);
  });

  it.each(['ANNULEE_CLIENT', 'ANNULEE_LOUEUR', 'ANNULEE_ADMIN', 'REFUSEE'] as const)(
    's’arrête 48 h après : %s',
    (statut) => {
      expect(finEchanges(location({ statut }), regles)).toEqual(d('2027-03-03T09:00:00Z'));
    },
  );

  it('reste fermée sans paiement', () => {
    const maintenant = d('2027-03-01T09:00:00Z');
    expect(peutEcrire(location({ statut: 'EN_ATTENTE_PAIEMENT' }), regles, maintenant)).toBe(false);
    expect(peutEcrire(location({ statut: 'EXPIREE' }), regles, maintenant)).toBe(false);
  });
});

describe('coordonnées masquées', () => {
  it.each([
    ['Appelez-moi au 077 12 34 56.', 'Appelez-moi au [masqué].'],
    ['077123456', '[masqué]'],
    ['+241 77 12 34 56 merci', '[masqué] merci'],
    ['00241-77-12-34-56', '[masqué]'],
    ['0 7 7 1 2 3 4 5 6', '[masqué]'],
    ['07.71.23.45', '[masqué]'],
    ['(077) 12/34/56', '[masqué]'],
    ['077, 12, 34, 56', '[masqué]'],
    ['０７７１２３４５６', '[masqué]'],
    ['wa.me/24177123456', 'wa.me/[masqué]'],
    ['01/02/2027 77 12 34 56', '01/02/2027 [masqué]'],
    ['Écrivez à awa.ndong@exemple.com svp', 'Écrivez à [masqué] svp'],
    ['awa @ exemple . com', '[masqué]'],
    ['awa@exemple. com', '[masqué]'],
    ['Mon email : awa@exemple.com. Rendez-vous à 9 h.', 'Mon email : [masqué]. Rendez-vous à 9 h.'],
    ['awa(at)exemple.com', '[masqué]'],
    ['awa arobase exemple point com', '[masqué]'],
  ])('%s', (texte, attendu) => {
    expect(masquerCoordonnees(texte)).toEqual({ texte: attendu, masque: true });
  });

  it.each([
    'Bonjour, la voiture a-t-elle un GPS ?',
    'Départ le 12/01/2027 à 09:00, retour le 15/01/2027 à 18h30.',
    'Du 12/01/2027 au 15/01/2027',
    'Le total est de 1 050 000 FCFA, dont 105 000 FCFA de caution.',
    'La caution est de 10 500 000 FCFA.',
    'Elle a 123 456 km et la vidange est à 130 000.',
    'Réservation BGN-2026-000123',
    '105 000 FCFA le 12/01/2027 pour BGN-2026-000123',
    'Rendez-vous @ 9h devant la gare',
    'Rien ²',
    '',
  ])('laisse intact : %s', (texte) => {
    expect(masquerCoordonnees(texte)).toEqual({ texte, masque: false });
  });

  it('reste rapide sur un long texte', () => {
    const debut = performance.now();
    for (const morceau of ['1 ', 'a', 'a.', '1 2 3 a', '@a', '12/01/2027 ']) {
      masquerCoordonnees(morceau.repeat(1000).slice(0, 1000));
    }
    expect(performance.now() - debut).toBeLessThan(500);
  });
});
