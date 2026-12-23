import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { PrismaPg } from '@prisma/adapter-pg';
import type { TestProject } from 'vitest/node';
import { modelesNotification } from '../src/notifications/modeles';
import { parametres } from '../prisma/parametres';
import { PrismaClient } from '../src/generated/prisma/client';

declare module 'vitest' {
  interface ProvidedContext {
    administration: string;
    baseTest: string;
  }
}

const ouvrir = (connectionString: string | undefined) =>
  new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

/** Recrée la base de test, applique les migrations et charge les réglages par défaut. */
export default async function preparer({ config }: TestProject): Promise<void> {
  const { administration, baseTest } = config.provide;
  const admin = ouvrir(administration);
  await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${baseTest}" WITH (FORCE)`);
  await admin.$executeRawUnsafe(`CREATE DATABASE "${baseTest}"`);
  await admin.$disconnect();

  const prismaCli = createRequire(__filename).resolve('prisma/build/index.js');
  execFileSync(process.execPath, [prismaCli, 'migrate', 'deploy'], { stdio: 'pipe' });

  const prisma = ouvrir(process.env.DATABASE_URL);
  await prisma.parametre.createMany({ data: parametres, skipDuplicates: true });
  await prisma.modeleNotification.createMany({ data: modelesNotification });
  await prisma.$disconnect();
}
