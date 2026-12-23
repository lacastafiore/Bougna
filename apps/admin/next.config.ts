import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';
import type { NextConfig } from 'next';

/** Le .env est à la racine ; seule l'adresse publique de l'API en sort, jamais les secrets. */
const fichierEnv = resolve(process.cwd(), '../../.env');
const racine = existsSync(fichierEnv) ? parseEnv(readFileSync(fichierEnv, 'utf8')) : {};

const nextConfig: NextConfig = {
  // Image Docker : un dossier autonome, avec les seules dépendances utiles.
  ...(process.env.NEXT_SORTIE === 'standalone' && {
    output: 'standalone',
    outputFileTracingRoot: resolve(process.cwd(), '../..'),
  }),
  transpilePackages: ['@bougna/shared', '@bougna/ui'],
  poweredByHeader: false,
  // En développement, le bouton de Next cachait « Se déconnecter ».
  devIndicators: { position: 'bottom-right' },
  // « next dev » n'écrit pas de consignes pour assistants dans le dépôt.
  agentRules: false,
  experimental: { agentUpgrade: false },
  env: {
    NEXT_PUBLIC_API_URL:
      process.env.NEXT_PUBLIC_API_URL ??
      racine.NEXT_PUBLIC_API_URL ??
      'http://localhost:3000/api/v1',
  },
  headers: async () => [
    {
      source: '/:chemin*',
      headers: [
        // Aucun autre site ne peut afficher le back-office dans un cadre.
        { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'no-referrer' },
      ],
    },
  ],
};

export default nextConfig;
