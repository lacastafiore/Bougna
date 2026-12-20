import { describe, expect, it } from 'vitest';
import { lireCorps } from './transport';

describe('lecture des réponses', () => {
  it('garde une seule marque UTF-8 en tête du relevé, pour les accents dans Excel', () => {
    const attendu = '\ufeff"Versé le"';
    expect(lireCorps('"Versé le"', 'text/csv; charset=utf-8')).toBe(attendu);
    expect(lireCorps(attendu, 'text/csv; charset=utf-8')).toBe(attendu);
  });

  it('lit le JSON et ignore une réponse illisible', () => {
    expect(lireCorps('{"ok":true}', 'application/json')).toEqual({ ok: true });
    expect(lireCorps('<html>', 'text/html')).toBeNull();
    expect(lireCorps('', null)).toBeNull();
  });
});
