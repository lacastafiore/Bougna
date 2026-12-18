# BOUGNA — Cahier des charges fonctionnel et technique

Plateforme de mise en relation loueurs de véhicules ↔ clients — Application multiplateforme (Web, Android, iOS)

**Version 1.1 — Décembre 2026**

> Conversion automatique du PDF `Bougna_Cahier_des_charges_v1.1.pdf` (29 pages). Le PDF reste la version de référence ; la table des matières n’est pas reprise.

## 1. Présentation du projet

### 1.1 Contexte

Bougna est une plateforme numérique multiplateforme (Web, Android, iOS) basée sur l'écosystème React, qui met en relation des loueurs de véhicules (particuliers ou professionnels) avec des clients à la recherche d'une location de voiture. Bougna agit comme tiers de confiance : elle expose les véhicules disponibles, sécurise les réservations et les paiements, et prélève une commission sur chaque transaction réalisée via la plateforme.

### 1.2 Objectifs du projet

- Offrir aux loueurs un outil complet de gestion de leur activité de location (annonces, disponibilités, revenus, reporting).
- Offrir aux clients une expérience de recherche simple : période + lieu → catalogue de véhicules disponibles.
- Sécuriser les paiements et automatiser le versement des revenus aux loueurs (e-banking, mobile money).
- Permettre à Bougna de percevoir une commission (ex. 15%) sur chaque transaction.
- Garantir une expérience unifiée sur tous les systèmes d'exploitation grâce à React Native.

### 1.3 Les trois profils utilisateurs

| Acteur | Rôle principal |
|---|---|
| Loueur | Propose ses véhicules à la location, gère son calendrier, perçoit ses revenus. |
| Client | Recherche et réserve un véhicule disponible à une période et un lieu donnés. |
| Bougna (admin/plateforme) | Modère la plateforme, gère les paiements et la commission, supervise les litiges. |

## 2. Expression des besoins fonctionnels

### 2.1 Côté Loueur

Le loueur dispose d'un espace dédié lui permettant de gérer son activité de bout en bout :

- Inscription et vérification d'identité (KYC) : pièce d'identité, permis, justificatif de propriété/assurance du véhicule, visite technique.
- Création et gestion des annonces de véhicules : photos, marque, modèle, catégorie, équipements, tarif journalier, conditions de location (âge minimum, caution, kilométrage inclus, carburant...).
- Calendrier de disponibilité interactif : blocage/déblocage de dates, tarifs modulables par période (haute/basse saison, week-end).
- Gestion centralisée multi-véhicules et multi-agences (pour les loueurs professionnels).
- Réception et traitement des demandes de réservation (accepter / refuser / proposer une alternative).
- Suivi des revenus perçus, historique des transactions, relevés téléchargeables.
- Paramétrage du moyen d'encaissement : compte bancaire (virement) ou mobile money (Airtel Money, Moov Money) via e-billing.
- Notifications automatisées : nouvelle demande, réservation confirmée, rappel de restitution, paiement reçu, avis client.
- Tableau de bord et reporting : taux d'occupation, revenus par période, véhicules les plus rentables, avis clients.
- Messagerie intégrée avec le client.

### 2.2 Côté Client

Le client accède à une interface de recherche simple et rapide :

1. Saisie d'une date/heure de début et de fin de location.
2. Saisie d'un lieu de prise en charge (ville, quartier ou géolocalisation).
3. Affichage d'un catalogue filtré des véhicules disponibles à ce lieu sur cette période.
4. Consultation de la fiche véhicule : photos, spécifications techniques, équipements, tarif total, conditions de location, avis et notes.
5. Filtres et tri : catégorie de véhicule, prix, boîte automatique/manuelle, carburant, nombre de places, note du loueur.
6. Réservation en ligne avec paiement sécurisé (carte visa, mobile money, PayPal).
7. Suivi de la réservation : confirmation, contact loueur, état des lieux, restitution.
8. Historique des locations, factures, système d'avis/notation du loueur et du véhicule.
9. Notifications : confirmation, rappels, modifications, messages du loueur.

### 2.3 Côté Bougna (plateforme / back-office)

- Back-office d'administration : validation des comptes loueurs (KYC), modération des annonces et des avis.
- Moteur de mise en relation : matching des véhicules disponibles selon lieu + période demandés.
- Gestion des paiements : encaissement client, séquestre, reversement au loueur après déduction de la commission (ex. 15%).
- Intégration de moyens de paiement : Airtel Money, Moov Money, cartes visa, PayPal.
- Gestion des litiges et du support client (SAV, remboursements, annulations).
- Statistiques globales de la plateforme : volume de transactions, revenus de commission, taux de conversion.
- Gestion des notifications (push, email, SMS).

## 3. Besoins non fonctionnels

| Critère | Exigence |
|---|---|
| Multiplateforme | Une seule base de code déployée sur Web, Android, iOS. |
| Performance | Chargement du catalogue de recherche en moins de 2 secondes sur connexion standard. |
| Disponibilité | Objectif de disponibilité de service ≥ 99,5% (hébergement cloud avec réplication). |
| Sécurité | Chiffrement des données (TLS), authentification forte, conformité RGPD/protection des données locales, sécurisation des paiements (PCI-DSS via prestataire). |
| Scalabilité | Architecture backend capable de supporter la montée en charge (multi-villes, multi-pays). |
| Accessibilité | Interfaces conformes aux bonnes pratiques d'accessibilité (contrastes, tailles, lecteurs d'écran). |
| Internationalisation | Support multilingue (français en priorité, extensible anglais) et multi-devises. |
| Traçabilité | Journalisation des transactions et actions sensibles (paiements, modifications d'annonces). |

## 4. Modèle économique et flux financiers

### 4.1 Principe de la commission

Pour chaque location réalisée via Bougna, la plateforme prélève une commission (paramétrable, ex. 15%) sur le montant total payé par le client. Le solde (85%) est reversé au loueur selon le moyen de paiement qu'il a configuré.

### 4.2 Flux financier type

10. Le client paie le montant total de la location (tarif véhicule + éventuels frais additionnels) au moment de la réservation.
11. Les fonds sont conservés par Bougna (séquestre) jusqu'à la prise en charge effective du véhicule, ou selon la politique d'annulation définie.
12. À l'issue de la période de séquestre (ex. début de location confirmé), Bougna reverse automatiquement 85% au loueur (virement bancaire ou mobile money) et conserve 15% de commission.
13. Une facture/relevé est générée automatiquement pour le client et pour le loueur.

### 4.3 Moyens de paiement intégrés

| Moyen de paiement | Usage |
|---|---|
| Carte bancaire | Paiement client, reversement loueur par virement. |
| Airtel Money | Paiement client et reversement loueur en Airtel Money. |
| Moov Money | Paiement client et reversement loueur en Moov Money. |

## 5. Parcours utilisateurs clés

### 5.1 Parcours Client

Accueil → Sélection lieu + dates de location → Catalogue de véhicules disponibles → Filtres → Fiche véhicule détaillée → Réservation → Paiement → Confirmation → Suivi location → Restitution → Avis.

### 5.2 Parcours Loueur

Inscription + KYC → Ajout d'un véhicule (fiche complète) → Paramétrage calendrier et tarifs → Réception demande de réservation → Acceptation → Notification client → Réalisation de la location → Réception du paiement (85%) → Consultation tableau de bord.

## 6. Architecture technique

### 6.1 Vue d'ensemble

L'application sera développée en React Native avec TypeScript, propulsée par le framework Expo. L'intégralité du code frontend sera typée de bout en bout avec TypeScript, assurant la robustesse de l'application et une maintenance facilitée via Claude.ai. Le backend est découplé (API REST/GraphQL) pour pouvoir être consommé par tous les clients React de manière identique.

### 6.2 Stack technique recommandée

| Couche | Technologie proposée |
|---|---|
| Frontend (client, loueur, admin web) | React Native + TypeScript (Expo, React Native Web) — base de code unique Web, Android, iOS |
| Gestion d'état | Zustand (ou Redux Toolkit) + TanStack Query pour les données serveur |
| Navigation | Expo Router / React Navigation (gestion des deep-links, compatible web) |
| Backend / API | Node.js (NestJS) ou Firebase/Supabase selon vitesse de mise en marché |
| Base de données | PostgreSQL (relations loueur/véhicule/réservation) + Redis (cache) |
| Authentification | Firebase Auth ou service OAuth2/JWT dédié |
| Paiements | Agrégateur local (ex. e-billing, CinetPay, PayGate, ou API directe Airtel/Moov Money) + Stripe/e-banking pour cartes |
| Stockage médias | Firebase Storage / AWS S3 (photos véhicules, documents KYC) |
| Notifications | Firebase Cloud Messaging (push), SendGrid (email), Twilio/Orange API (SMS) |
| Cartographie / géoloc | Google Maps Platform ou Mapbox |
| Hébergement backend | Cloud (GCP/AWS/Azure), conteneurisation Docker |
| CI/CD | GitHub Actions / EAS Build (Expo) pour builds multiplateformes React Native |

### 6.3 Modèle de données simplifié

- Utilisateur (id, rôle: client/loueur/admin, nom, contact, statut KYC)
- Véhicule (id, loueur_id, marque, modèle, catégorie, spécifications, photos, tarif_jour, conditions, ville)
- Disponibilité (id, véhicule_id, date_début, date_fin, statut)
- Réservation (id, véhicule_id, client_id, date_début, date_fin, lieu, statut, montant_total)
- Transaction (id, réservation_id, montant, commission, montant_loueur, moyen_paiement, statut)
- Avis (id, réservation_id, auteur_id, note, commentaire)
- Notification (id, utilisateur_id, type, contenu, lu)

## 7. Écrans et maquettes UI/UX (proposition)

Les maquettes détaillées (recherche client, catalogue, fiche véhicule, tableau de bord loueur) sont présentées séparément sous forme de wireframes interactifs. Principaux écrans à concevoir :

### 7.1 Côté Client

- Écran d'accueil / recherche (lieu + dates)
- Résultats — catalogue de véhicules disponibles
- Fiche détaillée d'un véhicule
- Tunnel de réservation et paiement
- Mes réservations / historique
- Profil et paramètres

### 7.2 Côté Loueur

- Tableau de bord (revenus, taux d'occupation, alertes)
- Gestion des annonces (liste + création/édition)
- Calendrier de disponibilité
- Réservations reçues (à traiter / en cours / historique)
- Revenus et relevés (mode d'encaissement, historique de versements)
- Notifications

### 7.3 Côté Bougna (back-office)

- Validation des comptes loueurs (KYC)
- Modération des annonces et avis
- Suivi des transactions et de la commission
- Gestion des litiges/support

## 8. Étapes de réalisation et planning indicatif

| Phase | Contenu | Durée indicative |
|---|---|---|
| 1. Cadrage | Cahier des charges, maquettes UI/UX, choix techniques | 2-3 semaines |
| 2. Design système | Charte graphique, design system React Native (thème, composants) | 1-2 semaines |
| 3. Socle technique | Setup projet React Native (Expo) multiplateforme, architecture, backend API, base de données, auth | 3-4 semaines |
| 4. Module Client | Recherche, catalogue, fiche véhicule, réservation, paiement | 4-6 semaines |
| 5. Module Loueur | Gestion annonces, calendrier, dashboard, revenus | 4-6 semaines |
| 6. Paiements & commission | Intégration e-banking, Airtel/Moov Money, séquestre, reversement automatique | 3-4 semaines |
| 7. Back-office Bougna | Modération, KYC, supervision transactions | 2-3 semaines |
| 8. Notifications | Push, email, SMS automatisés | 1-2 semaines |
| 9. Tests & QA | Tests fonctionnels multiplateformes, tests de paiement, sécurité | 3 semaines |
| 10. Déploiement | Stores (Android/iOS), Web, monitoring | 2 semaines |

## 9. Risques et points de vigilance

- Conformité réglementaire des paiements (agrément établissement de paiement / partenariat avec un PSP local pour Airtel/Moov Money).
- Fiabilité et disponibilité des API mobile money (Airtel/Moov) — prévoir gestion des échecs et relances.
- Vérification d'identité des loueurs et véhicules (fraude, absence d'assurance).
- Gestion des annulations et litiges (politique claire de remboursement).
- Support multiplateforme React Native : certaines fonctionnalités (paiement, notifications) nécessitent une implémentation spécifique par plateforme (modules natifs, fichiers spécifiques .ios/.android/.web).

## 10. Règles de gestion détaillées

Cette section fixe les règles métier que le code doit implémenter. Toutes les valeurs signalées « paramétrable » sont stockées dans la table Paramètre et modifiables depuis le back-office, sans redéploiement. Les valeurs indiquées sont les valeurs par défaut à appliquer au démarrage.

### 10.1 Recherche et disponibilité

| Réf. | Règle |
|---|---|
| RG-01 | Un véhicule est éligible à une recherche si : statut annonce = PUBLIÉE, loueur KYC = VALIDÉ, ville/zone compatible avec le lieu saisi, aucune Réservation au statut CONFIRMÉE / EN_COURS / EN_ATTENTE_PAIEMENT et aucun blocage de Disponibilité ne chevauche la période demandée. |
| RG-02 | Chevauchement : deux périodes [d1,f1] et [d2,f2] se chevauchent si d1 < f2 ET d2 < f1. Un délai tampon entre deux locations (paramétrable, défaut 2 h) est ajouté pour la préparation du véhicule. |
| RG-03 | Durée minimale de location : 1 jour (24 h). Durée maximale : 30 jours (paramétrable). Date de début ≥ maintenant + délai de prévenance (paramétrable, défaut 3 h). |
| RG-04 | Recherche géographique : par ville/quartier (liste de référence) ou par géolocalisation avec rayon (défaut 10 km, paramétrable). Tri par défaut : pertinence (distance puis note), sinon prix croissant/décroissant, note. |
| RG-05 | Anti-double réservation : la création d’une réservation pose un verrou transactionnel (contrainte d’exclusion PostgreSQL sur la plage de dates par véhicule, ou verrou applicatif). Pendant ce délai, personne d'autre ne peut réserver ce véhicule sur les mêmes dates.<br>• S'il paie dans les 15 minutes, la réservation est confirmée (ou transmise au loueur pour acceptation).<br>• S'il ne paie pas à temps (abandon, échec du paiement Airtel/Moov Money, téléphone hors réseau…), la réservation est annulée automatiquement. Le véhicule redevient alors disponible pour les autres clients. |
| RG-06 | Fuseau horaire de référence : Africa/Libreville (UTC+1). Les dates sont stockées en UTC et affichées en heure locale. |

### 10.2 Tarification et calcul du montant

- Devise de référence : franc CFA (XAF), montants stockés en entiers (pas de décimales), arrondis à l’unité.
- Nombre de jours facturés = la location est facturée par tranche de 24 heures. Toute tranche commencée est due en entier. Ainsi, une location de 26 heures est facturée 2 jours. Le client bénéficie toutefois d'une tolérance d'une heure au moment de la restitution : un retour avec moins d'une heure de retard n'entraîne pas de jour supplémentaire. Cette durée de tolérance peut être modifiée depuis le back-office.
- Tarif journalier applicable : tarif saisonnier ou week-end s’il existe pour la date concernée, sinon tarif de base. Le calcul se fait jour par jour.
- Montant total client = Σ tarifs journaliers + options (siège enfant, chauffeur, livraison…) + frais de livraison éventuels. Le montant de la caution est affiché séparément et n’entre pas dans le calcul de la commission.
- Commission Bougna = Montant total × taux de commission (défaut 15 %, paramétrable globalement et surchargeable par loueur). Montant loueur = Montant total − Commission.
- Le prix affiché dans le catalogue et le prix payé doivent être identiques : le montant est recalculé côté serveur au moment de la réservation ; le montant envoyé par l’application n’est jamais pris en compte.

### 10.3 Demande de réservation et acceptation

- Deux modes par véhicule, choisis par le loueur : réservation instantanée (confirmation automatique après paiement) ou sur demande (acceptation du loueur requise).
- En mode sur demande, le loueur dispose de 12 h (paramétrable) pour répondre. Sans réponse, la demande expire et le client est intégralement remboursé.
- Un refus ou une expiration déclenche un remboursement intégral automatique et la proposition de véhicules similaires au client.
- « Proposer une alternative » crée une nouvelle proposition que le client doit accepter ; la demande initiale passe au statut REFUSÉE.

### 10.4 Politique d’annulation (par défaut, paramétrable)

| Situation | Remboursement client | Effet loueur / Bougna |
|---|---|---|
| Annulation client > 48 h avant le début | 100 % du montant total | Aucun versement loueur |
| Annulation client entre 48 h et 24 h | 50 % du montant total | 50 % répartis selon la commission |
| Annulation client < 24 h ou non-présentation | 0 % (hors frais de service) | Versement normal au loueur |
| Annulation par le loueur (toute période) | 100 % du montant total | Pénalité loueur (avertissement, puis suspension au 3e cas) |
| Véhicule non conforme constaté à la prise en charge | 100 % après validation d’un litige | Versement bloqué jusqu’à décision |

### 10.5 Séquestre, versement et caution

- Les fonds sont conservés en séquestre jusqu’à la confirmation de prise en charge (état des lieux de départ validé par les deux parties dans l’application).
- Le versement au loueur est déclenché automatiquement par un traitement planifié (job) ; les versements sont regroupés quotidiennement par loueur. Tout versement est tracé (Versement) et rapproché avec la confirmation du prestataire de paiement.
- Si un litige est ouvert avant le versement, celui-ci est gelé jusqu’à la décision du back-office.
- Caution : en version 1, la caution est versée et restituée directement entre client et loueur hors plateforme ; Bougna affiche le montant et l’enregistre dans l’état des lieux. Une caution gérée en séquestre pourra être ajoutée en version 2 (voir section 22).

### 10.6 Comptes, KYC et avis

- Un compte loueur peut créer des annonces en brouillon, mais aucune annonce n’est visible publiquement tant que le KYC n’est pas VALIDÉ.
- Documents KYC loueur : pièce d’identité, justificatif de propriété (carte grise), attestation d’assurance en cours de validité, visite technique, carte d'extincteur (Gabon). Les dates d’expiration sont saisies ; une annonce est automatiquement suspendue à l’expiration de l’assurance, de la visite technique, et de la carte d'extincteur (alerte J-30; J-15).
- Client : âge ≥ âge minimum fixé par le loueur (défaut 21 ans) et permis détenu depuis ≥ 2 ans ; photo du permis requise avant la première réservation.
- Un avis ne peut être déposé que par un participant à une réservation TERMINÉE, dans les 14 jours suivant la restitution. Un seul avis par auteur et par réservation. La note est de 1 à 5.

## 11. Cycles de vie et statuts

Les transitions ci-dessous sont les seules autorisées. Elles doivent être implémentées sous forme de machine à états côté backend ; toute transition est historisée (date, auteur, ancien et nouveau statut).

| Entité | Statuts | Transitions principales |
|---|---|---|
| Utilisateur (KYC) | NON_SOUMIS, EN_ATTENTE, VALIDÉ, REJETÉ, SUSPENDU | NON_SOUMIS→EN_ATTENTE (dépôt) ; EN_ATTENTE→VALIDÉ / REJETÉ (admin) ; REJETÉ→EN_ATTENTE (nouveau dépôt) ; VALIDÉ→SUSPENDU (admin ou expiration document) |
| Annonce véhicule | BROUILLON, EN_MODÉRATION, PUBLIÉE, REFUSÉE, SUSPENDUE, ARCHIVÉE | BROUILLON→EN_MODÉRATION→PUBLIÉE / REFUSÉE ; PUBLIÉE↔SUSPENDUE ; *→ARCHIVÉE (aucune réservation future) |
| Réservation | EN_ATTENTE_PAIEMENT, EN_ATTENTE_LOUEUR, CONFIRMÉE, EN_COURS, TERMINÉE, ANNULÉE_CLIENT, ANNULÉE_LOUEUR, REFUSÉE, EXPIRÉE, EN_LITIGE | EN_ATTENTE_PAIEMENT→EN_ATTENTE_LOUEUR (sur demande) ou CONFIRMÉE (instantanée) ; EN_ATTENTE_LOUEUR→CONFIRMÉE / REFUSÉE / EXPIRÉE ; CONFIRMÉE→EN_COURS (état des lieux départ) ; EN_COURS→TERMINÉE (état des lieux retour) ; CONFIRMÉE/EN_COURS→EN_LITIGE |
| Paiement | INITIÉ, EN_ATTENTE_CONFIRMATION, RÉUSSI, ÉCHOUÉ, EXPIRÉ, REMBOURSÉ, REMBOURSÉ_PARTIEL | Statut final fixé uniquement par webhook ou requête de vérification auprès du prestataire, jamais par l’application cliente |
| Versement loueur | PLANIFIÉ, BLOQUÉ, EN_COURS, EFFECTUÉ, ÉCHOUÉ | PLANIFIÉ→EN_COURS→EFFECTUÉ / ÉCHOUÉ (relance automatique 3 fois puis alerte admin) ; PLANIFIÉ→BLOQUÉ (litige) |
| Litige | OUVERT, EN_ANALYSE, RÉSOLU_CLIENT, RÉSOLU_LOUEUR, RÉSOLU_PARTAGÉ, CLOS | Ouverture par client ou loueur ; décision et clôture par un agent support/admin |

## 12. Modèle de données détaillé

Ce modèle complète et remplace le modèle simplifié de la section 6.3. Conventions : clés primaires UUID, colonnes created_at / updated_at / deleted_at (suppression logique) sur toutes les tables, montants en entier XAF, dates en timestamptz UTC, nommage snake_case.

| Table | Champs principaux | Remarques |
|---|---|---|
| utilisateur | id, role, prenom, nom, email (unique), telephone (unique, format E.164 +241), mot_de_passe_hash, date_naissance, langue, statut_kyc, photo_url, derniere_connexion | Un utilisateur peut être client et loueur (rôles multiples via table utilisateur_role) |
| loueur_profil | id, utilisateur_id, type (PARTICULIER / PROFESSIONNEL), raison_sociale, NIF/RCCM, taux_commission_specifique, mode_reservation_defaut, note_moyenne | Profil métier du loueur |
| agence | id, loueur_id, nom, adresse, ville, latitude, longitude, telephone, horaires | Multi-agences pour loueurs professionnels |
| document_kyc | id, utilisateur_id, vehicule_id (nullable), type, fichier_url, date_expiration, statut, motif_rejet, valide_par, valide_le | Stockage privé chiffré, accès par URL signée |
| vehicule | id, loueur_id, agence_id, marque, modele, annee, immatriculation, categorie, boite, carburant, nb_places, nb_portes, climatisation, kilometrage_inclus_jour, prix_km_supp, age_min, caution, mode_reservation, statut, ville, latitude, longitude, note_moyenne | Index géographique (PostGIS recommandé) |
| vehicule_photo | id, vehicule_id, url, ordre, est_principale | 5 photos minimum, 10 maximum, compression côté serveur |
| equipement / vehicule_equipement | id, libelle, icone / vehicule_id, equipement_id | Référentiel administrable |
| tarif | id, vehicule_id, type (BASE / SAISON / WEEKEND), date_debut, date_fin, prix_jour | Le tarif le plus spécifique est prioritaire |
| option | id, vehicule_id, libelle, prix, type_prix (PAR_JOUR / FORFAIT) | Siège enfant, chauffeur, livraison… |
| indisponibilite | id, vehicule_id, date_debut, date_fin, motif (BLOCAGE_LOUEUR / ENTRETIEN) | Les réservations ne sont pas dupliquées ici |
| reservation | id, reference (ex. BGN-2026-000123), vehicule_id, client_id, loueur_id, date_debut, date_fin, lieu_prise, lieu_retour, nb_jours, montant_location, montant_options, montant_total, taux_commission, montant_commission, montant_loueur, caution, statut, expire_le, motif_annulation | Les montants et le taux sont figés à la création |
| reservation_historique | id, reservation_id, ancien_statut, nouveau_statut, auteur_id, commentaire, date | Traçabilité des transitions |
| etat_des_lieux | id, reservation_id, type (DEPART / RETOUR), kilometrage, niveau_carburant, photos, remarques, signe_client, signe_loueur, date | Photos horodatées |
| paiement | id, reservation_id, prestataire, moyen, reference_externe, montant, statut, payload_webhook, idempotency_key, date | Une réservation peut avoir plusieurs tentatives |
| remboursement | id, paiement_id, montant, motif, statut, reference_externe |  |
| moyen_encaissement | id, loueur_id, type (BANQUE / AIRTEL / MOOV), titulaire, numero/IBAN (chiffré), est_defaut, verifie |  |
| versement | id, loueur_id, montant, moyen_encaissement_id, statut, reference_externe, tentatives, date_prevue, date_effective | Lien N-N avec réservations via versement_reservation |
| facture | id, numero (séquentiel, non modifiable), type (CLIENT / COMMISSION_LOUEUR), reservation_id, montant_ht, tva, montant_ttc, pdf_url |  |
| avis | id, reservation_id, auteur_id, cible (VEHICULE / LOUEUR / CLIENT), note, commentaire, statut_moderation, reponse |  |
| conversation / message | id, reservation_id, client_id, loueur_id / id, conversation_id, auteur_id, contenu, piece_jointe_url, lu_le | Masquage automatique des numéros de téléphone avant confirmation (anti-contournement) |
| litige | id, reservation_id, ouvert_par, motif, description, pieces, statut, decision, montant_rembourse, traite_par |  |
| notification | id, utilisateur_id, evenement, canal, titre, contenu, lien, lu, envoye_le, statut_envoi |  |
| appareil | id, utilisateur_id, plateforme, push_token, derniere_activite | Jetons FCM/Expo |
| parametre | cle, valeur, type, description, modifie_par | Valeurs paramétrables (commission, délais, etc.) |
| journal_audit | id, acteur_id, action, entite, entite_id, avant, apres, ip, date | Actions sensibles (paiement, KYC, paramètres) |
| ville / zone | id, nom, pays, latitude, longitude, actif | Référentiel des lieux de prise en charge |

## 13. Rôles et matrice des droits

| Rôle | Périmètre | Droits clés |
|---|---|---|
| Visiteur | Non connecté | Recherche, catalogue, fiche véhicule ; connexion requise pour réserver |
| Client | Ses données | Réserver, payer, annuler, messagerie, état des lieux, avis, factures |
| Loueur | Ses véhicules, agences et réservations | Gérer annonces, tarifs, calendrier, accepter/refuser, état des lieux, revenus, moyens d’encaissement |
| Gestionnaire d’agence | Agence(s) rattachée(s) d’un loueur professionnel | Mêmes droits que le loueur sauf moyens d’encaissement et versements |
| Support Bougna | Toute la plateforme en lecture | Litiges, messagerie support, modération des avis, annulations exceptionnelles |
| Modérateur / KYC | Comptes et annonces | Valider/rejeter KYC et annonces, suspendre |
| Finance Bougna | Paiements | Suivi transactions, remboursements, versements, exports comptables |
| Super administrateur | Tout | Paramètres, gestion des comptes back-office, référentiels |

Le contrôle des droits est appliqué côté API (guards par rôle et vérification de propriété de la ressource) ; le masquage d’éléments dans l’interface ne constitue pas une sécurité.

## 14. Contrat d’API et conventions techniques

### 14.1 Conventions

- API REST JSON versionnée : préfixe /api/v1. Documentation OpenAPI 3 (Swagger) générée automatiquement et tenue à jour ; elle sert de contrat entre frontend et backend.
- Types TypeScript partagés entre frontend et backend (package commun ou génération depuis OpenAPI) ; validation des entrées par schéma (class-validator ou Zod).
- Authentification : JWT d’accès (15 min) + jeton de rafraîchissement (30 jours, rotatif, révocable), stocké dans SecureStore sur mobile et en cookie httpOnly sur le web.
- Pagination : ?page=&limit= (max 50) ; réponse { data, meta: { page, limit, total } }. Filtres et tri en paramètres de requête.
- Format d’erreur unique : { code, message, details, traceId } avec codes HTTP standard (400, 401, 403, 404, 409 conflit de disponibilité, 422, 429, 500). Messages d’erreur en français côté interface.
- Idempotence : en-tête Idempotency-Key obligatoire sur la création de réservation, de paiement et de remboursement.
- Limitation de débit (rate limiting) sur authentification, OTP et recherche.

### 14.2 Liste des endpoints minimum

| Domaine | Endpoints |
|---|---|
| Auth | POST /auth/register, /auth/login, /auth/otp/send, /auth/otp/verify, /auth/refresh, /auth/logout, /auth/password/forgot, /auth/password/reset |
| Profil & KYC | GET/PATCH /me, POST /me/documents, GET /me/documents, POST /me/devices |
| Recherche | GET /vehicles/search?lieu\|lat,lng,rayon&debut&fin&categorie&boite&carburant&places&prixMin&prixMax&tri, GET /vehicles/{id}, GET /vehicles/{id}/availability, GET /vehicles/{id}/reviews, POST /vehicles/{id}/quote (devis) |
| Loueur – annonces | GET/POST /owner/vehicles, GET/PATCH/DELETE /owner/vehicles/{id}, POST /owner/vehicles/{id}/photos, POST /owner/vehicles/{id}/submit, CRUD /owner/vehicles/{id}/prices, /owner/vehicles/{id}/options, /owner/vehicles/{id}/blocks, CRUD /owner/agencies |
| Réservations | POST /bookings, GET /bookings (client), GET /bookings/{id}, POST /bookings/{id}/cancel, GET /owner/bookings, POST /owner/bookings/{id}/accept\|refuse\|propose, POST /bookings/{id}/checkin, POST /bookings/{id}/checkout |
| Paiements | POST /payments (initiation), GET /payments/{id}/status, POST /webhooks/{prestataire} (signature vérifiée) |
| Revenus loueur | GET /owner/dashboard, GET /owner/earnings, GET /owner/payouts, CRUD /owner/payout-methods, GET /owner/statements/{mois}.pdf |
| Messagerie & avis | GET/POST /bookings/{id}/messages, POST /bookings/{id}/reviews, POST /reviews/{id}/reply |
| Litiges | POST /bookings/{id}/disputes, GET /disputes/{id} |
| Notifications | GET /notifications, PATCH /notifications/{id}/read, PATCH /me/notification-preferences |
| Back-office | /admin/kyc, /admin/vehicles (modération), /admin/reviews, /admin/bookings, /admin/payments, /admin/refunds, /admin/payouts, /admin/disputes, /admin/users, /admin/settings, /admin/stats, /admin/exports |

La messagerie peut s’appuyer sur WebSocket (Socket.IO) ou sur le temps réel de Supabase/Firebase selon le backend retenu ; à défaut, un rafraîchissement périodique est acceptable en version 1.

## 15. Intégration des paiements

### 15.1 Séquence de paiement mobile money

1. Le client valide la réservation → l’API crée la réservation (EN_ATTENTE_PAIEMENT) et un Paiement (INITIÉ) avec le montant calculé côté serveur.
2. L’API appelle le prestataire (agrégateur e-billing ou API opérateur) avec la référence unique de la réservation et le numéro du client.
3. Le client valide l’opération sur son téléphone (USSD / code PIN). L’application affiche un écran d’attente avec compte à rebours.
4. Le prestataire notifie le résultat par webhook ; l’API vérifie la signature, contrôle le montant et la référence, puis met à jour Paiement et Réservation. Le webhook doit être idempotent (même notification reçue plusieurs fois = un seul traitement).
5. En l’absence de webhook après 3 min, un job interroge le prestataire (polling de vérification) jusqu’à l’expiration (15 min).
6. Le client et le loueur sont notifiés ; le créneau est définitivement réservé ou libéré.

### 15.2 Exigences complémentaires

- Aucune donnée de carte bancaire ne transite ni n’est stockée sur les serveurs Bougna : utilisation de la page ou du SDK hébergé du prestataire (conformité PCI-DSS déléguée).
- Rapprochement quotidien automatique entre transactions Bougna et relevés du prestataire ; écarts signalés dans le back-office.
- Exports comptables (CSV/Excel) : encaissements, commissions, remboursements, versements, par période.
- Accès sandbox de chaque prestataire, numéros de test et clés API à fournir au développeur avant la phase 6 (voir section 22).
- Abstraction : une interface commune PaymentProvider (initier, vérifier, rembourser, verser) avec un adaptateur par prestataire, pour ajouter ou changer de prestataire sans impact métier.

## 16. Catalogue des notifications

| Événement | Destinataire(s) | Canaux |
|---|---|---|
| Inscription / OTP de vérification | Utilisateur | SMS, email |
| KYC validé / rejeté (avec motif) | Loueur | Push, email |
| Annonce publiée / refusée | Loueur | Push, email |
| Nouvelle demande de réservation | Loueur | Push, SMS, email |
| Rappel demande non traitée (H-2 avant expiration) | Loueur | Push, SMS |
| Réservation confirmée / refusée / expirée | Client (et loueur) | Push, email, SMS |
| Paiement réussi / échoué | Client | Push, email |
| Rappel de prise en charge (J-1 et H-2) | Client, loueur | Push, SMS |
| Rappel de restitution (H-2) | Client | Push, SMS |
| Nouveau message | Destinataire | Push |
| Annulation | Client, loueur | Push, email |
| Versement effectué / échoué | Loueur | Push, email |
| Invitation à laisser un avis (J+1 après restitution) | Client, loueur | Push, email |
| Document KYC bientôt expiré (J-15) | Loueur | Push, email |
| Litige ouvert / décision | Client, loueur, support | Push, email |

Les modèles de messages (templates) sont stockés en base, multilingues, avec variables ({prenom}, {reference}, {vehicule}, {date_debut}…) et modifiables depuis le back-office. Les préférences de notification de l’utilisateur sont respectées sauf pour les messages transactionnels obligatoires.

## 17. Exploitation des maquettes et design system

Les maquettes existantes constituent la référence visuelle. Pour être directement exploitables par le développeur, les éléments suivants doivent être fournis ou complétés :

- Lien vers les maquettes (Figma ou équivalent) avec accès en mode inspection (Dev Mode) : [à compléter].
- Table de correspondance écran → identifiant (ex. CLI-01 Accueil/recherche, CLI-02 Catalogue, LOU-03 Calendrier, ADM-01 KYC) → user stories → endpoints API. Chaque écran de la section 7 doit avoir une maquette ; les écrans manquants sont signalés.
- Design tokens : couleurs (palette primaire #1B2A4A et secondaire #E8752C issues de la charte du présent document, à confirmer), typographies, tailles, espacements, rayons, ombres ; à implémenter dans un fichier de thème unique.
- Bibliothèque de composants : boutons, champs, sélecteur de dates, cartes véhicule, badges de statut, modales, listes, onglets, états vides.
- États à prévoir pour chaque écran : chargement (skeleton), vide, erreur, hors connexion, succès. Ils doivent être maquettés ou, à défaut, suivre le design system.
- Responsive : points de rupture mobile (< 768 px), tablette (768–1024 px), bureau (> 1024 px). Le back-office est prioritairement en version web bureau.
- Assets : logo (SVG), icône d’application (1024×1024), écran de démarrage (splash), icônes en SVG, images d’illustration.
- Textes : libellés définitifs et messages d’erreur en français, centralisés dans des fichiers de traduction (i18n) dès le départ.
- Les écarts entre maquette et faisabilité technique sont remontés au responsable projet avant implémentation, et non arbitrés par le développeur seul.

## 18. Normes de développement et organisation du code

### 18.1 Organisation du dépôt (proposition)

| Dossier | Contenu |
|---|---|
| apps/mobile | Application Expo (client + loueur), Expo Router, iOS / Android / Web |
| apps/admin | Back-office web (React Native Web ou Next.js/React selon décision) |
| apps/api | Backend NestJS : modules auth, users, kyc, vehicles, search, bookings, payments, payouts, notifications, messaging, reviews, disputes, admin |
| packages/shared | Types TypeScript, schémas de validation, constantes, énumérations de statuts |
| packages/ui | Composants et thème du design system |
| infra | Dockerfiles, docker-compose local, scripts de déploiement, migrations |

### 18.2 Règles

- TypeScript en mode strict ; ESLint + Prettier ; hooks de pré-commit (Husky, lint-staged).
- Git : branche main protégée, branche develop, branches feature/BGN-xx ; Pull Request obligatoire avec revue ; messages de commit conventionnels (feat, fix, chore…).
- Migrations de base de données versionnées (Prisma ou TypeORM) et jeu de données de démonstration (seed) : villes, catégories, équipements, comptes de test pour chaque rôle.
- Tests : unitaires sur les règles de gestion (calcul de prix, commission, chevauchement, annulation) — couverture ≥ 70 % sur les modules métier ; tests d’intégration des endpoints critiques ; tests de bout en bout du parcours de réservation.
- Fichier README à jour : installation locale en moins de 30 minutes, variables d’environnement documentées (.env.example).
- Code, ressources, comptes de stores, nom de domaine et comptes cloud au nom de Bougna (propriété intellectuelle et accès à remettre en fin de mission).

## 19. Environnements, déploiement et exploitation

| Environnement | Usage | Remarques |
|---|---|---|
| Local | Développement | docker-compose : PostgreSQL, Redis, stockage S3 local (MinIO) |
| Recette (UAT) | Tests métier par le responsable projet | Prestataires de paiement en mode sandbox, données fictives |
| Préproduction | Validation finale avant mise en production | Configuration identique à la production |
| Production | Utilisateurs réels | Sauvegardes, supervision, accès restreints |

- CI/CD : lint + tests à chaque Pull Request ; déploiement automatique en recette depuis develop ; déploiement production manuel validé.
- Applications mobiles : EAS Build et EAS Submit ; mises à jour OTA (EAS Update) pour les correctifs JavaScript ; version minimale supportée Android 8 et iOS 15 (à confirmer).
- Comptes à créer par Bougna : Apple Developer, Google Play Console, nom de domaine, comptes cloud, Firebase, fournisseurs SMS/email, prestataires de paiement.
- Supervision : Sentry (erreurs frontend et backend), journaux centralisés, alertes sur échecs de paiement/versement, vérification de disponibilité (uptime).
- Sauvegardes de base de données quotidiennes conservées 30 jours, avec test de restauration ; objectif de perte de données maximale 24 h et de rétablissement 4 h.
- Optimisation réseau : images compressées et redimensionnées (CDN), mise en cache, fonctionnement dégradé hors connexion (consultation des réservations), adapté aux connexions mobiles locales.

## 20. Sécurité et protection des données

- Mots de passe hachés (bcrypt ou argon2) ; vérification du téléphone par OTP SMS ; double authentification obligatoire pour les comptes back-office.
- Protection contre les risques OWASP (injection, XSS, CSRF, contrôle d’accès) ; en-têtes de sécurité HTTP ; CORS restreint.
- Documents KYC et données bancaires : stockage privé chiffré, URL signées à durée limitée, accès journalisé.
- Secrets (clés API, clés de paiement) dans un gestionnaire de secrets, jamais dans le code ni dans l’application mobile.
- Conformité à la réglementation gabonaise sur la protection des données personnelles : information et consentement, droit d’accès, de rectification et de suppression du compte depuis l’application ; démarches auprès de l’autorité compétente à valider par un juriste.
- Durées de conservation à définir : documents KYC, données de transaction (obligations comptables), journaux.
- Documents légaux à intégrer avant mise en ligne : CGU, CGV, politique de confidentialité, politique d’annulation, charte loueur ; acceptation horodatée et versionnée lors de l’inscription.

## 21. Périmètre MVP et priorisation

Afin de démarrer rapidement, le développement est organisé en lots. Le MVP correspond au périmètre minimum permettant une première location payée de bout en bout.

| Priorité | Fonctionnalités |
|---|---|
| MVP (indispensable) | Inscription/connexion OTP ; KYC loueur et validation back-office ; création d’annonce avec photos, tarif de base et calendrier ; recherche lieu + dates ; catalogue avec filtres principaux ; fiche véhicule ; réservation instantanée et sur demande ; paiement Airtel Money et Moov Money ; commission et versement (déclenchement manuel par l’admin accepté au MVP) ; notifications push/email essentielles ; mes réservations ; back-office minimal (KYC, annonces, réservations, paiements) |
| Version 1.1 | Carte bancaire ; état des lieux avec photos ; messagerie ; avis ; tarifs |
|  | saisonniers/week-end ; options ; versement automatique ; factures PDF ; tableau de bord loueur ; litiges |
| Version 2 | Multi-agences et gestionnaires ; PayPal ; caution en séquestre ; SMS avancés ; anglais et multi-devises ; statistiques avancées ; multi-pays |

### 21.1 Exemple de user story attendue

Chaque fonctionnalité est décrite dans l’outil de suivi (Azure DevOps, Jira ou Trello) sous la forme suivante :

US-CLI-05 – Réserver un véhicule. En tant que client connecté, je veux réserver un véhicule disponible pour une période donnée afin de garantir ma location.

- Étant donné un véhicule PUBLIÉ disponible du 10 au 12, quand je valide la réservation, alors une réservation EN_ATTENTE_PAIEMENT est créée avec un montant calculé par le serveur et je suis redirigé vers le paiement.
- Étant donné qu’un autre client a déjà une réservation sur la période, quand je valide, alors je reçois le message « Ce véhicule n’est plus disponible sur ces dates » (HTTP 409).
- Étant donné que je n’ai pas payé sous 15 minutes, alors la réservation passe EXPIRÉE et le créneau est libéré.

### 21.2 Cas d'utilisation du MVP

Les cas d'utilisation ci-dessous couvrent l'intégralité du périmètre MVP défini plus haut. Chacun est repris dans l'outil de suivi sous forme de user story, au format de l'exemple US-CLI-05. Les identifiants d'écran suivent la nomenclature de la section 17 et doivent être rapprochés des maquettes existantes ; les écrans signalés « à maquetter » n'apparaissent pas dans la liste de la section 7. Les critères d'acceptation servent de base au cahier de recette.

#### 21.2.1 Cas transverses (tous profils)

| ID | Cas d'utilisation / écran | Scénario nominal | Critères d'acceptation et cas d'erreur |
|---|---|---|---|
| US-GEN-01 | Créer un compte et vérifier son téléphone. Écran GEN-01 Inscription (à maquetter) | L'utilisateur saisit prénom, nom, téléphone (+241), email, mot de passe, choisit son profil (client ou loueur) et accepte les CGU. Il reçoit un code OTP par SMS et le saisit. | Le compte n'est actif qu'après validation de l'OTP. Téléphone ou email déjà utilisé : message explicite. Code erroné ou expiré : renvoi possible, nombre d'envois limité. Acceptation des CGU horodatée et versionnée. |
| US-GEN-02 | Se connecter / mot de passe oublié. Écran GEN-02 Connexion (à maquetter) | Connexion par téléphone ou email et mot de passe. En cas d'oubli, réinitialisation après vérification par OTP. | Redirection vers l'espace correspondant au profil. Session maintenue (jeton de rafraîchissement de 30 jours). Tentatives de connexion limitées. Identifiants erronés : message générique sans préciser le champ en cause. |

#### 21.2.2 Client

| ID | Cas d'utilisation / écran | Scénario nominal | Critères d'acceptation et cas d'erreur |
|---|---|---|---|
| US-CLI-01 | Rechercher un véhicule. Écran CLI-01 Accueil / recherche | Le client saisit un lieu (ville, quartier ou géolocalisation) et les dates/heures de début et de fin, puis lance la recherche. | Contrôle des dates selon RG-03. Seuls les véhicules éligibles selon RG-01 et RG-02 sont affichés. Aucun résultat : message et suggestion d'élargir les dates ou le rayon. Résultats affichés en moins de 2 secondes (section 3). |
| US-CLI-02 | Consulter, filtrer et trier le catalogue. Écran CLI-02 Catalogue | Le client parcourt la liste et applique des filtres (catégorie, prix, boîte, carburant, nombre de places) et un tri (pertinence, prix, note). | Chaque carte affiche le prix total de la période. Filtres combinables et réinitialisables. Chargement progressif de la liste. Tri par défaut selon RG-04. |
| US-CLI-03 | Consulter la fiche d'un véhicule. Écran CLI-03 Fiche véhicule | Le client consulte photos, caractéristiques, équipements, conditions (âge minimum, caution, kilométrage inclus), mode de réservation et détail du prix. | Détail du prix calculé par le serveur (nombre de jours × tarif, selon 10.2). Caution affichée séparément. Visiteur non connecté : invité à se connecter au clic sur « Réserver », puis ramené sur la fiche. |
| US-CLI-04 | Compléter son profil conducteur. Écran CLI-06 Profil | Le client renseigne sa date de naissance, la date d'obtention de son permis et charge la photo du permis. | Obligatoire avant la première réservation. Âge inférieur à l'âge minimum du véhicule (défaut 21 ans) ou permis de moins de 2 ans : réservation bloquée avec motif (10.6). |
| US-CLI-05 | Réserver un véhicule. Écran CLI-04 Tunnel de réservation | Le client vérifie le récapitulatif (véhicule, dates, lieu, prix, conditions d'annulation) et valide. | Critères de l'exemple 21.1. Conditions d'annulation (10.4) affichées et acceptées avant validation. Véhicule réservé temporairement pendant 15 minutes (RG-05). |
| US-CLI-06 | Payer par Airtel Money ou Moov Money. Écran CLI-04 Tunnel de paiement | Le client choisit l'opérateur, saisit son numéro et valide l'opération sur son téléphone. Un écran d'attente avec compte à rebours s'affiche. | Paiement réussi : réservation CONFIRMÉE (instantanée) ou EN_ATTENTE_LOUEUR (sur demande), notification envoyée. Échec : message et nouvelle tentative possible tant que le délai de 15 minutes n'est pas écoulé. Statut fixé uniquement par le prestataire (15.1). Double clic ou double envoi : un seul paiement (idempotence). |
| US-CLI-07 | Suivre et annuler ses réservations. Écran CLI-05 Mes réservations | Le client consulte ses réservations à venir, en cours et passées, leur détail et les coordonnées du loueur, et peut annuler une réservation. | Statuts à jour. Coordonnées du loueur visibles uniquement après confirmation. Avant d'annuler, le montant remboursé calculé selon 10.4 est affiché ; le remboursement est ensuite déclenché automatiquement. |

#### 21.2.3 Loueur

| ID | Cas d'utilisation / écran | Scénario nominal | Critères d'acceptation et cas d'erreur |
|---|---|---|---|
| US-LOU-01 | Soumettre son dossier KYC. Écran LOU-07 Dossier KYC (à maquetter) | Le loueur charge sa pièce d'identité, la carte grise, l'attestation d'assurance, la visite technique et la carte d'extincteur, avec leurs dates d'expiration, puis soumet le dossier. | Statut EN_ATTENTE après dépôt. Formats image ou PDF ; taille maximale à fixer. Rejet : motif affiché et nouveau dépôt possible. Aucune annonce visible tant que le KYC n'est pas VALIDÉ. |
| US-LOU-02 | Créer et soumettre une annonce. Écran LOU-02 Gestion des annonces | Le loueur saisit les informations du véhicule, ajoute les photos, les équipements, le tarif journalier de base, les conditions, le lieu et le mode de réservation (instantanée ou sur demande). Il enregistre un brouillon ou soumet l'annonce. | Champs obligatoires contrôlés. Moins de 5 photos : soumission impossible (maximum 10). Soumission : statut EN_MODÉRATION, puis PUBLIÉE après validation. Modifier une annonce publiée ne change pas le prix des réservations existantes. |
| US-LOU-03 | Gérer le calendrier de disponibilité. Écran LOU-03 Calendrier | Le loueur visualise par véhicule les réservations et blocages du mois, et bloque ou débloque des dates. | Blocage impossible sur une période déjà réservée et confirmée. Les dates bloquées sont immédiatement exclues de la recherche. |
| US-LOU-04 | Traiter une demande de réservation. Écran LOU-04 Réservations reçues | Pour un véhicule « sur demande », le loueur consulte la demande (client, dates, montant qui lui revient) et l'accepte ou la refuse avec un motif. | Délai restant (12 h) affiché. Acceptation : réservation CONFIRMÉE et client notifié. Refus ou expiration : remboursement intégral automatique et client notifié (10.3). La proposition d'alternative peut être reportée en V1.1. |
| US-LOU-05 | Confirmer la prise en charge et la restitution. Écran LOU-04 Réservations reçues | Au départ, le loueur et le client confirment la remise du véhicule dans l'application. Au retour, le loueur confirme la restitution. | Double confirmation au départ : réservation EN_COURS et fin du séquestre (10.5). Restitution confirmée : réservation TERMINÉE. Au MVP, simple confirmation avec kilométrage et niveau de carburant facultatifs ; l'état des lieux avec photos arrive en V1.1. |
| US-LOU-06 | Déclarer son moyen d'encaissement. Écran LOU-05 Revenus et relevés | Le loueur choisit Airtel Money, Moov Money ou compte bancaire, puis renseigne le titulaire et le numéro. | Obligatoire avant le premier versement. Données stockées chiffrées. Toute modification est journalisée et notifiée au loueur. |

#### 21.2.4 Back-office Bougna

| ID | Cas d'utilisation / écran | Scénario nominal | Critères d'acceptation et cas d'erreur |
|---|---|---|---|
| US-ADM-01 | Valider ou rejeter un dossier KYC. Écran ADM-01 KYC | Le modérateur consulte la file des dossiers EN_ATTENTE, ouvre les documents et valide ou rejette avec un motif. | Documents ouverts par lien sécurisé à durée limitée. Décision journalisée (auteur, date). Loueur notifié avec le motif en cas de rejet. |
| US-ADM-02 | Modérer les annonces. Écran ADM-02 Modération | Le modérateur consulte les annonces EN_MODÉRATION, les publie ou les refuse avec un motif, et peut suspendre une annonce publiée. | Loueur notifié de chaque décision. Une annonce suspendue disparaît immédiatement de la recherche. Actions journalisées. |
| US-ADM-03 | Suivre les réservations et les paiements. Écran ADM-03 Transactions | L'administrateur filtre les réservations (statut, dates, loueur, client) et consulte leur détail, l'historique des statuts et les paiements associés. | Montant total, commission et montant loueur visibles pour chaque réservation. Export CSV. Annulation exceptionnelle possible avec motif obligatoire. |
| US-ADM-04 | Déclencher les versements aux loueurs (manuel au MVP). Écran ADM-03 Transactions | L'équipe finance consulte les montants dus par loueur (réservations dont la prise en charge est confirmée et sans litige), déclenche le versement et suit son statut. | Montant versé = montant loueur figé à la réservation. Une réservation ne peut être versée qu'une seule fois. Échec : 3 relances automatiques puis alerte (section 11). |
| US-ADM-05 | Modifier les paramètres. Écran ADM-05 Paramètres (à maquetter) | Le super administrateur modifie la commission, les délais (paiement 15 min, réponse loueur 12 h, tampon 2 h, prévenance 3 h, tolérance 1 h) et la politique d'annulation. | Modification journalisée. Les nouvelles valeurs s'appliquent uniquement aux nouvelles réservations. |

#### 21.2.5 Traitements automatiques (système)

| ID | Traitement | Déclencheur | Résultat attendu |
|---|---|---|---|
| US-SYS-01 | Expiration des réservations non payées | Réservation EN_ATTENTE_PAIEMENT depuis plus de 15 minutes. | Réservation EXPIRÉE et véhicule de nouveau disponible (RG-05). |
| US-SYS-02 | Expiration des demandes non traitées | Demande EN_ATTENTE_LOUEUR sans réponse ; rappel au loueur 2 h avant l'échéance de 12 h. | À l'échéance : réservation EXPIRÉE, remboursement intégral automatique, client et loueur notifiés. |
| US-SYS-03 | Notifications essentielles | Événements du MVP : OTP, KYC validé ou rejeté, annonce publiée ou refusée, nouvelle demande, réservation confirmée, refusée ou expirée, paiement réussi ou échoué, annulation, versement effectué ou échoué. | Envoi par push et email (SMS pour l'OTP), selon les destinataires de la section 16. Échec d'envoi tracé dans la table notification. |
| US-SYS-04 | Contrôle des documents qui expirent | Approche de l'expiration de l'assurance, de la visite technique ou de la carte d'extincteur. | Alertes au loueur à J-30 et J-15. À l'expiration, annonce suspendue automatiquement et retirée de la recherche (10.6). |

## 22. Recette et définition de « terminé »

Une fonctionnalité est considérée comme terminée lorsque :

- les critères d’acceptation de la user story sont satisfaits et validés en recette par le responsable projet ;
- elle fonctionne sur Android, iOS et Web (ou sur la plateforme cible indiquée) ;
- elle respecte la maquette et gère les états chargement, vide et erreur ;
- le code est revu, testé (tests unitaires des règles de gestion), sans erreur de lint, et déployé en recette ;
- la documentation API (OpenAPI) est à jour.

Recette finale : cahier de recette couvrant les parcours de la section 5, tests de paiement réels de faible montant sur chaque moyen, test de charge de la recherche (objectif < 2 s, section 3), revue de sécurité, puis validation par le comité de pilotage avant publication sur les stores. Une période de garantie corrective post- mise en production (ex. 3 mois) est à prévoir contractuellement.

## 23. Points à arbitrer avant démarrage

Les points suivants doivent être tranchés par le responsable projet avant ou au début de la phase 3 (socle technique). Les incohérences relevées dans la version 1.0 du document y figurent.

| N° Point | Recommandation |
|---|---|
| 1 Backend : NestJS + PostgreSQL ou Firebase/Supabase (section 6.2) | NestJS + PostgreSQL/PostGIS, cohérent avec le modèle relationnel, la gestion du séquestre et les contraintes d’exclusion |
| 2 PayPal cité côté client (2.2 et 2.3) mais absent du tableau des moyens de paiement (4.3) | Reporter PayPal en version 2 et aligner les sections |
| 3 Choix du prestataire de paiement et statut réglementaire (agrément ou partenariat PSP) | Contractualiser un agrégateur couvrant Airtel Money, Moov Money et carte ; obtenir les accès sandbox |
| 4 Assiette de la commission : sur le montant total client ou frais de service ajoutés au client | Commission prélevée sur le loueur (15 % du total), prix affiché = prix payé |
| 5 Gestion de la caution | Hors plateforme en V1, séquestre en V2 |
| 6 Back-office : même base Expo (React Native Web) ou application web dédiée | Application web dédiée (React/Next.js) pour les tableaux et exports, en partageant les types |
| 7 Assurance pendant la location et responsabilité en cas de sinistre | À définir juridiquement et à intégrer dans les CGU/charte loueur |
| 8 Facturation et TVA sur la commission | À valider avec l’expert-comptable avant la mise en production |
| 9 Mention « maintenance via Claude.ai » (6.1) | Remplacer par une exigence de maintenabilité : code typé, documenté et testé |
| 10 Hébergement : fournisseur cloud et région | Région la plus proche de l’Afrique centrale offrant les services managés requis |

## 24. Gouvernance et livrables

| Rôle | Responsabilité |
|---|---|
| Responsable projet / responsable technique | Priorisation du backlog, arbitrages, validation des maquettes, recette, validation des mises en production |
| Développeur(s) | Conception technique, développement, tests, documentation, déploiements |
| Designer UI/UX | Maquettes, design system, assets, correspondance écrans |
| Comité de pilotage | Suivi d’avancement, budget, décisions structurantes |

- Rituels : point hebdomadaire d’avancement, démonstration en fin de sprint (2 semaines), backlog et tickets dans l’outil de suivi.
- Livrables attendus du développeur : code source et dépôt Git, documentation technique et API, schéma de base de données, README d’installation, guide de déploiement, cahier de recette exécuté, applications publiées sur les stores, accès et identifiants remis à Bougna.

## 25. Annexe — Glossaire

| Terme | Définition |
|---|---|
| Loueur | Utilisateur professionnel ou particulier qui met un véhicule en location sur Bougna. |
| Client | Utilisateur recherchant et réservant un véhicule de location. |
| KYC | Know Your Customer — processus de vérification d'identité. |
| Séquestre | Fonds temporairement conservés par Bougna avant reversement au loueur. |
| Commission | Pourcentage prélevé par Bougna sur chaque transaction (ex. 15%). |
| XAF | Franc CFA (BEAC), devise de référence des montants. |
| PSP | Prestataire de services de paiement (agrégateur). |
| Webhook | Notification automatique envoyée par un prestataire à l’API Bougna. |
| MVP | Produit minimum viable : premier périmètre mis en production. |
| OTP | Code à usage unique envoyé par SMS pour vérifier l’identité. |
| Idempotence | Garantie qu’une même requête répétée ne produit qu’un seul effet. |

