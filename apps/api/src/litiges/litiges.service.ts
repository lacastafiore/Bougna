import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  type CreationLitige,
  type PhotoLitigeSaisie,
  type ReponseReservation,
  StatutLitige,
} from '@bougna/shared';
import { conflit, introuvable, invalide } from '../commun/erreurs';
import { LimiteurService } from '../commun/limiteur';
import { historiserStatut } from '../commun/tracabilite';
import { litigePossible } from '../domaine/litige';
import { NotificationsService } from '../notifications/notifications.service';
import { ParametresService } from '../parametres/parametres.service';
import {
  accesPartie,
  dateRetour,
  type Reservation,
  variablesReservation,
} from '../reservations/reservation';
import { ReservationsService } from '../reservations/reservations.service';
import { cleMiniature, convertirImage, TYPE_IMAGE } from '../stockage/images';
import { StockageService } from '../stockage/stockage.service';
import { DocumentsService } from '../utilisateurs/documents.service';

/** Évite qu'une dispute inonde l'autre partie de notifications. */
const MESSAGES = { nom: 'litige-message', max: 30, fenetreSecondes: 60 * 60 };

export const trouverLitige = ({ litiges }: Reservation, id: string) => {
  const litige = litiges.find((l) => l.id === id);
  if (!litige) throw introuvable('Litige introuvable.');
  return litige;
};

export function exigerOuvert({ statut }: { statut: StatutLitige }): void {
  if (statut !== StatutLitige.OUVERT) throw conflit('LITIGE_CLOS', 'Ce litige est clos.');
}

const autrePartie = ({ clientId, loueurId }: Reservation, utilisateurId: string) =>
  utilisateurId === clientId ? loueurId : clientId;

/**
 * Désaccord entre le client et le loueur. Bougna en garde la trace et sert de
 * médiateur : ni la réservation, ni les paiements, ni les versements ne changent.
 */
@Injectable()
export class LitigesService {
  constructor(
    private readonly reservations: ReservationsService,
    private readonly parametres: ParametresService,
    private readonly stockage: StockageService,
    private readonly documents: DocumentsService,
    private readonly limiteur: LimiteurService,
    private readonly notifications: NotificationsService,
  ) {}

  async ouvrir(
    utilisateurId: string,
    reservationId: string,
    { motif, description }: CreationLitige,
  ): Promise<ReponseReservation> {
    await this.reservations.agir(
      reservationId,
      accesPartie(utilisateurId),
      async (tx, reservation) => {
        const { statut, dateDebut } = reservation;
        const situation = { statut, dateDebut, retourLe: dateRetour(reservation) };
        if (!litigePossible(situation, new Date())) {
          throw conflit(
            'LITIGE_HORS_DELAI',
            'Un problème se signale du jour du départ au jour du retour.',
          );
        }
        // Un seul échange à la fois : la suite du même désaccord s'écrit au même endroit.
        if (reservation.litiges.some((litige) => litige.statut === StatutLitige.OUVERT)) {
          throw conflit('LITIGE_DEJA_OUVERT', 'Un litige est déjà ouvert pour cette location.');
        }
        const { id } = await tx.litige.create({
          data: {
            reservationId,
            auteurId: utilisateurId,
            motif,
            messages: { create: { auteurId: utilisateurId, texte: description } },
          },
        });
        await historiserStatut(tx, {
          entite: 'LITIGE',
          entiteId: id,
          ancienStatut: null,
          nouveauStatut: StatutLitige.OUVERT,
          auteurId: utilisateurId,
        });
        const variables = variablesReservation(reservation);
        return {
          messages: [[autrePartie(reservation, utilisateurId), 'LITIGE_OUVERT', variables]],
        };
      },
    );
    const reponse = await this.reservations.lire(utilisateurId, reservationId);
    await this.notifications.alerterAdministrateurs({ reference: reponse.reference });
    return reponse;
  }

  async ecrire(
    utilisateurId: string,
    reservationId: string,
    litigeId: string,
    texte: string,
  ): Promise<ReponseReservation> {
    await this.limiteur.compter(MESSAGES, utilisateurId);
    await this.reservations.agir(
      reservationId,
      accesPartie(utilisateurId),
      async (tx, reservation) => {
        exigerOuvert(trouverLitige(reservation, litigeId));
        await tx.litigeMessage.create({ data: { litigeId, auteurId: utilisateurId, texte } });
        const variables = variablesReservation(reservation);
        return {
          messages: [[autrePartie(reservation, utilisateurId), 'LITIGE_MESSAGE', variables]],
        };
      },
    );
    return this.reservations.lire(utilisateurId, reservationId);
  }

  /** Une preuve ajoutée ne se retire plus. */
  async ajouterPhoto(
    utilisateurId: string,
    reservationId: string,
    litigeId: string,
    { legende }: PhotoLitigeSaisie,
    contenu: Buffer,
  ): Promise<ReponseReservation> {
    const max = (await this.parametres.lire())['etat_des_lieux.photos_max'];
    const format = await this.documents.controlerFichier(contenu);
    if (format.extension === 'pdf') {
      throw invalide('FORMAT_FICHIER', 'Formats acceptés : JPEG, PNG ou WebP.');
    }
    // L'accès est contrôlé avant de convertir l'image.
    await this.reservations.lire(utilisateurId, reservationId);
    const { grande, miniature } = await convertirImage(contenu);
    const cle = `litiges/${reservationId}/${randomUUID()}.webp`;
    try {
      await this.stockage.deposerPrive(cle, grande, TYPE_IMAGE);
      await this.stockage.deposerPrive(cleMiniature(cle), miniature, TYPE_IMAGE);
      await this.reservations.agir(
        reservationId,
        accesPartie(utilisateurId),
        async (tx, reservation) => {
          const litige = trouverLitige(reservation, litigeId);
          exigerOuvert(litige);
          if (litige.photos.filter(({ auteurId }) => auteurId === utilisateurId).length >= max) {
            throw conflit('TROP_DE_PHOTOS', `Vous pouvez ajouter ${max} photos au maximum.`, {
              max,
            });
          }
          await tx.litigePhoto.create({
            data: { litigeId, auteurId: utilisateurId, cle, legende: legende || null },
          });
          return { messages: [] };
        },
      );
    } catch (erreur) {
      await this.stockage.supprimerPrive(cle);
      await this.stockage.supprimerPrive(cleMiniature(cle));
      throw erreur;
    }
    return this.reservations.lire(utilisateurId, reservationId);
  }
}
