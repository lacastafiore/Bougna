-- Le plafond de la somme retenue vaut aussi pour les réservations déjà prises et pas
-- encore commencées : il ne peut que baisser ce que perd le client. Même calcul que
-- plafonnerRetenue (domaine/annulation.ts), avec les paramètres du moment.
UPDATE "reservation" AS r
SET "plafond_retenue" = CASE
  WHEN j.jours >= r."nb_jours" THEN r."montant_total"
  ELSE ROUND(r."montant_total"::numeric * j.jours / r."nb_jours")::integer
END
FROM (
  SELECT r2."id",
    (SELECT "valeur"::integer FROM "parametre" WHERE "cle" = CASE
      WHEN r2."nb_jours" <= (SELECT "valeur"::integer FROM "parametre" WHERE "cle" = 'annulation.courte_location_jours')
      THEN 'annulation.jours_retenus_max_courte'
      ELSE 'annulation.jours_retenus_max'
    END) AS jours
  FROM "reservation" r2
) AS j
WHERE j."id" = r."id"
  AND r."plafond_retenue" IS NULL
  AND r."statut" IN ('EN_ATTENTE_PAIEMENT', 'EN_ATTENTE_LOUEUR', 'CONFIRMEE');
