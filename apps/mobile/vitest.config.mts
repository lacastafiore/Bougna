import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const source = (chemin: string) => fileURLToPath(new URL(chemin, import.meta.url));

/** Logique sans interface : session, erreurs, dates et formulaires. */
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
      include: [
        'src/api/{client,erreurs,espace}.ts',
        'src/outils/{annonce,calendrier,criteres,dates,messages,montants,periode,reservation}.ts',
      ],
      thresholds: { lines: 70, functions: 70, branches: 70, statements: 70 },
    },
  },
});
