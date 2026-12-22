-- Avertissements : retirés après de bonnes locations, ou suspension du compte au-delà du seuil.
INSERT INTO "parametre" ("cle", "valeur", "type", "description", "updated_at")
VALUES
  ('sanction.avertissements_avant_suspension', '3', 'ENTIER', 'Avertissements en cours entraînant la suspension automatique du compte', now()),
  ('sanction.locations_pour_retrait', '3', 'ENTIER', 'Locations terminées sans litige qui retirent un avertissement', now())
ON CONFLICT DO NOTHING;

-- Écrit à la main : une suspension sans date de fin est automatique et dure jusqu'à sa levée.
ALTER TABLE "sanction" DROP CONSTRAINT "sanction_fin_check";
ALTER TABLE "sanction" ADD CONSTRAINT "sanction_fin_check"
  CHECK ("type" = 'SUSPENSION' OR "fin_le" IS NULL);

-- Le seed n'écrase pas un modèle déjà présent.
UPDATE "modele_notification"
SET "contenu" = 'Bonjour {prenom}, vous recevez un avertissement après le litige de la location {reference}. Motif : {motif}. Vous en avez {nombre} : à {seuil}, votre compte est suspendu. Pour en parler, contactez Bougna depuis votre profil.',
    "updated_at" = now()
WHERE "evenement" = 'SANCTION_AVERTISSEMENT';
