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
import { ErreurApi, interdit, invalide } from '../commun/erreurs';
import type { UtilisateurConnecte } from '../commun/requete';
import { historiserStatut, verrouillerUtilisateur } from '../commun/tracabilite';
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
    if (dateExpiration && dateExpiration < jourLocal(new Date())) {
      throw invalide('DOCUMENT_EXPIRE', 'Ce document est expiré.');
    }
    const format = await this.controlerFichier(contenu);

    const cle = `kyc/${utilisateurId}/${randomUUID()}.${format.extension}`;
    await this.stockage.deposerPrive(cle, contenu, format.type);
    let document: DocumentKyc;
    try {
      document = await this.prisma.$transaction(async (tx) => {
        // Un dépôt et une décision du modérateur ne se croisent pas.
        await verrouillerUtilisateur(tx, utilisateurId);
        if (estIdentite) await this.soumettreDossier(tx, utilisateurId);
        await tx.documentKyc.updateMany({
          where: {
            utilisateurId,
            type,
            vehiculeId: null,
            deletedAt: null,
            statut: { in: [StatutDocument.EN_ATTENTE, StatutDocument.REJETE] },
          },
          data: { deletedAt: new Date() },
        });
        return tx.documentKyc.create({
          data: {
            utilisateurId,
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
    return this.presenter(document);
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

  private async controlerFichier(contenu: Buffer): Promise<FormatFichier> {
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
