-- Extensions (aussi créées par infra/postgres/init, mais nécessaires à la base fantôme de Prisma)
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('CLIENT', 'LOUEUR', 'ADMIN', 'MODERATEUR', 'FINANCE');

-- CreateEnum
CREATE TYPE "StatutKyc" AS ENUM ('NON_SOUMIS', 'EN_ATTENTE', 'VALIDE', 'REJETE', 'SUSPENDU');

-- CreateEnum
CREATE TYPE "TypeLoueur" AS ENUM ('PARTICULIER', 'PROFESSIONNEL');

-- CreateEnum
CREATE TYPE "ModeReservation" AS ENUM ('INSTANTANEE', 'SUR_DEMANDE');

-- CreateEnum
CREATE TYPE "TypeDocument" AS ENUM ('PIECE_IDENTITE', 'PERMIS_CONDUIRE', 'CARTE_GRISE', 'ASSURANCE', 'VISITE_TECHNIQUE', 'CARTE_EXTINCTEUR');

-- CreateEnum
CREATE TYPE "StatutDocument" AS ENUM ('EN_ATTENTE', 'VALIDE', 'REJETE', 'EXPIRE');

-- CreateEnum
CREATE TYPE "Boite" AS ENUM ('MANUELLE', 'AUTOMATIQUE');

-- CreateEnum
CREATE TYPE "Carburant" AS ENUM ('ESSENCE', 'DIESEL', 'HYBRIDE', 'ELECTRIQUE');

-- CreateEnum
CREATE TYPE "StatutAnnonce" AS ENUM ('BROUILLON', 'EN_MODERATION', 'PUBLIEE', 'REFUSEE', 'SUSPENDUE', 'ARCHIVEE');

-- CreateEnum
CREATE TYPE "TypeTarif" AS ENUM ('BASE', 'SAISON', 'WEEKEND');

-- CreateEnum
CREATE TYPE "MotifIndisponibilite" AS ENUM ('BLOCAGE_LOUEUR', 'ENTRETIEN');

-- CreateEnum
CREATE TYPE "StatutReservation" AS ENUM ('EN_ATTENTE_PAIEMENT', 'EN_ATTENTE_LOUEUR', 'CONFIRMEE', 'EN_COURS', 'TERMINEE', 'ANNULEE_CLIENT', 'ANNULEE_LOUEUR', 'REFUSEE', 'EXPIREE', 'EN_LITIGE');

-- CreateEnum
CREATE TYPE "TypeEtatDesLieux" AS ENUM ('DEPART', 'RETOUR');

-- CreateEnum
CREATE TYPE "PrestatairePaiement" AS ENUM ('MOCK');

-- CreateEnum
CREATE TYPE "MoyenPaiement" AS ENUM ('AIRTEL_MONEY', 'MOOV_MONEY');

-- CreateEnum
CREATE TYPE "StatutPaiement" AS ENUM ('INITIE', 'EN_ATTENTE_CONFIRMATION', 'REUSSI', 'ECHOUE', 'EXPIRE', 'REMBOURSE', 'REMBOURSE_PARTIEL');

-- CreateEnum
CREATE TYPE "StatutRemboursement" AS ENUM ('DEMANDE', 'EN_COURS', 'EFFECTUE', 'ECHOUE');

-- CreateEnum
CREATE TYPE "TypeMoyenEncaissement" AS ENUM ('BANQUE', 'AIRTEL', 'MOOV');

-- CreateEnum
CREATE TYPE "StatutVersement" AS ENUM ('PLANIFIE', 'BLOQUE', 'EN_COURS', 'EFFECTUE', 'ECHOUE');

-- CreateEnum
CREATE TYPE "CanalNotification" AS ENUM ('PUSH', 'EMAIL', 'SMS');

-- CreateEnum
CREATE TYPE "StatutEnvoi" AS ENUM ('EN_ATTENTE', 'ENVOYE', 'ECHOUE');

-- CreateEnum
CREATE TYPE "Plateforme" AS ENUM ('IOS', 'ANDROID', 'WEB');

-- CreateEnum
CREATE TYPE "TypeParametre" AS ENUM ('ENTIER', 'DECIMAL', 'BOOLEEN', 'TEXTE', 'JSON');

-- CreateEnum
CREATE TYPE "EntiteHistorisee" AS ENUM ('UTILISATEUR_KYC', 'DOCUMENT_KYC', 'VEHICULE', 'PAIEMENT', 'REMBOURSEMENT', 'VERSEMENT');

-- CreateEnum
CREATE TYPE "ObjetOtp" AS ENUM ('INSCRIPTION', 'REINITIALISATION_MOT_DE_PASSE');

-- CreateTable
CREATE TABLE "utilisateur" (
    "id" UUID NOT NULL,
    "prenom" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "telephone" TEXT NOT NULL,
    "telephone_verifie_le" TIMESTAMPTZ,
    "mot_de_passe_hash" TEXT NOT NULL,
    "date_naissance" DATE,
    "date_permis" DATE,
    "langue" TEXT NOT NULL DEFAULT 'fr',
    "statut_kyc" "StatutKyc" NOT NULL DEFAULT 'NON_SOUMIS',
    "photo_url" TEXT,
    "derniere_connexion" TIMESTAMPTZ,
    "cgu_version" TEXT,
    "cgu_acceptees_le" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "utilisateur_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "utilisateur_role" (
    "utilisateur_id" UUID NOT NULL,
    "role" "Role" NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "utilisateur_role_pkey" PRIMARY KEY ("utilisateur_id","role")
);

-- CreateTable
CREATE TABLE "loueur_profil" (
    "id" UUID NOT NULL,
    "utilisateur_id" UUID NOT NULL,
    "type" "TypeLoueur" NOT NULL DEFAULT 'PARTICULIER',
    "raison_sociale" TEXT,
    "nif_rccm" TEXT,
    "taux_commission_specifique" DECIMAL(5,2),
    "mode_reservation_defaut" "ModeReservation" NOT NULL DEFAULT 'INSTANTANEE',
    "note_moyenne" DECIMAL(3,2),
    "nb_annulations" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "loueur_profil_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_kyc" (
    "id" UUID NOT NULL,
    "utilisateur_id" UUID NOT NULL,
    "vehicule_id" UUID,
    "type" "TypeDocument" NOT NULL,
    "fichier_cle" TEXT NOT NULL,
    "date_expiration" DATE,
    "statut" "StatutDocument" NOT NULL DEFAULT 'EN_ATTENTE',
    "motif_rejet" TEXT,
    "valide_par" UUID,
    "valide_le" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "document_kyc_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categorie" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "libelle" TEXT NOT NULL,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "categorie_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicule" (
    "id" UUID NOT NULL,
    "loueur_id" UUID NOT NULL,
    "categorie_id" UUID NOT NULL,
    "marque" TEXT NOT NULL,
    "modele" TEXT NOT NULL,
    "annee" INTEGER NOT NULL,
    "immatriculation" TEXT NOT NULL,
    "description" TEXT,
    "boite" "Boite" NOT NULL,
    "carburant" "Carburant" NOT NULL,
    "nb_places" INTEGER NOT NULL,
    "nb_portes" INTEGER NOT NULL,
    "climatisation" BOOLEAN NOT NULL DEFAULT true,
    "kilometrage_inclus_jour" INTEGER,
    "prix_km_supp" INTEGER,
    "age_min" INTEGER,
    "caution" INTEGER NOT NULL DEFAULT 0,
    "mode_reservation" "ModeReservation" NOT NULL DEFAULT 'INSTANTANEE',
    "statut" "StatutAnnonce" NOT NULL DEFAULT 'BROUILLON',
    "motif_refus" TEXT,
    "ville_id" UUID NOT NULL,
    "zone_id" UUID,
    "adresse" TEXT,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "note_moyenne" DECIMAL(3,2),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "vehicule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicule_photo" (
    "id" UUID NOT NULL,
    "vehicule_id" UUID NOT NULL,
    "url" TEXT NOT NULL,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "est_principale" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "vehicule_photo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "equipement" (
    "id" UUID NOT NULL,
    "libelle" TEXT NOT NULL,
    "icone" TEXT,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "equipement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicule_equipement" (
    "vehicule_id" UUID NOT NULL,
    "equipement_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vehicule_equipement_pkey" PRIMARY KEY ("vehicule_id","equipement_id")
);

-- CreateTable
CREATE TABLE "tarif" (
    "id" UUID NOT NULL,
    "vehicule_id" UUID NOT NULL,
    "type" "TypeTarif" NOT NULL,
    "date_debut" DATE,
    "date_fin" DATE,
    "prix_jour" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "tarif_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "indisponibilite" (
    "id" UUID NOT NULL,
    "vehicule_id" UUID NOT NULL,
    "date_debut" TIMESTAMPTZ NOT NULL,
    "date_fin" TIMESTAMPTZ NOT NULL,
    "motif" "MotifIndisponibilite" NOT NULL DEFAULT 'BLOCAGE_LOUEUR',
    "commentaire" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "indisponibilite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reservation" (
    "id" UUID NOT NULL,
    "reference" TEXT NOT NULL,
    "vehicule_id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "loueur_id" UUID NOT NULL,
    "date_debut" TIMESTAMPTZ NOT NULL,
    "date_fin" TIMESTAMPTZ NOT NULL,
    "fin_bloquee" TIMESTAMPTZ NOT NULL,
    "lieu_prise" TEXT NOT NULL,
    "lieu_retour" TEXT NOT NULL,
    "nb_jours" INTEGER NOT NULL,
    "montant_location" INTEGER NOT NULL,
    "montant_options" INTEGER NOT NULL DEFAULT 0,
    "montant_total" INTEGER NOT NULL,
    "taux_commission" DECIMAL(5,2) NOT NULL,
    "montant_commission" INTEGER NOT NULL,
    "montant_loueur" INTEGER NOT NULL,
    "caution" INTEGER NOT NULL DEFAULT 0,
    "mode_reservation" "ModeReservation" NOT NULL,
    "statut" "StatutReservation" NOT NULL DEFAULT 'EN_ATTENTE_PAIEMENT',
    "expire_le" TIMESTAMPTZ,
    "reponse_loueur_avant" TIMESTAMPTZ,
    "motif_annulation" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "reservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reservation_historique" (
    "id" UUID NOT NULL,
    "reservation_id" UUID NOT NULL,
    "ancien_statut" "StatutReservation",
    "nouveau_statut" "StatutReservation" NOT NULL,
    "auteur_id" UUID,
    "commentaire" TEXT,
    "date" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reservation_historique_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "etat_des_lieux" (
    "id" UUID NOT NULL,
    "reservation_id" UUID NOT NULL,
    "type" "TypeEtatDesLieux" NOT NULL,
    "kilometrage" INTEGER,
    "niveau_carburant" INTEGER,
    "remarques" TEXT,
    "confirme_client_le" TIMESTAMPTZ,
    "confirme_loueur_le" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "etat_des_lieux_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "paiement" (
    "id" UUID NOT NULL,
    "reservation_id" UUID NOT NULL,
    "prestataire" "PrestatairePaiement" NOT NULL,
    "moyen" "MoyenPaiement" NOT NULL,
    "telephone_payeur" TEXT NOT NULL,
    "reference_externe" TEXT,
    "montant" INTEGER NOT NULL,
    "statut" "StatutPaiement" NOT NULL DEFAULT 'INITIE',
    "payload_webhook" JSONB,
    "idempotency_key" TEXT NOT NULL,
    "verifie_le" TIMESTAMPTZ,
    "date" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "paiement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "remboursement" (
    "id" UUID NOT NULL,
    "paiement_id" UUID NOT NULL,
    "montant" INTEGER NOT NULL,
    "motif" TEXT NOT NULL,
    "statut" "StatutRemboursement" NOT NULL DEFAULT 'DEMANDE',
    "reference_externe" TEXT,
    "idempotency_key" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "remboursement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhook_recu" (
    "id" UUID NOT NULL,
    "prestataire" "PrestatairePaiement" NOT NULL,
    "id_evenement" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "traite_le" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "webhook_recu_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "moyen_encaissement" (
    "id" UUID NOT NULL,
    "loueur_id" UUID NOT NULL,
    "type" "TypeMoyenEncaissement" NOT NULL,
    "titulaire" TEXT NOT NULL,
    "numero_chiffre" TEXT NOT NULL,
    "numero_masque" TEXT NOT NULL,
    "est_defaut" BOOLEAN NOT NULL DEFAULT false,
    "verifie" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "moyen_encaissement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "versement" (
    "id" UUID NOT NULL,
    "loueur_id" UUID NOT NULL,
    "moyen_encaissement_id" UUID NOT NULL,
    "montant" INTEGER NOT NULL,
    "statut" "StatutVersement" NOT NULL DEFAULT 'PLANIFIE',
    "reference_externe" TEXT,
    "tentatives" INTEGER NOT NULL DEFAULT 0,
    "date_prevue" TIMESTAMPTZ NOT NULL,
    "date_effective" TIMESTAMPTZ,
    "declenche_par" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "versement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "versement_reservation" (
    "versement_id" UUID NOT NULL,
    "reservation_id" UUID NOT NULL,
    "montant" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "versement_reservation_pkey" PRIMARY KEY ("versement_id","reservation_id")
);

-- CreateTable
CREATE TABLE "notification" (
    "id" UUID NOT NULL,
    "utilisateur_id" UUID NOT NULL,
    "evenement" TEXT NOT NULL,
    "canal" "CanalNotification" NOT NULL,
    "titre" TEXT NOT NULL,
    "contenu" TEXT NOT NULL,
    "lien" TEXT,
    "lu" BOOLEAN NOT NULL DEFAULT false,
    "envoye_le" TIMESTAMPTZ,
    "statut_envoi" "StatutEnvoi" NOT NULL DEFAULT 'EN_ATTENTE',
    "erreur" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "modele_notification" (
    "id" UUID NOT NULL,
    "evenement" TEXT NOT NULL,
    "canal" "CanalNotification" NOT NULL,
    "langue" TEXT NOT NULL DEFAULT 'fr',
    "titre" TEXT NOT NULL,
    "contenu" TEXT NOT NULL,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "modele_notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appareil" (
    "id" UUID NOT NULL,
    "utilisateur_id" UUID NOT NULL,
    "plateforme" "Plateforme" NOT NULL,
    "push_token" TEXT NOT NULL,
    "derniere_activite" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "appareil_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "code_otp" (
    "id" UUID NOT NULL,
    "telephone" TEXT NOT NULL,
    "objet" "ObjetOtp" NOT NULL,
    "code_hash" TEXT NOT NULL,
    "expire_le" TIMESTAMPTZ NOT NULL,
    "tentatives" INTEGER NOT NULL DEFAULT 0,
    "consomme_le" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "code_otp_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "session_rafraichissement" (
    "id" UUID NOT NULL,
    "utilisateur_id" UUID NOT NULL,
    "jeton_hash" TEXT NOT NULL,
    "expire_le" TIMESTAMPTZ NOT NULL,
    "revoque_le" TIMESTAMPTZ,
    "remplace_par_id" UUID,
    "user_agent" TEXT,
    "ip" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "session_rafraichissement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cle_idempotence" (
    "id" UUID NOT NULL,
    "utilisateur_id" UUID NOT NULL,
    "cle" TEXT NOT NULL,
    "route" TEXT NOT NULL,
    "empreinte_requete" TEXT NOT NULL,
    "code_http" INTEGER,
    "reponse" JSONB,
    "expire_le" TIMESTAMPTZ NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cle_idempotence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "parametre" (
    "cle" TEXT NOT NULL,
    "valeur" TEXT NOT NULL,
    "type" "TypeParametre" NOT NULL,
    "description" TEXT NOT NULL,
    "modifie_par" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "parametre_pkey" PRIMARY KEY ("cle")
);

-- CreateTable
CREATE TABLE "journal_audit" (
    "id" UUID NOT NULL,
    "acteur_id" UUID,
    "action" TEXT NOT NULL,
    "entite" TEXT NOT NULL,
    "entite_id" TEXT,
    "avant" JSONB,
    "apres" JSONB,
    "ip" TEXT,
    "date" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "journal_audit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "historique_statut" (
    "id" UUID NOT NULL,
    "entite" "EntiteHistorisee" NOT NULL,
    "entite_id" UUID NOT NULL,
    "ancien_statut" TEXT,
    "nouveau_statut" TEXT NOT NULL,
    "auteur_id" UUID,
    "commentaire" TEXT,
    "date" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "historique_statut_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ville" (
    "id" UUID NOT NULL,
    "nom" TEXT NOT NULL,
    "pays" TEXT NOT NULL DEFAULT 'GA',
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "ville_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "zone" (
    "id" UUID NOT NULL,
    "ville_id" UUID NOT NULL,
    "nom" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "zone_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "utilisateur_email_key" ON "utilisateur"("email");

-- CreateIndex
CREATE UNIQUE INDEX "utilisateur_telephone_key" ON "utilisateur"("telephone");

-- CreateIndex
CREATE UNIQUE INDEX "loueur_profil_utilisateur_id_key" ON "loueur_profil"("utilisateur_id");

-- CreateIndex
CREATE INDEX "document_kyc_utilisateur_id_idx" ON "document_kyc"("utilisateur_id");

-- CreateIndex
CREATE INDEX "document_kyc_vehicule_id_idx" ON "document_kyc"("vehicule_id");

-- CreateIndex
CREATE INDEX "document_kyc_statut_idx" ON "document_kyc"("statut");

-- CreateIndex
CREATE INDEX "document_kyc_date_expiration_idx" ON "document_kyc"("date_expiration");

-- CreateIndex
CREATE UNIQUE INDEX "categorie_code_key" ON "categorie"("code");

-- CreateIndex
CREATE UNIQUE INDEX "vehicule_immatriculation_key" ON "vehicule"("immatriculation");

-- CreateIndex
CREATE INDEX "vehicule_loueur_id_idx" ON "vehicule"("loueur_id");

-- CreateIndex
CREATE INDEX "vehicule_statut_ville_id_idx" ON "vehicule"("statut", "ville_id");

-- CreateIndex
CREATE INDEX "vehicule_categorie_id_idx" ON "vehicule"("categorie_id");

-- CreateIndex
CREATE INDEX "vehicule_photo_vehicule_id_ordre_idx" ON "vehicule_photo"("vehicule_id", "ordre");

-- CreateIndex
CREATE UNIQUE INDEX "equipement_libelle_key" ON "equipement"("libelle");

-- CreateIndex
CREATE INDEX "tarif_vehicule_id_type_idx" ON "tarif"("vehicule_id", "type");

-- CreateIndex
CREATE INDEX "indisponibilite_vehicule_id_date_debut_date_fin_idx" ON "indisponibilite"("vehicule_id", "date_debut", "date_fin");

-- CreateIndex
CREATE UNIQUE INDEX "reservation_reference_key" ON "reservation"("reference");

-- CreateIndex
CREATE INDEX "reservation_client_id_statut_idx" ON "reservation"("client_id", "statut");

-- CreateIndex
CREATE INDEX "reservation_loueur_id_statut_idx" ON "reservation"("loueur_id", "statut");

-- CreateIndex
CREATE INDEX "reservation_statut_expire_le_idx" ON "reservation"("statut", "expire_le");

-- CreateIndex
CREATE INDEX "reservation_statut_reponse_loueur_avant_idx" ON "reservation"("statut", "reponse_loueur_avant");

-- CreateIndex
CREATE INDEX "reservation_historique_reservation_id_date_idx" ON "reservation_historique"("reservation_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "etat_des_lieux_reservation_id_type_key" ON "etat_des_lieux"("reservation_id", "type");

-- CreateIndex
CREATE UNIQUE INDEX "paiement_reference_externe_key" ON "paiement"("reference_externe");

-- CreateIndex
CREATE UNIQUE INDEX "paiement_idempotency_key_key" ON "paiement"("idempotency_key");

-- CreateIndex
CREATE INDEX "paiement_reservation_id_idx" ON "paiement"("reservation_id");

-- CreateIndex
CREATE INDEX "paiement_statut_date_idx" ON "paiement"("statut", "date");

-- CreateIndex
CREATE UNIQUE INDEX "remboursement_reference_externe_key" ON "remboursement"("reference_externe");

-- CreateIndex
CREATE UNIQUE INDEX "remboursement_idempotency_key_key" ON "remboursement"("idempotency_key");

-- CreateIndex
CREATE INDEX "remboursement_paiement_id_idx" ON "remboursement"("paiement_id");

-- CreateIndex
CREATE UNIQUE INDEX "webhook_recu_prestataire_id_evenement_key" ON "webhook_recu"("prestataire", "id_evenement");

-- CreateIndex
CREATE INDEX "moyen_encaissement_loueur_id_idx" ON "moyen_encaissement"("loueur_id");

-- CreateIndex
CREATE UNIQUE INDEX "versement_reference_externe_key" ON "versement"("reference_externe");

-- CreateIndex
CREATE INDEX "versement_loueur_id_statut_idx" ON "versement"("loueur_id", "statut");

-- CreateIndex
CREATE UNIQUE INDEX "versement_reservation_reservation_id_key" ON "versement_reservation"("reservation_id");

-- CreateIndex
CREATE INDEX "notification_utilisateur_id_lu_idx" ON "notification"("utilisateur_id", "lu");

-- CreateIndex
CREATE UNIQUE INDEX "modele_notification_evenement_canal_langue_key" ON "modele_notification"("evenement", "canal", "langue");

-- CreateIndex
CREATE UNIQUE INDEX "appareil_push_token_key" ON "appareil"("push_token");

-- CreateIndex
CREATE INDEX "appareil_utilisateur_id_idx" ON "appareil"("utilisateur_id");

-- CreateIndex
CREATE INDEX "code_otp_telephone_objet_created_at_idx" ON "code_otp"("telephone", "objet", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "session_rafraichissement_jeton_hash_key" ON "session_rafraichissement"("jeton_hash");

-- CreateIndex
CREATE INDEX "session_rafraichissement_utilisateur_id_idx" ON "session_rafraichissement"("utilisateur_id");

-- CreateIndex
CREATE INDEX "cle_idempotence_expire_le_idx" ON "cle_idempotence"("expire_le");

-- CreateIndex
CREATE UNIQUE INDEX "cle_idempotence_utilisateur_id_cle_key" ON "cle_idempotence"("utilisateur_id", "cle");

-- CreateIndex
CREATE INDEX "journal_audit_entite_entite_id_idx" ON "journal_audit"("entite", "entite_id");

-- CreateIndex
CREATE INDEX "journal_audit_date_idx" ON "journal_audit"("date");

-- CreateIndex
CREATE INDEX "historique_statut_entite_entite_id_date_idx" ON "historique_statut"("entite", "entite_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "ville_nom_pays_key" ON "ville"("nom", "pays");

-- CreateIndex
CREATE UNIQUE INDEX "zone_ville_id_nom_key" ON "zone"("ville_id", "nom");

-- AddForeignKey
ALTER TABLE "utilisateur_role" ADD CONSTRAINT "utilisateur_role_utilisateur_id_fkey" FOREIGN KEY ("utilisateur_id") REFERENCES "utilisateur"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loueur_profil" ADD CONSTRAINT "loueur_profil_utilisateur_id_fkey" FOREIGN KEY ("utilisateur_id") REFERENCES "utilisateur"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_kyc" ADD CONSTRAINT "document_kyc_utilisateur_id_fkey" FOREIGN KEY ("utilisateur_id") REFERENCES "utilisateur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_kyc" ADD CONSTRAINT "document_kyc_vehicule_id_fkey" FOREIGN KEY ("vehicule_id") REFERENCES "vehicule"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_kyc" ADD CONSTRAINT "document_kyc_valide_par_fkey" FOREIGN KEY ("valide_par") REFERENCES "utilisateur"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicule" ADD CONSTRAINT "vehicule_loueur_id_fkey" FOREIGN KEY ("loueur_id") REFERENCES "utilisateur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicule" ADD CONSTRAINT "vehicule_categorie_id_fkey" FOREIGN KEY ("categorie_id") REFERENCES "categorie"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicule" ADD CONSTRAINT "vehicule_ville_id_fkey" FOREIGN KEY ("ville_id") REFERENCES "ville"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicule" ADD CONSTRAINT "vehicule_zone_id_fkey" FOREIGN KEY ("zone_id") REFERENCES "zone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicule_photo" ADD CONSTRAINT "vehicule_photo_vehicule_id_fkey" FOREIGN KEY ("vehicule_id") REFERENCES "vehicule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicule_equipement" ADD CONSTRAINT "vehicule_equipement_vehicule_id_fkey" FOREIGN KEY ("vehicule_id") REFERENCES "vehicule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicule_equipement" ADD CONSTRAINT "vehicule_equipement_equipement_id_fkey" FOREIGN KEY ("equipement_id") REFERENCES "equipement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tarif" ADD CONSTRAINT "tarif_vehicule_id_fkey" FOREIGN KEY ("vehicule_id") REFERENCES "vehicule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "indisponibilite" ADD CONSTRAINT "indisponibilite_vehicule_id_fkey" FOREIGN KEY ("vehicule_id") REFERENCES "vehicule"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_vehicule_id_fkey" FOREIGN KEY ("vehicule_id") REFERENCES "vehicule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "utilisateur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_loueur_id_fkey" FOREIGN KEY ("loueur_id") REFERENCES "utilisateur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservation_historique" ADD CONSTRAINT "reservation_historique_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservation_historique" ADD CONSTRAINT "reservation_historique_auteur_id_fkey" FOREIGN KEY ("auteur_id") REFERENCES "utilisateur"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "etat_des_lieux" ADD CONSTRAINT "etat_des_lieux_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "paiement" ADD CONSTRAINT "paiement_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "remboursement" ADD CONSTRAINT "remboursement_paiement_id_fkey" FOREIGN KEY ("paiement_id") REFERENCES "paiement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "moyen_encaissement" ADD CONSTRAINT "moyen_encaissement_loueur_id_fkey" FOREIGN KEY ("loueur_id") REFERENCES "utilisateur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "versement" ADD CONSTRAINT "versement_loueur_id_fkey" FOREIGN KEY ("loueur_id") REFERENCES "utilisateur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "versement" ADD CONSTRAINT "versement_moyen_encaissement_id_fkey" FOREIGN KEY ("moyen_encaissement_id") REFERENCES "moyen_encaissement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "versement" ADD CONSTRAINT "versement_declenche_par_fkey" FOREIGN KEY ("declenche_par") REFERENCES "utilisateur"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "versement_reservation" ADD CONSTRAINT "versement_reservation_versement_id_fkey" FOREIGN KEY ("versement_id") REFERENCES "versement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "versement_reservation" ADD CONSTRAINT "versement_reservation_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification" ADD CONSTRAINT "notification_utilisateur_id_fkey" FOREIGN KEY ("utilisateur_id") REFERENCES "utilisateur"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appareil" ADD CONSTRAINT "appareil_utilisateur_id_fkey" FOREIGN KEY ("utilisateur_id") REFERENCES "utilisateur"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_rafraichissement" ADD CONSTRAINT "session_rafraichissement_utilisateur_id_fkey" FOREIGN KEY ("utilisateur_id") REFERENCES "utilisateur"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cle_idempotence" ADD CONSTRAINT "cle_idempotence_utilisateur_id_fkey" FOREIGN KEY ("utilisateur_id") REFERENCES "utilisateur"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parametre" ADD CONSTRAINT "parametre_modifie_par_fkey" FOREIGN KEY ("modifie_par") REFERENCES "utilisateur"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "journal_audit" ADD CONSTRAINT "journal_audit_acteur_id_fkey" FOREIGN KEY ("acteur_id") REFERENCES "utilisateur"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historique_statut" ADD CONSTRAINT "historique_statut_auteur_id_fkey" FOREIGN KEY ("auteur_id") REFERENCES "utilisateur"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "zone" ADD CONSTRAINT "zone_ville_id_fkey" FOREIGN KEY ("ville_id") REFERENCES "ville"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ─────────────────────────────────────────────────────────────────────────────
-- SQL ajouté à la main : contraintes que Prisma ne sait pas exprimer
-- ─────────────────────────────────────────────────────────────────────────────

-- RG-05 : anti-double réservation. Deux réservations actives d'un même véhicule
-- ne peuvent pas se chevaucher. La plage [date_debut, fin_bloquee) inclut le
-- délai tampon de préparation (RG-02), figé à la création de la réservation.
-- Une insertion en conflit lève l'erreur 23P01, traduite en HTTP 409 par l'API.
ALTER TABLE "reservation"
  ADD CONSTRAINT "reservation_sans_chevauchement"
  EXCLUDE USING gist (
    "vehicule_id" WITH =,
    tstzrange("date_debut", "fin_bloquee", '[)') WITH &&
  )
  WHERE (
    "deleted_at" IS NULL
    AND "statut" IN ('EN_ATTENTE_PAIEMENT', 'EN_ATTENTE_LOUEUR', 'CONFIRMEE', 'EN_COURS', 'EN_LITIGE')
  );

ALTER TABLE "reservation"
  ADD CONSTRAINT "reservation_dates_coherentes" CHECK ("date_fin" > "date_debut" AND "fin_bloquee" >= "date_fin"),
  ADD CONSTRAINT "reservation_montants_positifs" CHECK (
    "nb_jours" >= 1
    AND "montant_location" >= 0 AND "montant_options" >= 0 AND "montant_total" >= 0
    AND "montant_commission" >= 0 AND "montant_loueur" >= 0 AND "caution" >= 0
    AND "montant_total" = "montant_commission" + "montant_loueur"
  );

ALTER TABLE "indisponibilite"
  ADD CONSTRAINT "indisponibilite_dates_coherentes" CHECK ("date_fin" > "date_debut");

ALTER TABLE "tarif"
  ADD CONSTRAINT "tarif_prix_positif" CHECK ("prix_jour" > 0);

ALTER TABLE "paiement"
  ADD CONSTRAINT "paiement_montant_positif" CHECK ("montant" > 0);

ALTER TABLE "remboursement"
  ADD CONSTRAINT "remboursement_montant_positif" CHECK ("montant" > 0);

ALTER TABLE "versement"
  ADD CONSTRAINT "versement_montant_positif" CHECK ("montant" > 0);

-- RG-04 : recherche par rayon autour de la position du véhicule.
-- Les requêtes doivent utiliser exactement la même expression pour profiter de l'index.
CREATE INDEX "vehicule_position_idx" ON "vehicule"
  USING gist ((ST_SetSRID(ST_MakePoint("longitude", "latitude"), 4326)::geography));
