import { describe, expect, it } from 'vitest';
import { lireCorps, lireFichier } from './transport';

describe('lecture des réponses', () => {
  it('garde une seule marque UTF-8 en tête du relevé, pour les accents dans Excel', () => {
    const attendu = '\ufeff"Versé le"';
    expect(lireCorps('"Versé le"', 'text/csv; charset=utf-8')).toBe(attendu);
    expect(lireCorps(attendu, 'text/csv; charset=utf-8')).toBe(attendu);
  });

  it('rend un fichier en octets, et un refus en JSON', () => {
    const octets = (texte: string) => new TextEncoder().encode(texte).buffer;
    expect(lireFichier(200, octets('%PDF'), 'application/pdf')).toEqual(
      new Uint8Array([37, 80, 68, 70]),
    );
    expect(lireFichier(404, octets('{"code":"é"}'), 'application/json')).toEqual({ code: 'é' });
    expect(lireFichier(0, null, null)).toBeNull();
  });

  it('lit le JSON et ignore une réponse illisible', () => {
    expect(lireCorps('{"ok":true}', 'application/json')).toEqual({ ok: true });
    expect(lireCorps('<html>', 'text/html')).toBeNull();
    expect(lireCorps('', null)).toBeNull();
  });
});
