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

const pieceIdentite = {
  where: { type: TypeDocument.PIECE_IDENTITE, deletedAt: null },
  orderBy: { createdAt: 'desc' },
} satisfies Prisma.Utilisateur$documentsArgs;

type Dossier = Prisma.UtilisateurGetPayload<{ include: { documents: typeof pieceIdentite } }>;

@Injectable()
export class KycService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly documents: DocumentsService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Les dossiers les plus anciens d'abord. EN_ATTENTE liste tout ce qui attend une
   * décision, donc aussi les pièces renouvelées par des loueurs déjà validés.
   */
  async lister({ statut, page, limit }: FiltreKyc): Promise<ReponsePaginee<ReponseDossierKyc>> {
    const where = {
      ...(statut === StatutKyc.EN_ATTENTE
        ? { documents: { some: { ...pieceIdentite.where, statut: StatutDocument.EN_ATTENTE } } }
        : { statutKyc: statut }),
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

  /** La validation rétablit aussi un compte suspendu parce que sa pièce avait expiré. */
  async valider(id: string, documentId: string, agent: Agent): Promise<void> {
    const actif = await this.traiter(id, agent, async (tx, dossier) => {
      const ancien = dossier.statutKyc;
      const activer =
        ancien === StatutKyc.EN_ATTENTE ||
        (ancien === StatutKyc.SUSPENDU && (await this.estSuspenduParExpiration(tx, id)));
      await this.deciderDocument(tx, dossier, documentId, StatutDocument.VALIDE, agent);
      if (activer) await this.changerStatut(tx, dossier, StatutKyc.VALIDE, agent);
      return activer;
    });
    await this.notifications.notifier(id, actif ? 'KYC_VALIDE' : 'IDENTITE_RENOUVELEE');
  }

  /** Rejeter un renouvellement ne change pas le statut du loueur. */
  async rejeter(id: string, documentId: string, motif: string, agent: Agent): Promise<void> {
    await this.traiter(id, agent, async (tx, dossier) => {
      await this.deciderDocument(tx, dossier, documentId, StatutDocument.REJETE, agent, motif);
      if (dossier.statutKyc === StatutKyc.EN_ATTENTE) {
        await this.changerStatut(tx, dossier, StatutKyc.REJETE, agent, motif);
      }
    });
    await this.notifications.notifier(id, 'KYC_REJETE', { motif });
  }

  async suspendre(id: string, motif: string, agent: Agent): Promise<void> {
    await this.traiter(id, agent, (tx, dossier) =>
      this.changerStatut(tx, dossier, StatutKyc.SUSPENDU, agent, motif),
    );
    await this.notifications.notifier(id, 'KYC_SUSPENDU', { motif });
  }

  async retablir(id: string, motif: string, agent: Agent): Promise<void> {
    await this.traiter(id, agent, async (tx, dossier) => {
      if (dossier.statutKyc !== StatutKyc.SUSPENDU) {
        throw conflit('DOSSIER_DEJA_TRAITE', "Ce dossier n'est pas suspendu.");
      }
      if (!dossier.documents.some((d) => d.statut === StatutDocument.VALIDE)) {
        throw conflit('IDENTITE_EXPIREE', "Validez d'abord une pièce d'identité en cours.");
      }
      await this.changerStatut(tx, dossier, StatutKyc.VALIDE, agent, motif);
    });
    await this.notifications.notifier(id, 'KYC_RETABLI');
  }

  /** Verrouille le dossier : deux décisions, ou un dépôt, ne peuvent pas se croiser. */
  private traiter<T>(
    utilisateurId: string,
    agent: Agent,
    action: (tx: Prisma.TransactionClient, dossier: Dossier) => Promise<T>,
  ): Promise<T> {
    if (utilisateurId === agent.id) {
      throw interdit('PROPRE_DOSSIER', 'Un agent ne peut pas traiter son propre dossier.');
    }
    return this.prisma.$transaction(async (tx) => {
      await verrouillerUtilisateur(tx, utilisateurId);
      return action(tx, await this.trouver(tx, utilisateurId));
    });
  }

  private async changerStatut(
    tx: Prisma.TransactionClient,
    { id, statutKyc: ancien }: Dossier,
    nouveau: StatutKyc,
    agent: Agent,
    motif?: string,
  ): Promise<void> {
    verifierTransition(TRANSITIONS_KYC, ancien, nouveau);
    await tx.utilisateur.update({ where: { id }, data: { statutKyc: nouveau } });
    await historiserStatut(tx, {
      entite: 'UTILISATEUR_KYC',
      entiteId: id,
      ancienStatut: ancien,
      nouveauStatut: nouveau,
      auteurId: agent.id,
      commentaire: motif,
    });
    await journaliser(tx, {
      acteurId: agent.id,
      action: `KYC_${nouveau}`,
      entite: 'utilisateur',
      entiteId: id,
      avant: { statutKyc: ancien },
      apres: { statutKyc: nouveau, ...(motif ? { motif } : {}) },
      ip: agent.ip,
    });
  }

  private async deciderDocument(
    tx: Prisma.TransactionClient,
    dossier: Dossier,
    documentId: string,
    statut: StatutDocument,
    agent: Agent,
    motif?: string,
  ): Promise<void> {
    const document = dossier.documents[0];
    if (!document || document.id !== documentId) {
      throw conflit('DOCUMENT_REMPLACE', 'Le document a été remplacé. Rouvrez le dossier.');
    }
    if (document.statut !== StatutDocument.EN_ATTENTE) {
      throw conflit('DOSSIER_DEJA_TRAITE', 'Ce document a déjà été traité.');
    }
    const expiration = versJour(document.dateExpiration);
    if (statut === StatutDocument.VALIDE) {
      if (expiration && expiration < jourLocal(new Date())) {
        throw conflit('DOCUMENT_EXPIRE', 'Ce document est expiré : il ne peut pas être validé.');
      }
      // La nouvelle pièce remplace maintenant l'ancienne.
      await tx.documentKyc.updateMany({
        where: { ...pieceIdentite.where, utilisateurId: dossier.id, id: { not: documentId } },
        data: { deletedAt: new Date() },
      });
    }
    await tx.documentKyc.update({
      where: { id: documentId },
      data: { statut, motifRejet: motif ?? null, valideParId: agent.id, valideLe: new Date() },
    });
    await historiserStatut(tx, {
      entite: 'DOCUMENT_KYC',
      entiteId: documentId,
      ancienStatut: document.statut,
      nouveauStatut: statut,
      auteurId: agent.id,
      commentaire: motif,
    });
    await journaliser(tx, {
      acteurId: agent.id,
      action: `PIECE_IDENTITE_${statut}`,
      entite: 'document_kyc',
      entiteId: documentId,
      apres: { statut, ...(motif ? { motif } : {}) },
      ip: agent.ip,
    });
  }

  /** Une suspension sans auteur vient du contrôle automatique des échéances. */
  private async estSuspenduParExpiration(
    tx: Prisma.TransactionClient,
    utilisateurId: string,
  ): Promise<boolean> {
    const derniere = await tx.historiqueStatut.findFirst({
      where: { entite: 'UTILISATEUR_KYC', entiteId: utilisateurId },
      orderBy: { date: 'desc' },
    });
    return derniere?.nouveauStatut === StatutKyc.SUSPENDU && derniere.auteurId === null;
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
