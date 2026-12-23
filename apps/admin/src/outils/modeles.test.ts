import type { ReponseModele } from '@bougna/shared';
import { describe, expect, it } from 'vitest';
import { estModifie, grouperModeles } from './modeles';

const modele = (
  evenement: string,
  canal: ReponseModele['canal'],
  groupe: string,
): ReponseModele => ({
  evenement,
  canal,
  groupe,
  titre: 'Titre',
  contenu: 'Texte',
  emailObligatoire: false,
  variables: ['prenom'],
  origine: { titre: 'Titre', contenu: 'Texte' },
  modifieLe: '2026-12-23T08:00:00.000Z',
});

describe('modèles de messages', () => {
  it('réunit les deux canaux d’un événement, par rubrique', () => {
    const groupes = grouperModeles([
      modele('A', 'PUSH', 'compte'),
      modele('A', 'EMAIL', 'compte'),
      modele('B', 'PUSH', 'argent'),
      modele('C', 'EMAIL', 'compte'),
    ]);
    expect(groupes.map(([nom, lignes]) => [nom, lignes.map((l) => l.map((m) => m.canal))])).toEqual(
      [
        ['compte', [['PUSH', 'EMAIL'], ['EMAIL']]],
        ['argent', [['PUSH']]],
      ],
    );
  });

  it('repère un texte différent de celui d’origine', () => {
    const origine = modele('A', 'PUSH', 'compte');
    expect(estModifie(origine)).toBe(false);
    expect(estModifie({ ...origine, contenu: 'Autre' })).toBe(true);
    expect(estModifie({ ...origine, origine: null, contenu: 'Autre' })).toBe(false);
  });
});
