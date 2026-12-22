-- État des lieux contradictoire : points contrôlés, vidange, photos et remarques.
ALTER TABLE "etat_des_lieux"
  ADD COLUMN "prochaine_vidange_km" INTEGER,
  ADD COLUMN "controles" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN "defauts" BOOLEAN,
  ADD COLUMN "remarques_client" TEXT,
  ADD COLUMN "demande_correction" TEXT;

CREATE TABLE "etat_des_lieux_photo" (
    "id" UUID NOT NULL,
    "etat_des_lieux_id" UUID NOT NULL,
    "auteur_id" UUID NOT NULL,
    "cle" TEXT NOT NULL,
    "legende" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "etat_des_lieux_photo_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "etat_des_lieux_photo_etat_des_lieux_id_idx" ON "etat_des_lieux_photo"("etat_des_lieux_id");

ALTER TABLE "etat_des_lieux_photo" ADD CONSTRAINT "etat_des_lieux_photo_etat_des_lieux_id_fkey" FOREIGN KEY ("etat_des_lieux_id") REFERENCES "etat_des_lieux"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "etat_des_lieux_photo" ADD CONSTRAINT "etat_des_lieux_photo_auteur_id_fkey" FOREIGN KEY ("auteur_id") REFERENCES "utilisateur"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Une remise à moitié confirmée l'a été sans contrôle : elle est à refaire.
UPDATE "etat_des_lieux" e
SET "confirme_client_le" = NULL, "confirme_loueur_le" = NULL
FROM "reservation" r
WHERE r."id" = e."reservation_id" AND e."type" = 'DEPART' AND r."statut" = 'CONFIRMEE';

-- Tous les réglages sont obligatoires : une base déjà en service en a besoin pour démarrer.
INSERT INTO "parametre" ("cle", "valeur", "type", "description", "updated_at")
VALUES
  ('etat_des_lieux.photos_max', '12', 'ENTIER', 'Nombre maximum de photos par personne dans un état des lieux', now()),
  ('etat_des_lieux.alerte_vidange_km', '1000', 'ENTIER', 'Alerte à la remise du véhicule quand la prochaine vidange est à moins de N km', now())
ON CONFLICT DO NOTHING;
