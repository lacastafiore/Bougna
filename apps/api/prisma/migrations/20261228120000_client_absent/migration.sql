-- Plafond de la somme retenue, et client absent au départ (version 1.1)
CREATE TYPE "StatutAbsence" AS ENUM ('DECLAREE', 'CONFIRMEE', 'REFUSEE', 'RETIREE', 'SANS_SUITE');
CREATE TYPE "ReponseAbsence" AS ENUM ('ARRIVE', 'CONTESTE');
ALTER TYPE "EntiteHistorisee" ADD VALUE 'ABSENCE';

-- Vide pour les réservations déjà prises : leurs conditions ne changent pas.
ALTER TABLE "reservation" ADD COLUMN "plafond_retenue" INTEGER;

CREATE TABLE "absence" (
    "id" UUID NOT NULL,
    "reservation_id" UUID NOT NULL,
    "statut" "StatutAbsence" NOT NULL DEFAULT 'DECLAREE',
    "repondre_avant" TIMESTAMPTZ NOT NULL,
    "reponse" "ReponseAbsence",
    "reponse_texte" TEXT,
    "repondue_le" TIMESTAMPTZ,
    "alerte_le" TIMESTAMPTZ,
    "decidee_par" UUID,
    "decidee_le" TIMESTAMPTZ,
    "motif" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "absence_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "absence_reservation_id_idx" ON "absence"("reservation_id");
CREATE INDEX "absence_statut_repondre_avant_idx" ON "absence"("statut", "repondre_avant");

ALTER TABLE "absence" ADD CONSTRAINT "absence_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "absence" ADD CONSTRAINT "absence_decidee_par_fkey" FOREIGN KEY ("decidee_par") REFERENCES "utilisateur"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Écrit à la main : une seule déclaration ouverte par réservation, et une réponse datée.
CREATE UNIQUE INDEX "absence_ouverte_key" ON "absence"("reservation_id") WHERE "statut" = 'DECLAREE';
ALTER TABLE "absence" ADD CONSTRAINT "absence_reponse_check"
  CHECK (("reponse" IS NULL) = ("repondue_le" IS NULL));
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_plafond_retenue_check"
  CHECK ("plafond_retenue" BETWEEN 0 AND "montant_total");

INSERT INTO "parametre" ("cle", "valeur", "type", "description", "updated_at")
VALUES
  ('annulation.jours_retenus_max', '2', 'ENTIER', 'Jours de location retenus au plus quand le client annule tard ou ne vient pas', now()),
  ('annulation.courte_location_jours', '2', 'ENTIER', 'Une location est courte jusqu''à ce nombre de jours', now()),
  ('annulation.jours_retenus_max_courte', '1', 'ENTIER', 'Jours retenus au plus pour une location courte', now()),
  ('absence.declaration_minutes', '120', 'ENTIER', 'Attente après l''heure du départ avant de signaler un client absent', now()),
  ('absence.reponse_minutes', '180', 'ENTIER', 'Temps laissé au client pour répondre à un signalement d''absence', now())
ON CONFLICT DO NOTHING;
