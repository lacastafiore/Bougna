import { Injectable } from '@nestjs/common';
import {
  type Annulation,
  type CreationReservation,
  type AnnulationLoueur,
  type EtatReservation,
  type FiltreReservations,
  type ModeReservation,
  type Parametres,
  type PeriodeCalendrier,
  type PolitiqueAnnulation,
  type ReponseDecompte,
  type ReponsePaginee,
  type ReponseReservation,
  type ReponseResumeReservation,
  schemaPolitiqueAnnulation,
  StatutKyc,
  StatutRemplacement,
  StatutReservation,
  TypeDocument,
} from '@bougna/shared';
import { versJour } from '../commun/dates';
import { conflit, interdit, invalide } from '../commun/erreurs';
import { formaterInstant, formaterMontant } from '../commun/format';
import { LimiteurService } from '../commun/limiteur';
import type { UtilisateurConnecte } from '../commun/requete';
import {
  historiserStatut,
  journaliser,
  verrouillerReservation,
  verrouillerUtilisateur,
  verrouillerVehicule,
} from '../commun/tracabilite';
import {
  annulationClient,
  type Decompte,
  penaliteLoueur,
  plafonnerRetenue,
  remboursementIntegral,
} from '../domaine/annulation';
import { repartir, tauxApplicable } from '../domaine/commission';
import { calculerFinBloquee, estPaiementEchu } from '../domaine/disponibilite';
import { controlerConducteur } from '../domaine/eligibilite';
import type { Prix } from '../domaine/prix';
import { ajouterMinutes, jourLocal, type Periode } from '../domaine/temps';
import {
  TRANSITIONS_KYC,
  TRANSITIONS_RESERVATION,
  verifierTransition,
} from '../domaine/transitions';
import type { Prisma } from '../generated/prisma/client';
import { exigerNonSanctionne } from '../litiges/sanctions';
import { type Message, NotificationsService } from '../notifications/notifications.service';
import { RemboursementsService } from '../paiements/remboursements.service';
import { ParametresService } from '../parametres/parametres.service';
import { estChevauchement, PrismaService } from '../prisma/prisma.service';
import type { Annonce } from '../vehicules/annonce';
import { RechercheService } from '../vehicules/recherche.service';
import { AutresVehiculesService } from './autres-vehicules.service';
import { PresentationReservationService } from './presentation-reservation.service';
import { type Ouverture, ouvrirRemplacement } from './remplacement';
import {
  accesLoueur,
  accesPartie,
  changerStatutReservation,
  expirerImpayee,
  inclusReservation,
  prendreReservation,
  type Reservation,
  trouverReservation,
  variablesReservation,
} from './reservation';

const S = StatutReservation;

/** Chaque réservation bloque un véhicule 15 min : un compte ne peut pas les enchaîner. */
const CREATIONS_PAR_HEURE = 20;

/** Onglets des écrans. La liste « annulees » regroupe toutes les fins sans location. */
const FINS_SANS_LOCATION = [
  S.ANNULEE_CLIENT,
  S.ANNULEE_LOUEUR,
  S.ANNULEE_ADMIN,
  S.REFUSEE,
  S.EXPIREE,
];
const ONGLETS_CLIENT: Record<EtatReservation, StatutReservation[]> = {
  a_traiter: [S.EN_ATTENTE_PAIEMENT],
  a_venir: [S.EN_ATTENTE_LOUEUR, S.CONFIRMEE],
  en_cours: [S.EN_COURS, S.EN_LITIGE],
  terminees: [S.TERMINEE],
  annulees: FINS_SANS_LOCATION,
};
const ONGLETS_LOUEUR: typeof ONGLETS_CLIENT = {
  ...ONGLETS_CLIENT,
  a_traiter: [S.EN_ATTENTE_LOUEUR],
  a_venir: [S.CONFIRMEE],
};

const A_REMPLACER = {
  remplacement: { is: { statut: StatutRemplacement.OUVERT } },
} satisfies Prisma.ReservationWhereInput;

/** Ce que fixe la création : le prix vient du véhicule, ou de la réservation remplacée. */
interface NouvelleReservation {
  clientId: string;
  annonce: Annonce;
  periode: Periode;
  prix: Pick<Prix, 'nbJours' | 'montantLocation' | 'montantOptions' | 'montantTotal'>;
  lieuPrise: string;
  lieuRetour: string;
  conditions: { politiqueAnnulation: PolitiqueAnnulation; plafondRetenue: number | null };
  modeReservation: ModeReservation;
  regles: Parametres;
}

/** Fin demandée par le loueur, avec le véhicule qu'il propose à la place. */
type FinParLoueur = Pick<AnnulationLoueur, 'motif' | 'vehiculeProposeId'>;

/** Ce qui reste à faire une fois la transaction validée. */
interface Suites {
  remboursementId?: string;
  messages: Message[];
}

/** US-CLI-05, US-CLI-07, US-LOU-04 et US-LOU-05. */
@Injectable()
export class ReservationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly parametres: ParametresService,
    private readonly recherche: RechercheService,
    private readonly autres: AutresVehiculesService,
    private readonly presentation: PresentationReservationService,
    private readonly remboursements: RemboursementsService,
    private readonly notifications: NotificationsService,
    private readonly limiteur: LimiteurService,
  ) {}

  /** Réserve le créneau pendant le délai de paiement (RG-05). Le prix est calculé ici. */
  async creer(clientId: string, saisie: CreationReservation): Promise<ReponseReservation> {
    const limite = { nom: 'reservation', max: CREATIONS_PAR_HEURE, fenetreSecondes: 3600 };
    await this.limiteur.compter(limite, clientId);
    const { vehiculeId, debut, fin, lieuPrise, lieuRetour } = saisie;
    const periode = { debut, fin };
    const regles = await this.parametres.lire();
    try {
      const id = await this.prisma.$transaction(async (tx) => {
        await verrouillerVehicule(tx, vehiculeId);
        const maintenant = new Date();
        await this.libererEchues(tx, vehiculeId, maintenant);
        const { annonce, prix } = await this.recherche.evaluer(
          tx,
          vehiculeId,
          periode,
          maintenant,
          regles,
        );
        await this.controlerClient(tx, clientId, annonce, debut, regles);
        return this.enregistrer(tx, {
          clientId,
          annonce,
          periode,
          prix,
          lieuPrise,
          lieuRetour,
          conditions: {
            politiqueAnnulation: regles['annulation.politique'],
            plafondRetenue: plafonnerRetenue(prix, regles),
          },
          modeReservation: annonce.modeReservation,
          regles,
        });
      });
      return await this.lire(clientId, id);
    } catch (erreur) {
      // Dernier rempart : la contrainte d'exclusion de PostgreSQL.
      if (estChevauchement(erreur)) {
        throw conflit('VEHICULE_INDISPONIBLE', "Ce véhicule n'est plus disponible à ces dates.");
      }
      throw erreur;
    }
  }

  /** Le client peut-il louer ce véhicule ? Son compte est verrouillé jusqu'à la fin. */
  async controlerClient(
    tx: Prisma.TransactionClient,
    clientId: string,
    annonce: Pick<Annonce, 'loueurId' | 'ageMin'>,
    debut: Date,
    regles: Parametres,
  ): Promise<void> {
    if (annonce.loueurId === clientId) {
      throw interdit('PROPRE_VEHICULE', 'Vous ne pouvez pas louer votre propre véhicule.');
    }
    // Le compte ne peut pas être supprimé pendant la création.
    await verrouillerUtilisateur(tx, clientId);
    await exigerNonSanctionne(tx, clientId);
    await this.exigerConducteur(tx, clientId, debut, {
      ageMin: annonce.ageMin ?? regles['conducteur.age_min'],
      anciennetePermisAns: regles['conducteur.anciennete_permis_ans'],
    });
  }

  /** Écrit la réservation, à payer. Tout y est figé : prix, commission et conditions. */
  async enregistrer(tx: Prisma.TransactionClient, nouvelle: NouvelleReservation): Promise<string> {
    const { clientId, annonce, periode, prix, regles } = nouvelle;
    const { loueurId } = annonce;
    const maintenant = new Date();
    const profil = await tx.loueurProfil.findUnique({ where: { utilisateurId: loueurId } });
    const tauxCommission = tauxApplicable(
      regles['commission.taux'],
      profil?.tauxCommissionSpecifique?.toNumber(),
    );
    const { nbJours, montantLocation, montantOptions, montantTotal } = prix;
    const { id } = await tx.reservation.create({
      data: {
        reference: await this.nouvelleReference(tx, maintenant),
        vehiculeId: annonce.id,
        clientId,
        loueurId,
        dateDebut: periode.debut,
        dateFin: periode.fin,
        finBloquee: calculerFinBloquee(periode.fin, regles['reservation.tampon_minutes']),
        lieuPrise: nouvelle.lieuPrise,
        lieuRetour: nouvelle.lieuRetour,
        nbJours,
        montantLocation,
        montantOptions,
        montantTotal,
        tauxCommission,
        ...repartir(montantTotal, tauxCommission),
        caution: annonce.caution,
        modeReservation: nouvelle.modeReservation,
        expireLe: ajouterMinutes(maintenant, regles['reservation.delai_paiement_minutes']),
        ...nouvelle.conditions,
        historique: { create: { nouveauStatut: S.EN_ATTENTE_PAIEMENT, auteurId: clientId } },
      },
    });
    return id;
  }

  async lister(
    utilisateurId: string,
    vue: 'client' | 'loueur',
    { etat, page, limit }: FiltreReservations,
  ): Promise<ReponsePaginee<ReponseResumeReservation>> {
    const statuts = etat && (vue === 'client' ? ONGLETS_CLIENT : ONGLETS_LOUEUR)[etat];
    let where: Prisma.ReservationWhereInput = {
      AND: [
        vue === 'client' ? { clientId: utilisateurId } : accesLoueur(utilisateurId),
        { deletedAt: null, ...(statuts ? { statut: { in: statuts } } : {}) },
      ],
    };
    // Le client a encore un autre véhicule à choisir : ce n'est pas une affaire classée.
    if (vue === 'client' && etat === 'a_traiter') {
      where = {
        clientId: utilisateurId,
        deletedAt: null,
        OR: [{ statut: { in: statuts } }, A_REMPLACER],
      };
    } else if (vue === 'client' && etat === 'annulees') {
      where = { AND: [where, { NOT: A_REMPLACER }] };
    }
    const prochaines = etat === 'a_traiter' || etat === 'a_venir' || etat === 'en_cours';
    const [reservations, total] = await this.prisma.$transaction([
      this.prisma.reservation.findMany({
        where,
        include: inclusReservation,
        orderBy: [{ dateDebut: prochaines ? 'asc' : 'desc' }, { id: 'asc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.reservation.count({ where }),
    ]);
    const regles = await this.parametres.lire();
    return {
      data: reservations.map((r) => this.presentation.resumer(r, vue, regles)),
      meta: { page, limit, total },
    };
  }

  async listerPeriode(
    clientId: string,
    { debut, fin }: PeriodeCalendrier,
  ): Promise<ReponseResumeReservation[]> {
    const reservations = await this.prisma.reservation.findMany({
      where: {
        clientId,
        deletedAt: null,
        statut: { notIn: FINS_SANS_LOCATION },
        dateDebut: { lt: fin },
        dateFin: { gt: debut },
      },
      include: inclusReservation,
      orderBy: [{ dateDebut: 'asc' }, { id: 'asc' }],
    });
    const regles = await this.parametres.lire();
    return reservations.map((r) => this.presentation.resumer(r, 'client', regles));
  }

  async lire(utilisateurId: string, id: string): Promise<ReponseReservation> {
    const reservation = await trouverReservation(this.prisma, id, accesPartie(utilisateurId));
    const regles = await this.parametres.lire();
    return this.presentation.detailler(reservation, this.vue(reservation, utilisateurId), regles);
  }

  /** US-CLI-07 : montant affiché avant que le client confirme son annulation. */
  async estimerAnnulation(clientId: string, id: string): Promise<ReponseDecompte> {
    const reservation = await trouverReservation(this.prisma, id, { clientId });
    if (reservation.statut === S.EN_ATTENTE_PAIEMENT) {
      return { remboursementPct: 100, montantRembourse: 0 };
    }
    verifierTransition(TRANSITIONS_RESERVATION, reservation.statut, S.ANNULEE_CLIENT);
    const { remboursementPct, montantRembourse } = this.decompterClient(reservation);
    return { remboursementPct, montantRembourse };
  }

  /**
   * Avant le paiement, renoncer libère le créneau sans attendre 15 min : la
   * réservation passe EXPIREE, seule issue prévue par la section 11. Un paiement
   * confirmé ensuite est remboursé.
   */
  async annulerParClient(clientId: string, id: string, saisie: Annulation): Promise<void> {
    await this.agir(id, { clientId }, async (tx, reservation) => {
      if (reservation.statut === S.EN_ATTENTE_PAIEMENT) {
        const commentaire = 'Abandonnée par le client avant paiement';
        await expirerImpayee(tx, reservation, { auteurId: clientId, commentaire });
        return { messages: [] };
      }
      verifierTransition(TRANSITIONS_RESERVATION, reservation.statut, S.ANNULEE_CLIENT);
      const decompte = this.decompterClient(reservation);
      if (decompte.montantRembourse !== saisie.montantRembourseAttendu) {
        throw conflit('REMBOURSEMENT_MODIFIE', 'Le montant remboursé a changé. Vérifiez-le.', {
          montantRembourse: decompte.montantRembourse,
        });
      }
      const suites = await this.clore(tx, reservation, S.ANNULEE_CLIENT, decompte, {
        auteurId: clientId,
        motif: saisie.motif,
      });
      const variables = this.variablesRemboursement(reservation, decompte);
      return {
        ...suites,
        messages: [
          [clientId, 'ANNULATION_ENREGISTREE', variables],
          [reservation.loueurId, 'ANNULATION_PAR_CLIENT', variables],
        ],
      };
    });
  }

  /** Remboursement intégral, et pénalité : avertissement, puis suspension (10.4). */
  async annulerParLoueur(
    loueurId: string,
    id: string,
    { motif, vehiculeProposeId }: FinParLoueur,
  ): Promise<void> {
    const seuil = (await this.parametres.lire())['loueur.annulations_avant_suspension'];
    const acces = accesLoueur(loueurId);
    const ouverture = await this.autres.preparer(id, acces, S.ANNULEE_LOUEUR, vehiculeProposeId);
    await this.agir(id, acces, async (tx, reservation) => {
      const decompte = remboursementIntegral(reservation.montantTotal);
      const suites = await this.clore(tx, reservation, S.ANNULEE_LOUEUR, decompte, {
        auteurId: loueurId,
        motif,
        ouverture,
      });
      const variables = { ...this.variablesRemboursement(reservation, decompte), motif };
      return {
        ...suites,
        messages: [
          this.messageRemplacement(reservation, ouverture, motif) ?? [
            reservation.clientId,
            'ANNULATION_PAR_LOUEUR',
            variables,
          ],
          await this.penaliser(tx, loueurId, seuil, variables),
        ],
      };
    });
  }

  async accepter({ id: loueurId, statutKyc }: UtilisateurConnecte, id: string): Promise<void> {
    if (statutKyc !== StatutKyc.VALIDE) {
      throw interdit('KYC_NON_VALIDE', 'Votre compte loueur est suspendu.');
    }
    await this.agir(id, accesLoueur(loueurId), async (tx, reservation) => {
      this.exigerDelaiReponse(reservation);
      await exigerNonSanctionne(tx, loueurId);
      await changerStatutReservation(tx, reservation, S.CONFIRMEE, { auteurId: loueurId });
      const variables = variablesReservation(reservation);
      return { messages: [[reservation.clientId, 'RESERVATION_CONFIRMEE', variables]] };
    });
  }

  async refuser(
    loueurId: string,
    id: string,
    { motif, vehiculeProposeId }: FinParLoueur,
  ): Promise<void> {
    const acces = accesLoueur(loueurId);
    const ouverture = await this.autres.preparer(id, acces, S.REFUSEE, vehiculeProposeId);
    await this.agir(id, acces, async (tx, reservation) => {
      const decompte = remboursementIntegral(reservation.montantTotal);
      const suites = await this.clore(tx, reservation, S.REFUSEE, decompte, {
        auteurId: loueurId,
        motif,
        ouverture,
      });
      const variables = { ...this.variablesRemboursement(reservation, decompte), motif };
      return {
        ...suites,
        messages: [
          this.messageRemplacement(reservation, ouverture, motif) ?? [
            reservation.clientId,
            'RESERVATION_REFUSEE',
            variables,
          ],
        ],
      };
    });
  }

  /** Demande restée sans réponse (US-SYS-02). Sans effet si le loueur a répondu entre-temps. */
  async expirerDemande(id: string): Promise<void> {
    const motif = 'Demande restée sans réponse';
    const ouverture = await this.autres.preparer(id, {}, S.EXPIREE);
    await this.agir(id, {}, async (tx, reservation) => {
      const { statut, reponseLoueurAvant, montantTotal, clientId, loueurId } = reservation;
      if (
        statut !== S.EN_ATTENTE_LOUEUR ||
        !reponseLoueurAvant ||
        reponseLoueurAvant > new Date()
      ) {
        return { messages: [] };
      }
      const decompte = remboursementIntegral(montantTotal);
      const suites = await this.clore(tx, reservation, S.EXPIREE, decompte, {
        motif,
        ouverture,
      });
      const variables = this.variablesRemboursement(reservation, decompte);
      return {
        ...suites,
        messages: [
          this.messageRemplacement(reservation, ouverture, 'le loueur n’a pas répondu') ?? [
            clientId,
            'DEMANDE_EXPIREE',
            variables,
          ],
          [loueurId, 'DEMANDE_EXPIREE_LOUEUR', variables],
        ],
      };
    });
  }

  /** RG-05 et US-SYS-01. */
  async expirerNonPayee(id: string): Promise<void> {
    await this.agir(id, {}, async (tx, reservation) => {
      if (!estPaiementEchu(reservation, new Date())) return { messages: [] };
      await expirerImpayee(tx, reservation);
      const variables = variablesReservation(reservation);
      return { messages: [[reservation.clientId, 'RESERVATION_EXPIREE', variables]] };
    });
  }

  /**
   * Exécute une action sur la réservation verrouillée. Le remboursement et les
   * messages partent seulement si la transaction est validée.
   */
  async agir(
    id: string,
    acces: Prisma.ReservationWhereInput,
    action: (tx: Prisma.TransactionClient, reservation: Reservation) => Promise<Suites>,
  ): Promise<void> {
    const { remboursementId, messages } = await this.prisma.$transaction(async (tx) =>
      action(tx, await prendreReservation(tx, id, acces)),
    );
    await this.remboursements.executer(remboursementId);
    for (const message of messages) await this.notifications.transmettre(message);
  }

  /**
   * Met fin à une réservation payée : décompte figé et remboursement demandé. Avec
   * une `ouverture`, l'argent attend d'abord que le client choisisse un autre véhicule.
   */
  async clore(
    tx: Prisma.TransactionClient,
    reservation: Reservation,
    statut: StatutReservation,
    { montantRembourse, montantLoueur }: Decompte,
    {
      auteurId,
      motif,
      ouverture,
    }: { auteurId?: string; motif?: string; ouverture?: Ouverture | null },
  ): Promise<{ remboursementId?: string }> {
    if (ouverture) {
      await changerStatutReservation(tx, reservation, statut, {
        auteurId,
        commentaire: motif,
        champs: { motifAnnulation: motif },
      });
      await ouvrirRemplacement(tx, reservation.id, ouverture, auteurId);
      return {};
    }
    await changerStatutReservation(tx, reservation, statut, {
      auteurId,
      commentaire: motif,
      champs: {
        motifAnnulation: motif,
        montantRembourse,
        partLoueurAnnulation: montantLoueur,
      },
    });
    const remboursementId = await this.remboursements.demanderPourReservation(
      tx,
      reservation.id,
      montantRembourse,
      motif ?? 'Annulation par le client',
    );
    return { remboursementId };
  }

  /** Remplace le message de remboursement quand le client peut choisir un autre véhicule. */
  messageRemplacement(
    reservation: Reservation,
    ouverture: Ouverture | null,
    motif: string,
  ): Message | null {
    if (!ouverture) return null;
    const variables = {
      ...variablesReservation(reservation),
      motif,
      montant: formaterMontant(reservation.montantTotal),
      echeance: formaterInstant(ouverture.expireLe),
    };
    return [reservation.clientId, 'REMPLACEMENT_PROPOSE', variables];
  }

  variablesRemboursement(reservation: Reservation, { montantRembourse }: Decompte) {
    return { ...variablesReservation(reservation), montant: formaterMontant(montantRembourse) };
  }

  /** Arbitrage ÉTAPE 4 : tout est rendu tant que le loueur n'a pas accepté. */
  decompterClient(reservation: Reservation): Decompte {
    const { statut, montantTotal, tauxCommission, dateDebut, politiqueAnnulation } = reservation;
    if (statut === S.EN_ATTENTE_LOUEUR) return remboursementIntegral(montantTotal);
    return annulationClient({
      montantTotal,
      tauxCommission: tauxCommission.toNumber(),
      debut: dateDebut,
      maintenant: new Date(),
      politique: schemaPolitiqueAnnulation.parse(politiqueAnnulation),
      plafondRetenue: reservation.plafondRetenue,
    });
  }

  private exigerDelaiReponse({ statut, reponseLoueurAvant }: Reservation): void {
    if (statut === S.EN_ATTENTE_LOUEUR && reponseLoueurAvant && reponseLoueurAvant <= new Date()) {
      throw conflit('DEMANDE_EXPIREE', 'Le délai de réponse est dépassé.');
    }
  }

  private vue({ clientId }: Reservation, utilisateurId: string): 'client' | 'loueur' {
    return clientId === utilisateurId ? 'client' : 'loueur';
  }

  /** Arbitrage ÉTAPE 2 : la contrainte d'exclusion ne connaît pas expire_le. */
  async libererEchues(
    tx: Prisma.TransactionClient,
    vehiculeId: string,
    maintenant: Date,
  ): Promise<void> {
    const echues = await tx.reservation.findMany({
      where: { vehiculeId, statut: S.EN_ATTENTE_PAIEMENT, expireLe: { lte: maintenant } },
      select: { id: true },
    });
    for (const { id } of echues) {
      await verrouillerReservation(tx, id);
      const reservation = await tx.reservation.findUniqueOrThrow({ where: { id } });
      if (estPaiementEchu(reservation, maintenant)) await expirerImpayee(tx, reservation);
    }
  }

  private async exigerConducteur(
    tx: Prisma.TransactionClient,
    clientId: string,
    debut: Date,
    regles: { ageMin: number; anciennetePermisAns: number },
  ): Promise<void> {
    const client = await tx.utilisateur.findUniqueOrThrow({ where: { id: clientId } });
    const permis = await tx.documentKyc.count({
      where: { utilisateurId: clientId, type: TypeDocument.PERMIS_CONDUIRE, deletedAt: null },
    });
    const motifs = controlerConducteur(
      {
        dateNaissance: versJour(client.dateNaissance),
        datePermis: versJour(client.datePermis),
        photoPermisDeposee: permis > 0,
      },
      debut,
      regles,
    );
    if (motifs.length > 0) {
      throw invalide('CONDUCTEUR_NON_ELIGIBLE', 'Votre profil conducteur ne convient pas.', {
        motifs,
        ...regles,
      });
    }
  }

  private async nouvelleReference(tx: Prisma.TransactionClient, maintenant: Date) {
    const [ligne] = await tx.$queryRaw<{ numero: bigint }[]>`
      SELECT nextval('reservation_reference_seq') AS numero`;
    const annee = jourLocal(maintenant).slice(0, 4);
    return `BGN-${annee}-${String(ligne?.numero).padStart(6, '0')}`;
  }

  private async penaliser(
    tx: Prisma.TransactionClient,
    loueurId: string,
    seuil: number,
    variables: ReturnType<typeof variablesReservation>,
  ): Promise<Message> {
    await verrouillerUtilisateur(tx, loueurId);
    const { nbAnnulations } = await tx.loueurProfil.upsert({
      where: { utilisateurId: loueurId },
      create: { utilisateurId: loueurId, nbAnnulations: 1 },
      update: { nbAnnulations: { increment: 1 } },
    });
    const { statutKyc } = await tx.utilisateur.findUniqueOrThrow({ where: { id: loueurId } });
    const suspendre =
      penaliteLoueur(nbAnnulations, seuil) === 'SUSPENSION' && statutKyc === StatutKyc.VALIDE;
    if (!suspendre) {
      const compte = { nombre: String(nbAnnulations), seuil: String(seuil) };
      return [loueurId, 'AVERTISSEMENT_ANNULATION', { ...variables, ...compte }];
    }

    const motif = `${nbAnnulations} réservations annulées par le loueur`;
    verifierTransition(TRANSITIONS_KYC, statutKyc, StatutKyc.SUSPENDU);
    await tx.utilisateur.update({
      where: { id: loueurId },
      data: { statutKyc: StatutKyc.SUSPENDU },
    });
    await historiserStatut(tx, {
      entite: 'UTILISATEUR_KYC',
      entiteId: loueurId,
      ancienStatut: statutKyc,
      nouveauStatut: StatutKyc.SUSPENDU,
      // Sans auteur, la suspension passerait pour une pièce expirée et serait
      // levée par le dépôt d'une nouvelle (voir KycService).
      auteurId: loueurId,
      commentaire: motif,
    });
    await journaliser(tx, {
      acteurId: null,
      action: 'KYC_SUSPENDU',
      entite: 'utilisateur',
      entiteId: loueurId,
      avant: { statutKyc },
      apres: { statutKyc: StatutKyc.SUSPENDU, motif },
    });
    return [loueurId, 'KYC_SUSPENDU', { motif }];
  }
}
