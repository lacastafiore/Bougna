import { type Evenement, EVENEMENTS } from './evenements';

/** Chemin dans l'application, tiré des identifiants présents dans les variables. */
export function lienNotification(
  evenement: Evenement,
  {
    reservation_id: reservation,
    vehicule_id: vehicule,
    mois_releve: mois,
  }: { reservation_id?: string; vehicule_id?: string; mois_releve?: string },
): string | null {
  switch (EVENEMENTS[evenement].page) {
    case 'reservation':
      return reservation ? `/reservations/${reservation}` : null;
    case 'etat':
      return reservation ? `/reservations/${reservation}/etat` : null;
    case 'litige':
      return reservation ? `/reservations/${reservation}/litige` : null;
    // Une application plus ancienne ignore « vue » et ouvre la réservation.
    case 'messages':
      return reservation ? `/reservations/${reservation}?vue=messages` : null;
    case 'annonce':
      return vehicule ? `/annonces/${vehicule}` : null;
    case 'identite':
      return '/profil/identite';
    case 'compte':
      return '/profil/informations';
    case 'revenus':
      return '/revenus';
    // Avec « / » avant « ? », une application plus ancienne reconnaît la page des revenus.
    case 'releve':
      return mois ? `/revenus/?mois=${mois}` : null;
    case 'accueil':
      return '/';
    case 'aucune':
      return null;
  }
}
