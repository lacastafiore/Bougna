import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

const secret = z.string().min(32, 'Au moins 32 caractères');

const secrets = (env: {
  JWT_SECRET: string;
  OTP_SECRET: string;
  CHIFFREMENT_SECRET: string;
  PAIEMENT_WEBHOOK_SECRET: string;
}) => [env.JWT_SECRET, env.OTP_SECRET, env.CHIFFREMENT_SECRET, env.PAIEMENT_WEBHOOK_SECRET];

/**
 * Charge le fichier .env de la racine du monorepo s'il existe, puis valide
 * les variables. L'API refuse de démarrer si la configuration est invalide.
 */
const schemaEnv = z
  .object({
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
    TRUST_PROXY: z.coerce.number().int().nonnegative().default(0),
    DATABASE_URL: z.string().min(1),
    REDIS_URL: z.string().min(1),
    S3_ENDPOINT: z.url(),
    S3_REGION: z.string().default('us-east-1'),
    S3_ACCESS_KEY: z.string().min(1),
    S3_SECRET_KEY: z.string().min(1),
    S3_BUCKET_PUBLIC: z.string().min(1),
    S3_BUCKET_PRIVE: z.string().min(1),
    /** Adresse publique des photos (CDN) ; par défaut, celle du bucket public. */
    S3_PUBLIC_URL: z
      .string()
      .optional()
      .transform((valeur) => valeur || undefined)
      .pipe(z.url().optional()),
    /** Chiffrement côté serveur des documents privés (section 20). */
    S3_CHIFFREMENT: z.enum(['aucun', 'AES256', 'aws:kms']).default('aucun'),
    JWT_SECRET: secret,
    OTP_SECRET: secret,
    /** Chiffre les numéros d'encaissement des loueurs. Le perdre les rend illisibles. */
    CHIFFREMENT_SECRET: secret,
    /** Signature des webhooks du prestataire de paiement. */
    PAIEMENT_WEBHOOK_SECRET: secret,
    /** Le bac à sable accepte des paiements fictifs : à autoriser exprès en production. */
    PAIEMENT_SIMULE_AUTORISE: z.enum(['oui', 'non']).default('non'),
  })
  .refine((env) => new Set(secrets(env)).size === secrets(env).length, {
    error: 'Les secrets doivent tous être différents',
    path: ['OTP_SECRET'],
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.PAIEMENT_SIMULE_AUTORISE === 'oui', {
    error: 'Seul le paiement simulé existe : PAIEMENT_SIMULE_AUTORISE=oui (recette uniquement)',
    path: ['PAIEMENT_SIMULE_AUTORISE'],
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.S3_CHIFFREMENT !== 'aucun', {
    error: 'Le chiffrement des documents est obligatoire en production',
    path: ['S3_CHIFFREMENT'],
  })
  .refine(
    (env) =>
      env.NODE_ENV !== 'production' ||
      !secrets(env).some((valeur) => valeur.startsWith('dev-uniquement')),
    { error: 'Secrets de développement interdits en production', path: ['JWT_SECRET'] },
  );

export type Env = z.infer<typeof schemaEnv>;

/** Jeton d'injection de la configuration validée. */
export const ENV = Symbol('ENV');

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
