import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

/**
 * Charge le fichier .env de la racine du monorepo s'il existe, puis valide
 * les variables. L'API refuse de démarrer si la configuration est invalide.
 */
const schemaEnv = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  API_PORT: z.coerce.number().int().positive().default(3000),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:3001,http://localhost:8081')
    .transform((valeur) =>
      valeur
        .split(',')
        .map((origine) => origine.trim())
        .filter(Boolean),
    ),
});

export type Env = z.infer<typeof schemaEnv>;

export function chargerEnv(): Env {
  const fichierEnv = resolve(__dirname, '../../../../.env');
  if (existsSync(fichierEnv)) {
    process.loadEnvFile(fichierEnv);
  }

  const resultat = schemaEnv.safeParse(process.env);
  if (!resultat.success) {
    throw new Error(`Configuration invalide :\n${z.prettifyError(resultat.error)}`);
  }
  return resultat.data;
}
