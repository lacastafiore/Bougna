import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { ReponsePhoto } from '@bougna/shared';
import sharp from 'sharp';
import { conflit, introuvable, invalide } from '../commun/erreurs';
import type { Prisma } from '../generated/prisma/client';
import { ParametresService } from '../parametres/parametres.service';
import { PrismaService } from '../prisma/prisma.service';
import { StockageService } from '../stockage/stockage.service';
import { DocumentsService } from '../utilisateurs/documents.service';
import type { Annonce } from './annonce';
import { AnnoncesService, STATUTS_SOUMIS } from './annonces.service';
import { cleMiniature, PresentationService } from './presentation.service';

const COTE_MAX = 1600;
const COTE_MINIATURE = 480;
/** Refuse les images piégées : petit fichier, immense une fois décodé. */
const PIXELS_MAX = 50_000_000;
const TYPE = 'image/webp';

/**
 * Deux tailles en WebP, légères pour les connexions mobiles (section 20). Les
 * métadonnées, dont la position GPS de prise de vue, ne sont pas conservées.
 */
async function convertir(contenu: Buffer): Promise<{ grande: Buffer; miniature: Buffer }> {
  const redimensionner = (cote: number) =>
    sharp(contenu, { limitInputPixels: PIXELS_MAX })
      .rotate()
      .resize({ width: cote, height: cote, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
  try {
    return {
      grande: await redimensionner(COTE_MAX),
      miniature: await redimensionner(COTE_MINIATURE),
    };
  } catch {
    throw invalide('PHOTO_ILLISIBLE', 'Cette photo est illisible ou trop grande.');
  }
}

@Injectable()
export class PhotosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly annonces: AnnoncesService,
    private readonly presentation: PresentationService,
    private readonly parametres: ParametresService,
    private readonly stockage: StockageService,
    private readonly documents: DocumentsService,
  ) {}

  /** Ajoute une photo à la fin et renvoie la liste à jour. */
  async ajouter(loueurId: string, id: string, contenu: Buffer): Promise<ReponsePhoto[]> {
    const max = (await this.parametres.lire())['annonce.photos_max'];
    const controler = (annonce: Annonce) => {
      this.annonces.refuserArchivee(annonce);
      if (annonce.photos.length >= max) {
        throw conflit('TROP_DE_PHOTOS', `Une annonce a ${max} photos au maximum.`, { max });
      }
    };
    // Contrôlé avant de convertir, puis à nouveau sous verrou.
    controler(await this.annonces.trouver(this.prisma, loueurId, id));
    const format = await this.documents.controlerFichier(contenu);
    if (format.extension === 'pdf') {
      throw invalide('FORMAT_FICHIER', 'Formats acceptés : JPEG, PNG ou WebP.');
    }
    const { grande, miniature } = await convertir(contenu);

    const cle = `vehicules/${id}/${randomUUID()}.webp`;
    try {
      await this.stockage.deposerPublic(cle, grande, TYPE);
      await this.stockage.deposerPublic(cleMiniature(cle), miniature, TYPE);
      await this.annonces.agir(loueurId, id, async (tx, annonce) => {
        controler(annonce);
        const photo = await tx.vehiculePhoto.create({ data: { vehiculeId: id, url: cle } });
        await this.ordonner(tx, [...annonce.photos.map((p) => p.id), photo.id]);
      });
    } catch (erreur) {
      await this.supprimerFichiers(cle);
      throw erreur;
    }
    return this.lister(loueurId, id);
  }

  async reordonner(loueurId: string, id: string, photoIds: string[]): Promise<ReponsePhoto[]> {
    await this.annonces.agir(loueurId, id, async (tx, annonce) => {
      this.annonces.refuserArchivee(annonce);
      const demandees = new Set(photoIds);
      if (
        demandees.size !== photoIds.length ||
        demandees.size !== annonce.photos.length ||
        !annonce.photos.every((photo) => demandees.has(photo.id))
      ) {
        throw conflit('PHOTOS_MODIFIEES', 'La liste des photos a changé. Rechargez la page.');
      }
      await this.ordonner(tx, photoIds);
    });
    return this.lister(loueurId, id);
  }

  async supprimer(loueurId: string, id: string, photoId: string): Promise<void> {
    const min = (await this.parametres.lire())['annonce.photos_min'];
    const cle = await this.annonces.agir(loueurId, id, async (tx, annonce) => {
      this.annonces.refuserArchivee(annonce);
      const photo = annonce.photos.find((p) => p.id === photoId);
      if (!photo) throw introuvable('Photo introuvable.');
      if (STATUTS_SOUMIS.includes(annonce.statut) && annonce.photos.length <= min) {
        throw conflit('PHOTOS_INSUFFISANTES', `L'annonce doit garder au moins ${min} photos.`, {
          min,
        });
      }
      await tx.vehiculePhoto.delete({ where: { id: photoId } });
      await this.ordonner(
        tx,
        annonce.photos.map((p) => p.id).filter((autre) => autre !== photoId),
      );
      return photo.url;
    });
    await this.supprimerFichiers(cle);
  }

  private async lister(loueurId: string, id: string): Promise<ReponsePhoto[]> {
    const { photos } = await this.annonces.trouver(this.prisma, loueurId, id);
    return this.presentation.photos(photos);
  }

  private async ordonner(tx: Prisma.TransactionClient, photoIds: string[]): Promise<void> {
    for (const [ordre, id] of photoIds.entries()) {
      await tx.vehiculePhoto.update({ where: { id }, data: { ordre, estPrincipale: ordre === 0 } });
    }
  }

  private async supprimerFichiers(cle: string): Promise<void> {
    await this.stockage.supprimerPublic(cle);
    await this.stockage.supprimerPublic(cleMiniature(cle));
  }
}
