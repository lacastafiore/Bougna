import { describe, expect, it } from 'vitest';
import { adresseTotp, base32, codeTotp, verifierTotp } from './totp';

/** Secret des exemples de la RFC 6238. */
const SECRET = base32(Buffer.from('12345678901234567890'));
const a = (secondes: number) => new Date(secondes * 1000);

describe('codes des applications d’authentification', () => {
  it('encode le secret en base 32', () => {
    expect(SECRET).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(base32(Buffer.from('foob'))).toBe('MZXW6YQ');
  });

  it.each([
    [59, '287082'],
    [1111111109, '081804'],
    [1111111111, '050471'],
    [1234567890, '005924'],
    [2000000000, '279037'],
    [20000000000, '353130'],
  ])('donne le code de la RFC 6238 à %i s', (secondes, code) => {
    expect(codeTotp(SECRET, a(secondes))).toBe(code);
  });

  it('tolère un pas d’écart, pas deux', () => {
    const code = codeTotp(SECRET, a(3000));
    expect(verifierTotp(SECRET, code, a(3000))).toBe(100);
    expect(verifierTotp(SECRET, code, a(3030))).toBe(100);
    expect(verifierTotp(SECRET, code, a(2970))).toBe(100);
    expect(verifierTotp(SECRET, code, a(3060))).toBeNull();
    expect(verifierTotp(SECRET, code, a(2940))).toBeNull();
  });

  it('refuse un code déjà utilisé, ou plus ancien que le dernier', () => {
    const code = codeTotp(SECRET, a(3000));
    expect(verifierTotp(SECRET, code, a(3000), 100)).toBeNull();
    expect(verifierTotp(SECRET, code, a(3030), 101)).toBeNull();
    expect(verifierTotp(SECRET, code, a(3000), 99)).toBe(100);
  });

  it('refuse un code mal formé', () => {
    for (const code of ['', '12345', '1234567', 'é12345']) {
      expect(verifierTotp(SECRET, code, a(3000))).toBeNull();
    }
  });

  it('construit l’adresse du QR code', () => {
    expect(adresseTotp('ABC', 'awa+1@bougna.ga')).toBe(
      'otpauth://totp/Bougna:awa%2B1%40bougna.ga?secret=ABC&issuer=Bougna',
    );
  });
});
