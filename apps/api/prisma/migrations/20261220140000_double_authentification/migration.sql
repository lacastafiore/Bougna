-- AlterTable : les sessions déjà ouvertes devront saisir un code pour le back-office.
ALTER TABLE "session_rafraichissement" ADD COLUMN     "double_authentification" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "double_authentification" (
    "utilisateur_id" UUID NOT NULL,
    "secret_chiffre" TEXT,
    "secret_en_attente" TEXT,
    "active_le" TIMESTAMPTZ,
    "dernier_pas" INTEGER NOT NULL DEFAULT 0,
    "codes_secours" TEXT[],
    "echecs" INTEGER NOT NULL DEFAULT 0,
    "bloque_jusqua" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "double_authentification_pkey" PRIMARY KEY ("utilisateur_id")
);

-- AddForeignKey
ALTER TABLE "double_authentification" ADD CONSTRAINT "double_authentification_utilisateur_id_fkey" FOREIGN KEY ("utilisateur_id") REFERENCES "utilisateur"("id") ON DELETE CASCADE ON UPDATE CASCADE;
