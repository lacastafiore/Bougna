import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, env } from 'prisma/config';

// Prisma 7 ne charge plus .env tout seul : on lit celui de la racine du monorepo.
const fichierEnv = resolve(__dirname, '../../.env');
if (existsSync(fichierEnv)) {
  process.loadEnvFile(fichierEnv);
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: env('DATABASE_URL'),
  },
});
