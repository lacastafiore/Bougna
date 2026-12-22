-- Un compte supprimé alors qu'il était averti retrouve ses avertissements s'il revient.
ALTER TABLE "utilisateur"
  ADD COLUMN "empreinte_telephone" TEXT,
  ADD COLUMN "empreinte_email" TEXT,
  ADD COLUMN "compte_suivant_id" UUID;

CREATE INDEX "utilisateur_empreinte_telephone_idx" ON "utilisateur"("empreinte_telephone");
CREATE INDEX "utilisateur_empreinte_email_idx" ON "utilisateur"("empreinte_email");
CREATE INDEX "utilisateur_compte_suivant_id_idx" ON "utilisateur"("compte_suivant_id");

ALTER TABLE "utilisateur" ADD CONSTRAINT "utilisateur_compte_suivant_id_fkey" FOREIGN KEY ("compte_suivant_id") REFERENCES "utilisateur"("id") ON DELETE SET NULL ON UPDATE CASCADE;
