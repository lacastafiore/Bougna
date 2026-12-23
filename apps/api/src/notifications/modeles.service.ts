import { Injectable } from '@nestjs/common';
import {
  type CanalModele,
  CANAUX_MODELES,
  LONGUEUR_MODELE,
  type Modele,
  type ReponseApercu,
  type ReponseModele,
} from '@bougna/shared';
import { introuvable, invalide } from '../commun/erreurs';
import type { Agent } from '../commun/requete';
import { journaliser } from '../commun/tracabilite';
import type { ModeleNotification } from '../generated/prisma/client';
import { ParametresService } from '../parametres/parametres.service';
import { PrismaService } from '../prisma/prisma.service';
import { composerEmail, ID_LOGO } from './email';
import { EVENEMENTS, EXEMPLES, trouverEvenement, variablesModele } from './evenements';
import { LOGO_EMAIL } from './logo-email';
import { modelesNotification } from './modeles';
import { remplirModele } from './notifications.service';

const LANGUE = 'fr';
const ORDRE = Object.keys(EVENEMENTS);

/** Accolades qui ne désignent aucune variable de l'événement : elles partiraient telles quelles. */
export function motsInconnus(texte: string, variables: readonly string[]): string[] {
  const connus = new Set(variables.map((nom) => `{${nom}}`));
  const accolades = texte.match(/\{[^{}]*\}?|\}/g) ?? [];
  return [...new Set(accolades.filter((mot) => !connus.has(mot)))];
}

/** Textes des notifications, modifiables par l'administrateur seul (section 16). */
@Injectable()
export class ModelesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly parametres: ParametresService,
  ) {}

  async lister(): Promise<ReponseModele[]> {
    const modeles = await this.prisma.modeleNotification.findMany({
      where: { langue: LANGUE, canal: { in: [...CANAUX_MODELES] }, deletedAt: null },
    });
    return modeles
      .filter(({ evenement }) => trouverEvenement(evenement))
      .sort(
        (a, b) =>
          ORDRE.indexOf(a.evenement) - ORDRE.indexOf(b.evenement) ||
          CANAUX_MODELES.indexOf(a.canal as CanalModele) -
            CANAUX_MODELES.indexOf(b.canal as CanalModele),
      )
      .map((modele) => this.presenter(modele));
  }

  async modifier(
    evenement: string,
    canal: CanalModele,
    saisie: Modele,
    agent: Agent,
  ): Promise<ReponseModele> {
    this.controler(evenement, canal, saisie);
    const cle = { evenement_canal_langue: { evenement, canal, langue: LANGUE } };
    const modifie = await this.prisma.$transaction(async (tx) => {
      const ancien = await tx.modeleNotification.findUnique({ where: cle });
      if (!ancien) throw introuvable('Modèle introuvable.');
      await journaliser(tx, {
        acteurId: agent.id,
        action: 'MODELE_MODIFIE',
        entite: 'modele_notification',
        entiteId: ancien.id,
        avant: { titre: ancien.titre, contenu: ancien.contenu },
        apres: { evenement, canal, ...saisie },
        ip: agent.ip,
      });
      return tx.modeleNotification.update({ where: cle, data: saisie });
    });
    return this.presenter(modifie);
  }

  /** Le message tel qu'il partirait, avec la même mise en page et des valeurs d'essai. */
  async apercevoir(evenement: string, canal: CanalModele, saisie: Modele): Promise<ReponseApercu> {
    this.controler(evenement, canal, saisie);
    const titre = remplirModele(saisie.titre, EXEMPLES);
    const contenu = remplirModele(saisie.contenu, EXEMPLES);
    if (canal === 'PUSH') return { titre, contenu, html: null };
    const { html } = composerEmail({
      titre,
      contenu,
      // Le bouton s'affiche sans mener nulle part.
      url: trouverEvenement(evenement)?.page === 'aucune' ? undefined : '#',
      contact: (await this.parametres.lire())['contact.email'] || undefined,
    });
    const logo = `data:image/png;base64,${LOGO_EMAIL.base64}`;
    return { titre, contenu, html: html.replace(`cid:${ID_LOGO}`, logo) };
  }

  private controler(evenement: string, canal: CanalModele, { titre, contenu }: Modele): void {
    const definition = trouverEvenement(evenement);
    if (!definition) throw introuvable('Modèle introuvable.');
    if (contenu.length > LONGUEUR_MODELE[canal]) {
      throw invalide(
        'MODELE_TROP_LONG',
        `Le texte a ${LONGUEUR_MODELE[canal]} caractères au maximum sur ce canal.`,
      );
    }
    const inconnus = motsInconnus(`${titre}\n${contenu}`, variablesModele(definition));
    if (inconnus.length > 0) {
      throw invalide(
        'MODELE_VARIABLE_INCONNUE',
        `Ce message ne connaît pas : ${inconnus.join(', ')}. Utilisez les mots proposés, avec leurs deux accolades.`,
        { inconnus },
      );
    }
  }

  private presenter(modele: ModeleNotification): ReponseModele {
    const { evenement, canal, titre, contenu, updatedAt } = modele;
    const definition = trouverEvenement(evenement);
    if (!definition) throw introuvable('Modèle introuvable.');
    const origine = modelesNotification.find(
      (defaut) => defaut.evenement === evenement && defaut.canal === canal,
    );
    return {
      evenement,
      canal: canal as CanalModele,
      titre,
      contenu,
      groupe: definition.groupe,
      emailObligatoire: definition.emailObligatoire,
      variables: variablesModele(definition),
      origine: origine ? { titre: origine.titre, contenu: origine.contenu } : null,
      modifieLe: updatedAt.toISOString(),
    };
  }
}
