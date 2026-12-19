-- CreateEnum
CREATE TYPE "OrigineSuspension" AS ENUM ('LOUEUR', 'SYSTEME', 'BOUGNA');

-- AlterTable
ALTER TABLE "vehicule" ADD COLUMN "origine_suspension" "OrigineSuspension";

-- DropIndex
DROP INDEX "vehicule_immatriculation_key";

-- SQL ajouté à la main ------------------------------------------------------

-- Une immatriculation n'a qu'une annonce active. Un brouillon ne réserve pas la
-- plaque d'un autre, et une annonce archivée n'empêche pas d'en créer une nouvelle.
-- Les espaces et tirets sont ignorés.
CREATE UNIQUE INDEX "vehicule_immatriculation_active_key"
  ON "vehicule" (regexp_replace("immatriculation", '[^A-Z0-9]', '', 'g'))
  WHERE "statut" IN ('EN_MODERATION', 'PUBLIEE', 'SUSPENDUE') AND "deleted_at" IS NULL;

UPDATE "vehicule" SET "origine_suspension" = 'BOUGNA' WHERE "statut" = 'SUSPENDUE';

ALTER TABLE "vehicule" ADD CONSTRAINT "vehicule_origine_suspension_check"
  CHECK (("statut" = 'SUSPENDUE') = ("origine_suspension" IS NOT NULL));
