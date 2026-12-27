-- Avis et notes (10.6)
CREATE TYPE "StatutAvis" AS ENUM ('EN_ATTENTE', 'PUBLIE', 'REJETE');
ALTER TYPE "EntiteHistorisee" ADD VALUE 'AVIS';
ALTER TYPE "EntiteHistorisee" ADD VALUE 'REPONSE_AVIS';

ALTER TABLE "utilisateur" ADD COLUMN "note_client" DECIMAL(3,2),
ADD COLUMN "nb_avis_client" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "loueur_profil" ADD COLUMN "nb_avis" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "vehicule" ADD COLUMN "nb_avis" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "reservation" ADD COLUMN "invitation_avis_le" TIMESTAMPTZ;

CREATE TABLE "avis" (
    "id" UUID NOT NULL,
    "reservation_id" UUID NOT NULL,
    "auteur_id" UUID NOT NULL,
    "cible_id" UUID NOT NULL,
    "vehicule_id" UUID,
    "note_vehicule" INTEGER,
    "note" INTEGER NOT NULL,
    "commentaire" TEXT,
    "statut" "StatutAvis",
    "motif_rejet" TEXT,
    "modere_le" TIMESTAMPTZ,
    "modifie_le" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "visible_le" TIMESTAMPTZ,
    "reponse" TEXT,
    "reponse_statut" "StatutAvis",
    "reponse_motif_rejet" TEXT,
    "reponse_le" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "avis_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "avis_reservation_id_auteur_id_key" ON "avis"("reservation_id", "auteur_id");
CREATE INDEX "avis_vehicule_id_visible_le_idx" ON "avis"("vehicule_id", "visible_le");
CREATE INDEX "avis_cible_id_visible_le_idx" ON "avis"("cible_id", "visible_le");
CREATE INDEX "avis_statut_idx" ON "avis"("statut");
CREATE INDEX "avis_reponse_statut_idx" ON "avis"("reponse_statut");

ALTER TABLE "avis" ADD CONSTRAINT "avis_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "avis" ADD CONSTRAINT "avis_auteur_id_fkey" FOREIGN KEY ("auteur_id") REFERENCES "utilisateur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "avis" ADD CONSTRAINT "avis_cible_id_fkey" FOREIGN KEY ("cible_id") REFERENCES "utilisateur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "avis" ADD CONSTRAINT "avis_vehicule_id_fkey" FOREIGN KEY ("vehicule_id") REFERENCES "vehicule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Écrit à la main : notes de 1 à 5, note du véhicule donnée par le client seulement,
-- un texte a toujours un statut de modération, un rejet toujours un motif.
ALTER TABLE "avis" ADD CONSTRAINT "avis_notes_check"
  CHECK ("note" BETWEEN 1 AND 5 AND ("note_vehicule" IS NULL OR "note_vehicule" BETWEEN 1 AND 5));
ALTER TABLE "avis" ADD CONSTRAINT "avis_vehicule_check"
  CHECK (("vehicule_id" IS NULL) = ("note_vehicule" IS NULL));
ALTER TABLE "avis" ADD CONSTRAINT "avis_commentaire_check"
  CHECK (("commentaire" IS NULL) = ("statut" IS NULL)
    AND (COALESCE("statut" = 'REJETE', FALSE)) = ("motif_rejet" IS NOT NULL));
ALTER TABLE "avis" ADD CONSTRAINT "avis_reponse_check"
  CHECK (("reponse" IS NULL) = ("reponse_statut" IS NULL)
    AND ("reponse" IS NULL) = ("reponse_le" IS NULL)
    AND (COALESCE("reponse_statut" = 'REJETE', FALSE)) = ("reponse_motif_rejet" IS NOT NULL));

INSERT INTO "parametre" ("cle", "valeur", "type", "description", "updated_at")
VALUES
  ('avis.delai_jours', '14', 'ENTIER', 'Jours pour donner un avis après la restitution (10.6)', now()),
  ('avis.modification_minutes', '5', 'ENTIER', 'Minutes pendant lesquelles l''auteur peut modifier son avis', now()),
  ('avis.ouverture_sans_retour_heures', '24', 'ENTIER', 'Heures après la fin prévue pour donner un avis si le retour n''est pas confirmé', now()),
  ('avis.invitation_heures', '24', 'ENTIER', 'Heures entre la restitution et l''invitation à donner un avis (section 16)', now())
ON CONFLICT DO NOTHING;

-- Décision du 2026-12-24 : une seule bonne location retire un avertissement. Une valeur
-- déjà changée par un administrateur est gardée.
UPDATE "parametre" SET "valeur" = '1', "updated_at" = now()
WHERE "cle" = 'sanction.locations_pour_retrait' AND "valeur" = '3';
