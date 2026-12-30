import { z } from 'zod';
import { schemaEmail, schemaTelephone } from './communs';

const entierPositif = z.int().positive();
const entier = z.int().nonnegative();

/**
 * Politique d'annulation client (10.4) : paliers du plus long délai au plus
 * court. Un palier s'applique si le délai avant le début est ≥ delaiMinHeures ;
 * le dernier, à 0 h, couvre aussi la non-présentation.
 */
export const schemaPolitiqueAnnulation = z
  .array(z.object({ delaiMinHeures: entier, remboursementPct: z.int().min(0).max(100) }))
  .min(1)
  .refine(
    (p) => p.every((palier, i) => i === 0 || palier.delaiMinHeures < p[i - 1]!.delaiMinHeures),
    {
      error: 'Les paliers doivent aller du plus long délai au plus court',
    },
  )
  .refine((p) => p.at(-1)?.delaiMinHeures === 0, {
    error: 'Le dernier palier doit commencer à 0 heure',
  });

/** Type attendu pour chaque clé de la table parametre. */
export const schemaParametres = z
  .object({
    'commission.taux': z.number().min(0).max(100).multipleOf(0.01),
    'reservation.delai_paiement_minutes': entierPositif,
    'reservation.delai_reponse_loueur_minutes': entierPositif,
    'reservation.rappel_loueur_minutes': entier,
    'reservation.tampon_minutes': entier,
    'reservation.prevenance_minutes': entier,
    'reservation.duree_min_heures': entierPositif,
    'reservation.duree_max_jours': entierPositif,
    'reservation.tolerance_retour_minutes': entier,
    /** Minutes avant l'échéance ; une liste vide supprime le rappel. */
    'rappel.depart_minutes': z.array(entierPositif),
    'rappel.retour_minutes': z.array(entierPositif),
    'recherche.rayon_km': entierPositif,
    'conducteur.age_min': z.int().min(18).max(99),
    'conducteur.anciennete_permis_ans': entier,
    'annonce.photos_min': entier,
    'annonce.photos_max': entierPositif,
    'kyc.alertes_expiration_jours': z.array(entierPositif),
    'loueur.annulations_avant_suspension': entierPositif,
    'annulation.politique': schemaPolitiqueAnnulation,
    /** Plafond de la somme retenue, en jours de location. */
    'annulation.jours_retenus_max': entier,
    'annulation.courte_location_jours': entier,
    'annulation.jours_retenus_max_courte': entier,
    'absence.declaration_minutes': entier,
    'absence.reponse_minutes': entierPositif,
    'remplacement.delai_minutes': entierPositif,
    'similaires.nombre_max': z.int().min(1).max(20),
    'similaires.ecart_prix_pct': z.int().min(0).max(100),
    'paiement.polling_apres_minutes': entierPositif,
    'versement.relances_max': entier,
    'cgu.version': z.string().min(1),
    'otp.duree_minutes': entierPositif,
    'otp.tentatives_max': entierPositif,
    'otp.envois_max_par_heure': entierPositif,
    'otp.delai_renvoi_secondes': entier,
    /** Vides : l'application n'affiche aucun contact. */
    'contact.telephone': z.literal('').or(schemaTelephone),
    'contact.email': z.literal('').or(schemaEmail),
    'etat_des_lieux.photos_max': entierPositif,
    'etat_des_lieux.alerte_vidange_km': entier,
    'sanction.avertissements_avant_suspension': entierPositif,
    'sanction.locations_pour_retrait': entierPositif,
    'avis.delai_jours': entierPositif,
    'avis.modification_minutes': entier,
    'avis.ouverture_sans_retour_heures': entier,
    'avis.invitation_heures': entier,
    'messagerie.fermeture_heures': entier,
    'document.taille_max_mo': z.int().min(1).max(20),
  })
  .refine((p) => p['annonce.photos_min'] <= p['annonce.photos_max'], {
    error: 'Le minimum de photos dépasse le maximum',
    path: ['annonce.photos_min'],
  });

export type Parametres = z.output<typeof schemaParametres>;
export type CleParametre = keyof Parametres;
export type PolitiqueAnnulation = z.output<typeof schemaPolitiqueAnnulation>;
