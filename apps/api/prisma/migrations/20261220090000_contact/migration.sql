-- Contact affiché dans l'application. Les réglages sont tous obligatoires : sans ces
-- lignes, une base déjà en service refuserait de démarrer jusqu'au prochain seed.
INSERT INTO "parametre" ("cle", "valeur", "type", "description", "updated_at")
VALUES
  ('contact.telephone', '', 'TEXTE', 'Téléphone de Bougna affiché dans l''application, vide pour ne rien afficher', now()),
  ('contact.email', '', 'TEXTE', 'Email de Bougna affiché dans l''application, vide pour ne rien afficher', now())
ON CONFLICT DO NOTHING;
