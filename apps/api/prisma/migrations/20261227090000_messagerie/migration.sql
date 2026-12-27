-- Messagerie entre le client et le loueur (version 1.1)
ALTER TABLE "reservation" ADD COLUMN "dernier_message_le" TIMESTAMPTZ;

CREATE TABLE "message" (
    "id" UUID NOT NULL,
    "reservation_id" UUID NOT NULL,
    "auteur_id" UUID NOT NULL,
    "texte" TEXT NOT NULL,
    "masque" BOOLEAN NOT NULL DEFAULT false,
    "lu_le" TIMESTAMPTZ,
    "motif_signalement" TEXT,
    "signale_le" TIMESTAMPTZ,
    "suite" TEXT,
    "traite_le" TIMESTAMPTZ,
    "traite_par_id" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "message_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "message_reservation_id_created_at_idx" ON "message"("reservation_id", "created_at");
CREATE INDEX "message_signale_le_idx" ON "message"("signale_le");

ALTER TABLE "message" ADD CONSTRAINT "message_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "message" ADD CONSTRAINT "message_auteur_id_fkey" FOREIGN KEY ("auteur_id") REFERENCES "utilisateur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "message" ADD CONSTRAINT "message_traite_par_id_fkey" FOREIGN KEY ("traite_par_id") REFERENCES "utilisateur"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Écrit à la main : un signalement a toujours un motif, et seul un message signalé se traite.
ALTER TABLE "message" ADD CONSTRAINT "message_signalement_check"
  CHECK (("signale_le" IS NULL) = ("motif_signalement" IS NULL)
    AND ("traite_le" IS NULL) = ("suite" IS NULL)
    AND ("traite_le" IS NULL OR "signale_le" IS NOT NULL));

INSERT INTO "parametre" ("cle", "valeur", "type", "description", "updated_at")
VALUES
  ('messagerie.fermeture_heures', '48', 'ENTIER', 'Heures pour écrire après le retour ou l''annulation', now())
ON CONFLICT DO NOTHING;
