import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { verify } from '@node-rs/argon2';
import {
  type MotifRefusSuppression,
  Role,
  StatutAnnonce,
  StatutLitige,
  StatutRemboursement,
  StatutRemplacement,
  type SuppressionCompte,
} from '@bougna/shared';
import { JetonsService } from '../auth/jetons.service';
import { ChiffrementService } from '../commun/chiffrement';
import { conflit, interdit, invalide } from '../commun/erreurs';
import { LimiteurService } from '../commun/limiteur';
import {
  journaliser,
  verrouillerUtilisateurPourSuppression,
  verrouillerVehicule,
} from '../commun/tracabilite';
import type { Prisma } from '../generated/prisma/client';
import { empreintesDuCompteSanctionne } from '../litiges/retour';
import { sanctionsActives } from '../litiges/sanctions';
import { PrismaService } from '../prisma/prisma.service';
import { StockageService } from '../stockage/stockage.service';
import { changerStatutAnnonce, reservationsActives } from '../vehicules/annonce';
import { attendVersement } from '../versements/versements.service';

const TENTATIVES = { nom: 'suppression-compte', max: 10, fenetreSecondes: 15 * 60 };
const ROLES_AGENT: Role[] = [Role.ADMIN, Role.MODERATEUR, Role.FINANCE];

/**
 * Section 20 : suppression du compte depuis l'application. Les données
 * personnelles sont effacées ; les réservations, paiements et versements
 * restent, sans nom, pour la comptabilité.
 */
@Injectable()
export class SuppressionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jetons: JetonsService,
    private readonly stockage: StockageService,
    private readonly limiteur: LimiteurService,
    private readonly chiffrement: ChiffrementService,
  ) {}

  async supprimer(id: string, { motDePasse }: SuppressionCompte, ip: string): Promise<void> {
    await this.limiteur.compter(TENTATIVES, id);
    const compte = await this.prisma.utilisateur.findUniqueOrThrow({
      where: { id },
      include: { roles: true, vehicules: { select: { id: true }, orderBy: { id: 'asc' } } },
    });
    if (!(await verify(compte.motDePasseHash, motDePasse))) {
      throw invalide('MOT_DE_PASSE_INCORRECT', 'Mot de passe incorrect.');
    }
    if (compte.roles.some(({ role }) => ROLES_AGENT.includes(role))) {
      throw interdit('COMPTE_AGENT', "Un compte d'agent est supprimé par l'administrateur.");
    }

    const fichiers = await this.prisma.$transaction(async (tx) => {
      for (const vehicule of compte.vehicules) await verrouillerVehicule(tx, vehicule.id);
      await verrouillerUtilisateurPourSuppression(tx, id);
      const motifs = await this.motifsDeRefus(tx, id);
      if (motifs.length > 0) {
        throw conflit(
          'SUPPRESSION_IMPOSSIBLE',
          'Une location, un remboursement ou un versement est encore en cours.',
          { motifs },
        );
      }
      await this.archiverAnnonces(tx, id);
      const documents = await tx.documentKyc.findMany({
        where: { utilisateurId: id },
        select: { fichierCle: true },
      });
      const empreintes = await empreintesDuCompteSanctionne(tx, this.chiffrement, id, compte);
      await this.anonymiser(tx, id, empreintes);
      await tx.codeOtp.deleteMany({ where: { telephone: compte.telephone } });
      await this.jetons.fermerToutes(id, tx);
      await journaliser(tx, {
        acteurId: id,
        action: 'COMPTE_SUPPRIME',
        entite: 'utilisateur',
        entiteId: id,
        ip,
      });
      return documents.map(({ fichierCle }) => fichierCle);
    });
    await Promise.all(fichiers.map((cle) => this.stockage.supprimerPrive(cle)));
  }

  /** Tant qu'une partie attend un véhicule ou de l'argent, le compte reste. */
  private async motifsDeRefus(
    tx: Prisma.TransactionClient,
    id: string,
  ): Promise<MotifRefusSuppression[]> {
    const motifs: MotifRefusSuppression[] = [];
    const reservations = await tx.reservation.count({
      where: {
        AND: [reservationsActives(new Date()), { OR: [{ clientId: id }, { loueurId: id }] }],
      },
    });
    if (reservations > 0) motifs.push('RESERVATION_EN_COURS');
    const remboursements = await tx.remboursement.count({
      where: {
        statut: { not: StatutRemboursement.EFFECTUE },
        paiement: { reservation: { clientId: id } },
      },
    });
    // Argent gardé pour un autre véhicule : au plus quelques heures, puis il est rendu.
    const remplacements = await tx.remplacement.count({
      where: { statut: StatutRemplacement.OUVERT, reservation: { clientId: id } },
    });
    if (remboursements + remplacements > 0) motifs.push('REMBOURSEMENT_EN_COURS');
    if (await attendVersement(tx, id)) motifs.push('VERSEMENT_EN_COURS');
    const litiges = await tx.litige.count({
      where: {
        statut: StatutLitige.OUVERT,
        deletedAt: null,
        reservation: { OR: [{ clientId: id }, { loueurId: id }] },
      },
    });
    if (litiges > 0) motifs.push('LITIGE_OUVERT');
    const sanctions = await tx.sanction.count({
      where: { utilisateurId: id, ...sanctionsActives(new Date()) },
    });
    if (sanctions > 0) motifs.push('COMPTE_SANCTIONNE');
    return motifs;
  }

  private async archiverAnnonces(tx: Prisma.TransactionClient, id: string): Promise<void> {
    const annonces = await tx.vehicule.findMany({
      where: { loueurId: id, statut: { not: StatutAnnonce.ARCHIVEE } },
      select: { id: true, statut: true },
    });
    for (const annonce of annonces) {
      await changerStatutAnnonce(tx, annonce, StatutAnnonce.ARCHIVEE, { auteurId: id });
    }
    await tx.vehicule.updateMany({ where: { loueurId: id }, data: { adresse: null } });
  }

  private async anonymiser(
    tx: Prisma.TransactionClient,
    id: string,
    empreintes: Prisma.UtilisateurUpdateInput,
  ): Promise<void> {
    const deletedAt = new Date();
    await tx.utilisateur.update({
      where: { id },
      data: {
        prenom: 'Compte',
        nom: 'supprimé',
        // Libère le numéro et l'email, qui restent uniques et obligatoires.
        email: `${id}@supprime.invalid`,
        telephone: `supprime-${id}`,
        motDePasseHash: randomBytes(32).toString('base64url'),
        dateNaissance: null,
        datePermis: null,
        photoUrl: null,
        emailRefuseLe: null,
        ...empreintes,
        deletedAt,
      },
    });
    await tx.loueurProfil.updateMany({
      where: { utilisateurId: id },
      data: { raisonSociale: null, nifRccm: null, deletedAt },
    });
    await tx.documentKyc.updateMany({
      where: { utilisateurId: id, deletedAt: null },
      data: { deletedAt },
    });
    // La forme masquée reste sur les versements déjà faits.
    await tx.moyenEncaissement.updateMany({
      where: { loueurId: id },
      data: { titulaire: '', numeroChiffre: '', estDefaut: false, deletedAt },
    });
    await tx.sessionRafraichissement.updateMany({
      where: { utilisateurId: id },
      data: { userAgent: null, ip: null },
    });
    await tx.notification.deleteMany({ where: { utilisateurId: id } });
    await tx.doubleAuthentification.deleteMany({ where: { utilisateurId: id } });
    await tx.appareil.deleteMany({ where: { utilisateurId: id } });
    await tx.cleIdempotence.deleteMany({ where: { utilisateurId: id } });
  }
}
