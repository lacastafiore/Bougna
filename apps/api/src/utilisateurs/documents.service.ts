import { randomUUID } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type DepotDocument,
  DOCUMENTS_UTILISATEUR,
  type ReponseDocument,
  Role,
  StatutDocument,
  StatutKyc,
  TypeDocument,
} from '@bougna/shared';
import { depuisJour, versJour } from '../commun/dates';
import { conflit, ErreurApi, interdit, invalide } from '../commun/erreurs';
import type { Agent, UtilisateurConnecte } from '../commun/requete';
import { historiserStatut, journaliser, verrouillerUtilisateur } from '../commun/tracabilite';
import { jourLocal } from '../domaine/temps';
import { TRANSITIONS_KYC, verifierTransition } from '../domaine/transitions';
import type { DocumentKyc, Prisma } from '../generated/prisma/client';
import { ParametresService } from '../parametres/parametres.service';
import { PrismaService } from '../prisma/prisma.service';
import { detecterFormat, type FormatFichier } from '../stockage/fichiers';
import { StockageService } from '../stockage/stockage.service';

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly parametres: ParametresService,
    private readonly stockage: StockageService,
  ) {}

  async lister(utilisateurId: string): Promise<ReponseDocument[]> {
    const documents = await this.prisma.documentKyc.findMany({
      where: { utilisateurId, vehiculeId: null, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    return Promise.all(documents.map((document) => this.presenter(document)));
  }

  /**
   * US-LOU-01 et US-CLI-04. Un nouveau dépôt remplace le document du même type.
   * Déposer sa pièce d'identité soumet le dossier KYC ; pour un loueur déjà
   * validé, c'est un renouvellement : l'ancienne reste jusqu'à la décision.
   */
  async deposer(
    { id: utilisateurId, roles }: UtilisateurConnecte,
    { type, dateExpiration }: DepotDocument,
    contenu: Buffer,
  ): Promise<ReponseDocument> {
    if (!(DOCUMENTS_UTILISATEUR as readonly TypeDocument[]).includes(type)) {
      throw invalide('DOCUMENT_VEHICULE', 'Ce document se dépose depuis la fiche du véhicule.');
    }
    const estIdentite = type === TypeDocument.PIECE_IDENTITE;
    if (!roles.includes(estIdentite ? Role.LOUEUR : Role.CLIENT)) {
      throw interdit(
        'PROFIL_REQUIS',
        `Activez votre profil ${estIdentite ? 'loueur' : 'client'} pour déposer ce document.`,
      );
    }
    const document = await this.enregistrer(
      { utilisateurId, vehiculeId: null },
      { type, dateExpiration },
      contenu,
      async (tx) => {
        // Un dépôt et une décision du modérateur ne se croisent pas.
        await verrouillerUtilisateur(tx, utilisateurId);
        if (estIdentite) await this.soumettreDossier(tx, utilisateurId);
      },
    );
    return this.presenter(document);
  }

  /**
   * Stocke le fichier, puis remplace le document en attente ou rejeté du même
   * type. `preparer` pose le verrou et les contrôles propres au dossier.
   */
  async enregistrer(
    proprietaire: { utilisateurId: string; vehiculeId: string | null },
    { type, dateExpiration }: Pick<DepotDocument, 'type' | 'dateExpiration'>,
    contenu: Buffer,
    preparer: (tx: Prisma.TransactionClient) => Promise<void>,
  ): Promise<DocumentKyc> {
    if (dateExpiration && dateExpiration < jourLocal(new Date())) {
      throw invalide('DOCUMENT_EXPIRE', 'Ce document est expiré.');
    }
    const format = await this.controlerFichier(contenu);
    const cle = `kyc/${proprietaire.utilisateurId}/${randomUUID()}.${format.extension}`;
    await this.stockage.deposerPrive(cle, contenu, format.type);
    try {
      return await this.prisma.$transaction(async (tx) => {
        await preparer(tx);
        await tx.documentKyc.updateMany({
          where: {
            ...proprietaire,
            type,
            deletedAt: null,
            statut: { in: [StatutDocument.EN_ATTENTE, StatutDocument.REJETE] },
          },
          data: { deletedAt: new Date() },
        });
        return tx.documentKyc.create({
          data: {
            ...proprietaire,
            type,
            fichierCle: cle,
            dateExpiration: dateExpiration && depuisJour(dateExpiration),
          },
        });
      });
    } catch (erreur) {
      await this.stockage.supprimerPrive(cle);
      throw erreur;
    }
  }

  /** Décision d'un agent. Un document validé remplace l'ancien du même type. */
  async decider(
    tx: Prisma.TransactionClient,
    document: DocumentKyc,
    statut: 'VALIDE' | 'REJETE',
    agent: Agent,
    motif?: string,
  ): Promise<void> {
    const { id, type, utilisateurId, vehiculeId } = document;
    if (document.statut !== StatutDocument.EN_ATTENTE) {
      throw conflit('DOSSIER_DEJA_TRAITE', 'Ce document a déjà été traité.');
    }
    if (statut === StatutDocument.VALIDE) {
      const expiration = versJour(document.dateExpiration);
      if (expiration && expiration < jourLocal(new Date())) {
        throw conflit('DOCUMENT_EXPIRE', 'Ce document est expiré : il ne peut pas être validé.');
      }
      await tx.documentKyc.updateMany({
        where: { type, utilisateurId, vehiculeId, deletedAt: null, id: { not: id } },
        data: { deletedAt: new Date() },
      });
    }
    await tx.documentKyc.update({
      where: { id },
      data: { statut, motifRejet: motif ?? null, valideParId: agent.id, valideLe: new Date() },
    });
    await historiserStatut(tx, {
      entite: 'DOCUMENT_KYC',
      entiteId: id,
      ancienStatut: document.statut,
      nouveauStatut: statut,
      auteurId: agent.id,
      commentaire: motif,
    });
    await journaliser(tx, {
      acteurId: agent.id,
      action: `${type}_${statut}`,
      entite: 'document_kyc',
      entiteId: id,
      apres: { statut, ...(motif ? { motif } : {}) },
      ip: agent.ip,
    });
  }

  async presenter(document: DocumentKyc): Promise<ReponseDocument> {
    return {
      id: document.id,
      type: document.type,
      statut: document.statut,
      motifRejet: document.motifRejet,
      dateExpiration: versJour(document.dateExpiration),
      deposeLe: document.createdAt.toISOString(),
      url: await this.stockage.lienPrive(document.fichierCle),
    };
  }

  private async soumettreDossier(
    tx: Prisma.TransactionClient,
    utilisateurId: string,
  ): Promise<void> {
    const { statutKyc } = await tx.utilisateur.findUniqueOrThrow({ where: { id: utilisateurId } });
    if (statutKyc !== StatutKyc.NON_SOUMIS && statutKyc !== StatutKyc.REJETE) return;
    verifierTransition(TRANSITIONS_KYC, statutKyc, StatutKyc.EN_ATTENTE);
    await tx.utilisateur.update({
      where: { id: utilisateurId },
      data: { statutKyc: StatutKyc.EN_ATTENTE },
    });
    await historiserStatut(tx, {
      entite: 'UTILISATEUR_KYC',
      entiteId: utilisateurId,
      ancienStatut: statutKyc,
      nouveauStatut: StatutKyc.EN_ATTENTE,
      auteurId: utilisateurId,
    });
  }

  async controlerFichier(contenu: Buffer): Promise<FormatFichier> {
    const tailleMaxMo = (await this.parametres.lire())['document.taille_max_mo'];
    if (contenu.length > tailleMaxMo * 1024 * 1024) {
      throw new ErreurApi(
        HttpStatus.PAYLOAD_TOO_LARGE,
        'FICHIER_TROP_VOLUMINEUX',
        `Le fichier dépasse ${tailleMaxMo} Mo.`,
        { tailleMaxMo },
      );
    }
    const format = detecterFormat(contenu);
    if (!format) {
      throw invalide('FORMAT_FICHIER', 'Formats acceptés : JPEG, PNG, WebP ou PDF.');
    }
    return format;
  }
}
