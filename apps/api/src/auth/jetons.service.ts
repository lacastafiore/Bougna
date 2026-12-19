import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { nonAuthentifie } from '../commun/erreurs';
import { JOUR_MS } from '../domaine/temps';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/** Durées fixées par la section 14.1. */
export const DUREE_ACCES_SECONDES = 15 * 60;
export const DUREE_SESSION_MS = 30 * JOUR_MS;

/**
 * Délai pendant lequel un jeton déjà échangé reste accepté : réponse perdue sur
 * un réseau instable, ou deux onglets qui se renouvellent en même temps.
 */
const GRACE_MS = 30_000;

export interface Jetons {
  accessToken: string;
  refreshToken: string;
}

export interface Origine {
  ip: string;
  userAgent?: string;
}

const empreinte = (jeton: string) => createHash('sha256').update(jeton).digest('hex');

const sessionExpiree = () =>
  nonAuthentifie('SESSION_EXPIREE', 'Votre session a expiré. Reconnectez-vous.');

@Injectable()
export class JetonsService {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async ouvrirSession(
    utilisateurId: string,
    origine: Origine,
    tx: Prisma.TransactionClient = this.prisma,
  ): Promise<Jetons & { sessionId: string }> {
    const refreshToken = randomBytes(32).toString('base64url');
    const session = await tx.sessionRafraichissement.create({
      data: {
        utilisateurId,
        jetonHash: empreinte(refreshToken),
        expireLe: new Date(Date.now() + DUREE_SESSION_MS),
        ip: origine.ip,
        userAgent: origine.userAgent?.slice(0, 300),
      },
    });
    const accessToken = await this.jwt.signAsync({ sub: utilisateurId });
    return { accessToken, refreshToken, sessionId: session.id };
  }

  /** Échange un jeton contre un nouveau : chaque jeton ne sert qu'une fois. */
  async renouveler(
    refreshToken: string,
    origine: Origine,
  ): Promise<Jetons & { utilisateurId: string }> {
    const session = await this.prisma.sessionRafraichissement.findUnique({
      where: { jetonHash: empreinte(refreshToken) },
      include: { utilisateur: { select: { deletedAt: true } } },
    });
    const maintenant = new Date();
    if (!session || session.expireLe <= maintenant || session.utilisateur.deletedAt) {
      throw sessionExpiree();
    }
    const { id, utilisateurId } = session;

    const jetons = await this.prisma.$transaction(async (tx) => {
      // La condition sur revoqueLe départage deux demandes simultanées.
      const { count } = await tx.sessionRafraichissement.updateMany({
        where: { id, revoqueLe: null },
        data: { revoqueLe: maintenant },
      });
      if (count === 0) {
        const actuelle = await tx.sessionRafraichissement.findUniqueOrThrow({ where: { id } });
        // Sans remplaçante, la session a été fermée (déconnexion, mot de passe).
        if (!actuelle.remplaceParId || !actuelle.revoqueLe) return 'FERMEE';
        if (maintenant.getTime() - actuelle.revoqueLe.getTime() > GRACE_MS) return 'REUTILISEE';
        return this.ouvrirSession(utilisateurId, origine, tx);
      }
      const nouvelle = await this.ouvrirSession(utilisateurId, origine, tx);
      await tx.sessionRafraichissement.update({
        where: { id },
        data: { remplaceParId: nouvelle.sessionId },
      });
      return nouvelle;
    });

    if (jetons === 'REUTILISEE') {
      // Un ancien jeton rejoué a sans doute été volé : tout est déconnecté.
      await this.fermerToutes(utilisateurId);
    }
    if (typeof jetons === 'string') throw sessionExpiree();
    return { ...jetons, utilisateurId };
  }

  async fermer(refreshToken: string): Promise<void> {
    await this.prisma.sessionRafraichissement.updateMany({
      where: { jetonHash: empreinte(refreshToken), revoqueLe: null },
      data: { revoqueLe: new Date() },
    });
  }

  async fermerToutes(
    utilisateurId: string,
    tx: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    // remplaceParId est effacé : le délai de grâce ne doit pas rouvrir de session.
    await tx.sessionRafraichissement.updateMany({
      where: { utilisateurId, expireLe: { gt: new Date() } },
      data: { revoqueLe: new Date(), remplaceParId: null },
    });
  }

  /** Identifiant de l'utilisateur, ou null si le jeton est invalide ou expiré. */
  async lireAcces(jeton: string): Promise<string | null> {
    try {
      const { sub } = await this.jwt.verifyAsync<{ sub?: string }>(jeton);
      return sub ?? null;
    } catch {
      return null;
    }
  }
}
