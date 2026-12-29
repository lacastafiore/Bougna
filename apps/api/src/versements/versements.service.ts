import { Injectable, Logger } from '@nestjs/common';
import {
  type DeclenchementVersement,
  type FiltreVersements,
  type Pagination,
  type ReponseDu,
  type ReponsePaginee,
  type ReponseRevenus,
  type ReponseVersement,
  type ReponseVersementAdmin,
  StatutReservation,
  StatutVersement,
} from '@bougna/shared';
import { ChiffrementService } from '../commun/chiffrement';
import { conflit, interdit, introuvable, invalide } from '../commun/erreurs';
import { dateTableur, EXPORT_MAX, formaterMontant, versCsv } from '../commun/format';
import type { Agent } from '../commun/requete';
import { historiserStatut, journaliser, verrouillerUtilisateur } from '../commun/tracabilite';
import { montantAVerser, partRemboursee } from '../domaine/annulation';
import { tauxApplicable } from '../domaine/commission';
import { TRANSITIONS_VERSEMENT, verifierTransition } from '../domaine/transitions';
import type { MoyenEncaissement, Prisma, Versement } from '../generated/prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PaymentProvider, type ResultatTransfert } from '../paiements/prestataire';
import {
  filtreEchecsDefinitifs,
  filtreReprises,
  type ModeReprise,
  peutReprendre,
} from '../paiements/reprises';
import { ParametresService } from '../parametres/parametres.service';
import { PrismaService } from '../prisma/prisma.service';
import { nomVehicule } from '../vehicules/annonce';
import { presenterMoyen } from './moyens.service';

/** Réservations dont une part revient déjà au loueur, versée ou non. */
export const DUE_AU_LOUEUR = {
  OR: [
    { statut: { in: [StatutReservation.EN_COURS, StatutReservation.TERMINEE] } },
    {
      statut: { in: [StatutReservation.ANNULEE_CLIENT, StatutReservation.ANNULEE_ADMIN] },
      partLoueurAnnulation: { gt: 0 },
    },
  ],
} satisfies Prisma.ReservationWhereInput;

/** Réservations dues et pas encore versées : montantAVerser donne le montant exact. */
const A_VERSER = {
  ...DUE_AU_LOUEUR,
  deletedAt: null,
  versement: null,
} satisfies Prisma.ReservationWhereInput;

const LIBELLES_STATUT: Record<StatutVersement, string> = {
  PLANIFIE: 'Prévu',
  BLOQUE: 'Bloqué',
  EN_COURS: 'En cours',
  EFFECTUE: 'Effectué',
  ECHOUE: 'Échoué',
};

/** Un montant partiel doit se reconnaître : une annulation n'est pas une location. */
export const nature = (statut: StatutReservation) =>
  statut === StatutReservation.ANNULEE_CLIENT
    ? 'Annulation par le client'
    : statut === StatutReservation.ANNULEE_ADMIN
      ? 'Annulation par Bougna'
      : 'Location';

const inclusVersement = {
  moyenEncaissement: true,
  loueur: {
    select: {
      id: true,
      prenom: true,
      nom: true,
      telephone: true,
      loueurProfil: { select: { raisonSociale: true } },
    },
  },
  reservations: { include: { reservation: { include: { vehicule: true } } } },
} satisfies Prisma.VersementInclude;

type VersementComplet = Prisma.VersementGetPayload<{ include: typeof inclusVersement }>;
type VersementALancer = Versement & { moyenEncaissement: MoyenEncaissement };

export const du = (r: {
  statut: StatutReservation;
  montantLoueur: number;
  partLoueurAnnulation: number | null;
}) => montantAVerser({ ...r, partLoueurAnnulation: r.partLoueurAnnulation ?? undefined });

export const somme = (montants: number[]) =>
  montants.reduce((total, montant) => total + montant, 0);

/** Vrai si de l'argent doit encore être versé à ce loueur. */
export async function attendVersement(
  tx: Prisma.TransactionClient,
  loueurId: string,
): Promise<boolean> {
  const dus = await tx.reservation.count({ where: { ...A_VERSER, loueurId } });
  const enCours = await tx.versement.count({
    where: { loueurId, deletedAt: null, statut: { not: StatutVersement.EFFECTUE } },
  });
  return dus + enCours > 0;
}

/** 10.5 et US-ADM-04 : versements déclenchés par la finance, un par loueur. */
@Injectable()
export class VersementsService {
  private readonly logger = new Logger('Versements');

  constructor(
    private readonly prisma: PrismaService,
    private readonly prestataire: PaymentProvider,
    private readonly parametres: ParametresService,
    private readonly chiffrement: ChiffrementService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Montants dus, par loueur, le plus élevé d'abord. */
  async listerDus(): Promise<ReponseDu[]> {
    const reservations = await this.prisma.reservation.findMany({
      where: A_VERSER,
      include: {
        loueur: {
          include: {
            loueurProfil: true,
            moyensEncaissement: { where: { estDefaut: true, deletedAt: null } },
          },
        },
      },
      orderBy: { dateDebut: 'asc' },
    });
    const parLoueur = new Map<string, ReponseDu>();
    for (const reservation of reservations) {
      const { loueur, id, reference, statut } = reservation;
      const ligne = parLoueur.get(loueur.id) ?? {
        loueur: this.presenterLoueur(loueur),
        montant: 0,
        moyenEncaissement: loueur.moyensEncaissement.length > 0,
        reservations: [],
      };
      const montant = du(reservation);
      ligne.montant += montant;
      ligne.reservations.push({ id, reference, statut, montant });
      parLoueur.set(loueur.id, ligne);
    }
    return [...parLoueur.values()].sort((a, b) => b.montant - a.montant);
  }

  /** Loueurs à payer, et versements échoués que le système ne relance plus. */
  async compter(): Promise<{ aVerser: number; versementsEchoues: number }> {
    const relancesMax = (await this.parametres.lire())['versement.relances_max'];
    const [loueurs, versementsEchoues] = await Promise.all([
      this.prisma.reservation.groupBy({ by: ['loueurId'], where: A_VERSER }),
      this.prisma.versement.count({ where: filtreEchecsDefinitifs(relancesMax) }),
    ]);
    return { aVerser: loueurs.length, versementsEchoues };
  }

  /** Verse tout ce qui est dû au loueur. Une réservation n'est versée qu'une fois. */
  async declencher(
    { loueurId, montantAttendu }: DeclenchementVersement,
    agent: Agent,
  ): Promise<ReponseVersementAdmin> {
    this.refuserPropreCompte(loueurId, agent);
    const id = await this.prisma.$transaction(async (tx) => {
      // Deux agents ne versent pas deux fois la même somme.
      await verrouillerUtilisateur(tx, loueurId);
      const reservations = await tx.reservation.findMany({ where: { ...A_VERSER, loueurId } });
      const lignes = reservations.map((r) => ({ reservationId: r.id, montant: du(r) }));
      const montant = somme(lignes.map((ligne) => ligne.montant));
      if (montant !== montantAttendu) {
        throw conflit('MONTANT_MODIFIE', 'Le montant dû a changé. Rechargez la page.', { montant });
      }
      const moyen = await this.moyenParDefaut(tx, loueurId);
      if (!moyen) {
        throw conflit('MOYEN_ENCAISSEMENT_MANQUANT', "Le loueur n'a pas de moyen d'encaissement.");
      }
      const versement = await tx.versement.create({
        data: {
          loueurId,
          moyenEncaissementId: moyen.id,
          montant,
          datePrevue: new Date(),
          declencheParId: agent.id,
          reservations: { create: lignes },
        },
      });
      await historiserStatut(tx, {
        entite: 'VERSEMENT',
        entiteId: versement.id,
        ancienStatut: null,
        nouveauStatut: StatutVersement.PLANIFIE,
        auteurId: agent.id,
      });
      await journaliser(tx, {
        acteurId: agent.id,
        action: 'VERSEMENT_DECLENCHE',
        entite: 'versement',
        entiteId: versement.id,
        apres: { loueurId, montant, reservations: lignes.length },
        ip: agent.ip,
      });
      return versement.id;
    });
    await this.executer(id);
    return this.lire(id);
  }

  /** Relance décidée par la finance, après l'échec des relances automatiques. */
  async relancer(id: string, agent: Agent): Promise<ReponseVersementAdmin> {
    const versement = await this.prisma.versement.findUnique({ where: { id } });
    if (!versement) throw introuvable('Versement introuvable.');
    this.refuserPropreCompte(versement.loueurId, agent);
    if (versement.statut !== StatutVersement.ECHOUE) {
      throw conflit('RELANCE_IMPOSSIBLE', "Ce versement n'est pas en échec.");
    }
    await journaliser(this.prisma, {
      acteurId: agent.id,
      action: 'VERSEMENT_RELANCE',
      entite: 'versement',
      entiteId: id,
      ip: agent.ip,
    });
    await this.executer(id, 'manuelle');
    return this.lire(id);
  }

  async reprendre(): Promise<void> {
    const relancesMax = (await this.parametres.lire())['versement.relances_max'];
    const aReprendre = await this.prisma.versement.findMany({
      where: filtreReprises(StatutVersement.PLANIFIE, new Date(), relancesMax),
      select: { id: true },
      take: 50,
    });
    for (const { id } of aReprendre) await this.executer(id);
  }

  async lister(filtre: FiltreVersements): Promise<ReponsePaginee<ReponseVersementAdmin>> {
    const { statut, ...pagination } = filtre;
    const { data, meta } = await this.paginer({ statut }, pagination);
    return { data: data.map((v) => this.presenterPourAdmin(v)), meta };
  }

  async listerPourLoueur(
    loueurId: string,
    pagination: Pagination,
  ): Promise<ReponsePaginee<ReponseVersement>> {
    const { data, meta } = await this.paginer({ loueurId }, pagination);
    return { data: data.map((v) => this.presenter(v)), meta };
  }

  async lireRevenus(loueurId: string): Promise<ReponseRevenus> {
    const [verse, enCours, aVerser, aVenir, profil, regles] = await Promise.all([
      this.prisma.versement.aggregate({
        where: { loueurId, deletedAt: null, statut: StatutVersement.EFFECTUE },
        _sum: { montant: true },
      }),
      this.prisma.versement.aggregate({
        where: { loueurId, deletedAt: null, statut: { not: StatutVersement.EFFECTUE } },
        _sum: { montant: true },
      }),
      this.prisma.reservation.findMany({ where: { ...A_VERSER, loueurId } }),
      this.prisma.reservation.aggregate({
        where: { loueurId, deletedAt: null, statut: StatutReservation.CONFIRMEE },
        _sum: { montantLoueur: true },
      }),
      this.prisma.loueurProfil.findUnique({ where: { utilisateurId: loueurId } }),
      this.parametres.lire(),
    ]);
    return {
      totalVerse: verse._sum.montant ?? 0,
      enAttente: (enCours._sum.montant ?? 0) + somme(aVerser.map(du)),
      aVenir: aVenir._sum.montantLoueur ?? 0,
      tauxCommission: tauxApplicable(
        regles['commission.taux'],
        profil?.tauxCommissionSpecifique?.toNumber(),
      ),
    };
  }

  /** Ne lève jamais d'erreur : en cas de panne, reprendre() recommence plus tard. */
  private async executer(id: string, mode: ModeReprise = 'automatique'): Promise<void> {
    try {
      const relancesMax = (await this.parametres.lire())['versement.relances_max'];
      const versement = await this.commencer(id, mode, relancesMax);
      if (!versement) return;
      const { loueurId, montant, tentatives, moyenEncaissement: moyen } = versement;
      const resultat = await this.prestataire.verser({
        reference: `${id}-${tentatives}`,
        montant,
        type: moyen.type,
        titulaire: moyen.titulaire,
        numero: this.chiffrement.dechiffrer(moyen.numeroChiffre, loueurId),
      });
      if (!(await this.terminer(versement, resultat))) return;

      const variables = { montant: formaterMontant(montant), numero: moyen.numeroMasque };
      if (resultat.etat === 'EFFECTUE') {
        await this.notifications.notifier(loueurId, 'VERSEMENT_EFFECTUE', variables);
      } else if (tentatives > relancesMax) {
        await this.notifications.notifier(loueurId, 'VERSEMENT_ECHOUE', variables);
        await this.notifications.alerterFinance({
          operation: `Un versement de ${variables.montant}, échoué après toutes les relances,`,
          identifiant: id,
        });
      }
    } catch (erreur) {
      this.logger.error(`Versement ${id} : ${String(erreur)}`);
    }
  }

  private commencer(
    id: string,
    mode: ModeReprise,
    relancesMax: number,
  ): Promise<VersementALancer | null> {
    return this.prisma.$transaction(async (tx) => {
      await this.verrouiller(tx, id);
      const versement = await tx.versement.findUniqueOrThrow({
        where: { id },
        include: { moyenEncaissement: true },
      });
      if (!peutReprendre(versement, new Date(), mode, relancesMax)) return null;
      // Déjà en cours : même tentative et même moyen, donc même référence.
      if (versement.statut === StatutVersement.EN_COURS) {
        await tx.versement.update({ where: { id }, data: { updatedAt: new Date() } });
        return versement;
      }
      // Après un échec, le loueur a pu corriger son numéro.
      const moyenEncaissement =
        (await this.moyenParDefaut(tx, versement.loueurId)) ?? versement.moyenEncaissement;
      const tentatives = versement.tentatives + 1;
      await this.changerStatut(tx, versement, StatutVersement.EN_COURS, {
        tentatives,
        moyenEncaissementId: moyenEncaissement.id,
      });
      return { ...versement, tentatives, moyenEncaissement };
    });
  }

  /** Renvoie faux si une autre instance a déjà enregistré ce résultat. */
  private terminer(
    { id, tentatives }: VersementALancer,
    resultat: ResultatTransfert,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      await this.verrouiller(tx, id);
      const actuel = await tx.versement.findUniqueOrThrow({ where: { id } });
      if (actuel.statut !== StatutVersement.EN_COURS || actuel.tentatives !== tentatives) {
        return false;
      }
      if (resultat.etat === 'ECHOUE') {
        await this.changerStatut(tx, actuel, StatutVersement.ECHOUE, {}, resultat.raison);
      } else {
        await this.changerStatut(tx, actuel, StatutVersement.EFFECTUE, {
          referenceExterne: resultat.referenceExterne,
          dateEffective: new Date(),
        });
      }
      return true;
    });
  }

  private async changerStatut(
    tx: Prisma.TransactionClient,
    { id, statut: ancien }: Pick<Versement, 'id' | 'statut'>,
    nouveau: StatutVersement,
    champs: Prisma.VersementUncheckedUpdateInput = {},
    commentaire?: string,
  ): Promise<void> {
    verifierTransition(TRANSITIONS_VERSEMENT, ancien, nouveau);
    await tx.versement.update({ where: { id }, data: { ...champs, statut: nouveau } });
    await historiserStatut(tx, {
      entite: 'VERSEMENT',
      entiteId: id,
      ancienStatut: ancien,
      nouveauStatut: nouveau,
      commentaire,
    });
  }

  private async verrouiller(tx: Prisma.TransactionClient, id: string): Promise<void> {
    await tx.$queryRaw`SELECT id FROM versement WHERE id = ${id}::uuid FOR NO KEY UPDATE`;
  }

  private moyenParDefaut(tx: Prisma.TransactionClient, loueurId: string) {
    return tx.moyenEncaissement.findFirst({
      where: { loueurId, estDefaut: true, deletedAt: null },
    });
  }

  private refuserPropreCompte(loueurId: string, agent: Agent): void {
    if (loueurId === agent.id) {
      throw interdit('PROPRE_DOSSIER', 'Un agent ne peut pas déclencher son propre versement.');
    }
  }

  /** LOU-05 : relevé pour le tableur du loueur, une ligne par réservation versée. */
  async exporterPourLoueur(loueurId: string): Promise<string> {
    const where = { versement: { loueurId, deletedAt: null } };
    const total = await this.prisma.versementReservation.count({ where });
    if (total > EXPORT_MAX) {
      throw invalide('EXPORT_TROP_VOLUMINEUX', 'Le relevé est trop long pour être exporté.', {
        total,
        maximum: EXPORT_MAX,
      });
    }
    const details = await this.prisma.versementReservation.findMany({
      where,
      include: {
        versement: { include: { moyenEncaissement: true } },
        reservation: { include: { vehicule: true } },
      },
      orderBy: [{ versement: { createdAt: 'desc' } }, { reservation: { dateDebut: 'asc' } }],
    });
    const entetes = [
      'Versé le',
      'Statut',
      'Moyen',
      'Numéro',
      'Réservation',
      'Véhicule',
      'Début',
      'Fin',
      'Nature',
      'Remboursé au client (%)',
      'Net prévu sans annulation (XAF)',
      'Montant net (XAF)',
    ];
    const lignes = details.map(({ versement, reservation, montant }) => {
      const { type, numeroMasque } = presenterMoyen(versement.moyenEncaissement);
      return [
        versement.dateEffective && dateTableur.format(versement.dateEffective),
        LIBELLES_STATUT[versement.statut],
        type,
        numeroMasque,
        reservation.reference,
        nomVehicule(reservation.vehicule),
        dateTableur.format(reservation.dateDebut),
        dateTableur.format(reservation.dateFin),
        nature(reservation.statut),
        partRemboursee(reservation.montantTotal, reservation.montantRembourse),
        reservation.montantLoueur,
        montant,
      ];
    });
    return versCsv([entetes, ...lignes]);
  }

  private async lire(id: string): Promise<ReponseVersementAdmin> {
    const versement = await this.prisma.versement.findUniqueOrThrow({
      where: { id },
      include: inclusVersement,
    });
    return this.presenterPourAdmin(versement);
  }

  private async paginer(
    criteres: Prisma.VersementWhereInput,
    { page, limit }: Pagination,
  ): Promise<ReponsePaginee<VersementComplet>> {
    const where = { ...criteres, deletedAt: null };
    const [data, total] = await this.prisma.$transaction([
      this.prisma.versement.findMany({
        where,
        include: inclusVersement,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.versement.count({ where }),
    ]);
    return { data, meta: { page, limit, total } };
  }

  private presenter(versement: VersementComplet): ReponseVersement {
    const { type, titulaire, numeroMasque } = presenterMoyen(versement.moyenEncaissement);
    return {
      id: versement.id,
      montant: versement.montant,
      statut: versement.statut,
      moyen: { type, titulaire, numeroMasque },
      datePrevue: versement.datePrevue.toISOString(),
      dateEffective: versement.dateEffective?.toISOString() ?? null,
      tentatives: versement.tentatives,
      reservations: versement.reservations.map(({ montant, reservation }) => ({
        id: reservation.id,
        reference: reservation.reference,
        vehicule: nomVehicule(reservation.vehicule),
        debut: reservation.dateDebut.toISOString(),
        fin: reservation.dateFin.toISOString(),
        statut: reservation.statut,
        remboursementPct: partRemboursee(reservation.montantTotal, reservation.montantRembourse),
        montantPrevu: reservation.montantLoueur,
        montant,
      })),
    };
  }

  private presenterPourAdmin(versement: VersementComplet): ReponseVersementAdmin {
    return { ...this.presenter(versement), loueur: this.presenterLoueur(versement.loueur) };
  }

  private presenterLoueur(loueur: VersementComplet['loueur']) {
    const { id, prenom, nom, telephone, loueurProfil } = loueur;
    return { id, nom: loueurProfil?.raisonSociale ?? `${prenom} ${nom}`, telephone };
  }
}
