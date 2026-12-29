-- Rappels d'expiration à J-7 et J-1, sauf si l'administrateur a déjà changé la liste.
UPDATE "parametre" SET "valeur" = '[30,15,7,1]', "updated_at" = CURRENT_TIMESTAMP
WHERE "cle" = 'kyc.alertes_expiration_jours' AND replace("valeur", ' ', '') = '[30,15]';

-- « 1 jour », « 15 jours » : le reste d'un texte modifié au back-office est gardé.
UPDATE "modele_notification" SET "contenu" = replace("contenu", '{jours} jours', '{delai}'), "updated_at" = CURRENT_TIMESTAMP
WHERE "evenement" IN ('IDENTITE_BIENTOT_EXPIREE', 'DOCUMENT_VEHICULE_BIENTOT_EXPIRE');
