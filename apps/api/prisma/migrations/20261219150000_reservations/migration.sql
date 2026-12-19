-- AlterEnum
ALTER TYPE "StatutReservation" ADD VALUE 'ANNULEE_ADMIN' BEFORE 'REFUSEE';

-- AlterTable
ALTER TABLE "remboursement" ADD COLUMN "tentatives" INTEGER NOT NULL DEFAULT 0;

-- AlterTable : la valeur par défaut ne sert qu'aux réservations déjà présentes
ALTER TABLE "reservation"
  ADD COLUMN "rappel_loueur_le" TIMESTAMPTZ,
  ADD COLUMN "politique_annulation" JSONB NOT NULL DEFAULT
    '[{"delaiMinHeures":48,"remboursementPct":100},{"delaiMinHeures":24,"remboursementPct":50},{"delaiMinHeures":0,"remboursementPct":0}]',
  ADD COLUMN "montant_rembourse" INTEGER,
  ADD COLUMN "part_loueur_annulation" INTEGER;
ALTER TABLE "reservation" ALTER COLUMN "politique_annulation" DROP DEFAULT;

-- SQL ajouté à la main ------------------------------------------------------

-- Numéro des références BGN-AAAA-000123. Une création annulée laisse un trou.
CREATE SEQUENCE "reservation_reference_seq";

ALTER TABLE "reservation" ADD CONSTRAINT "reservation_decompte_annulation_check" CHECK (
  ("montant_rembourse" IS NULL) = ("part_loueur_annulation" IS NULL)
  AND "montant_rembourse" >= 0 AND "part_loueur_annulation" >= 0
  AND "montant_rembourse" + "part_loueur_annulation" <= "montant_total"
);

-- Un seul paiement en cours par réservation : un double envoi ne débite pas deux fois.
CREATE UNIQUE INDEX "paiement_en_cours_key" ON "paiement" ("reservation_id")
  WHERE "statut" IN ('INITIE', 'EN_ATTENTE_CONFIRMATION');

-- Un seul moyen d'encaissement par défaut et par loueur.
CREATE UNIQUE INDEX "moyen_encaissement_defaut_key" ON "moyen_encaissement" ("loueur_id")
  WHERE "est_defaut" AND "deleted_at" IS NULL;
