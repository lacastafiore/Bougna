import { Injectable } from '@nestjs/common';
import {
  type Devis,
  DOCUMENTS_A_EXPIRATION,
  type Parametres,
  type PeriodeCalendrier,
  type Recherche,
  type ReponseDevis,
  type ReponseFiche,
  type ReponsePaginee,
  type ReponsePeriodes,
  type ReponseReferentiels,
  type ReponseResultat,
  StatutAnnonce,
  StatutDocument,
  StatutKyc,
  TypeLoueur,
} from '@bougna/shared';
import { depuisJour, versJour } from '../commun/dates';
import { conflit, introuvable, invalide } from '../commun/erreurs';
import { formaterDate } from '../commun/format';
import {
  calculerFinBloquee,
  controlerPeriode,
  estDisponible,
  fusionnerPeriodes,
  STATUTS_BLOQUANTS,
} from '../domaine/disponibilite';
import { chiffrerConditions, plafonnerRetenue } from '../domaine/annulation';
import { finDesPapiers } from '../domaine/eligibilite';
import { positionApproximative } from '../domaine/position';
import { fourchettePrix } from '../domaine/remplacement';
import { calculerNbJours, calculerPrix, type Prix } from '../domaine/prix';
import { finDuJour, jourLocal, type Periode } from '../domaine/temps';
import { Prisma } from '../generated/prisma/client';
import { sanctionsActives } from '../litiges/sanctions';
import { ParametresService } from '../parametres/parametres.service';
import { PrismaService } from '../prisma/prisma.service';
import { type Annonce, inclusAnnonce, reservationsActives } from './annonce';
import { PresentationService } from './presentation.service';

const { sql } = Prisma;

/** Écart maximal entre un point et son arrondi à 0,01° (voir domaine/position.ts). */
const MARGE_POSITION_METRES = 800;

const geographie = (longitude: Prisma.Sql, latitude: Prisma.Sql) =>
  sql`ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)::geography`;

/** Doit rester identique à l'expression de l'index vehicule_position_idx. */
const POSITION = geographie(sql`v.longitude`, sql`v.latitude`);
const POSITION_APPROXIMATIVE = geographie(
  sql`round(v.longitude::numeric, 2)::float8`,
  sql`round(v.latitude::numeric, 2)::float8`,
);

/**
 * Statuts écrits en clair, et non en paramètre : PostgreSQL ne peut sinon pas
 * utiliser l'index partiel de reservation_sans_chevauchement.
 */
const LISTE_BLOQUANTS = Prisma.raw(STATUTS_BLOQUANTS.map((statut) => `'${statut}'`).join(', '));

const LISTE_PAPIERS = Prisma.raw(DOCUMENTS_A_EXPIRATION.map((type) => `'${type}'`).join(', '));

/** Mêmes conditions dans la requête de `chercher`. */
export const vehiculeVisible = () =>
  ({
    deletedAt: null,
    statut: StatutAnnonce.PUBLIEE,
    loueur: {
      statutKyc: StatutKyc.VALIDE,
      deletedAt: null,
      sanctions: { none: sanctionsActives(new Date()) },
    },
  }) satisfies Prisma.VehiculeWhereInput;

/** Véhicules à proposer à la place d'un autre. */
export interface CriteresAutres {
  periode: Periode;
  /** Véhicule à remplacer. */
  exclure: string;
  /** Même ville, puis même catégorie d'abord, ou au moins autant de places. */
  commeLui?: { villeId: string; categorieId: string; nbPlaces: number };
  /** Un seul véhicule : est-il encore libre ? */
  vehiculeId?: string;
  loueurId?: string;
  /** Ses propres véhicules ne sont pas proposés au client. */
  clientId?: string;
  loueurExclu?: string;
  /** Les véhicules de cette ville en tête, sans écarter les autres. */
  villeDabord?: string;
  instantanee?: boolean;
  /** Prix exact de la période. */
  montantTotal?: number;
  prixJour?: { min: number; max: number; proche: number };
  ageConducteur?: number;
  limite: number;
}

interface Ligne {
  id: string;
  distance: number | null;
}

/** US-CLI-01 à 03 : ce que voit un visiteur, connecté ou non. */
@Injectable()
export class RechercheService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly parametres: ParametresService,
    private readonly presentation: PresentationService,
  ) {}

  async referentiels(): Promise<ReponseReferentiels> {
    const where = { actif: true, deletedAt: null };
    const [villes, categories, marques, equipements] = await Promise.all([
      this.prisma.ville.findMany({
        where,
        select: {
          id: true,
          nom: true,
          zones: { where, select: { id: true, nom: true } },
        },
        orderBy: { nom: 'asc' },
      }),
      this.prisma.categorie.findMany({
        where,
        select: { id: true, code: true, libelle: true },
        orderBy: { ordre: 'asc' },
      }),
      this.prisma.marque.findMany({
        where,
        select: { id: true, nom: true },
        orderBy: { nom: 'asc' },
      }),
      this.prisma.equipement.findMany({
        where,
        select: { id: true, libelle: true, icone: true },
        orderBy: { libelle: 'asc' },
      }),
    ]);
    // Ordre français, nombres compris : « PK 5 » avant « PK 10 ».
    for (const { zones } of villes) {
      zones.sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true }));
    }
    return { villes, categories, marques, equipements };
  }

  /** RG-01 à RG-04. */
  async chercher(recherche: Recherche): Promise<ReponsePaginee<ReponseResultat>> {
    const { debut, fin, page, limit } = recherche;
    const maintenant = new Date();
    const regles = await this.parametres.lire();
    this.exigerPeriodeValide({ debut, fin }, maintenant, regles);
    const filtres = this.filtrerLibres({ debut, fin }, maintenant, regles);
    const egal = (colonne: Prisma.Sql, valeur: Prisma.Sql | undefined) => {
      if (valeur) filtres.push(sql`${colonne} = ${valeur}`);
    };
    const uuid = (id: string | undefined) => (id ? sql`${id}::uuid` : undefined);
    egal(sql`v.ville_id`, uuid(recherche.villeId));
    egal(sql`v.zone_id`, uuid(recherche.zoneId));
    egal(sql`v.categorie_id`, uuid(recherche.categorieId));
    egal(sql`v.boite`, recherche.boite && sql`${recherche.boite}::"Boite"`);
    egal(sql`v.carburant`, recherche.carburant && sql`${recherche.carburant}::"Carburant"`);
    if (recherche.places) filtres.push(sql`v.nb_places >= ${recherche.places}`);
    if (recherche.prixMin !== undefined) filtres.push(sql`t.prix_jour >= ${recherche.prixMin}`);
    if (recherche.prixMax !== undefined) filtres.push(sql`t.prix_jour <= ${recherche.prixMax}`);

    if (recherche.noteMin) filtres.push(sql`v.note_moyenne >= ${recherche.noteMin}`);

    let distance = sql`NULL::float8`;
    if (recherche.lat !== undefined && recherche.lng !== undefined) {
      const centre = geographie(sql`${recherche.lng}::float8`, sql`${recherche.lat}::float8`);
      const rayon = (recherche.rayon ?? regles['recherche.rayon_km']) * 1000;
      distance = sql`ST_Distance(${POSITION_APPROXIMATIVE}, ${centre})`;
      filtres.push(
        // Le premier filtre utilise l'index ; le second fixe le résultat, sur la
        // seule position que le visiteur a le droit de connaître.
        sql`ST_DWithin(${POSITION}, ${centre}, ${rayon + MARGE_POSITION_METRES}::float8)`,
        sql`ST_DWithin(${POSITION_APPROXIMATIVE}, ${centre}, ${rayon}::float8)`,
      );
    }

    const source = this.source(filtres);
    const note = sql`v.note_moyenne DESC NULLS LAST`;
    const tri = {
      pertinence: sql`distance ASC, ${note}`,
      prix_asc: sql`t.prix_jour ASC, ${note}`,
      prix_desc: sql`t.prix_jour DESC, ${note}`,
      note: sql`${note}, distance ASC`,
    }[recherche.tri];

    const [lignes, [compte]] = await Promise.all([
      this.prisma.$queryRaw<Ligne[]>`
        SELECT v.id, ${distance} AS distance ${source}
        ORDER BY ${tri}, v.id LIMIT ${limit} OFFSET ${(page - 1) * limit}`,
      this.prisma.$queryRaw<{ total: number }[]>`SELECT count(*)::int AS total ${source}`,
    ]);
    const data = await this.presenterResultats(lignes, { debut, fin });
    return { data, meta: { page, limit, total: compte?.total ?? 0 } };
  }

  /**
   * Véhicules libres à proposer à la place d'un autre. Une ville et des dates ne
   * donnent que quelques dizaines de véhicules : le prix exact est vérifié ici.
   */
  async chercherAutres(criteres: CriteresAutres): Promise<ReponseResultat[]> {
    const { periode, commeLui, prixJour, montantTotal, limite } = criteres;
    const regles = await this.parametres.lire();
    const filtres = [
      ...this.filtrerLibres(periode, new Date(), regles),
      sql`v.id <> ${criteres.exclure}::uuid`,
    ];
    if (criteres.vehiculeId) filtres.push(sql`v.id = ${criteres.vehiculeId}::uuid`);
    if (criteres.loueurId) filtres.push(sql`v.loueur_id = ${criteres.loueurId}::uuid`);
    if (criteres.clientId) filtres.push(sql`v.loueur_id <> ${criteres.clientId}::uuid`);
    if (criteres.loueurExclu) filtres.push(sql`v.loueur_id <> ${criteres.loueurExclu}::uuid`);
    if (criteres.instantanee) filtres.push(sql`v.mode_reservation = 'INSTANTANEE'`);
    if (criteres.ageConducteur !== undefined) {
      const ageMin = sql`coalesce(v.age_min, ${regles['conducteur.age_min']}::int)`;
      filtres.push(sql`${ageMin} <= ${criteres.ageConducteur}`);
    }
    if (prixJour) {
      filtres.push(sql`t.prix_jour BETWEEN ${prixJour.min} AND ${prixJour.max}`);
    }
    if (montantTotal !== undefined) {
      // Un tarif de saison change le total : ces véhicules sont départagés plus bas.
      filtres.push(sql`(t.prix_jour::bigint * ${calculerNbJours(periode)} = ${montantTotal} OR EXISTS (
        SELECT 1 FROM tarif autre
        WHERE autre.vehicule_id = v.id AND autre.deleted_at IS NULL AND autre.type <> 'BASE'))`);
    }
    const tri = [sql`v.note_moyenne DESC NULLS LAST`, sql`v.id`];
    if (prixJour) tri.unshift(sql`abs(t.prix_jour - ${prixJour.proche})`);
    if (criteres.villeDabord) {
      tri.unshift(sql`(v.ville_id = ${criteres.villeDabord}::uuid) DESC`);
    }
    if (commeLui) {
      const memeCategorie = sql`v.categorie_id = ${commeLui.categorieId}::uuid`;
      filtres.push(
        sql`v.ville_id = ${commeLui.villeId}::uuid`,
        sql`(${memeCategorie} OR v.nb_places >= ${commeLui.nbPlaces})`,
      );
      tri.unshift(sql`(${memeCategorie}) DESC`);
    }
    const lignes = await this.prisma.$queryRaw<Ligne[]>`
      SELECT v.id, NULL::float8 AS distance ${this.source(filtres)}
      ORDER BY ${Prisma.join(tri)} LIMIT ${montantTotal === undefined ? limite : 200}`;
    const resultats = await this.presenterResultats(lignes, periode);
    return resultats
      .filter((r) => montantTotal === undefined || r.montantTotal === montantTotal)
      .slice(0, limite);
  }

  /** Sur la page d'un véhicule qui n'est pas libre : les plus proches, à un prix voisin. */
  async chercherSimilaires(id: string, periode: Devis): Promise<ReponseResultat[]> {
    const annonce = await this.trouver(id);
    const regles = await this.parametres.lire();
    this.exigerPeriodeValide(periode, new Date(), regles);
    const { prixJour } = this.presentation.vehicule(annonce);
    return this.chercherAutres({
      periode,
      exclure: id,
      commeLui: annonce,
      prixJour: {
        ...fourchettePrix(prixJour, regles['similaires.ecart_prix_pct']),
        proche: prixJour,
      },
      limite: regles['similaires.nombre_max'],
    });
  }

  /** Sans adresse, ni immatriculation, ni position exacte (arbitrage ÉTAPE 4). */
  async consulter(id: string): Promise<ReponseFiche> {
    const annonce = await this.prisma.vehicule.findFirst({
      where: { id, ...vehiculeVisible() },
      include: { ...inclusAnnonce, loueur: { include: { loueurProfil: true } } },
    });
    if (!annonce) throw introuvable('Véhicule introuvable.');
    const regles = await this.parametres.lire();
    const { prenom, nom, loueurProfil: profil } = annonce.loueur;
    return {
      ...this.presentation.vehicule(annonce),
      ...this.presentation.details(annonce),
      equipements: annonce.equipements.map(({ equipement: { libelle, icone } }) => ({
        libelle,
        icone,
      })),
      ageMin: annonce.ageMin ?? regles['conducteur.age_min'],
      anciennetePermisAns: regles['conducteur.anciennete_permis_ans'],
      positionApproximative: positionApproximative(annonce),
      loueur: {
        nom: profil?.raisonSociale ?? `${prenom} ${nom}`,
        professionnel: profil?.type === TypeLoueur.PROFESSIONNEL,
        note: profil?.noteMoyenne?.toNumber() ?? null,
        nbAvis: profil?.nbAvis ?? 0,
      },
    };
  }

  /** Périodes occupées, préparation du véhicule comprise, et jours sans papiers valables. */
  async disponibilites(id: string, { debut, fin }: PeriodeCalendrier): Promise<ReponsePeriodes> {
    await this.trouver(id);
    const occupees = await this.occupations(id, { debut, fin }, new Date());
    const papiers = await this.lireFinPapiers(id);
    const sansPapiers = papiers ? finDuJour(papiers) : debut;
    const periodes = [
      ...occupees.reservations.map((r) => ({ debut: r.dateDebut, fin: r.finBloquee })),
      ...occupees.blocages.map((b) => ({ debut: b.dateDebut, fin: b.dateFin })),
      ...(sansPapiers < fin ? [{ debut: sansPapiers, fin }] : []),
    ];
    return fusionnerPeriodes(periodes).map((periode) => ({
      debut: periode.debut.toISOString(),
      fin: periode.fin.toISOString(),
    }));
  }

  /** Détail du prix, toujours calculé ici (10.2). Ne réserve rien. */
  async etablirDevis(id: string, periode: Devis): Promise<ReponseDevis> {
    const maintenant = new Date();
    const regles = await this.parametres.lire();
    const { annonce, prix } = await this.evaluer(this.prisma, id, periode, maintenant, regles);
    const { nbJours, detail, montantLocation, montantOptions, montantTotal } = prix;
    return {
      nbJours,
      detail,
      montantLocation,
      montantOptions,
      montantTotal,
      caution: annonce.caution,
      politiqueAnnulation: regles['annulation.politique'],
      conditionsAnnulation: chiffrerConditions(regles['annulation.politique'], {
        montantTotal,
        plafondRetenue: plafonnerRetenue(prix, regles),
      }),
    };
  }

  /**
   * Contrôles et prix communs au devis et à la réservation : le prix affiché et
   * le prix payé sont identiques (10.2).
   */
  async evaluer(
    tx: Prisma.TransactionClient,
    id: string,
    periode: Periode,
    maintenant: Date,
    regles: Parametres,
  ): Promise<{ annonce: Annonce; prix: Prix }> {
    const annonce = await this.trouver(id, tx);
    this.exigerPeriodeValide(periode, maintenant, regles);

    const tamponMinutes = regles['reservation.tampon_minutes'];
    const { reservations, blocages } = await this.occupations(
      id,
      { debut: periode.debut, fin: calculerFinBloquee(periode.fin, tamponMinutes) },
      maintenant,
      tx,
    );
    const disponible = estDisponible({
      periode,
      tamponMinutes,
      reservations: reservations.map(({ statut, dateDebut, finBloquee, expireLe }) => ({
        statut,
        debut: dateDebut,
        finBloquee,
        expireLe,
      })),
      blocages: blocages.map((b) => ({ debut: b.dateDebut, fin: b.dateFin })),
      maintenant,
    });
    if (!disponible) {
      throw conflit('VEHICULE_INDISPONIBLE', "Ce véhicule n'est plus disponible à ces dates.");
    }
    const papiers = await this.lireFinPapiers(id, tx);
    if (!papiers || jourLocal(periode.fin) > papiers) {
      throw conflit(
        'PAPIERS_EXPIRENT',
        papiers
          ? `Les papiers de ce véhicule expirent le ${formaterDate(depuisJour(papiers))}. Choisissez un retour au plus tard ce jour-là.`
          : 'Les papiers de ce véhicule ne sont pas à jour.',
        { dernierJour: papiers },
      );
    }
    return { annonce, prix: this.calculer(annonce, periode) };
  }

  /** Annonces visibles, libres et en règle pour toute la période (RG-01 et RG-02). */
  private filtrerLibres(
    { debut, fin }: Periode,
    maintenant: Date,
    regles: Parametres,
  ): Prisma.Sql[] {
    const finBloquee = calculerFinBloquee(fin, regles['reservation.tampon_minutes']);
    return [
      sql`v.statut = 'PUBLIEE' AND v.deleted_at IS NULL`,
      sql`l.statut_kyc = 'VALIDE' AND l.deleted_at IS NULL`,
      sql`NOT EXISTS (
        SELECT 1 FROM sanction s
        WHERE s.utilisateur_id = l.id AND s.type <> 'AVERTISSEMENT' AND s.levee_le IS NULL
          AND (s.fin_le IS NULL OR s.fin_le > ${maintenant})
      )`,
      sql`NOT EXISTS (
        SELECT 1 FROM reservation r
        WHERE r.vehicule_id = v.id AND r.deleted_at IS NULL
          AND r.statut IN (${LISTE_BLOQUANTS})
          AND NOT (r.statut = 'EN_ATTENTE_PAIEMENT' AND r.expire_le IS NOT NULL
                   AND r.expire_le <= ${maintenant})
          AND tstzrange(r.date_debut, r.fin_bloquee) && tstzrange(${debut}, ${finBloquee}))`,
      sql`NOT EXISTS (
        SELECT 1 FROM indisponibilite i
        WHERE i.vehicule_id = v.id AND i.deleted_at IS NULL
          AND i.date_debut < ${fin} AND i.date_fin > ${debut})`,
      // Mêmes conditions que finDesPapiers.
      sql`(
        SELECT count(DISTINCT d.type) FROM document_kyc d
        WHERE d.vehicule_id = v.id AND d.deleted_at IS NULL AND d.statut = 'VALIDE'
          AND d.type IN (${LISTE_PAPIERS}) AND d.date_expiration >= ${jourLocal(fin)}::date
      ) = ${DOCUMENTS_A_EXPIRATION.length}`,
    ];
  }

  private source(filtres: Prisma.Sql[]): Prisma.Sql {
    return sql`
      FROM vehicule v
      JOIN utilisateur l ON l.id = v.loueur_id
      JOIN tarif t ON t.vehicule_id = v.id AND t.type = 'BASE' AND t.deleted_at IS NULL
      WHERE ${Prisma.join(filtres, ' AND ')}`;
  }

  /** Cartes du catalogue, dans l'ordre des lignes. */
  private async presenterResultats(
    lignes: readonly Ligne[],
    periode: Periode,
  ): Promise<ReponseResultat[]> {
    const annonces = await this.prisma.vehicule.findMany({
      where: { id: { in: lignes.map(({ id }) => id) } },
      include: inclusAnnonce,
    });
    const parId = new Map(annonces.map((annonce) => [annonce.id, annonce]));
    return lignes.flatMap(({ id, distance: metres }): ReponseResultat[] => {
      const annonce = parId.get(id);
      if (!annonce) return [];
      const { nbJours, montantTotal } = this.calculer(annonce, periode);
      return [
        {
          ...this.presentation.vehicule(annonce),
          miniature: this.presentation.miniature(annonce),
          distanceKm: metres === null ? null : Math.round(metres / 100) / 10,
          nbJours,
          montantTotal,
        },
      ];
    });
  }

  /** Aucune location ne se termine après l'expiration d'un papier du véhicule. */
  private async lireFinPapiers(
    vehiculeId: string,
    tx: Prisma.TransactionClient = this.prisma,
  ): Promise<string | null> {
    const documents = await tx.documentKyc.findMany({
      where: { vehiculeId, deletedAt: null, statut: StatutDocument.VALIDE },
      select: { type: true, statut: true, dateExpiration: true },
    });
    return finDesPapiers(
      documents.map((d) => ({ ...d, dateExpiration: versJour(d.dateExpiration) })),
    );
  }

  private async trouver(id: string, tx: Prisma.TransactionClient = this.prisma): Promise<Annonce> {
    const annonce = await tx.vehicule.findFirst({
      where: { id, ...vehiculeVisible() },
      include: inclusAnnonce,
    });
    if (!annonce) throw introuvable('Véhicule introuvable.');
    return annonce;
  }

  private async occupations(
    vehiculeId: string,
    { debut, fin }: Periode,
    maintenant: Date,
    tx: Prisma.TransactionClient = this.prisma,
  ) {
    // Une transaction ne traite qu'une requête à la fois.
    const reservations = await tx.reservation.findMany({
      where: {
        ...reservationsActives(maintenant),
        vehiculeId,
        dateDebut: { lt: fin },
        finBloquee: { gt: debut },
      },
      select: { statut: true, dateDebut: true, finBloquee: true, expireLe: true },
    });
    const blocages = await tx.indisponibilite.findMany({
      where: { vehiculeId, deletedAt: null, dateDebut: { lt: fin }, dateFin: { gt: debut } },
      select: { dateDebut: true, dateFin: true },
    });
    return { reservations, blocages };
  }

  /** Le taux de commission n'influe pas sur le prix du client : il reste interne. */
  private calculer(annonce: Annonce, periode: Periode) {
    return calculerPrix({
      periode,
      tauxCommission: 0,
      tarifs: annonce.tarifs.map(({ type, prixJour, dateDebut, dateFin }) => ({
        type,
        prixJour,
        dateDebut: versJour(dateDebut),
        dateFin: versJour(dateFin),
      })),
    });
  }

  private exigerPeriodeValide(periode: Periode, maintenant: Date, regles: Parametres): void {
    const limites = {
      dureeMinHeures: regles['reservation.duree_min_heures'],
      dureeMaxJours: regles['reservation.duree_max_jours'],
      prevenanceMinutes: regles['reservation.prevenance_minutes'],
    };
    const motifs = controlerPeriode(periode, maintenant, limites);
    if (motifs.length > 0) {
      throw invalide('PERIODE_INVALIDE', 'Ces dates ne permettent pas une location.', {
        motifs,
        ...limites,
      });
    }
  }
}
