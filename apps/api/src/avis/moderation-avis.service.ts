import { Injectable } from '@nestjs/common';
import {
  type FiltreAvis,
  type PublicationAvis,
  type RejetAvis,
  type ReponseAvisAdmin,
  type ReponsePaginee,
  StatutAvis,
} from '@bougna/shared';
import { conflit, interdit, introuvable } from '../commun/erreurs';
import type { Agent } from '../commun/requete';
import { historiserStatut, journaliser } from '../commun/tracabilite';
import { TRANSITIONS_AVIS, verifierTransition } from '../domaine/transitions';
import type { Prisma } from '../generated/prisma/client';
import { type Message, NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { variablesReservation } from '../reservations/reservation';
import { nomVehicule } from '../vehicules/annonce';
import { AvisService } from './avis.service';

const personne = { select: { prenom: true, nom: true } };
const inclusModeration = {
  auteur: personne,
  cible: personne,
  reservation: { select: { reference: true, vehicule: true } },
} satisfies Prisma.AvisInclude;
type AvisModere = Prisma.AvisGetPayload<{ include: typeof inclusModeration }>;

const nomComplet = ({ prenom, nom }: { prenom: string; nom: string }) => `${prenom} ${nom}`;

/**
 * Bougna relit les commentaires et les réponses avant leur publication. Elle ne
 * juge que le texte : les notes comptent toujours, même si le texte est rejeté.
 */
@Injectable()
export class ModerationAvisService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly avis: AvisService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Un avis apparaît si son commentaire ou sa réponse a ce statut. */
  async lister({ statut, page, limit }: FiltreAvis): Promise<ReponsePaginee<ReponseAvisAdmin>> {
    const where: Prisma.AvisWhereInput = { OR: [{ statut }, { reponseStatut: statut }] };
    const ordre = statut === StatutAvis.EN_ATTENTE ? 'asc' : 'desc';
    const [avis, total] = await this.prisma.$transaction([
      this.prisma.avis.findMany({
        where,
        include: inclusModeration,
        orderBy: [{ updatedAt: ordre }, { id: ordre }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.avis.count({ where }),
    ]);
    return { data: avis.map((a) => this.presenter(a)), meta: { page, limit, total } };
  }

  async consulter(id: string): Promise<ReponseAvisAdmin> {
    const avis = await this.prisma.avis.findUnique({ where: { id }, include: inclusModeration });
    if (!avis) throw introuvable('Avis introuvable.');
    return this.presenter(avis);
  }

  publier(id: string, saisie: PublicationAvis, agent: Agent): Promise<void> {
    return this.decider(id, saisie, StatutAvis.PUBLIE, agent);
  }

  /** Vaut aussi pour retirer un texte déjà publié. */
  rejeter(id: string, { motif, ...saisie }: RejetAvis, agent: Agent): Promise<void> {
    return this.decider(id, saisie, StatutAvis.REJETE, agent, motif);
  }

  private async decider(
    id: string,
    { objet, vuLe }: PublicationAvis,
    nouveau: StatutAvis,
    agent: Agent,
    motif?: string,
  ): Promise<void> {
    const messages = await this.prisma.$transaction(async (tx): Promise<Message[]> => {
      const { avis, reservation } = await this.avis.prendre(tx, id);
      if (avis.auteurId === agent.id || avis.cibleId === agent.id) {
        throw interdit('PROPRE_DOSSIER', 'Un agent ne peut pas traiter un avis qui le concerne.');
      }
      const reponse = objet === 'reponse';
      const ancien = reponse ? avis.reponseStatut : avis.statut;
      const date = reponse ? avis.reponseLe : avis.modifieLe;
      if (!ancien || date?.getTime() !== vuLe.getTime()) {
        throw conflit('AVIS_MODIFIE', "L'auteur a modifié son avis. Relisez-le avant de décider.");
      }
      verifierTransition(TRANSITIONS_AVIS, ancien, nouveau);
      const motifRejet = motif ?? null;
      await tx.avis.update({
        where: { id },
        data: reponse
          ? { reponseStatut: nouveau, reponseMotifRejet: motifRejet }
          : { statut: nouveau, motifRejet, modereLe: avis.modereLe ?? new Date() },
      });
      await historiserStatut(tx, {
        entite: reponse ? 'REPONSE_AVIS' : 'AVIS',
        entiteId: id,
        ancienStatut: ancien,
        nouveauStatut: nouveau,
        auteurId: agent.id,
        commentaire: motif,
      });
      await journaliser(tx, {
        acteurId: agent.id,
        action: nouveau === StatutAvis.PUBLIE ? 'AVIS_PUBLIE' : 'AVIS_REJETE',
        entite: 'avis',
        entiteId: id,
        avant: { objet, statut: ancien },
        apres: { objet, statut: nouveau, ...(motif ? { motif } : {}) },
        ip: agent.ip,
      });
      const variables = variablesReservation(reservation);
      if (motif) {
        const auteurId = reponse ? avis.cibleId : avis.auteurId;
        const rejet: Message = [auteurId, 'AVIS_REJETE', { ...variables, motif }];
        if (reponse) return [rejet];
        return [rejet, ...(await this.avis.publier(tx, { ...avis, statut: nouveau }, reservation))];
      }
      return reponse
        ? [[avis.auteurId, 'AVIS_REPONSE', variables]]
        : this.avis.publier(tx, { ...avis, statut: nouveau }, reservation);
    });
    for (const message of messages) await this.notifications.transmettre(message);
  }

  private presenter(avis: AvisModere): ReponseAvisAdmin {
    const { reservation, commentaire, statut, reponse, reponseStatut, reponseLe } = avis;
    return {
      id: avis.id,
      reference: reservation.reference,
      vehicule: nomVehicule(reservation.vehicule),
      auteur: nomComplet(avis.auteur),
      cible: nomComplet(avis.cible),
      parClient: avis.vehiculeId !== null,
      note: avis.note,
      noteVehicule: avis.noteVehicule,
      creeLe: avis.createdAt.toISOString(),
      visibleLe: avis.visibleLe?.toISOString() ?? null,
      commentaire:
        commentaire !== null && statut
          ? {
              texte: commentaire,
              statut,
              motifRejet: avis.motifRejet,
              date: avis.modifieLe.toISOString(),
            }
          : null,
      reponse:
        reponse !== null && reponseStatut && reponseLe
          ? {
              texte: reponse,
              statut: reponseStatut,
              motifRejet: avis.reponseMotifRejet,
              date: reponseLe.toISOString(),
            }
          : null,
    };
  }
}
