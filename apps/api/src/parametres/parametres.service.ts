import { Injectable } from '@nestjs/common';
import type { Parametres } from '@bougna/shared';
import { lireParametres } from '../domaine/parametres';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ParametresService {
  constructor(private readonly prisma: PrismaService) {}

  /** Relus à chaque appel : un changement du back-office s'applique aussitôt. */
  async lire(): Promise<Parametres> {
    return lireParametres(await this.prisma.parametre.findMany());
  }
}
