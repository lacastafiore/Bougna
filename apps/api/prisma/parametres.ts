import { TypeParametre } from '../src/generated/prisma/enums';

// Valeurs par défaut des règles de gestion. Les durées sont en minutes,
// les taux en pourcentage, les montants en XAF.
export const parametres: {
  cle: string;
  valeur: string;
  type: TypeParametre;
  description: string;
}[] = [
  {
    cle: 'commission.taux',
    valeur: '15',
    type: TypeParametre.DECIMAL,
    description: 'Taux de commission Bougna en %, prélevé sur le montant total (10.2)',
  },
  {
    cle: 'reservation.delai_paiement_minutes',
    valeur: '15',
    type: TypeParametre.ENTIER,
    description: 'Délai de paiement avant expiration de la réservation (RG-05)',
  },
  {
    cle: 'reservation.delai_reponse_loueur_minutes',
    valeur: '720',
    type: TypeParametre.ENTIER,
    description: 'Délai de réponse du loueur en mode sur demande, 12 h (10.3)',
  },
  {
    cle: 'reservation.rappel_loueur_minutes',
    valeur: '120',
    type: TypeParametre.ENTIER,
    description: "Rappel au loueur avant l'échéance de sa réponse, 2 h (US-SYS-02)",
  },
  {
    cle: 'rappel.depart_minutes',
    valeur: '[1440,120]',
    type: TypeParametre.JSON,
    description: 'Rappels avant le départ, au client et au loueur : J-1 et H-2 (section 16)',
  },
  {
    cle: 'rappel.retour_minutes',
    valeur: '[120]',
    type: TypeParametre.JSON,
    description: 'Rappels avant le retour, au client et au loueur : H-2 (section 16)',
  },
  {
    cle: 'reservation.tampon_minutes',
    valeur: '120',
    type: TypeParametre.ENTIER,
    description: 'Délai tampon de préparation entre deux locations, 2 h (RG-02)',
  },
  {
    cle: 'reservation.prevenance_minutes',
    valeur: '180',
    type: TypeParametre.ENTIER,
    description: 'Délai minimum entre maintenant et le début de location, 3 h (RG-03)',
  },
  {
    cle: 'reservation.duree_min_heures',
    valeur: '24',
    type: TypeParametre.ENTIER,
    description: 'Durée minimale de location (RG-03)',
  },
  {
    cle: 'reservation.duree_max_jours',
    valeur: '30',
    type: TypeParametre.ENTIER,
    description: 'Durée maximale de location (RG-03)',
  },
  {
    cle: 'reservation.tolerance_retour_minutes',
    valeur: '60',
    type: TypeParametre.ENTIER,
    description: 'Tolérance de retard à la restitution sans jour supplémentaire, 1 h (10.2)',
  },
  {
    cle: 'recherche.rayon_km',
    valeur: '10',
    type: TypeParametre.ENTIER,
    description: 'Rayon de recherche par défaut autour de la position (RG-04)',
  },
  {
    cle: 'conducteur.age_min',
    valeur: '21',
    type: TypeParametre.ENTIER,
    description: 'Âge minimum du conducteur si le loueur ne fixe rien (10.6)',
  },
  {
    cle: 'conducteur.anciennete_permis_ans',
    valeur: '2',
    type: TypeParametre.ENTIER,
    description: 'Ancienneté minimale du permis (10.6)',
  },
  {
    cle: 'annonce.photos_min',
    valeur: '5',
    type: TypeParametre.ENTIER,
    description: 'Nombre minimum de photos pour soumettre une annonce (US-LOU-02)',
  },
  {
    cle: 'annonce.photos_max',
    valeur: '10',
    type: TypeParametre.ENTIER,
    description: 'Nombre maximum de photos par annonce (US-LOU-02)',
  },
  {
    cle: 'kyc.alertes_expiration_jours',
    valeur: '[30,15,7,1]',
    type: TypeParametre.JSON,
    description: 'Alertes avant expiration des documents : J-30, J-15, J-7 et J-1 (10.6)',
  },
  {
    cle: 'loueur.annulations_avant_suspension',
    valeur: '3',
    type: TypeParametre.ENTIER,
    description: 'Annulations loueur entraînant la suspension (10.4)',
  },
  {
    cle: 'annulation.politique',
    valeur: JSON.stringify([
      { delaiMinHeures: 48, remboursementPct: 100 },
      { delaiMinHeures: 24, remboursementPct: 50 },
      { delaiMinHeures: 0, remboursementPct: 0 },
    ]),
    type: TypeParametre.JSON,
    description:
      'Remboursement client selon le délai avant le début ; la part non remboursée est répartie selon la commission (10.4)',
  },
  {
    cle: 'annulation.jours_retenus_max',
    valeur: '2',
    type: TypeParametre.ENTIER,
    description: 'Jours de location retenus au plus quand le client annule tard ou ne vient pas',
  },
  {
    cle: 'annulation.courte_location_jours',
    valeur: '2',
    type: TypeParametre.ENTIER,
    description: "Une location est courte jusqu'à ce nombre de jours",
  },
  {
    cle: 'annulation.jours_retenus_max_courte',
    valeur: '1',
    type: TypeParametre.ENTIER,
    description: 'Jours retenus au plus pour une location courte',
  },
  {
    cle: 'absence.declaration_minutes',
    valeur: '120',
    type: TypeParametre.ENTIER,
    description: "Attente après l'heure du départ avant de signaler un client absent",
  },
  {
    cle: 'absence.reponse_minutes',
    valeur: '180',
    type: TypeParametre.ENTIER,
    description: "Temps laissé au client pour répondre à un signalement d'absence",
  },
  {
    cle: 'remplacement.delai_minutes',
    valeur: '180',
    type: TypeParametre.ENTIER,
    description: 'Temps laissé au client pour choisir un autre véhicule avant son remboursement',
  },
  {
    cle: 'similaires.nombre_max',
    valeur: '5',
    type: TypeParametre.ENTIER,
    description: 'Véhicules similaires montrés au plus',
  },
  {
    cle: 'similaires.ecart_prix_pct',
    valeur: '30',
    type: TypeParametre.ENTIER,
    description: "Écart de prix accepté sur la page d'un véhicule qui n'est pas libre (%)",
  },
  {
    cle: 'paiement.polling_apres_minutes',
    valeur: '3',
    type: TypeParametre.ENTIER,
    description: 'Vérification auprès du prestataire sans webhook reçu (15.1)',
  },
  {
    cle: 'versement.relances_max',
    valeur: '3',
    type: TypeParametre.ENTIER,
    description: "Relances automatiques d'un versement échoué avant alerte (section 11)",
  },
  {
    cle: 'cgu.version',
    valeur: '1.0',
    type: TypeParametre.TEXTE,
    description: "Version des CGU à accepter à l'inscription (US-GEN-01)",
  },
  {
    cle: 'otp.duree_minutes',
    valeur: '10',
    type: TypeParametre.ENTIER,
    description: "Durée de validité d'un code OTP",
  },
  {
    cle: 'otp.tentatives_max',
    valeur: '5',
    type: TypeParametre.ENTIER,
    description: "Nombre d'essais par code OTP",
  },
  {
    cle: 'otp.envois_max_par_heure',
    valeur: '5',
    type: TypeParametre.ENTIER,
    description: 'Nombre de codes OTP envoyés par heure et par numéro (US-GEN-01)',
  },
  {
    cle: 'otp.delai_renvoi_secondes',
    valeur: '60',
    type: TypeParametre.ENTIER,
    description: 'Délai minimal entre deux envois de code OTP',
  },
  {
    cle: 'contact.telephone',
    valeur: '',
    type: TypeParametre.TEXTE,
    description: "Téléphone de Bougna affiché dans l'application, vide pour ne rien afficher",
  },
  {
    cle: 'contact.email',
    valeur: '',
    type: TypeParametre.TEXTE,
    description: "Email de Bougna affiché dans l'application, vide pour ne rien afficher",
  },
  {
    cle: 'etat_des_lieux.photos_max',
    valeur: '12',
    type: TypeParametre.ENTIER,
    description: 'Nombre maximum de photos par personne dans un état des lieux',
  },
  {
    cle: 'etat_des_lieux.alerte_vidange_km',
    valeur: '1000',
    type: TypeParametre.ENTIER,
    description: 'Alerte à la remise du véhicule quand la prochaine vidange est à moins de N km',
  },
  {
    cle: 'sanction.avertissements_avant_suspension',
    valeur: '3',
    type: TypeParametre.ENTIER,
    description: 'Avertissements en cours entraînant la suspension automatique du compte',
  },
  {
    cle: 'sanction.locations_pour_retrait',
    valeur: '1',
    type: TypeParametre.ENTIER,
    description: 'Locations terminées sans litige qui retirent un avertissement',
  },
  {
    cle: 'avis.delai_jours',
    valeur: '14',
    type: TypeParametre.ENTIER,
    description: 'Jours pour donner un avis après la restitution (10.6)',
  },
  {
    cle: 'avis.modification_minutes',
    valeur: '5',
    type: TypeParametre.ENTIER,
    description: "Minutes pendant lesquelles l'auteur peut modifier son avis",
  },
  {
    cle: 'avis.ouverture_sans_retour_heures',
    valeur: '24',
    type: TypeParametre.ENTIER,
    description: "Heures après la fin prévue pour donner un avis si le retour n'est pas confirmé",
  },
  {
    cle: 'avis.invitation_heures',
    valeur: '24',
    type: TypeParametre.ENTIER,
    description: "Heures entre la restitution et l'invitation à donner un avis (section 16)",
  },
  {
    cle: 'messagerie.fermeture_heures',
    valeur: '48',
    type: TypeParametre.ENTIER,
    description: "Heures pour écrire après le retour ou l'annulation",
  },
  {
    cle: 'document.taille_max_mo',
    valeur: '10',
    type: TypeParametre.ENTIER,
    description: "Taille maximale d'un document ou d'une photo, en Mo (20 au plus)",
  },
];
