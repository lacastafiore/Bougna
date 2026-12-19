import { Inject, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { ENV, type Env } from '../config/env';
import { Prisma, PrismaClient } from '../generated/prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(@Inject(ENV) env: Env) {
    super({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}

/** Violation d'une contrainte d'unicité. */
export function estDoublon(erreur: unknown): boolean {
  return erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === 'P2002';
}

/**
 * Violation de reservation_sans_chevauchement (SQLSTATE 23P01). Prisma n'a pas de
 * code pour une contrainte d'exclusion : le nom de la contrainte est dans l'erreur.
 */
export function estChevauchement(erreur: unknown): boolean {
  return erreur instanceof Error && /reservation_sans_chevauchement|23P01/.test(erreur.message);
}
