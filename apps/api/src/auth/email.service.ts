import { Injectable } from '@nestjs/common';
import { verify } from '@node-rs/argon2';
import {
  type ChangementEmail,
  type ConfirmationEmail,
  ObjetOtp,
  type ReponseMoi,
} from '@bougna/shared';
import { ChiffrementService } from '../commun/chiffrement';
import { conflit, invalide } from '../commun/erreurs';
import { LimiteurService } from '../commun/limiteur';
import { journaliser, verrouillerUtilisateur } from '../commun/tracabilite';
import { masquerEmail } from '../domaine/masque';
import { reprendreSanctions } from '../litiges/retour';
import { NotificationsService } from '../notifications/notifications.service';
import { estDoublon, PrismaService } from '../prisma/prisma.service';
import { UtilisateursService } from '../utilisateurs/utilisateurs.service';
import { OtpService } from './otp.service';

const TENTATIVES = { nom: 'changement-email', max: 10, fenetreSecondes: 15 * 60 };

const dejaUtilisee = () => conflit('EMAIL_DEJA_UTILISE', 'Cette adresse email est déjà utilisée.');

/**
 * Changement d'adresse depuis le profil : mot de passe, puis code envoyé à la
 * nouvelle adresse. Rien ne change tant que ce code n'est pas saisi.
 */
@Injectable()
export class EmailService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly otp: OtpService,
    private readonly limiteur: LimiteurService,
    private readonly chiffrement: ChiffrementService,
    private readonly notifications: NotificationsService,
    private readonly utilisateurs: UtilisateursService,
  ) {}

  async demander(id: string, { email, motDePasse }: ChangementEmail): Promise<void> {
    await this.limiteur.compter(TENTATIVES, id);
    const compte = await this.prisma.utilisateur.findUniqueOrThrow({ where: { id } });
    if (!(await verify(compte.motDePasseHash, motDePasse))) {
      throw invalide('MOT_DE_PASSE_INCORRECT', 'Mot de passe incorrect.');
    }
    if (email === compte.email) {
      throw invalide('EMAIL_IDENTIQUE', "C'est déjà l'adresse de votre compte.");
    }
    // Une inscription jamais terminée ne réserve pas une adresse.
    const prise = await this.prisma.utilisateur.count({
      where: { email, telephoneVerifieLe: { not: null } },
    });
    if (prise > 0) throw dejaUtilisee();
    await this.otp.envoyer({ telephone: compte.telephone, email }, ObjetOtp.CHANGEMENT_EMAIL);
  }

  async confirmer(id: string, { email, code }: ConfirmationEmail, ip: string): Promise<ReponseMoi> {
    const { telephone } = await this.prisma.utilisateur.findUniqueOrThrow({ where: { id } });
    await this.otp.verifier(telephone, ObjetOtp.CHANGEMENT_EMAIL, code, email);

    const maintenant = new Date();
    let ancien: { email: string; emailRefuseLe: Date | null };
    try {
      ancien = await this.prisma.$transaction(async (tx) => {
        await verrouillerUtilisateur(tx, id);
        const compte = await tx.utilisateur.findUniqueOrThrow({ where: { id } });
        await tx.utilisateur.deleteMany({ where: { email, telephoneVerifieLe: null } });
        await tx.utilisateur.update({
          where: { id },
          data: {
            email,
            // Reste vide si le numéro, lui, a été prouvé : c'est ce que dit ce champ.
            emailVerifieLe: compte.emailVerifieLe && maintenant,
            emailRefuseLe: null,
          },
        });
        // Un code de mot de passe parti à l'ancienne adresse ne vaut plus rien.
        await tx.codeOtp.updateMany({
          where: { telephone, consommeLe: null },
          data: { consommeLe: maintenant },
        });
        await reprendreSanctions(tx, this.chiffrement, { ...compte, email });
        await journaliser(tx, {
          acteurId: id,
          action: 'EMAIL_MODIFIE',
          entite: 'utilisateur',
          entiteId: id,
          avant: { email: masquerEmail(compte.email) },
          apres: { email: masquerEmail(email) },
          ip,
        });
        return compte;
      });
    } catch (erreur) {
      if (!estDoublon(erreur)) throw erreur;
      throw dejaUtilisee();
    }
    // Une adresse hors service ne lirait rien : le message part alors à la nouvelle.
    await this.notifications.prevenirAncienneAdresse(
      id,
      ancien.emailRefuseLe ? undefined : ancien.email,
      { adresse: masquerEmail(email) },
    );
    return this.utilisateurs.lire(id);
  }
}
