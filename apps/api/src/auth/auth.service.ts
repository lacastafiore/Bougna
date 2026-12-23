import { Injectable, Logger } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';
import {
  CanalNotification,
  type Connexion,
  type Inscription,
  ObjetOtp,
  type ReinitialisationMotDePasse,
  type ReponseInscription,
  Role,
  type VerificationOtp,
} from '@bougna/shared';
import { ChiffrementService } from '../commun/chiffrement';
import { conflit, interdit, invalide, nonAuthentifie } from '../commun/erreurs';
import { LimiteurService } from '../commun/limiteur';
import { journaliser } from '../commun/tracabilite';
import { reprendreSanctions } from '../litiges/retour';
import { ParametresService } from '../parametres/parametres.service';
import { estDoublon, PrismaService } from '../prisma/prisma.service';
import { type Jetons, JetonsService, type Origine } from './jetons.service';
import { OtpService } from './otp.service';

export type SessionOuverte = Jetons & { utilisateurId: string };

const TENTATIVES_CONNEXION = { nom: 'connexion-compte', max: 10, fenetreSecondes: 15 * 60 };

const inscriptionCaduque = () =>
  invalide('INSCRIPTION_CADUQUE', "Cette inscription n'est plus valable. Recommencez-la.");

@Injectable()
export class AuthService {
  private readonly logger = new Logger('Auth');
  /** Comparée quand le compte n'existe pas, pour que la réponse prenne le même temps. */
  private readonly empreinteFactice = hash('compte-inexistant');

  constructor(
    private readonly prisma: PrismaService,
    private readonly parametres: ParametresService,
    private readonly otp: OtpService,
    private readonly jetons: JetonsService,
    private readonly limiteur: LimiteurService,
    private readonly chiffrement: ChiffrementService,
  ) {}

  /** US-GEN-01 : le compte reste inactif jusqu'à la vérification du code. */
  async inscrire(saisie: Inscription): Promise<ReponseInscription> {
    const { telephone, email, prenom, nom, profil, cguVersion } = saisie;
    const regles = await this.parametres.lire();
    if (cguVersion !== regles['cgu.version']) {
      throw invalide('CGU_OBSOLETES', 'Les CGU ont changé. Relisez-les avant de continuer.');
    }
    const motDePasseHash = await hash(saisie.motDePasse);

    let inscriptionId: string;
    try {
      inscriptionId = await this.prisma.$transaction(async (tx) => {
        // Une inscription jamais vérifiée ne doit pas bloquer un numéro ou un email.
        await tx.utilisateur.deleteMany({
          where: { telephoneVerifieLe: null, OR: [{ telephone }, { email }] },
        });
        const existant = await tx.utilisateur.findFirst({
          where: { OR: [{ telephone }, { email }] },
          select: { telephone: true },
        });
        if (existant) {
          throw existant.telephone === telephone
            ? conflit('TELEPHONE_DEJA_UTILISE', 'Ce numéro de téléphone est déjà utilisé.')
            : conflit('EMAIL_DEJA_UTILISE', 'Cette adresse email est déjà utilisée.');
        }
        const { id } = await tx.utilisateur.create({
          data: {
            prenom,
            nom,
            telephone,
            email,
            motDePasseHash,
            cguVersion,
            cguAccepteesLe: new Date(),
            roles: { create: { role: profil } },
            ...(profil === Role.LOUEUR ? { loueurProfil: { create: {} } } : {}),
          },
        });
        return id;
      });
    } catch (erreur) {
      if (!estDoublon(erreur)) throw erreur;
      throw conflit('INSCRIPTION_EN_COURS', 'Une inscription est déjà en cours. Réessayez.');
    }

    try {
      await this.otp.envoyer(saisie, ObjetOtp.INSCRIPTION);
    } catch (erreur) {
      // Le compte existe : l'écran de saisie du code permet de demander un renvoi.
      this.logger.warn(`Code d'inscription non envoyé : ${String(erreur)}`);
    }
    return { inscriptionId, telephone, ...this.otp.destination(saisie) };
  }

  async renvoyerCode(telephone: string): Promise<void> {
    const enAttente = await this.prisma.utilisateur.findFirst({
      where: { telephone, telephoneVerifieLe: null },
      select: { telephone: true, email: true },
    });
    if (enAttente) await this.otp.envoyer(enAttente, ObjetOtp.INSCRIPTION);
  }

  async verifierInscription(
    { inscriptionId, code }: VerificationOtp,
    origine: Origine,
  ): Promise<SessionOuverte> {
    const inscription = await this.prisma.utilisateur.findFirst({
      where: { id: inscriptionId, telephoneVerifieLe: null },
      select: { id: true, telephone: true, email: true },
    });
    if (!inscription) throw inscriptionCaduque();
    await this.otp.verifier(inscription.telephone, ObjetOtp.INSCRIPTION, code);

    const maintenant = new Date();
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.utilisateur.updateMany({
        where: { id: inscriptionId, telephoneVerifieLe: null },
        data: {
          telephoneVerifieLe: maintenant,
          emailVerifieLe:
            this.otp.destination(inscription).canal === CanalNotification.EMAIL ? maintenant : null,
          derniereConnexion: maintenant,
        },
      });
      if (count === 0) throw inscriptionCaduque();
      await reprendreSanctions(tx, this.chiffrement, inscription);
    });
    const jetons = await this.jetons.ouvrirSession(inscriptionId, origine);
    return { ...jetons, utilisateurId: inscriptionId };
  }

  /** US-GEN-02 : le message ne dit jamais si c'est l'identifiant ou le mot de passe. */
  async connecter(
    { identifiant, motDePasse }: Connexion,
    origine: Origine,
  ): Promise<SessionOuverte> {
    await this.limiteur.compter(TENTATIVES_CONNEXION, identifiant);

    const utilisateur = await this.prisma.utilisateur.findFirst({
      where: {
        deletedAt: null,
        ...(identifiant.includes('@') ? { email: identifiant } : { telephone: identifiant }),
      },
    });
    const valide = await verify(
      utilisateur?.motDePasseHash ?? (await this.empreinteFactice),
      motDePasse,
    );
    if (!utilisateur || !valide) {
      throw nonAuthentifie('IDENTIFIANTS_INVALIDES', 'Identifiant ou mot de passe incorrect.');
    }
    const { id, telephone, telephoneVerifieLe } = utilisateur;
    if (!telephoneVerifieLe) {
      throw interdit('TELEPHONE_NON_VERIFIE', 'Saisissez le code reçu pour activer le compte.', {
        inscriptionId: id,
        telephone,
        ...this.otp.destination(utilisateur),
      } satisfies ReponseInscription);
    }
    await this.prisma.utilisateur.update({
      where: { id },
      data: { derniereConnexion: new Date() },
    });
    return { ...(await this.jetons.ouvrirSession(id, origine)), utilisateurId: id };
  }

  /**
   * Répond toujours de la même façon et sans attendre l'envoi, pour ne pas
   * révéler quels numéros ont un compte.
   */
  demanderReinitialisation(telephone: string): void {
    void this.envoyerReinitialisation(telephone).catch((erreur: unknown) =>
      this.logger.warn(`Code de réinitialisation non envoyé : ${String(erreur)}`),
    );
  }

  private async envoyerReinitialisation(telephone: string): Promise<void> {
    const compte = await this.prisma.utilisateur.findFirst({
      where: { telephone, deletedAt: null, telephoneVerifieLe: { not: null } },
      select: { telephone: true, email: true },
    });
    if (compte) await this.otp.envoyer(compte, ObjetOtp.REINITIALISATION_MOT_DE_PASSE);
  }

  async reinitialiser(saisie: ReinitialisationMotDePasse, ip: string): Promise<void> {
    const { telephone, code, nouveauMotDePasse } = saisie;
    await this.otp.verifier(telephone, ObjetOtp.REINITIALISATION_MOT_DE_PASSE, code);
    const motDePasseHash = await hash(nouveauMotDePasse);

    await this.prisma.$transaction(async (tx) => {
      const { id } = await tx.utilisateur.update({
        where: { telephone },
        data: { motDePasseHash },
      });
      await this.jetons.fermerToutes(id, tx);
      // Un téléphone volé ou prêté ne doit plus rien recevoir ; les autres se réenregistrent.
      await tx.appareil.deleteMany({ where: { utilisateurId: id } });
      await journaliser(tx, {
        acteurId: id,
        action: 'MOT_DE_PASSE_REINITIALISE',
        entite: 'utilisateur',
        entiteId: id,
        ip,
      });
    });
  }
}
