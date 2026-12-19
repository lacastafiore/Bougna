/** Colonne DATE de Prisma vers AAAA-MM-JJ. */
export function versJour(date: Date | null): string | null {
  return date?.toISOString().slice(0, 10) ?? null;
}

/** AAAA-MM-JJ vers la valeur attendue par une colonne DATE. */
export function depuisJour(jour: string): Date {
  return new Date(`${jour}T00:00:00Z`);
}
