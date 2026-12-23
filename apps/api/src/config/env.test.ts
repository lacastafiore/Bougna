import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chargerEnv } from './env';

const PRODUCTION = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://base',
  REDIS_URL: 'redis://cache',
  S3_ENDPOINT: 'https://stockage.test',
  S3_ACCESS_KEY: 'cle',
  S3_SECRET_KEY: 'secret',
  S3_BUCKET_PUBLIC: 'public',
  S3_BUCKET_PRIVE: 'prive',
  S3_CHIFFREMENT: 'AES256',
  JWT_SECRET: 'a'.repeat(32),
  OTP_SECRET: 'b'.repeat(32),
  CHIFFREMENT_SECRET: 'c'.repeat(32),
  PAIEMENT_WEBHOOK_SECRET: 'd'.repeat(32),
  PAIEMENT_SIMULE_AUTORISE: 'oui',
  CODES_CANAL: 'EMAIL',
  RESEND_API_KEY: 'cle-de-test',
};

describe('configuration de production', () => {
  beforeEach(() => Object.entries(PRODUCTION).forEach(([cle, v]) => vi.stubEnv(cle, v)));
  afterEach(() => vi.unstubAllEnvs());

  it('accepte une configuration complète', () => {
    expect(chargerEnv()).toMatchObject({ NODE_ENV: 'production', S3_CHIFFREMENT: 'AES256' });
  });
  it.each([
    ['S3_CHIFFREMENT', 'aucun'],
    ['RESEND_API_KEY', ''],
    ['JWT_SECRET', 'court'],
    ['JWT_SECRET', 'b'.repeat(32)],
    ['PAIEMENT_SIMULE_AUTORISE', 'non'],
    ['PAIEMENT_WEBHOOK_SECRET', 'c'.repeat(32)],
    ['OTP_SECRET', 'dev-uniquement-otp-a-remplacer-en-production'],
  ])('refuse %s = « %s »', (cle, valeur) => {
    vi.stubEnv(cle, valeur);
    expect(() => chargerEnv()).toThrow('Configuration invalide');
  });
});
