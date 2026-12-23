import { Injectable } from '@nestjs/common';
import {
  type AjoutRole,
  type AppareilSaisi,
  type ModificationProfil,
  type PreferencesNotification,
  type ReponseMoi,
  Role,
  StatutKyc,
  TypeDocument,
} from '@bougna/shared';
import { depuisJour, versJour } from '../commun/dates';
import { conflit, invalide } from '../commun/erreurs';
import { journaliser } from '../commun/tracabilite';
import { jourLocal } from '../domaine/temps';
import { locationsRestantes, sanctionsAffichees } from '../litiges/sanctions';
import { ParametresService } from '../parametres/parametres.service';
import { PrismaService } from '../prisma/prisma.service';

/** Statuts pour lesquels l'identité a été, ou va être, comparée à la pièce déposée. */
const IDENTITE_FIGEE: StatutKyc[] = [StatutKyc.EN_ATTENTE, StatutKyc.VALIDE, StatutKyc.SUSPENDU];

@Injectable()
export class UtilisateursService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly parametres: ParametresService,
  ) {}

  async lire(id: string): Promise<ReponseMoi> {
    const u = await this.prisma.utilisateur.findUniqueOrThrow({
      where: { id },
      include: {
        roles: { orderBy: { role: 'asc' } },
        documents: {
          where: { type: TypeDocument.PERMIS_CONDUIRE, deletedAt: null },
          select: { id: true },
          take: 1,
        },
        sanctions: { where: sanctionsAffichees(new Date()), orderBy: { createdAt: 'desc' } },
      },
    });
    const seuil = (await this.parametres.lire())['sanction.locations_pour_retrait'];
    const sanctions = await Promise.all(
      u.sanctions.map(async (sanction) => ({
        id: sanction.id,
        type: sanction.type,
        motif: sanction.motif,
        finLe: sanction.finLe?.toISOString() ?? null,
        locationsRestantes: await locationsRestantes(this.prisma, sanction, seuil),
      })),
    );
    return {
      id: u.id,
      prenom: u.prenom,
      nom: u.nom,
      email: u.email,
      emailRefuse: u.emailRefuseLe !== null,
      preferences: { push: u.acceptePush, emails: u.accepteEmails },
      telephone: u.telephone,
      roles: u.roles.map(({ role }) => role),
      statutKyc: u.statutKyc,
      dateNaissance: versJour(u.dateNaissance),
      datePermis: versJour(u.datePermis),
      photoPermisDeposee: u.documents.length > 0,
      // Déjà racheté, l'avertissement disparaît sans attendre le traitement automatique.
      sanctions: sanctions.filter((sanction) => sanction.locationsRestantes !== 0),
    };
  }

  async modifier(id: string, saisie: ModificationProfil): Promise<ReponseMoi> {
    const actuel = await this.prisma.utilisateur.findUniqueOrThrow({ where: { id } });
    const changeNom =
      (saisie.prenom !== undefined && saisie.prenom !== actuel.prenom) ||
      (saisie.nom !== undefined && saisie.nom !== actuel.nom);
    if (changeNom && IDENTITE_FIGEE.includes(actuel.statutKyc)) {
      throw conflit(
        'IDENTITE_FIGEE',
        "Le nom et le prénom ne changent plus après le dépôt de la pièce d'identité.",
      );
    }

    const naissance = saisie.dateNaissance ?? versJour(actuel.dateNaissance);
    const permis = saisie.datePermis ?? versJour(actuel.datePermis);
    const aujourdhui = jourLocal(new Date());
    if ((naissance && naissance >= aujourdhui) || (permis && permis > aujourdhui)) {
      throw invalide('DATE_FUTURE', 'Les dates de naissance et de permis doivent être passées.');
    }
    if (naissance && permis && permis <= naissance) {
      throw invalide(
        'DATES_INCOHERENTES',
        'La date du permis doit être postérieure à la date de naissance.',
      );
    }

    await this.prisma.utilisateur.update({
      where: { id },
      data: {
        prenom: saisie.prenom,
        nom: saisie.nom,
        dateNaissance: saisie.dateNaissance && depuisJour(saisie.dateNaissance),
        datePermis: saisie.datePermis && depuisJour(saisie.datePermis),
      },
    });
    return this.lire(id);
  }

  async choisirNotifications(
    id: string,
    { push, emails }: PreferencesNotification,
  ): Promise<ReponseMoi> {
    await this.prisma.utilisateur.update({
      where: { id },
      data: { acceptePush: push, accepteEmails: emails },
    });
    return this.lire(id);
  }

  /** Rejouable : activer un profil déjà actif ne change rien. */
  async ajouterRole(id: string, { role }: AjoutRole, ip: string): Promise<ReponseMoi> {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.utilisateurRole.createMany({
        data: [{ utilisateurId: id, role }],
        skipDuplicates: true,
      });
      if (count === 0) return;
      if (role === Role.LOUEUR) {
        await tx.loueurProfil.createMany({ data: [{ utilisateurId: id }], skipDuplicates: true });
      }
      await journaliser(tx, {
        acteurId: id,
        action: 'ROLE_AJOUTE',
        entite: 'utilisateur',
        entiteId: id,
        apres: { role },
        ip,
      });
    });
    return this.lire(id);
  }

  /** Un jeton push désigne un téléphone : il suit le dernier compte connecté dessus. */
  async enregistrerAppareil(
    utilisateurId: string,
    { plateforme, pushToken }: AppareilSaisi,
  ): Promise<void> {
    const donnees = { utilisateurId, plateforme, derniereActivite: new Date(), deletedAt: null };
    await this.prisma.appareil.upsert({
      where: { pushToken },
      update: donnees,
      create: { ...donnees, pushToken },
    });
  }

  /** Sans effet si le téléphone est déjà passé à un autre compte. */
  async retirerAppareil(utilisateurId: string, pushToken: string): Promise<void> {
    await this.prisma.appareil.deleteMany({ where: { utilisateurId, pushToken } });
  }
}
