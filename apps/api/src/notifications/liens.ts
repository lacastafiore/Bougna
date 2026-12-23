import type { Evenement } from './notifications.service';

type Destination =
  | 'reservation'
  | 'etat'
  | 'litige'
  | 'annonce'
  | 'identite'
  | 'revenus'
  | 'accueil'
  /** Alertes des agents : elles se traitent dans le back-office. */
  | 'aucune';

/** Page de l'application où agir, pour chaque événement. */
const DESTINATIONS: Record<Evenement, Destination> = {
  KYC_VALIDE: 'identite',
  KYC_REJETE: 'identite',
  KYC_SUSPENDU: 'identite',
  KYC_RETABLI: 'identite',
  IDENTITE_RENOUVELEE: 'identite',
  IDENTITE_BIENTOT_EXPIREE: 'identite',
  IDENTITE_EXPIREE: 'identite',
  ANNONCE_PUBLIEE: 'annonce',
  ANNONCE_REFUSEE: 'annonce',
  ANNONCE_SUSPENDUE: 'annonce',
  ANNONCE_RETABLIE: 'annonce',
  DOCUMENT_VEHICULE_VALIDE: 'annonce',
  DOCUMENT_VEHICULE_REJETE: 'annonce',
  DOCUMENT_VEHICULE_BIENTOT_EXPIRE: 'annonce',
  DOCUMENT_VEHICULE_EXPIRE: 'annonce',
  NOUVELLE_DEMANDE: 'reservation',
  RAPPEL_DEMANDE: 'reservation',
  RAPPEL_DEPART: 'reservation',
  RAPPEL_DEPART_LOUEUR: 'reservation',
  RAPPEL_RETOUR: 'reservation',
  RAPPEL_RETOUR_LOUEUR: 'reservation',
  RESERVATION_RECUE: 'reservation',
  RESERVATION_CONFIRMEE: 'reservation',
  RESERVATION_REFUSEE: 'reservation',
  RESERVATION_EXPIREE: 'reservation',
  DEMANDE_EXPIREE: 'reservation',
  DEMANDE_EXPIREE_LOUEUR: 'reservation',
  PAIEMENT_REUSSI: 'reservation',
  PAIEMENT_ECHOUE: 'reservation',
  PAIEMENT_TARDIF: 'reservation',
  ANNULATION_ENREGISTREE: 'reservation',
  ANNULATION_PAR_CLIENT: 'reservation',
  ANNULATION_PAR_LOUEUR: 'reservation',
  ANNULATION_PAR_BOUGNA: 'reservation',
  ANNULATION_PAR_BOUGNA_LOUEUR: 'reservation',
  AVERTISSEMENT_ANNULATION: 'reservation',
  ETAT_DES_LIEUX_PRET: 'etat',
  ETAT_DES_LIEUX_A_CORRIGER: 'etat',
  RETOUR_CONFIRME: 'reservation',
  VERSEMENT_EFFECTUE: 'revenus',
  VERSEMENT_ECHOUE: 'revenus',
  MOYEN_ENCAISSEMENT_MODIFIE: 'revenus',
  ALERTE_FINANCE: 'aucune',
  LITIGE_OUVERT: 'litige',
  LITIGE_MESSAGE: 'litige',
  LITIGE_MESSAGE_BOUGNA: 'litige',
  LITIGE_CLOS: 'litige',
  LITIGE_A_TRAITER: 'aucune',
  // L'accueil affiche les sanctions en cours et le contact de Bougna.
  SANCTION_AVERTISSEMENT: 'accueil',
  SANCTION_SUSPENSION: 'accueil',
  SANCTION_SUSPENSION_AUTO: 'accueil',
  SANCTION_EXCLUSION: 'accueil',
  AVERTISSEMENT_RETIRE: 'accueil',
  SANCTION_LEVEE: 'accueil',
};

/** Chemin dans l'application, tiré des identifiants présents dans les variables. */
export function lienNotification(
  evenement: Evenement,
  { reservation_id: reservation, vehicule_id: vehicule }: Record<string, string>,
): string | null {
  switch (DESTINATIONS[evenement]) {
    case 'reservation':
      return reservation ? `/reservations/${reservation}` : null;
    case 'etat':
      return reservation ? `/reservations/${reservation}/etat` : null;
    case 'litige':
      return reservation ? `/reservations/${reservation}/litige` : null;
    case 'annonce':
      return vehicule ? `/annonces/${vehicule}` : null;
    case 'identite':
      return '/profil/identite';
    case 'revenus':
      return '/revenus';
    case 'accueil':
      return '/';
    case 'aucune':
      return null;
  }
}
