import { Injectable } from '@nestjs/common';
import {
  DOCUMENTS_A_EXPIRATION,
  type ReponseTableauDeBord,
  StatutAnnonce,
  StatutReservation,
  StatutVersement,
  TypeDocument,
} from '@bougna/shared';
import { versJour } from '../commun/dates';
import { invalide } from '../commun/erreurs';
import {
  additionner,
  bornesMois,
  calculerOccupation,
  decalerMois,
  derniersMois,
  evolution,
  MOIS_GRAPHIQUE,
  moisLocal,
  papierARenouveler,
  periodesPubliees,
  presenterOccupation,
} from '../domaine/statistiques';
import { jourLocal, type Periode } from '../domaine/temps';
import type { DocumentKyc } from '../generated/prisma/client';
import { ParametresService } from '../parametres/parametres.service';
import { PrismaService } from '../prisma/prisma.service';
import { cleMiniature } from '../stockage/images';
import { StockageService } from '../stockage/stockage.service';
import { nomVehicule } from '../vehicules/annonce';
import { du, DUE_AU_LOUEUR, somme } from '../versements/versements.service';

const LOUEES: StatutReservation[] = [StatutReservation.EN_COURS, StatutReservation.TERMINEE];

/** LOU-01 : activité d'un loueur, mois par mois. */
@Injectable()
export class TableauDeBordService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly parametres: ParametresService,
    private readonly stockage: StockageService,
  ) {}

  async lire(loueurId: string, demande?: string): Promise<ReponseTableauDeBord> {
    const maintenant = new Date();
    const moisActuel = moisLocal(maintenant);
    const mois = demande ?? moisActuel;
    if (mois > moisActuel) {
      throw invalide('MOIS_A_VENIR', "Ce mois n'a pas encore commencé.");
    }
    const termine = mois < moisActuel;
    const complet = bornesMois(mois);
    const bornes = termine ? complet : { debut: complet.debut, fin: maintenant };

    const [revenus, vehicules, actuel, aFaire, premierMois, nbVersements] = await Promise.all([
      this.lireRevenus(loueurId, mois),
      this.lireVehicules(loueurId, bornes, maintenant),
      this.lireActuel(loueurId),
      this.lireAFaire(loueurId, maintenant),
      this.trouverPremierMois(loueurId, moisActuel),
      this.prisma.versement.count({
        where: {
          loueurId,
          deletedAt: null,
          statut: StatutVersement.EFFECTUE,
          dateEffective: { gte: complet.debut, lt: complet.fin },
        },
      }),
    ]);

    const graphique = derniersMois(mois, MOIS_GRAPHIQUE).map((m) => ({
      mois: m,
      montant: somme(revenus.filter((r) => r.mois === m).map((r) => r.montant)),
    }));
    const duMois = revenus.filter((r) => r.mois === mois);
    const montant = somme(duMois.map((r) => r.montant));
    const precedent = graphique.find((g) => g.mois === decalerMois(mois, -1))?.montant ?? 0;
    return {
      mois,
      termine,
      premierMois,
      revenus: {
        montant,
        nbLocations: duMois.filter((r) => r.louee).length,
        moisPrecedent: precedent,
        // Un mois incomplet semblerait toujours en baisse.
        evolution: termine ? evolution(montant, precedent) : null,
      },
      occupation: presenterOccupation(additionner(vehicules.map((v) => v.occupation))),
      graphique,
      actuel,
      vehicules: vehicules
        .map(({ occupation, ...vehicule }) => {
          const siennes = duMois.filter((r) => r.vehiculeId === vehicule.id);
          return {
            ...vehicule,
            ...presenterOccupation(occupation),
            revenus: somme(siennes.map((r) => r.montant)),
            nbLocations: siennes.filter((r) => r.louee).length,
          };
        })
        // Un brouillon, ou une annonce retirée avant ce mois, n'a rien à montrer.
        .filter((v) => v.joursLouables > 0 || v.revenus > 0)
        .sort(
          (a, b) =>
            b.revenus - a.revenus ||
            (b.taux ?? 0) - (a.taux ?? 0) ||
            a.nom.localeCompare(b.nom, 'fr'),
        ),
      aFaire,
      releve: termine && (duMois.length > 0 || nbVersements > 0),
    };
  }

  /** Ce qui revient au loueur, au mois du départ, sur les mois du graphique. */
  private async lireRevenus(loueurId: string, mois: string) {
    const reservations = await this.prisma.reservation.findMany({
      where: {
        ...DUE_AU_LOUEUR,
        loueurId,
        deletedAt: null,
        dateDebut: {
          gte: bornesMois(decalerMois(mois, 1 - MOIS_GRAPHIQUE)).debut,
          lt: bornesMois(mois).fin,
        },
      },
      select: {
        vehiculeId: true,
        statut: true,
        dateDebut: true,
        montantLoueur: true,
        partLoueurAnnulation: true,
      },
    });
    return reservations.map((r) => ({
      vehiculeId: r.vehiculeId,
      mois: moisLocal(r.dateDebut),
      montant: du(r),
      louee: LOUEES.includes(r.statut),
    }));
  }

  /** Véhicules du loueur, même retirés depuis, avec leur occupation sur la période. */
  private async lireVehicules(loueurId: string, bornes: Periode, maintenant: Date) {
    const dansLaPeriode = { dateDebut: { lt: bornes.fin }, dateFin: { gt: bornes.debut } };
    const vehicules = await this.prisma.vehicule.findMany({
      where: { loueurId, createdAt: { lt: maintenant } },
      include: {
        photos: { where: { deletedAt: null }, orderBy: [{ ordre: 'asc' }, { id: 'asc' }], take: 1 },
        reservations: {
          where: { ...dansLaPeriode, statut: { in: LOUEES }, deletedAt: null },
          select: { dateDebut: true, dateFin: true },
        },
        indisponibilites: {
          where: { ...dansLaPeriode, deletedAt: null },
          select: { dateDebut: true, dateFin: true },
        },
      },
    });
    const historique = await this.prisma.historiqueStatut.findMany({
      where: { entite: 'VEHICULE', entiteId: { in: vehicules.map(({ id }) => id) } },
      select: { entiteId: true, ancienStatut: true, nouveauStatut: true, date: true },
      orderBy: [{ date: 'asc' }, { id: 'asc' }],
    });
    const versPeriode = (p: { dateDebut: Date; dateFin: Date }): Periode => ({
      debut: p.dateDebut,
      fin: p.dateFin,
    });
    return vehicules.map((v) => ({
      id: v.id,
      nom: nomVehicule(v),
      immatriculation: v.immatriculation,
      miniature: v.photos[0] ? this.stockage.lienPublic(cleMiniature(v.photos[0].url)) : null,
      occupation: calculerOccupation({
        bornes,
        locations: v.reservations.map(versPeriode),
        blocages: v.indisponibilites.map(versPeriode),
        publications: periodesPubliees({
          creation: v.createdAt,
          statut: v.statut,
          changements: historique
            .filter(({ entiteId }) => entiteId === v.id)
            .map(({ ancienStatut, nouveauStatut, date }) => ({
              ancien: ancienStatut as StatutAnnonce | null,
              nouveau: nouveauStatut as StatutAnnonce,
              date,
            })),
          maintenant: v.deletedAt ?? maintenant,
        }),
      }),
    }));
  }

  private async lireActuel(loueurId: string) {
    const [vehiculesPublies, enLocation, profil] = await Promise.all([
      this.prisma.vehicule.count({
        where: { loueurId, statut: StatutAnnonce.PUBLIEE, deletedAt: null },
      }),
      this.prisma.reservation.findMany({
        where: { loueurId, statut: StatutReservation.EN_COURS, deletedAt: null },
        distinct: ['vehiculeId'],
        select: { vehiculeId: true },
      }),
      this.prisma.loueurProfil.findUnique({ where: { utilisateurId: loueurId } }),
    ]);
    return {
      vehiculesPublies,
      vehiculesEnLocation: enLocation.length,
      note: profil?.noteMoyenne?.toNumber() ?? null,
      nbAvis: profil?.nbAvis ?? 0,
    };
  }

  private async lireAFaire(loueurId: string, maintenant: Date) {
    const [parametres, demandes, moyens, documents] = await Promise.all([
      this.parametres.lire(),
      this.prisma.reservation.count({
        where: { loueurId, statut: StatutReservation.EN_ATTENTE_LOUEUR, deletedAt: null },
      }),
      this.prisma.moyenEncaissement.count({
        where: { loueurId, estDefaut: true, deletedAt: null },
      }),
      this.prisma.documentKyc.findMany({
        where: {
          utilisateurId: loueurId,
          deletedAt: null,
          OR: [
            { type: TypeDocument.PIECE_IDENTITE },
            {
              type: { in: [...DOCUMENTS_A_EXPIRATION] },
              vehicule: {
                deletedAt: null,
                statut: { in: [StatutAnnonce.PUBLIEE, StatutAnnonce.SUSPENDUE] },
              },
            },
          ],
        },
        include: { vehicule: { select: { id: true, marque: true, modele: true } } },
      }),
    ]);
    // Le même délai que la première alerte envoyée au loueur.
    const delai = Math.max(...parametres['kyc.alertes_expiration_jours']);
    const versions = new Map<string, (typeof documents)[number][]>();
    for (const document of documents) {
      const cle = `${document.vehiculeId} ${document.type}`;
      versions.set(cle, [...(versions.get(cle) ?? []), document]);
    }
    const papiers = [...versions.values()].flatMap((groupe) => {
      const echeance = papierARenouveler(groupe.map(suivi), jourLocal(maintenant), delai);
      const [{ type, vehicule }] = groupe as [(typeof groupe)[number]];
      if (!echeance) return [];
      return {
        type,
        vehicule: vehicule && { id: vehicule.id, nom: nomVehicule(vehicule) },
        ...echeance,
      };
    });
    return {
      demandes,
      papiers: papiers.sort((a, b) => a.dateExpiration.localeCompare(b.dateExpiration)),
      moyenEncaissementManquant: moyens === 0,
    };
  }

  private async trouverPremierMois(loueurId: string, moisActuel: string): Promise<string> {
    const [vehicule, reservation] = await Promise.all([
      this.prisma.vehicule.findFirst({
        where: { loueurId },
        orderBy: { createdAt: 'asc' },
        select: { createdAt: true },
      }),
      this.prisma.reservation.findFirst({
        where: { ...DUE_AU_LOUEUR, loueurId, deletedAt: null },
        orderBy: { dateDebut: 'asc' },
        select: { dateDebut: true },
      }),
    ]);
    return [vehicule?.createdAt, reservation?.dateDebut].reduce(
      (premier, date) => (date && moisLocal(date) < premier ? moisLocal(date) : premier),
      moisActuel,
    );
  }
}

const suivi = ({ statut, dateExpiration }: DocumentKyc) => ({
  statut,
  dateExpiration: versJour(dateExpiration),
});
