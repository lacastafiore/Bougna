-- Litiges et sanctions : Bougna garde une trace et sert de médiateur, sans effet sur l'argent.
CREATE TYPE "MotifLitige" AS ENUM ('DEGAT', 'PANNE', 'NON_CONFORME', 'RETARD', 'CAUTION', 'COMPORTEMENT', 'AUTRE');
CREATE TYPE "StatutLitige" AS ENUM ('OUVERT', 'CLOS');
CREATE TYPE "IssueLitige" AS ENUM ('ACCORD', 'SANS_ACCORD');
CREATE TYPE "TypeSanction" AS ENUM ('AVERTISSEMENT', 'SUSPENSION', 'EXCLUSION');
ALTER TYPE "EntiteHistorisee" ADD VALUE 'LITIGE';

CREATE TABLE "litige" (
    "id" UUID NOT NULL,
    "reservation_id" UUID NOT NULL,
    "auteur_id" UUID NOT NULL,
    "motif" "MotifLitige" NOT NULL,
    "statut" "StatutLitige" NOT NULL DEFAULT 'OUVERT',
    "issue" "IssueLitige",
    "conclusion" TEXT,
    "clos_le" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "litige_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "litige_message" (
    "id" UUID NOT NULL,
    "litige_id" UUID NOT NULL,
    "auteur_id" UUID NOT NULL,
    "texte" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "litige_message_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "litige_photo" (
    "id" UUID NOT NULL,
    "litige_id" UUID NOT NULL,
    "auteur_id" UUID NOT NULL,
    "cle" TEXT NOT NULL,
    "legende" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "litige_photo_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "sanction" (
    "id" UUID NOT NULL,
    "litige_id" UUID NOT NULL,
    "utilisateur_id" UUID NOT NULL,
    "type" "TypeSanction" NOT NULL,
    "motif" TEXT NOT NULL,
    "fin_le" TIMESTAMPTZ,
    "agent_id" UUID NOT NULL,
    "levee_le" TIMESTAMPTZ,
    "levee_par_id" UUID,
    "motif_levee" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "sanction_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "litige_reservation_id_idx" ON "litige"("reservation_id");
CREATE INDEX "litige_statut_created_at_idx" ON "litige"("statut", "created_at");
CREATE INDEX "litige_message_litige_id_idx" ON "litige_message"("litige_id");
CREATE INDEX "litige_photo_litige_id_idx" ON "litige_photo"("litige_id");
CREATE INDEX "sanction_utilisateur_id_idx" ON "sanction"("utilisateur_id");
CREATE INDEX "sanction_litige_id_idx" ON "sanction"("litige_id");

ALTER TABLE "litige" ADD CONSTRAINT "litige_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "litige" ADD CONSTRAINT "litige_auteur_id_fkey" FOREIGN KEY ("auteur_id") REFERENCES "utilisateur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "litige_message" ADD CONSTRAINT "litige_message_litige_id_fkey" FOREIGN KEY ("litige_id") REFERENCES "litige"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "litige_message" ADD CONSTRAINT "litige_message_auteur_id_fkey" FOREIGN KEY ("auteur_id") REFERENCES "utilisateur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "litige_photo" ADD CONSTRAINT "litige_photo_litige_id_fkey" FOREIGN KEY ("litige_id") REFERENCES "litige"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "litige_photo" ADD CONSTRAINT "litige_photo_auteur_id_fkey" FOREIGN KEY ("auteur_id") REFERENCES "utilisateur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sanction" ADD CONSTRAINT "sanction_litige_id_fkey" FOREIGN KEY ("litige_id") REFERENCES "litige"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sanction" ADD CONSTRAINT "sanction_utilisateur_id_fkey" FOREIGN KEY ("utilisateur_id") REFERENCES "utilisateur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sanction" ADD CONSTRAINT "sanction_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "utilisateur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sanction" ADD CONSTRAINT "sanction_levee_par_id_fkey" FOREIGN KEY ("levee_par_id") REFERENCES "utilisateur"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Écrit à la main : une clôture a toujours une issue, une suspension toujours une fin.
ALTER TABLE "litige" ADD CONSTRAINT "litige_cloture_check"
  CHECK (("statut" = 'CLOS') = ("issue" IS NOT NULL AND "conclusion" IS NOT NULL AND "clos_le" IS NOT NULL));
ALTER TABLE "sanction" ADD CONSTRAINT "sanction_fin_check"
  CHECK (("type" = 'SUSPENSION') = ("fin_le" IS NOT NULL));
