import { Injectable } from '@nestjs/common';
import {
  type Blocage,
  type PeriodeCalendrier,
  type ReponseCalendrier,
  StatutReservation,
} from '@bougna/shared';
import { conflit, introuvable, invalide } from '../commun/erreurs';
import type { Indisponibilite } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { reservationsActives } from './annonce';
import { AnnoncesService } from './annonces.service';

type ReponseBlocage = ReponseCalendrier['blocages'][number];

function presenterBlocage(blocage: Indisponibilite): ReponseBlocage {
  const { id, motif, commentaire, dateDebut, dateFin } = blocage;
  return { id, motif, commentaire, debut: dateDebut.toISOString(), fin: dateFin.toISOString() };
}

/** US-LOU-03 : réservations et blocages d'un véhicule. */
@Injectable()
export class CalendrierService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly annonces: AnnoncesService,
  ) {}

  async lire(
    loueurId: string,
    vehiculeId: string,
    { debut, fin }: PeriodeCalendrier,
  ): Promise<ReponseCalendrier> {
    await this.annonces.trouver(this.prisma, loueurId, vehiculeId);
    const chevauche = { vehiculeId, dateDebut: { lt: fin }, dateFin: { gt: debut } };
    const [reservations, blocages] = await Promise.all([
      this.prisma.reservation.findMany({
        where: {
          ...chevauche,
          deletedAt: null,
          OR: [reservationsActives(new Date()), { statut: StatutReservation.TERMINEE }],
        },
        orderBy: { dateDebut: 'asc' },
      }),
      this.prisma.indisponibilite.findMany({
        where: { ...chevauche, deletedAt: null },
        orderBy: { dateDebut: 'asc' },
      }),
    ]);
    return {
      reservations: reservations.map(({ id, reference, statut, dateDebut, dateFin }) => ({
        id,
        reference,
        statut,
        debut: dateDebut.toISOString(),
        fin: dateFin.toISOString(),
      })),
      blocages: blocages.map(presenterBlocage),
    };
  }

  /**
   * Le tampon de préparation ne s'applique pas aux blocages (voir disponibilite.ts).
   * Un paiement en cours compte comme une réservation.
   */
  async bloquer(loueurId: string, vehiculeId: string, saisie: Blocage): Promise<ReponseBlocage> {
    const { debut, fin, motif, commentaire } = saisie;
    const maintenant = new Date();
    if (fin <= maintenant) throw invalide('PERIODE_PASSEE', 'Cette période est déjà passée.');
    const blocage = await this.annonces.agir(loueurId, vehiculeId, async (tx, annonce) => {
      this.annonces.refuserArchivee(annonce);
      const reservations = await tx.reservation.count({
        where: {
          ...reservationsActives(maintenant),
          vehiculeId,
          dateDebut: { lt: fin },
          dateFin: { gt: debut },
        },
      });
      if (reservations > 0) {
        throw conflit('PERIODE_RESERVEE', 'Le véhicule est déjà réservé sur cette période.');
      }
      return tx.indisponibilite.create({
        data: { vehiculeId, dateDebut: debut, dateFin: fin, motif, commentaire },
      });
    });
    return presenterBlocage(blocage);
  }

  async debloquer(loueurId: string, vehiculeId: string, id: string): Promise<void> {
    await this.annonces.agir(loueurId, vehiculeId, async (tx) => {
      const { count } = await tx.indisponibilite.updateMany({
        where: { id, vehiculeId, deletedAt: null },
        data: { deletedAt: new Date() },
      });
      if (count === 0) throw introuvable('Blocage introuvable.');
    });
  }
}
