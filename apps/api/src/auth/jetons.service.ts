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
  /** Session ouverte avec un code : elle seule donne les droits d'agent. */
  doubleAuthentification: boolean;
}

export interface Acces {
  id: string;
  doubleAuthentification: boolean;
}

export interface Origine {
  ip: string;
  userAgent?: string;
}

const empreinte = (jeton: string) => createHash('sha256').update(jeton).digest('hex');

/** remplaceParId est effacé : le délai de grâce ne doit pas rouvrir de session. */
export async function fermerSessions(
  tx: Prisma.TransactionClient,
  utilisateurId: string,
): Promise<void> {
  await tx.sessionRafraichissement.updateMany({
    where: { utilisateurId, expireLe: { gt: new Date() } },
    data: { revoqueLe: new Date(), remplaceParId: null },
  });
}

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
    {
      doubleAuthentification = false,
      tx = this.prisma,
    }: { doubleAuthentification?: boolean; tx?: Prisma.TransactionClient } = {},
  ): Promise<Jetons & { sessionId: string }> {
    const refreshToken = randomBytes(32).toString('base64url');
    const session = await tx.sessionRafraichissement.create({
      data: {
        utilisateurId,
        jetonHash: empreinte(refreshToken),
        expireLe: new Date(Date.now() + DUREE_SESSION_MS),
        ip: origine.ip,
        userAgent: origine.userAgent?.slice(0, 300),
        doubleAuthentification,
      },
    });
    const accessToken = await this.jwt.signAsync({
      sub: utilisateurId,
      mfa: doubleAuthentification,
    });
    return { accessToken, refreshToken, doubleAuthentification, sessionId: session.id };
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
    const { id, utilisateurId, doubleAuthentification } = session;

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
        return this.ouvrirSession(utilisateurId, origine, { doubleAuthentification, tx });
      }
      const nouvelle = await this.ouvrirSession(utilisateurId, origine, {
        doubleAuthentification,
        tx,
      });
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
    await fermerSessions(tx, utilisateurId);
  }

  /** Utilisateur du jeton, ou null si celui-ci est invalide ou expiré. */
  async lireAcces(jeton: string): Promise<Acces | null> {
    try {
      const { sub, mfa } = await this.jwt.verifyAsync<{ sub?: string; mfa?: boolean }>(jeton);
      return sub ? { id: sub, doubleAuthentification: mfa === true } : null;
    } catch {
      return null;
    }
  }
}
