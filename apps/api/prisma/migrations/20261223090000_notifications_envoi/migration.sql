-- File d'envoi : une notification est à envoyer tant que prochain_essai_le est rempli.
-- Les anciennes restent à NULL : elles ne repartent pas.
ALTER TABLE "notification"
  ADD COLUMN "tentatives" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "prochain_essai_le" TIMESTAMPTZ;

CREATE INDEX "notification_statut_envoi_prochain_essai_le_idx"
  ON "notification"("statut_envoi", "prochain_essai_le");

-- Rappels de départ et de retour (section 16).
ALTER TABLE "reservation"
  ADD COLUMN "rappel_depart_le" TIMESTAMPTZ,
  ADD COLUMN "rappel_retour_le" TIMESTAMPTZ;

CREATE INDEX "reservation_statut_date_debut_idx" ON "reservation"("statut", "date_debut");
CREATE INDEX "reservation_statut_date_fin_idx" ON "reservation"("statut", "date_fin");

INSERT INTO "parametre" ("cle", "valeur", "type", "description", "updated_at")
VALUES
  ('rappel.depart_minutes', '[1440,120]', 'JSON', 'Rappels avant le départ, au client et au loueur : J-1 et H-2 (section 16)', now()),
  ('rappel.retour_minutes', '[120]', 'JSON', 'Rappels avant le retour, au client et au loueur : H-2 (section 16)', now())
ON CONFLICT DO NOTHING;
