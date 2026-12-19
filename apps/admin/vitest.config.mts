import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const source = (chemin: string) => fileURLToPath(new URL(chemin, import.meta.url));

/** Logique sans interface : session, droits, adresses et messages. */
export default defineConfig({
  resolve: {
    alias: {
      '@bougna/shared': source('../../packages/shared/src/index.ts'),
      '@': source('./src'),
    },
  },
  test: {
    include: ['src/**/*.test.ts'],
    coverage: {
      include: ['src/api/client.ts', 'src/outils/{acces,actions,filtre,formats,messages}.ts'],
      thresholds: { lines: 70, functions: 70, branches: 70, statements: 70 },
    },
  },
});
