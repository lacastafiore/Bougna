import { createHmac, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import {
  type EtatDoubleAuthentification,
  type ReponsePreparation,
  ROLES_AGENT,
} from '@bougna/shared';
import { ChiffrementService } from '../commun/chiffrement';
import { conflit, interdit, introuvable, invalide, tropDeRequetes } from '../commun/erreurs';
import type { Agent } from '../commun/requete';
import { journaliser, verrouillerUtilisateur } from '../commun/tracabilite';
import { ENV, type Env } from '../config/env';
import { ajouterMinutes } from '../domaine/temps';
import { adresseTotp, base32, verifierTotp } from '../domaine/totp';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { SessionOuverte } from './auth.service';
import { fermerSessions, JetonsService, type Origine } from './jetons.service';

const NB_CODES_SECOURS = 10;
const ESSAIS_MAX = 5;
const BLOCAGE_MINUTES = 15;

/** Utilisateur et nature de sa session, donnés par la garde. */
interface Demandeur {
  id: string;
  doubleAuthentification: boolean;
}

const codeRefuse = () =>
  invalide(
    'CODE_INCORRECT',
    'Code incorrect ou déjà utilisé. Attendez le suivant, et vérifiez l’heure du téléphone.',
  );

/** Efface la double authentification et ferme les sessions : l'agent la réactive ensuite. */
export async function effacerDoubleAuthentification(
  tx: Prisma.TransactionClient,
  id: string,
  auteur: { id: string | null; ip?: string },
): Promise<void> {
  await verrouillerUtilisateur(tx, id);
  await tx.doubleAuthentification.deleteMany({ where: { utilisateurId: id } });
  await fermerSessions(tx, id);
  await journaliser(tx, {
    acteurId: auteur.id,
    action: 'DOUBLE_AUTHENTIFICATION_EFFACEE',
    entite: 'utilisateur',
    entiteId: id,
    ip: auteur.ip,
  });
}

/**
 * Obligatoire pour le back-office (section 20). Le mot de passe seul ouvre une session
 * sans aucun droit d'agent ; un code la remplace par une session complète.
 */
@Injectable()
export class DoubleAuthentificationService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly prisma: PrismaService,
    private readonly chiffrement: ChiffrementService,
    private readonly jetons: JetonsService,
  ) {}

  /** Ce que la session doit encore faire ; null pour un client ou un loueur. */
  async etat(id: string, validee: boolean): Promise<EtatDoubleAuthentification | null> {
    const compte = await this.lireCompte(this.prisma, id);
    if (!compte.estAgent) return null;
    if (validee) return 'VALIDEE';
    return compte.reglage?.activeLe ? 'CODE_REQUIS' : 'A_ACTIVER';
  }

  /** Un nouveau secret à chaque demande. L'ancien téléphone marche jusqu'à l'activation. */
  async preparer(demandeur: Demandeur): Promise<ReponsePreparation> {
    const { id } = demandeur;
    const secret = base32(randomBytes(20));
    const secretEnAttente = this.chiffrement.chiffrer(secret, this.contexte(id));
    const email = await this.prisma.$transaction(async (tx) => {
      const compte = await this.exigerActivable(tx, demandeur);
      await tx.doubleAuthentification.upsert({
        where: { utilisateurId: id },
        update: { secretEnAttente },
        create: { utilisateurId: id, secretEnAttente },
      });
      return compte.email;
    });
    return { secret, adresse: adresseTotp(secret, email) };
  }

  /** Les autres sessions sont fermées et les anciens codes de secours remplacés. */
  async activer(
    demandeur: Demandeur,
    code: string,
    origine: Origine,
  ): Promise<SessionOuverte & { codesSecours: string[] }> {
    const { id } = demandeur;
    const codesSecours = Array.from({ length: NB_CODES_SECOURS }, () =>
      base32(randomBytes(7)).slice(0, 10),
    );
    const session = await this.prisma.$transaction(async (tx) => {
      const { reglage } = await this.exigerActivable(tx, demandeur);
      const secretChiffre = reglage?.secretEnAttente;
      if (!secretChiffre) {
        throw conflit('ACTIVATION_CADUQUE', 'Cette activation n’est plus valable. Recommencez-la.');
      }
      const maintenant = new Date();
      const pas = verifierTotp(this.dechiffrer(secretChiffre, id), code, maintenant);
      if (pas === null) throw codeRefuse();
      await tx.doubleAuthentification.update({
        where: { utilisateurId: id },
        data: {
          secretChiffre,
          secretEnAttente: null,
          activeLe: maintenant,
          dernierPas: pas,
          codesSecours: codesSecours.map((secours) => this.hacher(id, secours)),
          echecs: 0,
          bloqueJusqua: null,
        },
      });
      await fermerSessions(tx, id);
      await journaliser(tx, {
        acteurId: id,
        action: 'DOUBLE_AUTHENTIFICATION_ACTIVEE',
        entite: 'utilisateur',
        entiteId: id,
        ip: origine.ip,
      });
      return this.jetons.ouvrirSession(id, origine, { doubleAuthentification: true, tx });
    });
    return {
      ...session,
      utilisateurId: id,
      codesSecours: codesSecours.map((secours) => `${secours.slice(0, 5)}-${secours.slice(5)}`),
    };
  }

  /**
   * Code de l'application, ou code de secours. Les essais sont comptés en base : la
   * protection tient même si Redis est en panne.
   */
  async verifier(id: string, code: string, origine: Origine): Promise<SessionOuverte> {
    const maintenant = new Date();
    const resultat = await this.prisma.$transaction(async (tx) => {
      await verrouillerUtilisateur(tx, id);
      const { estAgent, reglage } = await this.lireCompte(tx, id);
      if (!estAgent || !reglage?.activeLe || !reglage.secretChiffre) {
        throw conflit('DOUBLE_AUTHENTIFICATION_INACTIVE', 'Activez la double authentification.');
      }
      const attente = (reglage.bloqueJusqua?.getTime() ?? 0) - maintenant.getTime();
      if (attente > 0) return { attendreSecondes: Math.ceil(attente / 1000) };

      const pas = verifierTotp(
        this.dechiffrer(reglage.secretChiffre, id),
        code,
        maintenant,
        reglage.dernierPas,
      );
      const secours = this.hacher(id, code);
      const parSecours = pas === null && reglage.codesSecours.includes(secours);
      if (pas === null && !parSecours) {
        // Le refus est levé après la transaction : sinon, l'essai ne serait pas compté.
        const echecs = reglage.echecs + 1;
        const bloquer = echecs >= ESSAIS_MAX;
        await tx.doubleAuthentification.update({
          where: { utilisateurId: id },
          data: {
            echecs: bloquer ? 0 : echecs,
            bloqueJusqua: bloquer ? ajouterMinutes(maintenant, BLOCAGE_MINUTES) : null,
          },
        });
        return null;
      }
      const codesSecours = reglage.codesSecours.filter((autre) => autre !== secours);
      await tx.doubleAuthentification.update({
        where: { utilisateurId: id },
        data: { dernierPas: pas ?? undefined, codesSecours, echecs: 0, bloqueJusqua: null },
      });
      if (parSecours) {
        await journaliser(tx, {
          acteurId: id,
          action: 'CODE_SECOURS_UTILISE',
          entite: 'utilisateur',
          entiteId: id,
          apres: { restants: codesSecours.length },
          ip: origine.ip,
        });
      }
      return this.jetons.ouvrirSession(id, origine, { doubleAuthentification: true, tx });
    });
    if (!resultat) throw codeRefuse();
    if ('attendreSecondes' in resultat) {
      throw tropDeRequetes(
        'TROP_DE_TENTATIVES',
        'Trop de codes incorrects. Réessayez un peu plus tard.',
        resultat.attendreSecondes,
      );
    }
    return { ...resultat, utilisateurId: id };
  }

  /** Téléphone perdu, sans code de secours : un autre administrateur remet à zéro. */
  async effacer(agentId: string, auteur: Agent): Promise<void> {
    if (agentId === auteur.id) {
      throw interdit(
        'PROPRE_COMPTE',
        'Un administrateur ne réinitialise pas sa propre double authentification.',
      );
    }
    await this.prisma.$transaction(async (tx) => {
      const agent = await tx.utilisateur.count({
        where: {
          id: agentId,
          deletedAt: null,
          roles: { some: { role: { in: [...ROLES_AGENT] } } },
        },
      });
      if (agent === 0) throw introuvable('Agent introuvable.');
      await effacerDoubleAuthentification(tx, agentId, auteur);
    });
  }

  /** Déjà active : seule une session validée par un code peut changer de téléphone. */
  private async exigerActivable(
    tx: Prisma.TransactionClient,
    { id, doubleAuthentification }: Demandeur,
  ) {
    await verrouillerUtilisateur(tx, id);
    const compte = await this.lireCompte(tx, id);
    if (!compte.estAgent) throw interdit('ACCES_INTERDIT', 'Réservé aux agents de Bougna.');
    if (compte.reglage?.activeLe && !doubleAuthentification) {
      throw interdit('DOUBLE_AUTHENTIFICATION_REQUISE', 'Saisissez d’abord votre code.');
    }
    return compte;
  }

  private async lireCompte(tx: Prisma.TransactionClient, id: string) {
    const compte = await tx.utilisateur.findUniqueOrThrow({
      where: { id },
      select: {
        email: true,
        doubleAuthentification: true,
        roles: { where: { role: { in: [...ROLES_AGENT] } }, select: { role: true } },
      },
    });
    return {
      email: compte.email,
      estAgent: compte.roles.length > 0,
      reglage: compte.doubleAuthentification,
    };
  }

  private contexte(id: string): string {
    return `double-authentification:${id}`;
  }

  private dechiffrer(secretChiffre: string, id: string): string {
    return this.chiffrement.dechiffrer(secretChiffre, this.contexte(id));
  }

  /** Empreinte avec secret : une fuite de la base ne suffit pas à retrouver les codes. */
  private hacher(id: string, code: string): string {
    return createHmac('sha256', this.env.OTP_SECRET).update(`secours:${id}:${code}`).digest('hex');
  }
}
