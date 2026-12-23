import { Injectable } from '@nestjs/common';
import {
  type FiltreModeration,
  OrigineSuspension,
  type ReponseAnnonceModeration,
  type ReponseDetailModeration,
  type ReponsePaginee,
  StatutAnnonce,
  StatutDocument,
} from '@bougna/shared';
import { conflit, interdit, introuvable } from '../commun/erreurs';
import type { Agent } from '../commun/requete';
import { journaliser, verrouillerVehicule } from '../commun/tracabilite';
import { documentsEnRegle } from '../domaine/eligibilite';
import type { DocumentKyc, Prisma } from '../generated/prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { DocumentsService } from '../utilisateurs/documents.service';
import {
  type Annonce,
  changerStatutAnnonce,
  inclusAnnonce,
  nomVehicule,
  versDocumentVehicule,
} from './annonce';
import { STATUTS_SOUMIS } from './annonces.service';
import { PresentationService } from './presentation.service';

const inclusModeration = {
  ...inclusAnnonce,
  loueur: { select: { id: true, prenom: true, nom: true, telephone: true, statutKyc: true } },
} satisfies Prisma.VehiculeInclude;

type AnnonceModeree = Prisma.VehiculeGetPayload<{ include: typeof inclusModeration }>;

const enAttente = (document: DocumentKyc) => document.statut === StatutDocument.EN_ATTENTE;

/** US-ADM-02. Chaque décision est historisée, journalisée et notifiée au loueur. */
@Injectable()
export class ModerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presentation: PresentationService,
    private readonly documents: DocumentsService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * EN_MODERATION liste tout ce qui attend une décision, donc aussi les documents
   * renouvelés d'annonces déjà publiées. Les plus anciens d'abord.
   */
  async lister({
    statut,
    page,
    limit,
  }: FiltreModeration): Promise<ReponsePaginee<ReponseAnnonceModeration>> {
    const where: Prisma.VehiculeWhereInput = {
      deletedAt: null,
      ...(statut === StatutAnnonce.EN_MODERATION
        ? {
            OR: [
              { statut },
              {
                statut: { in: [StatutAnnonce.PUBLIEE, StatutAnnonce.SUSPENDUE] },
                documents: { some: { deletedAt: null, statut: StatutDocument.EN_ATTENTE } },
              },
            ],
          }
        : { statut }),
    };
    const [annonces, total] = await this.prisma.$transaction([
      this.prisma.vehicule.findMany({
        where,
        include: inclusModeration,
        orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.vehicule.count({ where }),
    ]);
    return {
      data: annonces.map((annonce) => ({
        ...this.presentation.resume(annonce),
        loueur: { id: annonce.loueurId, nom: `${annonce.loueur.prenom} ${annonce.loueur.nom}` },
        documentsEnAttente: annonce.documents.filter(enAttente).length,
      })),
      meta: { page, limit, total },
    };
  }

  /** Chaque consultation des documents est journalisée (section 20). */
  async consulter(id: string, agent: Agent): Promise<ReponseDetailModeration> {
    const annonce = await this.trouver(this.prisma, id);
    const { prenom, nom, telephone, statutKyc } = annonce.loueur;
    await this.tracer(this.prisma, id, 'ANNONCE_CONSULTEE', agent);
    return {
      ...(await this.presentation.annonce(annonce)),
      loueur: { id: annonce.loueurId, nom: `${prenom} ${nom}`, telephone, statutKyc },
    };
  }

  /** Publier l'annonce valide ses documents en attente (arbitrage ÉTAPE 4). */
  async publier(id: string, documentIds: string[], agent: Agent): Promise<void> {
    const annonce = await this.traiter(id, agent, async (tx, annonce) => {
      this.exigerEnModeration(annonce);
      const aValider = annonce.documents.filter(enAttente);
      const examines = new Set(documentIds);
      if (examines.size !== aValider.length || !aValider.every((d) => examines.has(d.id))) {
        throw conflit('DOCUMENT_REMPLACE', 'Un document a été remplacé. Rouvrez le dossier.');
      }
      for (const document of aValider) {
        await this.documents.decider(tx, document, StatutDocument.VALIDE, agent);
      }
      await this.exigerDocumentsEnRegle(tx, id);
      await changerStatutAnnonce(tx, annonce, StatutAnnonce.PUBLIEE, { auteurId: agent.id });
      await this.tracer(tx, id, 'ANNONCE_PUBLIEE', agent);
    });
    await this.notifications.notifier(
      annonce.loueurId,
      'ANNONCE_PUBLIEE',
      variablesAnnonce(annonce),
    );
  }

  async refuser(id: string, motif: string, agent: Agent): Promise<void> {
    const annonce = await this.traiter(id, agent, async (tx, annonce) => {
      this.exigerEnModeration(annonce);
      await changerStatutAnnonce(tx, annonce, StatutAnnonce.REFUSEE, {
        auteurId: agent.id,
        motif,
      });
      await this.tracer(tx, id, 'ANNONCE_REFUSEE', agent, motif);
    });
    await this.notifications.notifier(annonce.loueurId, 'ANNONCE_REFUSEE', {
      ...variablesAnnonce(annonce),
      motif,
    });
  }

  /** Vaut aussi pour une annonce en pause : le loueur ne pourra plus la republier. */
  async suspendre(id: string, motif: string, agent: Agent): Promise<void> {
    const annonce = await this.traiter(id, agent, async (tx, annonce) => {
      if (annonce.origineSuspension === OrigineSuspension.BOUGNA) {
        throw conflit('DOSSIER_DEJA_TRAITE', 'Cette annonce est déjà suspendue par Bougna.');
      }
      await changerStatutAnnonce(tx, annonce, StatutAnnonce.SUSPENDUE, {
        auteurId: agent.id,
        origine: OrigineSuspension.BOUGNA,
        motif,
      });
      await this.tracer(tx, id, 'ANNONCE_SUSPENDUE', agent, motif);
    });
    await this.notifications.notifier(annonce.loueurId, 'ANNONCE_SUSPENDUE', {
      ...variablesAnnonce(annonce),
      motif,
    });
  }

  /** Lève une suspension décidée par Bougna, jamais la pause du loueur. */
  async retablir(id: string, motif: string, agent: Agent): Promise<void> {
    const annonce = await this.traiter(id, agent, async (tx, annonce) => {
      if (annonce.origineSuspension !== OrigineSuspension.BOUGNA) {
        throw conflit('DOSSIER_DEJA_TRAITE', "Cette annonce n'est pas suspendue par Bougna.");
      }
      await this.exigerDocumentsEnRegle(tx, id);
      await changerStatutAnnonce(tx, annonce, StatutAnnonce.PUBLIEE, {
        auteurId: agent.id,
        motif,
      });
      await this.tracer(tx, id, 'ANNONCE_RETABLIE', agent, motif);
    });
    await this.notifications.notifier(
      annonce.loueurId,
      'ANNONCE_RETABLIE',
      variablesAnnonce(annonce),
    );
  }

  /**
   * Document renouvelé d'une annonce déjà publiée. Si l'annonce était suspendue
   * pour expiration et que tout est en règle, elle est republiée.
   */
  async validerDocument(id: string, documentId: string, agent: Agent): Promise<void> {
    const annonce = await this.traiter(id, agent, async (tx, annonce) => {
      if (annonce.statut !== StatutAnnonce.PUBLIEE && annonce.statut !== StatutAnnonce.SUSPENDUE) {
        throw conflit('ANNONCE_NON_PUBLIEE', "Ce document se valide avec l'annonce.");
      }
      const document = this.trouverDocument(annonce, documentId);
      await this.documents.decider(tx, document, StatutDocument.VALIDE, agent);
      if (
        annonce.origineSuspension === OrigineSuspension.SYSTEME &&
        (await this.sontEnRegle(tx, id))
      ) {
        await changerStatutAnnonce(tx, annonce, StatutAnnonce.PUBLIEE, { auteurId: agent.id });
      }
    });
    await this.notifications.notifier(
      annonce.loueurId,
      'DOCUMENT_VEHICULE_VALIDE',
      variablesAnnonce(annonce),
    );
  }

  /** Aussi pendant la modération, pour indiquer au loueur quel document corriger. */
  async rejeterDocument(
    id: string,
    documentId: string,
    motif: string,
    agent: Agent,
  ): Promise<void> {
    const annonce = await this.traiter(id, agent, async (tx, annonce) => {
      if (!STATUTS_SOUMIS.includes(annonce.statut)) {
        throw conflit('DOSSIER_DEJA_TRAITE', "Cette annonce n'attend pas de décision.");
      }
      const document = this.trouverDocument(annonce, documentId);
      await this.documents.decider(tx, document, StatutDocument.REJETE, agent, motif);
    });
    await this.notifications.notifier(annonce.loueurId, 'DOCUMENT_VEHICULE_REJETE', {
      ...variablesAnnonce(annonce),
      motif,
    });
  }

  /** Verrouille l'annonce : une décision et une action du loueur ne se croisent pas. */
  private traiter(
    id: string,
    agent: Agent,
    action: (tx: Prisma.TransactionClient, annonce: Annonce) => Promise<void>,
  ): Promise<Annonce> {
    return this.prisma.$transaction(async (tx) => {
      await verrouillerVehicule(tx, id);
      const annonce = await this.trouver(tx, id);
      if (annonce.loueurId === agent.id) {
        throw interdit('PROPRE_DOSSIER', 'Un agent ne peut pas traiter sa propre annonce.');
      }
      await action(tx, annonce);
      return annonce;
    });
  }

  private async trouver(tx: Prisma.TransactionClient, id: string): Promise<AnnonceModeree> {
    const annonce = await tx.vehicule.findFirst({
      where: { id, deletedAt: null },
      include: inclusModeration,
    });
    if (!annonce) throw introuvable('Annonce introuvable.');
    return annonce;
  }

  private trouverDocument(annonce: Annonce, documentId: string): DocumentKyc {
    const document = annonce.documents.find((d) => d.id === documentId);
    if (!document) {
      throw conflit('DOCUMENT_REMPLACE', 'Le document a été remplacé. Rouvrez le dossier.');
    }
    return document;
  }

  private exigerEnModeration({ statut }: Annonce): void {
    if (statut !== StatutAnnonce.EN_MODERATION) {
      throw conflit('DOSSIER_DEJA_TRAITE', "Cette annonce n'est plus en modération.");
    }
  }

  private async sontEnRegle(tx: Prisma.TransactionClient, vehiculeId: string): Promise<boolean> {
    const documents = await tx.documentKyc.findMany({ where: { vehiculeId, deletedAt: null } });
    return documentsEnRegle(documents.map(versDocumentVehicule), new Date());
  }

  private async exigerDocumentsEnRegle(
    tx: Prisma.TransactionClient,
    vehiculeId: string,
  ): Promise<void> {
    if (!(await this.sontEnRegle(tx, vehiculeId))) {
      throw conflit('DOCUMENTS_NON_CONFORMES', 'Un document est manquant, rejeté ou expiré.');
    }
  }

  private tracer(
    tx: Prisma.TransactionClient,
    entiteId: string,
    action: string,
    agent: Agent,
    motif?: string,
  ): Promise<void> {
    return journaliser(tx, {
      acteurId: agent.id,
      action,
      entite: 'vehicule',
      entiteId,
      apres: motif ? { motif } : undefined,
      ip: agent.ip,
    });
  }
}

/** L'identifiant sert au lien de la notification. */
const variablesAnnonce = (annonce: Annonce) => ({
  vehicule_id: annonce.id,
  vehicule: nomVehicule(annonce),
});
