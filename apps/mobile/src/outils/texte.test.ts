import { describe, expect, it } from 'vitest';
import { afficherTelephone } from './texte';

describe('texte', () => {
  it('espace un numéro gabonais', () => {
    expect(afficherTelephone('+24177000001')).toBe('+241 77 00 00 01');
  });
});
