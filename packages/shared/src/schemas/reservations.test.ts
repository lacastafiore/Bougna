import { describe, expect, it } from 'vitest';
import { schemaReponseAbsence } from './reservations';

describe('réponse du client signalé absent', () => {
  const accepte = (saisie: object) => schemaReponseAbsence.safeParse(saisie).success;
  it('demande une explication pour contester, pas pour arriver', () => {
    expect(accepte({ reponse: 'ARRIVE' })).toBe(true);
    expect(accepte({ reponse: 'CONTESTE' })).toBe(false);
    expect(accepte({ reponse: 'CONTESTE', texte: 'Je suis sur place.' })).toBe(true);
  });
});
