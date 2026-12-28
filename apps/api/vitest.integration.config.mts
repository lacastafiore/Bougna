import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const fichierEnv = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(fichierEnv)) process.loadEnvFile(fichierEnv);
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL est requis (voir .env.example)');

// Base à part, recréée à chaque lancement : la base de développement n'est jamais touchée.
const url = new URL(process.env.DATABASE_URL);
const baseTest = 'bougna_test_integration';
const administration = url.toString();
url.pathname = `/${baseTest}`;
process.env.DATABASE_URL = url.toString();

export default defineConfig({
  resolve: {
    alias: {
      '@bougna/shared': fileURLToPath(
        new URL('../../packages/shared/src/index.ts', import.meta.url),
      ),
      '@bougna/ui': fileURLToPath(new URL('../../packages/ui/src/index.ts', import.meta.url)),
    },
  },
  test: {
    include: ['test/**/*.int.test.ts'],
    globalSetup: ['test/preparation.ts'],
    provide: { administration, baseTest },
    // Large : les fichiers se partagent la machine avec les serveurs de développement.
    testTimeout: 30_000,
    hookTimeout: 30_000,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: url.toString(),
      // Chaque test simule sa propre adresse IP avec X-Forwarded-For.
      TRUST_PROXY: '1',
      JWT_SECRET: 'secret-de-test-pour-les-jetons-jwt-000',
      OTP_SECRET: 'secret-de-test-pour-les-codes-otp-0000',
      CHIFFREMENT_SECRET: 'secret-de-test-pour-le-chiffrement-000',
      CODES_CANAL: 'EMAIL',
      RESEND_WEBHOOK_SECRET: 'whsec_c2VjcmV0LWRlLXRlc3QtcG91ci1yZXNlbmQ=',
      PAIEMENT_WEBHOOK_SECRET: 'secret-de-test-pour-les-webhooks-0000',
    },
  },
});
