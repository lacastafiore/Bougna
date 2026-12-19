import { CanActivate, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '@bougna/shared';
import type { Request } from 'express';
import { interdit, nonAuthentifie } from '../commun/erreurs';
import { PrismaService } from '../prisma/prisma.service';
import { JetonsService } from './jetons.service';

const CLE_PUBLIC = 'public';
const CLE_ROLES = 'roles';

/** Route ouverte aux visiteurs. Sans ce décorateur, toute route exige une connexion. */
export const Public = () => SetMetadata(CLE_PUBLIC, true);

/** Au moins un de ces rôles est requis (section 13). */
export const Roles = (...roles: Role[]) => SetMetadata(CLE_ROLES, roles);

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jetons: JetonsService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(contexte: ExecutionContext): Promise<boolean> {
    const cibles = [contexte.getHandler(), contexte.getClass()];
    if (this.reflector.getAllAndOverride<boolean | undefined>(CLE_PUBLIC, cibles)) return true;

    const requete = contexte.switchToHttp().getRequest<Request>();
    const [type, jeton] = requete.header('authorization')?.split(' ') ?? [];
    const id = type === 'Bearer' && jeton ? await this.jetons.lireAcces(jeton) : null;
    if (!id) throw nonAuthentifie('NON_AUTHENTIFIE', 'Connexion requise.');

    // Relu en base : un rôle retiré ou un compte supprimé prend effet aussitôt.
    const utilisateur = await this.prisma.utilisateur.findFirst({
      where: { id, deletedAt: null, telephoneVerifieLe: { not: null } },
      select: { statutKyc: true, roles: { select: { role: true } } },
    });
    if (!utilisateur) throw nonAuthentifie('NON_AUTHENTIFIE', 'Connexion requise.');
    const roles = utilisateur.roles.map(({ role }) => role);
    requete.utilisateur = { id, statutKyc: utilisateur.statutKyc, roles };

    const requis = this.reflector.getAllAndOverride<Role[] | undefined>(CLE_ROLES, cibles);
    if (requis && !requis.some((role) => roles.includes(role))) {
      throw interdit('ACCES_INTERDIT', "Vous n'avez pas accès à cette ressource.");
    }
    return true;
  }
}
