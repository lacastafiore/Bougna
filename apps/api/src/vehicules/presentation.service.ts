import { Injectable } from '@nestjs/common';
import {
  type ReponseAnnonce,
  type ReponsePhoto,
  type ReponseResumeAnnonce,
  TypeTarif,
} from '@bougna/shared';
import { controlerAnnonce } from '../domaine/eligibilite';
import type { VehiculePhoto } from '../generated/prisma/client';
import { ParametresService } from '../parametres/parametres.service';
import { StockageService } from '../stockage/stockage.service';
import { DocumentsService } from '../utilisateurs/documents.service';
import { type Annonce, versDocumentVehicule } from './annonce';

export const cleMiniature = (cle: string) => cle.replace(/\.webp$/, '-miniature.webp');

/** Met les véhicules au format de l'API. */
@Injectable()
export class PresentationService {
  constructor(
    private readonly stockage: StockageService,
    private readonly parametres: ParametresService,
    private readonly documents: DocumentsService,
  ) {}

  /** Champs publics, communs à toutes les vues. */
  vehicule(annonce: Annonce) {
    const tarif = annonce.tarifs.find(({ type }) => type === TypeTarif.BASE);
    if (!tarif) throw new Error(`Annonce ${annonce.id} sans tarif de base`);
    return {
      id: annonce.id,
      marque: annonce.marque,
      modele: annonce.modele,
      annee: annonce.annee,
      categorie: annonce.categorie.libelle,
      boite: annonce.boite,
      carburant: annonce.carburant,
      nbPlaces: annonce.nbPlaces,
      modeReservation: annonce.modeReservation,
      ville: annonce.ville.nom,
      zone: annonce.zone?.nom ?? null,
      prixJour: tarif.prixJour,
      note: annonce.noteMoyenne?.toNumber() ?? null,
    };
  }

  details(annonce: Annonce) {
    return {
      description: annonce.description,
      nbPortes: annonce.nbPortes,
      climatisation: annonce.climatisation,
      kilometrageInclusJour: annonce.kilometrageInclusJour,
      prixKmSupp: annonce.prixKmSupp,
      caution: annonce.caution,
      photos: this.photos(annonce.photos),
    };
  }

  /** La première photo est la photo principale. */
  photos(photos: readonly VehiculePhoto[]): ReponsePhoto[] {
    return photos.map(({ id, url }, i) => ({
      id,
      url: this.stockage.lienPublic(url),
      miniature: this.stockage.lienPublic(cleMiniature(url)),
      estPrincipale: i === 0,
    }));
  }

  miniature({ photos }: { photos: readonly VehiculePhoto[] }): string | null {
    return photos[0] ? this.stockage.lienPublic(cleMiniature(photos[0].url)) : null;
  }

  resume(annonce: Annonce): ReponseResumeAnnonce {
    return {
      ...this.vehicule(annonce),
      miniature: this.miniature(annonce),
      statut: annonce.statut,
      origineSuspension: annonce.origineSuspension,
    };
  }

  /** Vue complète, réservée au propriétaire et aux modérateurs. */
  async annonce(annonce: Annonce): Promise<ReponseAnnonce> {
    const { nbPhotosValide, documentsManquants } = await this.controler(annonce);
    return {
      ...this.vehicule(annonce),
      ...this.details(annonce),
      statut: annonce.statut,
      motifRefus: annonce.motifRefus,
      origineSuspension: annonce.origineSuspension,
      immatriculation: annonce.immatriculation,
      categorieId: annonce.categorieId,
      villeId: annonce.villeId,
      zoneId: annonce.zoneId,
      adresse: annonce.adresse,
      position: { latitude: annonce.latitude, longitude: annonce.longitude },
      ageMin: annonce.ageMin,
      equipementIds: annonce.equipements.map(({ equipementId }) => equipementId),
      documents: await Promise.all(annonce.documents.map((d) => this.documents.presenter(d))),
      aCompleter: { nbPhotosValide, documentsManquants },
    };
  }

  async controler(annonce: Annonce) {
    const parametres = await this.parametres.lire();
    return controlerAnnonce(
      {
        nbPhotos: annonce.photos.length,
        tarifBasePresent: annonce.tarifs.some(({ type }) => type === TypeTarif.BASE),
        documents: annonce.documents.map(versDocumentVehicule),
      },
      new Date(),
      { photosMin: parametres['annonce.photos_min'], photosMax: parametres['annonce.photos_max'] },
    );
  }
}
