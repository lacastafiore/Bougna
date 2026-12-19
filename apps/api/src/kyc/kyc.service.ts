import { Injectable } from '@nestjs/common';
import {
  type FiltreKyc,
  type ReponseDetailKyc,
  type ReponseDossierKyc,
  type ReponsePaginee,
  Role,
  StatutDocument,
  StatutKyc,
  TypeDocument,
} from '@bougna/shared';
import { versJour } from '../commun/dates';
import { conflit, interdit, introuvable } from '../commun/erreurs';
import { historiserStatut, journaliser, verrouillerUtilisateur } from '../commun/tracabilite';
import { jourLocal } from '../domaine/temps';
import { TRANSITIONS_KYC, verifierTransition } from '../domaine/transitions';
import type { Prisma } from '../generated/prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { DocumentsService } from '../utilisateurs/documents.service';

export interface Agent {
  id: string;
  ip: string;
}

interface Decision {
  nouveau: StatutKyc;
  /** À préciser quand plusieurs statuts mènent au même résultat. */
  depuis?: StatutKyc;
  /** Pièce d'identité examinée par l'agent. */
  documentId?: string;
  motif?: string;
}

const pieceIdentite = {
  where: { type: TypeDocument.PIECE_IDENTITE, deletedAt: null },
  orderBy: { createdAt: 'desc' },
  take: 1,
} satisfies Prisma.Utilisateur$documentsArgs;

type Dossier = Prisma.UtilisateurGetPayload<{ include: { documents: typeof pieceIdentite } }>;

@Injectable()
export class KycService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly documents: DocumentsService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Les dossiers les plus anciens d'abord. */
  async lister({ statut, page, limit }: FiltreKyc): Promise<ReponsePaginee<ReponseDossierKyc>> {
    const where = {
      statutKyc: statut,
      deletedAt: null,
      telephoneVerifieLe: { not: null },
      roles: { some: { role: Role.LOUEUR } },
    } satisfies Prisma.UtilisateurWhereInput;
    const [dossiers, total] = await this.prisma.$transaction([
      this.prisma.utilisateur.findMany({
        where,
        include: { documents: pieceIdentite },
        // L'identifiant (UUID v7) suit l'ordre de création et départage les égalités.
        orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.utilisateur.count({ where }),
    ]);
    return { data: dossiers.map((d) => this.resumer(d)), meta: { page, limit, total } };
  }

  /** Chaque consultation des documents est journalisée (section 20). */
  async consulter(utilisateurId: string, agent: Agent): Promise<ReponseDetailKyc> {
    const dossier = await this.trouver(this.prisma, utilisateurId);
    const historique = await this.prisma.historiqueStatut.findMany({
      where: { entite: 'UTILISATEUR_KYC', entiteId: utilisateurId },
      include: { auteur: { select: { prenom: true, nom: true } } },
      orderBy: { date: 'desc' },
    });
    await journaliser(this.prisma, {
      acteurId: agent.id,
      action: 'KYC_CONSULTE',
      entite: 'utilisateur',
      entiteId: utilisateurId,
      ip: agent.ip,
    });
    return {
      ...this.resumer(dossier),
      documents: await Promise.all(dossier.documents.map((d) => this.documents.presenter(d))),
      historique: historique.map((h) => ({
        ancienStatut: h.ancienStatut,
        nouveauStatut: h.nouveauStatut,
        auteur: h.auteur && `${h.auteur.prenom} ${h.auteur.nom}`,
        commentaire: h.commentaire,
        date: h.date.toISOString(),
      })),
    };
  }

  async valider(id: string, documentId: string, agent: Agent): Promise<void> {
    const depuis = StatutKyc.EN_ATTENTE;
    await this.decider(id, agent, { nouveau: StatutKyc.VALIDE, depuis, documentId });
    await this.notifications.notifier(id, 'KYC_VALIDE');
  }

  async rejeter(id: string, documentId: string, motif: string, agent: Agent): Promise<void> {
    await this.decider(id, agent, { nouveau: StatutKyc.REJETE, documentId, motif });
    await this.notifications.notifier(id, 'KYC_REJETE', { motif });
  }

  async suspendre(id: string, motif: string, agent: Agent): Promise<void> {
    await this.decider(id, agent, { nouveau: StatutKyc.SUSPENDU, motif });
    await this.notifications.notifier(id, 'KYC_SUSPENDU', { motif });
  }

  async retablir(id: string, motif: string, agent: Agent): Promise<void> {
    const depuis = StatutKyc.SUSPENDU;
    await this.decider(id, agent, { nouveau: StatutKyc.VALIDE, depuis, motif });
    await this.notifications.notifier(id, 'KYC_RETABLI');
  }

  private async decider(utilisateurId: string, agent: Agent, decision: Decision): Promise<void> {
    const { nouveau, depuis, motif } = decision;
    if (utilisateurId === agent.id) {
      throw interdit('PROPRE_DOSSIER', 'Un agent ne peut pas traiter son propre dossier.');
    }
    await this.prisma.$transaction(async (tx) => {
      await verrouillerUtilisateur(tx, utilisateurId);
      const dossier = await this.trouver(tx, utilisateurId);
      const ancien = dossier.statutKyc;
      if (depuis && ancien !== depuis) {
        throw conflit('DOSSIER_DEJA_TRAITE', 'Ce dossier a déjà été traité.', { statut: ancien });
      }
      verifierTransition(TRANSITIONS_KYC, ancien, nouveau);

      if (decision.documentId) await this.deciderDocument(tx, dossier, agent, decision);
      await tx.utilisateur.update({
        where: { id: utilisateurId },
        data: { statutKyc: nouveau },
      });
      await historiserStatut(tx, {
        entite: 'UTILISATEUR_KYC',
        entiteId: utilisateurId,
        ancienStatut: ancien,
        nouveauStatut: nouveau,
        auteurId: agent.id,
        commentaire: motif,
      });
      await journaliser(tx, {
        acteurId: agent.id,
        action: `KYC_${nouveau}`,
        entite: 'utilisateur',
        entiteId: utilisateurId,
        avant: { statutKyc: ancien },
        apres: { statutKyc: nouveau, ...(motif ? { motif } : {}) },
        ip: agent.ip,
      });
    });
  }

  private async deciderDocument(
    tx: Prisma.TransactionClient,
    dossier: Dossier,
    agent: Agent,
    { documentId, nouveau, motif }: Decision,
  ): Promise<void> {
    const document = dossier.documents[0];
    if (!document || document.id !== documentId) {
      throw conflit('DOCUMENT_REMPLACE', 'Le document a été remplacé. Rouvrez le dossier.');
    }
    const valide = nouveau === StatutKyc.VALIDE;
    const expiration = versJour(document.dateExpiration);
    if (valide && expiration && expiration < jourLocal(new Date())) {
      throw conflit('DOCUMENT_EXPIRE', 'Ce document est expiré : il ne peut pas être validé.');
    }
    const statut = valide ? StatutDocument.VALIDE : StatutDocument.REJETE;
    await tx.documentKyc.update({
      where: { id: document.id },
      data: { statut, motifRejet: motif ?? null, valideParId: agent.id, valideLe: new Date() },
    });
    await historiserStatut(tx, {
      entite: 'DOCUMENT_KYC',
      entiteId: document.id,
      ancienStatut: document.statut,
      nouveauStatut: statut,
      auteurId: agent.id,
      commentaire: motif,
    });
  }

  private async trouver(tx: Prisma.TransactionClient, id: string): Promise<Dossier> {
    const dossier = await tx.utilisateur.findFirst({
      where: { id, deletedAt: null, roles: { some: { role: Role.LOUEUR } } },
      include: { documents: pieceIdentite },
    });
    if (!dossier) throw introuvable('Dossier introuvable.');
    return dossier;
  }

  private resumer(dossier: Dossier): ReponseDossierKyc {
    return {
      utilisateurId: dossier.id,
      prenom: dossier.prenom,
      nom: dossier.nom,
      email: dossier.email,
      telephone: dossier.telephone,
      statutKyc: dossier.statutKyc,
      deposeLe: dossier.documents[0]?.createdAt.toISOString() ?? null,
    };
  }
}
