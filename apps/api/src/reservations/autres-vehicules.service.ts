import { Injectable } from '@nestjs/common';
import {
  type ReponseRemplacement,
  type ReponseResultat,
  StatutKyc,
  StatutRemplacement,
  StatutReservation,
} from '@bougna/shared';
import { versJour } from '../commun/dates';
import { conflit } from '../commun/erreurs';
import { penaliteLoueur } from '../domaine/annulation';
import { echeanceRemplacement } from '../domaine/remplacement';
import { ajouterMinutes, anneesRevolues, jourLocal } from '../domaine/temps';
import { TRANSITIONS_RESERVATION, transitionAutorisee } from '../domaine/transitions';
import type { Prisma } from '../generated/prisma/client';
import { sanctionsActives } from '../litiges/sanctions';
import { ParametresService } from '../parametres/parametres.service';
import { PrismaService } from '../prisma/prisma.service';
import { type CriteresAutres, RechercheService } from '../vehicules/recherche.service';
import type { Ouverture } from './remplacement';
import { accesLoueur, type Reservation, trouverReservation } from './reservation';

/** Un loueur a rarement plus de véhicules libres : la liste n'a pas de page suivante. */
const MES_VEHICULES_MAX = 50;

/**
 * Quels véhicules peuvent remplacer celui d'une réservation : ceux du loueur et ceux
 * des autres, toujours au même prix. Ceux des autres doivent être sans accord à demander.
 */
@Injectable()
export class AutresVehiculesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly parametres: ParametresService,
    private readonly recherche: RechercheService,
  ) {}

  /**
   * À appeler avant la transaction qui met fin à la réservation. Null : rien à
   * proposer, le client est remboursé tout de suite.
   */
  async preparer(
    id: string,
    acces: Prisma.ReservationWhereInput,
    fin: StatutReservation,
    vehiculeProposeId?: string,
  ): Promise<Ouverture | null> {
    const reservation = await trouverReservation(this.prisma, id, acces);
    // L'action refusera elle-même une réservation qui n'est plus dans le bon état.
    if (!transitionAutorisee(TRANSITIONS_RESERVATION, reservation.statut, fin)) return null;
    const sanctions = await this.prisma.sanction.count({
      where: { utilisateurId: reservation.clientId, ...sanctionsActives(new Date()) },
    });
    const suspendu =
      fin === StatutReservation.ANNULEE_LOUEUR && (await this.seraSuspendu(reservation.loueurId));
    if (vehiculeProposeId) {
      const [propose] = suspendu
        ? []
        : await this.duLoueur(reservation, {
            ...memePrix(reservation),
            vehiculeId: vehiculeProposeId,
          });
      if (!propose) {
        throw conflit(
          'PROPOSITION_IMPOSSIBLE',
          "Ce véhicule n'est pas libre à ces dates, au même prix. Choisissez-en un autre, ou continuez sans rien proposer.",
        );
      }
    }
    if (sanctions > 0) return null;
    const regles = await this.parametres.lire();
    const proposeParLoueur = vehiculeProposeId !== undefined;
    const expireLe = echeanceRemplacement(
      { dateDebut: reservation.dateDebut, proposeParLoueur },
      new Date(),
      regles,
    );
    if (!expireLe) return null;
    if (!proposeParLoueur) {
      const loueurExclu = suspendu ? reservation.loueurId : undefined;
      const similaires = await this.similaires(reservation, { loueurExclu, limite: 1 });
      if (similaires.length === 0) return null;
    }
    return { expireLe, vehiculeProposeId: vehiculeProposeId ?? null };
  }

  /** Ce que le loueur peut proposer avant de refuser ou d'annuler. */
  async proposables(loueurId: string, id: string): Promise<ReponseResultat[]> {
    const reservation = await trouverReservation(this.prisma, id, accesLoueur(loueurId));
    const { statut, dateDebut } = reservation;
    const annulable = statut === StatutReservation.CONFIRMEE;
    if (!annulable && statut !== StatutReservation.EN_ATTENTE_LOUEUR) return [];
    if (dateDebut <= new Date()) return [];
    // Suspendu par cette annulation, le loueur n'aurait plus de véhicule visible.
    if (annulable && (await this.seraSuspendu(loueurId))) return [];
    return this.duLoueur(reservation, memePrix(reservation));
  }

  /** Ce que le client peut choisir maintenant. */
  async choix(clientId: string, id: string): Promise<ReponseRemplacement> {
    const reservation = await trouverReservation(this.prisma, id, { clientId });
    const { remplacement, montantTotal } = reservation;
    exigerOuvert(remplacement);
    const { expireLe, vehiculeProposeId } = remplacement;
    // Le loueur a proposé ce véhicule à ce prix : changer son tarif ensuite n'y fait rien.
    const [propose] = vehiculeProposeId
      ? await this.duLoueur(reservation, { vehiculeId: vehiculeProposeId })
      : [];
    const similaires = await this.similaires(reservation);
    return {
      expireLe: expireLe.toISOString(),
      montantTotal,
      propose: propose ? { ...propose, montantTotal } : null,
      similaires: similaires.filter((s) => s.id !== vehiculeProposeId),
    };
  }

  private duLoueur(
    reservation: Reservation,
    criteres: Pick<CriteresAutres, 'vehiculeId' | 'montantTotal'>,
  ): Promise<ReponseResultat[]> {
    return this.chercher(reservation, {
      loueurId: reservation.loueurId,
      villeDabord: reservation.vehicule.villeId,
      ...criteres,
      limite: MES_VEHICULES_MAX,
    });
  }

  /** Même prix et réservation instantanée : le client n'a rien à payer ni à attendre. */
  private async similaires(
    reservation: Reservation,
    criteres: Partial<CriteresAutres> = {},
  ): Promise<ReponseResultat[]> {
    const regles = await this.parametres.lire();
    const auPlusTot = ajouterMinutes(new Date(), regles['reservation.prevenance_minutes']);
    if (reservation.dateDebut < auPlusTot) return [];
    return this.chercher(reservation, {
      commeLui: reservation.vehicule,
      instantanee: true,
      ...memePrix(reservation),
      limite: regles['similaires.nombre_max'],
      ...criteres,
    });
  }

  private async chercher(
    { vehiculeId, clientId, dateDebut, dateFin }: Reservation,
    criteres: Partial<CriteresAutres> & { limite: number },
  ): Promise<ReponseResultat[]> {
    const { dateNaissance } = await this.prisma.utilisateur.findUniqueOrThrow({
      where: { id: clientId },
      select: { dateNaissance: true },
    });
    const naissance = versJour(dateNaissance);
    return this.recherche.chercherAutres({
      periode: { debut: dateDebut, fin: dateFin },
      exclure: vehiculeId,
      clientId,
      ageConducteur: naissance ? anneesRevolues(naissance, jourLocal(dateDebut)) : undefined,
      ...criteres,
    });
  }

  /** Mêmes règles que la pénalité appliquée à l'annulation. */
  private async seraSuspendu(loueurId: string): Promise<boolean> {
    const seuil = (await this.parametres.lire())['loueur.annulations_avant_suspension'];
    const { statutKyc, loueurProfil } = await this.prisma.utilisateur.findUniqueOrThrow({
      where: { id: loueurId },
      select: { statutKyc: true, loueurProfil: { select: { nbAnnulations: true } } },
    });
    const nombre = (loueurProfil?.nbAnnulations ?? 0) + 1;
    return statutKyc !== StatutKyc.VALIDE || penaliteLoueur(nombre, seuil) === 'SUSPENSION';
  }
}

const memePrix = ({ montantTotal }: Reservation) => ({ montantTotal });

export function exigerOuvert(
  remplacement: Reservation['remplacement'],
): asserts remplacement is NonNullable<Reservation['remplacement']> {
  if (remplacement?.statut !== StatutRemplacement.OUVERT || remplacement.expireLe <= new Date()) {
    throw conflit('REMPLACEMENT_CLOS', "Il n'y a plus d'autre véhicule à choisir.");
  }
}
