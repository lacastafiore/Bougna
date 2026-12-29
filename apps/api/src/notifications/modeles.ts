import { CanalNotification } from '@bougna/shared';
import { type Evenement, trouverEvenement } from './evenements';

const { PUSH, EMAIL } = CanalNotification;

/** Textes par défaut des notifications (section 16). L'administrateur les modifie en base. */
const messages: { evenement: Evenement; titre: string; contenu: string }[] = [
  {
    evenement: 'KYC_VALIDE',
    titre: 'Votre dossier est validé',
    contenu: 'Bonjour {prenom}, votre identité est vérifiée. Vos annonces peuvent être publiées.',
  },
  {
    evenement: 'KYC_REJETE',
    titre: 'Votre dossier est à compléter',
    contenu:
      "Bonjour {prenom}, votre pièce d'identité n'a pas été acceptée. Motif : {motif}. " +
      'Vous pouvez en déposer une nouvelle depuis votre profil.',
  },
  {
    evenement: 'KYC_SUSPENDU',
    titre: 'Votre compte loueur est suspendu',
    contenu:
      'Bonjour {prenom}, votre compte loueur est suspendu et vos annonces ne sont plus ' +
      'visibles. Motif : {motif}.',
  },
  {
    evenement: 'KYC_RETABLI',
    titre: 'Votre compte loueur est rétabli',
    contenu: 'Bonjour {prenom}, votre compte loueur est de nouveau actif.',
  },
  {
    evenement: 'IDENTITE_RENOUVELEE',
    titre: "Votre pièce d'identité est à jour",
    contenu: "Bonjour {prenom}, votre nouvelle pièce d'identité a été acceptée.",
  },
  {
    evenement: 'IDENTITE_BIENTOT_EXPIREE',
    titre: "Votre pièce d'identité expire bientôt",
    contenu:
      "Bonjour {prenom}, votre pièce d'identité expire dans {delai}. Déposez la " +
      'nouvelle depuis votre profil pour que vos annonces restent visibles.',
  },
  {
    evenement: 'IDENTITE_EXPIREE',
    titre: "Votre pièce d'identité a expiré",
    contenu:
      "Bonjour {prenom}, votre pièce d'identité a expiré : vos annonces ne sont plus " +
      'visibles. Déposez la nouvelle depuis votre profil pour les rétablir.',
  },
  {
    evenement: 'EMAIL_MODIFIE',
    titre: 'Votre adresse email a changé',
    contenu:
      "Bonjour {prenom}, les messages de votre compte Bougna partent maintenant à l'adresse {adresse}. Si ce n'est pas vous, contactez Bougna au plus vite.",
  },
  {
    evenement: 'ANNONCE_PUBLIEE',
    titre: 'Votre annonce est publiée',
    contenu:
      'Bonjour {prenom}, votre annonce {vehicule} est acceptée et ses documents sont validés.',
  },
  {
    evenement: 'ANNONCE_REFUSEE',
    titre: 'Votre annonce est à corriger',
    contenu:
      "Bonjour {prenom}, votre annonce {vehicule} n'a pas été acceptée. Motif : {motif}. " +
      'Corrigez-la, puis envoyez-la à nouveau.',
  },
  {
    evenement: 'ANNONCE_SUSPENDUE',
    titre: 'Votre annonce est suspendue',
    contenu:
      "Bonjour {prenom}, votre annonce {vehicule} est suspendue et n'est plus visible. " +
      'Motif : {motif}.',
  },
  {
    evenement: 'ANNONCE_RETABLIE',
    titre: 'Votre annonce est rétablie',
    contenu: 'Bonjour {prenom}, votre annonce {vehicule} est de nouveau publiée.',
  },
  {
    evenement: 'DOCUMENT_VEHICULE_VALIDE',
    titre: 'Votre document est accepté',
    contenu: 'Bonjour {prenom}, le nouveau document de votre {vehicule} a été accepté.',
  },
  {
    evenement: 'DOCUMENT_VEHICULE_REJETE',
    titre: 'Un document est à remplacer',
    contenu:
      "Bonjour {prenom}, un document de votre {vehicule} n'a pas été accepté. " +
      "Motif : {motif}. Déposez-en un nouveau depuis l'annonce.",
  },
  {
    evenement: 'DOCUMENT_VEHICULE_BIENTOT_EXPIRE',
    titre: 'Un document expire bientôt',
    contenu:
      'Bonjour {prenom}, {document} de votre {vehicule} expire dans {delai}. Déposez ' +
      'le nouveau document pour que votre annonce reste visible.',
  },
  {
    evenement: 'DOCUMENT_VEHICULE_EXPIRE',
    titre: 'Votre annonce est suspendue',
    contenu:
      "Bonjour {prenom}, {document} de votre {vehicule} a expiré : l'annonce n'est plus " +
      'visible. Déposez le nouveau document pour la rétablir.',
  },
  {
    evenement: 'NOUVELLE_DEMANDE',
    titre: 'Nouvelle demande de réservation',
    contenu:
      'Bonjour {prenom}, un client souhaite louer votre {vehicule} du {date_debut} au {date_fin}. Répondez avant le {echeance}, sinon la demande expire.',
  },
  {
    evenement: 'RAPPEL_DEMANDE',
    titre: 'Une demande attend votre réponse',
    contenu:
      'Bonjour {prenom}, la demande {reference} pour votre {vehicule} expire le {echeance}. Acceptez-la ou refusez-la depuis vos réservations.',
  },
  {
    evenement: 'RAPPEL_DEPART',
    titre: 'Votre location commence bientôt',
    contenu:
      "Bonjour {prenom}, votre location {reference} commence le {date_debut} : {vehicule}. Prévoyez votre permis de conduire et la caution, si le loueur en demande une. L'adresse est dans votre réservation.",
  },
  {
    evenement: 'RAPPEL_DEPART_LOUEUR',
    titre: 'Un départ approche',
    contenu:
      "Bonjour {prenom}, votre {vehicule} part en location le {date_debut} ({reference}). Préparez le véhicule et ses papiers : vous remplirez l'état des lieux dans l'application au moment de la remise.",
  },
  {
    evenement: 'RAPPEL_RETOUR',
    titre: 'Pensez à rendre le véhicule',
    contenu:
      "Bonjour {prenom}, {vehicule} est à rendre le {date_fin} ({reference}). En cas d'imprévu, prévenez le loueur dès maintenant.",
  },
  {
    evenement: 'RAPPEL_RETOUR_LOUEUR',
    titre: 'Un retour approche',
    contenu:
      "Bonjour {prenom}, votre {vehicule} doit revenir le {date_fin} ({reference}). Une fois le véhicule rendu, confirmez le retour dans l'application.",
  },
  {
    evenement: 'RESERVATION_RECUE',
    titre: 'Nouvelle réservation confirmée',
    contenu:
      'Bonjour {prenom}, votre {vehicule} est réservé du {date_debut} au {date_fin} (réservation {reference}).',
  },
  {
    evenement: 'RESERVATION_CONFIRMEE',
    titre: 'Votre réservation est confirmée',
    contenu:
      'Bonjour {prenom}, votre réservation {reference} est confirmée : {vehicule}, du {date_debut} au {date_fin}. Les coordonnées du loueur sont dans « Mes réservations ».',
  },
  {
    evenement: 'RESERVATION_REFUSEE',
    titre: "Votre demande n'a pas été acceptée",
    contenu:
      "Bonjour {prenom}, le loueur n'a pas accepté votre demande {reference} pour {vehicule}. Motif : {motif}. Vous êtes remboursé de {montant}. D'autres véhicules sont disponibles à vos dates.",
  },
  {
    evenement: 'REMPLACEMENT_PROPOSE',
    titre: 'Choisissez un autre véhicule',
    contenu:
      'Bonjour {prenom}, votre réservation {reference} ({vehicule}) ne peut pas avoir lieu. Motif : {motif}. D’autres véhicules sont libres à vos dates, au même prix : choisissez-en un dans l’application avant le {echeance}, sans rien payer de plus. Un véhicule peut être réservé par une autre personne avant vous. Sans choix de votre part, vos {montant} vous sont remboursés.',
  },
  {
    evenement: 'REMPLACEMENT_REMBOURSE',
    titre: 'Vous êtes remboursé',
    contenu:
      'Bonjour {prenom}, aucun autre véhicule n’a été choisi à la place de {vehicule} (réservation {reference}). Vous êtes remboursé de {montant}.',
  },
  {
    evenement: 'PROPOSITION_SANS_SUITE',
    titre: 'Votre proposition n’a pas été retenue',
    contenu:
      'Bonjour {prenom}, le client de la réservation {reference} n’a pas pris le véhicule que vous lui proposiez ({vehicule}). Il reste disponible du {date_debut} au {date_fin}.',
  },
  {
    evenement: 'RESERVATION_EXPIREE',
    titre: 'Votre réservation a expiré',
    contenu:
      "Bonjour {prenom}, la réservation {reference} ({vehicule}) n'a pas été payée à temps. Vous pouvez en faire une nouvelle.",
  },
  {
    evenement: 'DEMANDE_EXPIREE',
    titre: "Le loueur n'a pas répondu",
    contenu:
      "Bonjour {prenom}, votre demande {reference} pour {vehicule} est restée sans réponse. Vous êtes remboursé de {montant}. D'autres véhicules sont disponibles à vos dates.",
  },
  {
    evenement: 'DEMANDE_EXPIREE_LOUEUR',
    titre: 'Une demande a expiré',
    contenu:
      'Bonjour {prenom}, la demande {reference} pour votre {vehicule} a expiré sans réponse de votre part.',
  },
  {
    evenement: 'PAIEMENT_REUSSI',
    titre: 'Paiement reçu',
    contenu:
      "Bonjour {prenom}, votre paiement de {montant} est reçu. Le loueur a jusqu'au {echeance} pour accepter votre demande {reference}.",
  },
  {
    evenement: 'PAIEMENT_ECHOUE',
    titre: 'Paiement refusé',
    contenu:
      "Bonjour {prenom}, le paiement de la réservation {reference} a échoué. Vous pouvez réessayer tant que le délai n'est pas écoulé.",
  },
  {
    evenement: 'PAIEMENT_TARDIF',
    titre: 'Votre paiement vous est remboursé',
    contenu:
      'Bonjour {prenom}, votre paiement de {montant} pour {reference} a été confirmé trop tard ou en double. Il vous est remboursé intégralement.',
  },
  {
    evenement: 'ANNULATION_ENREGISTREE',
    titre: 'Votre annulation est enregistrée',
    contenu:
      'Bonjour {prenom}, la réservation {reference} ({vehicule}) est annulée. Montant remboursé : {montant}.',
  },
  {
    evenement: 'ANNULATION_PAR_CLIENT',
    titre: 'Réservation annulée par le client',
    contenu:
      'Bonjour {prenom}, le client a annulé la réservation {reference} de votre {vehicule}, prévue le {date_debut}.',
  },
  {
    evenement: 'ANNULATION_PAR_LOUEUR',
    titre: 'Votre réservation est annulée',
    contenu:
      'Bonjour {prenom}, le loueur a annulé la réservation {reference} ({vehicule}). Motif : {motif}. Vous êtes remboursé de {montant}.',
  },
  {
    evenement: 'ANNULATION_PAR_BOUGNA',
    titre: 'Votre réservation est annulée',
    contenu:
      'Bonjour {prenom}, Bougna a annulé la réservation {reference} ({vehicule}). Motif : {motif}. Montant remboursé : {montant}.',
  },
  {
    evenement: 'ANNULATION_PAR_BOUGNA_LOUEUR',
    titre: 'Une réservation est annulée',
    contenu:
      'Bonjour {prenom}, Bougna a annulé la réservation {reference} de votre {vehicule}. Motif : {motif}.',
  },
  {
    evenement: 'ABSENCE_SIGNALEE',
    titre: 'Le loueur vous attend',
    contenu:
      'Bonjour {prenom}, le loueur signale que vous ne vous êtes pas présenté pour la location {reference} ({vehicule}). Répondez dans l’application avant le {echeance} : dites que vous arrivez, ou expliquez ce qui s’est passé. Sans réponse, Bougna peut annuler la location et retenir une partie du prix.',
  },
  {
    evenement: 'ABSENCE_RETIREE',
    titre: 'Signalement retiré',
    contenu:
      'Bonjour {prenom}, le loueur a retiré le signalement de votre absence pour la location {reference} ({vehicule}). Votre réservation continue.',
  },
  {
    evenement: 'ABSENCE_CLIENT_ARRIVE',
    titre: 'Le client arrive',
    contenu:
      'Bonjour {prenom}, le client de la location {reference} ({vehicule}) dit qu’il arrive. À son arrivée, faites l’état des lieux. Bougna décide s’il ne vient pas.',
  },
  {
    evenement: 'ABSENCE_CONTESTEE',
    titre: 'Le client conteste son absence',
    contenu:
      'Bonjour {prenom}, le client de la location {reference} ({vehicule}) conteste son absence. Bougna lit sa réponse et vous donne sa décision.',
  },
  {
    evenement: 'ABSENCE_CONFIRMEE',
    titre: 'Votre location est annulée',
    contenu:
      'Bonjour {prenom}, vous ne vous êtes pas présenté pour la location {reference} ({vehicule}) : Bougna l’a annulée. Montant remboursé : {montant}.',
  },
  {
    evenement: 'ABSENCE_CONFIRMEE_LOUEUR',
    titre: 'Absence du client confirmée',
    contenu:
      'Bonjour {prenom}, Bougna confirme l’absence du client pour la location {reference} de votre {vehicule}. Votre part : {montant}. Le véhicule est de nouveau disponible, et cette annulation ne compte pas contre vous.',
  },
  {
    evenement: 'ABSENCE_REFUSEE',
    titre: 'La réservation continue',
    contenu:
      'Bonjour {prenom}, Bougna n’a pas retenu l’absence signalée pour la location {reference} ({vehicule}). Motif : {motif}. La réservation continue.',
  },
  {
    evenement: 'AVERTISSEMENT_ANNULATION',
    titre: 'Annulation enregistrée : avertissement',
    contenu:
      "Bonjour {prenom}, vous avez annulé la réservation {reference}. C'est votre annulation n° {nombre} ; votre compte est suspendu à partir de {seuil}.",
  },
  {
    evenement: 'ETAT_DES_LIEUX_PRET',
    titre: 'Contrôlez le véhicule',
    contenu:
      "Bonjour {prenom}, l'état des lieux de {vehicule} ({reference}) est prêt. Vérifiez chaque point avec le loueur avant de l'accepter.",
  },
  {
    evenement: 'ETAT_DES_LIEUX_A_CORRIGER',
    titre: 'État des lieux à corriger',
    contenu:
      "Bonjour {prenom}, le client demande une correction de l'état des lieux de {vehicule} ({reference}). Motif : {motif}.",
  },
  {
    evenement: 'VERSEMENT_EFFECTUE',
    titre: 'Versement effectué',
    contenu: 'Bonjour {prenom}, {montant} ont été versés sur votre compte {numero}.',
  },
  {
    evenement: 'VERSEMENT_ECHOUE',
    titre: 'Versement impossible',
    contenu:
      "Bonjour {prenom}, le versement de {montant} sur votre compte {numero} a échoué. Vérifiez votre moyen d'encaissement.",
  },
  {
    evenement: 'RELEVE_PRET',
    titre: 'Relevé mensuel disponible',
    contenu:
      'Bonjour {prenom}, votre relevé du mois ({mois}) est prêt. Vous pouvez le télécharger dans vos statistiques.',
  },
  {
    evenement: 'MOYEN_ENCAISSEMENT_MODIFIE',
    titre: "Moyen d'encaissement modifié",
    contenu:
      "Bonjour {prenom}, le moyen d'encaissement {numero} a été {operation}. Si ce n'est pas vous, changez votre mot de passe et contactez Bougna.",
  },
  {
    evenement: 'ALERTE_FINANCE',
    titre: 'Opération à traiter',
    contenu:
      '{operation} demande votre attention (identifiant {identifiant}). Ouvrez le back-office.',
  },
  {
    evenement: 'RETOUR_CONFIRME',
    titre: 'Retour du véhicule confirmé',
    contenu:
      "Bonjour {prenom}, le loueur a confirmé le retour de {vehicule} ({reference}). Un problème ? Vous pouvez le signaler jusqu'à ce soir depuis votre réservation.",
  },
  {
    evenement: 'NOUVEAU_MESSAGE',
    titre: 'Nouveau message',
    contenu: '{auteur} vous a écrit au sujet de la location {reference} ({vehicule}).',
  },
  {
    evenement: 'AVIS_INVITATION',
    titre: 'Donnez votre avis',
    contenu:
      "Bonjour {prenom}, comment s'est passée la location {reference} ({vehicule}) ? Donnez votre avis avant le {echeance}. L'autre personne ne le lira qu'après avoir donné le sien, ou à la fin du délai.",
  },
  {
    evenement: 'AVIS_RECU',
    titre: 'Vous avez reçu un avis',
    contenu:
      'Bonjour {prenom}, vous avez reçu la note de {note} sur 5 pour la location {reference} ({vehicule}). Ouvrez la réservation pour lire cet avis et y répondre.',
  },
  {
    evenement: 'AVIS_REPONSE',
    titre: 'Une réponse à votre avis',
    contenu:
      'Bonjour {prenom}, votre avis sur la location {reference} ({vehicule}) a reçu une réponse.',
  },
  {
    evenement: 'AVIS_REJETE',
    titre: "Votre texte n'est pas publié",
    contenu:
      "Bonjour {prenom}, Bougna n'a pas publié votre texte sur la location {reference} ({vehicule}). Motif : {motif}. Les notes, elles, sont prises en compte.",
  },
  {
    evenement: 'LITIGE_OUVERT',
    titre: 'Un problème est signalé',
    contenu:
      "Bonjour {prenom}, l'autre partie a signalé un problème sur la location {reference} ({vehicule}). Lisez-le et répondez depuis la réservation.",
  },
  {
    evenement: 'LITIGE_MESSAGE',
    titre: 'Nouveau message sur un litige',
    contenu:
      "Bonjour {prenom}, l'autre partie a écrit au sujet de la location {reference} ({vehicule}).",
  },
  {
    evenement: 'LITIGE_MESSAGE_BOUGNA',
    titre: 'Bougna vous a écrit',
    contenu:
      'Bonjour {prenom}, Bougna a écrit un message sur le litige de la location {reference} ({vehicule}).',
  },
  {
    evenement: 'LITIGE_CLOS',
    titre: 'Le litige est clos',
    contenu:
      'Bonjour {prenom}, le litige de la location {reference} ({vehicule}) est clos. Conclusion : {conclusion}',
  },
  {
    evenement: 'ABSENCE_A_TRAITER',
    titre: 'Un client absent attend votre décision',
    contenu:
      'L’absence du client de la location {reference} est à décider. Ouvrez « Transactions » dans le back-office, puis « Client absent, à décider ».',
  },
  {
    evenement: 'LITIGE_A_TRAITER',
    titre: 'Un litige est ouvert',
    contenu: 'Un litige est ouvert sur la location {reference}. Ouvrez le back-office.',
  },
  {
    evenement: 'MESSAGE_SIGNALE',
    titre: 'Un message est signalé',
    contenu:
      'Un message de la location {reference} est signalé. Ouvrez « Signalements » dans le back-office.',
  },
  {
    evenement: 'SANCTION_AVERTISSEMENT',
    titre: 'Avertissement de Bougna',
    contenu:
      'Bonjour {prenom}, vous recevez un avertissement après le litige de la location {reference}. Motif : {motif}. Vous en avez {nombre} : à {seuil}, votre compte est suspendu. Pour en parler, contactez Bougna depuis votre profil.',
  },
  {
    evenement: 'AVERTISSEMENT_RETIRE',
    titre: 'Avertissement retiré',
    contenu:
      'Bonjour {prenom}, vos dernières locations se sont bien passées : votre avertissement est retiré. Motif de départ : {motif}.',
  },
  {
    evenement: 'SANCTION_SUSPENSION_AUTO',
    titre: 'Votre compte est suspendu',
    contenu:
      'Bonjour {prenom}, votre compte est suspendu après {nombre} avertissements. Dernier motif : {motif}. Seul Bougna peut le rétablir : contactez-nous depuis votre profil. Vos locations en cours continuent.',
  },
  {
    evenement: 'SANCTION_SUSPENSION',
    titre: 'Votre compte est suspendu',
    contenu:
      "Bonjour {prenom}, votre compte est suspendu jusqu'au {date}, après le litige de la location {reference}. Motif : {motif}. Vos locations en cours continuent.",
  },
  {
    evenement: 'SANCTION_EXCLUSION',
    titre: 'Votre compte est exclu',
    contenu:
      'Bonjour {prenom}, vous ne pouvez plus louer ni proposer de véhicule sur Bougna, après le litige de la location {reference}. Motif : {motif}. Vos locations en cours continuent.',
  },
  {
    evenement: 'SANCTION_LEVEE',
    titre: 'Votre sanction est levée',
    contenu: 'Bonjour {prenom}, la sanction sur votre compte est levée.',
  },
];

export const modelesNotification = messages.flatMap((message) =>
  (trouverEvenement(message.evenement)?.pushSeul ? [PUSH] : [PUSH, EMAIL]).map((canal) => ({
    ...message,
    canal,
    langue: 'fr',
  })),
);
