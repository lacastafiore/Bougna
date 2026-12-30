-- Autre véhicule proposé quand une réservation ne peut pas avoir lieu (version 1.1)
CREATE TYPE "StatutRemplacement" AS ENUM ('OUVERT', 'CHOISI', 'REMBOURSE');
ALTER TYPE "EntiteHistorisee" ADD VALUE 'REMPLACEMENT';

CREATE TABLE "remplacement" (
    "id" UUID NOT NULL,
    "reservation_id" UUID NOT NULL,
    "statut" "StatutRemplacement" NOT NULL DEFAULT 'OUVERT',
    "expire_le" TIMESTAMPTZ NOT NULL,
    "vehicule_propose_id" UUID,
    "nouvelle_reservation_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "remplacement_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "remplacement_reservation_id_key" ON "remplacement"("reservation_id");
CREATE UNIQUE INDEX "remplacement_nouvelle_reservation_id_key" ON "remplacement"("nouvelle_reservation_id");
CREATE INDEX "remplacement_statut_expire_le_idx" ON "remplacement"("statut", "expire_le");
CREATE INDEX "remplacement_vehicule_propose_id_idx" ON "remplacement"("vehicule_propose_id");

ALTER TABLE "remplacement" ADD CONSTRAINT "remplacement_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "remplacement" ADD CONSTRAINT "remplacement_nouvelle_reservation_id_fkey" FOREIGN KEY ("nouvelle_reservation_id") REFERENCES "reservation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "remplacement" ADD CONSTRAINT "remplacement_vehicule_propose_id_fkey" FOREIGN KEY ("vehicule_propose_id") REFERENCES "vehicule"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Écrit à la main : un choix mène toujours à une nouvelle réservation.
ALTER TABLE "remplacement" ADD CONSTRAINT "remplacement_choix_check"
  CHECK (("statut" = 'CHOISI') = ("nouvelle_reservation_id" IS NOT NULL));

INSERT INTO "parametre" ("cle", "valeur", "type", "description", "updated_at")
VALUES
  ('remplacement.delai_minutes', '180', 'ENTIER', 'Temps laissé au client pour choisir un autre véhicule avant son remboursement', now()),
  ('similaires.nombre_max', '5', 'ENTIER', 'Véhicules similaires montrés au plus', now()),
  ('similaires.ecart_prix_pct', '30', 'ENTIER', 'Écart de prix accepté sur la page d''un véhicule qui n''est pas libre (%)', now())
ON CONFLICT DO NOTHING;
