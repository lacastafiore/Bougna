-- Exécuté une seule fois, à la création du volume PostgreSQL.
-- postgis : recherche géographique (RG-04).
-- btree_gist : contrainte d'exclusion anti-double réservation (RG-05).
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS btree_gist;
