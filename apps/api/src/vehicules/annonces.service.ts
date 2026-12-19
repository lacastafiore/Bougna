import { Injectable } from '@nestjs/common';
import {
  type CreationVehicule,
  type DepotDocument,
  type FiltreAnnonces,
  type ModificationVehicule,
  OrigineSuspension,
  type ReponseAnnonce,
  type ReponseDocument,
  type ReponsePaginee,
  type ReponseResumeAnnonce,
  StatutAnnonce,
  TypeTarif,
} from '@bougna/shared';
import { conflit, introuvable, invalide } from '../commun/erreurs';
import { verrouillerVehicule } from '../commun/tracabilite';
import { documentsEnRegle } from '../domaine/eligibilite';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { DocumentsService } from '../utilisateurs/documents.service';
import {
  type Annonce,
  changerStatutAnnonce,
  inclusAnnonce,
  reservationsActives,
  versDocumentVehicule,
} from './annonce';
import { PresentationService } from './presentation.service';

/** Statuts où l'annonce est, ou peut redevenir, publiée. */
export const STATUTS_SOUMIS: readonly StatutAnnonce[] = [
  StatutAnnonce.EN_MODERATION,
  StatutAnnonce.PUBLIEE,
  StatutAnnonce.SUSPENDUE,
];

/** Ce que prouve la carte grise : modifiable seulement avant la soumission. */
const CHAMPS_IDENTITE = ['immatriculation', 'marque', 'modele', 'annee'] as const;

/** US-LOU-02. Chaque méthode vérifie que l'annonce appartient au loueur (section 13). */
@Injectable()
export class AnnoncesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly presentation: PresentationService,
    private readonly documents: DocumentsService,
  ) {}

  async lister(
    loueurId: string,
    { statut, page, limit }: FiltreAnnonces,
  ): Promise<ReponsePaginee<ReponseResumeAnnonce>> {
    const where = {
      loueurId,
      deletedAt: null,
      statut: statut ?? { not: StatutAnnonce.ARCHIVEE },
    } satisfies Prisma.VehiculeWhereInput;
    const [annonces, total] = await this.prisma.$transaction([
      this.prisma.vehicule.findMany({
        where,
        include: inclusAnnonce,
        orderBy: { id: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.vehicule.count({ where }),
    ]);
    return {
      data: annonces.map((annonce) => this.presentation.resume(annonce)),
      meta: { page, limit, total },
    };
  }

  async lire(loueurId: string, id: string): Promise<ReponseAnnonce> {
    return this.presentation.annonce(await this.trouver(this.prisma, loueurId, id));
  }

  async creer(loueurId: string, saisie: CreationVehicule): Promise<ReponseAnnonce> {
    const { prixJour, equipementIds, position, ...champs } = saisie;
    await this.verifierReferences(this.prisma, saisie);
    const coordonnees =
      position ?? (await this.positionParDefaut(this.prisma, champs.villeId, champs.zoneId));
    const annonce = await this.prisma.vehicule.create({
      data: {
        ...champs,
        ...coordonnees,
        loueurId,
        tarifs: { create: { type: TypeTarif.BASE, prixJour } },
        equipements: {
          create: [...new Set(equipementIds)].map((equipementId) => ({ equipementId })),
        },
      },
      include: inclusAnnonce,
    });
    return this.presentation.annonce(annonce);
  }

  /** Une annonce publiée le reste. Les réservations existantes gardent leur prix figé. */
  async modifier(
    loueurId: string,
    id: string,
    saisie: ModificationVehicule,
  ): Promise<ReponseAnnonce> {
    const { prixJour, equipementIds, position, ...champs } = saisie;
    await this.agir(loueurId, id, async (tx, annonce) => {
      this.refuserArchivee(annonce);
      const identiteChange = CHAMPS_IDENTITE.some(
        (champ) => champs[champ] !== undefined && champs[champ] !== annonce[champ],
      );
      if (identiteChange && STATUTS_SOUMIS.includes(annonce.statut)) {
        throw conflit(
          'VEHICULE_FIGE',
          "Marque, modèle, année et immatriculation ne changent plus après l'envoi de l'annonce.",
        );
      }

      const villeId = champs.villeId ?? annonce.villeId;
      const villeChange = villeId !== annonce.villeId;
      const zoneId =
        champs.zoneId !== undefined ? champs.zoneId : villeChange ? null : annonce.zoneId;
      const lieuChange = villeChange || zoneId !== annonce.zoneId;
      await this.verifierReferences(tx, {
        categorieId: champs.categorieId === annonce.categorieId ? undefined : champs.categorieId,
        // Une marque masquée depuis reste valable pour cette annonce.
        marque: champs.marque === annonce.marque ? undefined : champs.marque,
        ...(lieuChange ? { villeId, zoneId } : {}),
        equipementIds,
      });
      const coordonnees =
        position ?? (lieuChange ? await this.positionParDefaut(tx, villeId, zoneId) : {});

      await tx.vehicule.update({ where: { id }, data: { ...champs, zoneId, ...coordonnees } });
      if (prixJour !== undefined) {
        await tx.tarif.updateMany({
          where: { vehiculeId: id, type: TypeTarif.BASE, deletedAt: null },
          data: { prixJour },
        });
      }
      if (equipementIds) {
        await tx.vehiculeEquipement.deleteMany({ where: { vehiculeId: id } });
        await tx.vehiculeEquipement.createMany({
          data: [...new Set(equipementIds)].map((equipementId) => ({
            vehiculeId: id,
            equipementId,
          })),
        });
      }
    });
    return this.lire(loueurId, id);
  }

  async soumettre(loueurId: string, id: string): Promise<ReponseAnnonce> {
    await this.agir(loueurId, id, async (tx, annonce) => {
      const { peutEtreSoumise, nbPhotosValide, documentsManquants } =
        await this.presentation.controler(annonce);
      if (!peutEtreSoumise) {
        throw invalide('ANNONCE_INCOMPLETE', "L'annonce est incomplète.", {
          nbPhotosValide,
          documentsManquants,
        });
      }
      await changerStatutAnnonce(tx, annonce, StatutAnnonce.EN_MODERATION, { auteurId: loueurId });
    });
    return this.lire(loueurId, id);
  }

  async mettreEnPause(loueurId: string, id: string): Promise<void> {
    await this.agir(loueurId, id, (tx, annonce) =>
      changerStatutAnnonce(tx, annonce, StatutAnnonce.SUSPENDUE, {
        auteurId: loueurId,
        origine: OrigineSuspension.LOUEUR,
      }),
    );
  }

  /** Seulement après sa propre pause, et avec des documents en règle. */
  async reprendre(loueurId: string, id: string): Promise<void> {
    await this.agir(loueurId, id, async (tx, annonce) => {
      if (annonce.origineSuspension !== OrigineSuspension.LOUEUR) {
        throw conflit('REPRISE_IMPOSSIBLE', "Cette annonce n'est pas en pause.");
      }
      if (!documentsEnRegle(annonce.documents.map(versDocumentVehicule), new Date())) {
        throw conflit('DOCUMENTS_NON_CONFORMES', 'Un document du véhicule est à renouveler.');
      }
      await changerStatutAnnonce(tx, annonce, StatutAnnonce.PUBLIEE, { auteurId: loueurId });
    });
  }

  /** Section 11 : impossible tant qu'une réservation est à venir ou en cours. */
  async archiver(loueurId: string, id: string): Promise<void> {
    await this.agir(loueurId, id, async (tx, annonce) => {
      const reservations = await tx.reservation.count({
        where: { ...reservationsActives(new Date()), vehiculeId: id },
      });
      if (reservations > 0) {
        throw conflit('RESERVATIONS_EN_COURS', 'Ce véhicule a encore des réservations.');
      }
      await changerStatutAnnonce(tx, annonce, StatutAnnonce.ARCHIVEE, { auteurId: loueurId });
    });
  }

  /** Sur une annonce publiée, l'ancien document reste jusqu'à la décision de l'agent. */
  async deposerDocument(
    loueurId: string,
    id: string,
    saisie: DepotDocument,
    contenu: Buffer,
  ): Promise<ReponseDocument> {
    const controler = async (tx: Prisma.TransactionClient) =>
      this.refuserArchivee(await this.trouver(tx, loueurId, id));
    await controler(this.prisma);
    const document = await this.documents.enregistrer(
      { utilisateurId: loueurId, vehiculeId: id },
      saisie,
      contenu,
      async (tx) => {
        await verrouillerVehicule(tx, id);
        await controler(tx);
      },
    );
    return this.documents.presenter(document);
  }

  /** Exécute une action sur l'annonce du loueur, verrouillée jusqu'à la fin. */
  async agir<T>(
    loueurId: string,
    id: string,
    action: (tx: Prisma.TransactionClient, annonce: Annonce) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await verrouillerVehicule(tx, id);
        return action(tx, await this.trouver(tx, loueurId, id));
      });
    } catch (erreur) {
      // Seule contrainte d'unicité possible ici : vehicule_immatriculation_active_key.
      if (erreur instanceof Prisma.PrismaClientKnownRequestError && erreur.code === 'P2002') {
        throw conflit('IMMATRICULATION_UTILISEE', 'Ce véhicule a déjà une annonce active.');
      }
      throw erreur;
    }
  }

  async trouver(tx: Prisma.TransactionClient, loueurId: string, id: string): Promise<Annonce> {
    const annonce = await tx.vehicule.findFirst({
      where: { id, loueurId, deletedAt: null },
      include: inclusAnnonce,
    });
    if (!annonce) throw introuvable('Annonce introuvable.');
    return annonce;
  }

  refuserArchivee({ statut }: Annonce): void {
    if (statut === StatutAnnonce.ARCHIVEE) {
      throw conflit('ANNONCE_ARCHIVEE', 'Cette annonce est archivée.');
    }
  }

  private async verifierReferences(
    tx: Prisma.TransactionClient,
    saisie: {
      categorieId?: string;
      marque?: string;
      villeId?: string;
      zoneId?: string | null;
      equipementIds?: string[];
    },
  ): Promise<void> {
    const { categorieId, marque, villeId, zoneId } = saisie;
    const equipementIds = [...new Set(saisie.equipementIds)];
    const actif = { deletedAt: null, actif: true };
    const erreurs: { champ: string; message: string }[] = [];
    if (categorieId && !(await tx.categorie.count({ where: { id: categorieId, ...actif } }))) {
      erreurs.push({ champ: 'categorieId', message: 'Catégorie inconnue' });
    }
    if (marque && !(await tx.marque.count({ where: { nom: marque, ...actif } }))) {
      erreurs.push({ champ: 'marque', message: 'Choisissez une marque de la liste' });
    }
    if (villeId && !(await tx.ville.count({ where: { id: villeId, ...actif } }))) {
      erreurs.push({ champ: 'villeId', message: 'Ville inconnue' });
    }
    if (zoneId && !(await tx.zone.count({ where: { id: zoneId, villeId, ...actif } }))) {
      erreurs.push({ champ: 'zoneId', message: "Ce quartier n'est pas dans cette ville" });
    }
    const equipements = await tx.equipement.count({
      where: { id: { in: equipementIds }, ...actif },
    });
    if (equipements !== equipementIds.length) {
      erreurs.push({ champ: 'equipementIds', message: 'Équipement inconnu' });
    }
    if (erreurs.length > 0) {
      throw invalide('DONNEES_INVALIDES', 'Certaines informations sont invalides.', erreurs);
    }
  }

  private async positionParDefaut(
    tx: Prisma.TransactionClient,
    villeId: string,
    zoneId?: string | null,
  ): Promise<{ latitude: number; longitude: number }> {
    const zone = zoneId ? await tx.zone.findUnique({ where: { id: zoneId } }) : null;
    if (zone && zone.latitude !== null && zone.longitude !== null) {
      return { latitude: zone.latitude, longitude: zone.longitude };
    }
    const { latitude, longitude } = await tx.ville.findUniqueOrThrow({ where: { id: villeId } });
    return { latitude, longitude };
  }
}
