-- Vérification manuelle des contraintes ajoutées à la main dans la migration init.
-- Prérequis : base migrée et seedée (pnpm --filter @bougna/api db:seed).
-- Tout se passe dans une transaction annulée : aucune donnée n'est conservée.
--
-- Lancer depuis la racine du dépôt :
--   docker compose --env-file .env -f infra/docker-compose.yml exec -T postgres \
--     psql -U bougna -d bougna < apps/api/prisma/verifications/contraintes.sql
--
-- Résultat attendu : refus aux cas 1, 2 et 5 ; « OK accepté » aux cas 3 et 4 ;
-- « Index Scan using vehicule_position_idx » au cas 6.

BEGIN;

INSERT INTO vehicule (id, loueur_id, categorie_id, marque, modele, annee, immatriculation, boite, carburant, nb_places, nb_portes, ville_id, latitude, longitude, updated_at)
SELECT 'aaaaaaaa-0000-0000-0000-000000000001', u.id, c.id, 'Toyota', 'RAV4', 2022, 'TEST-001', 'AUTOMATIQUE', 'ESSENCE', 5, 5, v.id, 0.4162, 9.4673, now()
FROM utilisateur u, categorie c, ville v
WHERE u.email = 'loueur@bougna.test' AND c.code = 'SUV' AND v.nom = 'Libreville';

CREATE TEMP TABLE comptes AS
SELECT (SELECT id FROM utilisateur WHERE email = 'client@bougna.test') AS client,
       (SELECT id FROM utilisateur WHERE email = 'loueur@bougna.test') AS loueur;

-- Réservation de référence : du 10 janvier 9 h au 12 janvier 9 h (UTC), tampon 2 h.
INSERT INTO reservation (id, reference, vehicule_id, client_id, loueur_id, date_debut, date_fin, fin_bloquee, lieu_prise, lieu_retour, nb_jours, montant_location, montant_total, taux_commission, montant_commission, montant_loueur, mode_reservation, statut, updated_at)
SELECT gen_random_uuid(), 'T-1', 'aaaaaaaa-0000-0000-0000-000000000001', client, loueur, '2027-01-10 09:00Z', '2027-01-12 09:00Z', '2027-01-12 11:00Z', 'L', 'L', 2, 90000, 90000, 15, 13500, 76500, 'INSTANTANEE', 'CONFIRMEE', now()
FROM comptes;

SAVEPOINT depart;

\echo '--- 1. Chevauchement direct (attendu : refus, exclusion)'
INSERT INTO reservation (id, reference, vehicule_id, client_id, loueur_id, date_debut, date_fin, fin_bloquee, lieu_prise, lieu_retour, nb_jours, montant_location, montant_total, taux_commission, montant_commission, montant_loueur, mode_reservation, statut, updated_at)
SELECT gen_random_uuid(), 'T-2', 'aaaaaaaa-0000-0000-0000-000000000001', client, loueur, '2027-01-11 09:00Z', '2027-01-13 09:00Z', '2027-01-13 11:00Z', 'L', 'L', 2, 90000, 90000, 15, 13500, 76500, 'INSTANTANEE', 'EN_ATTENTE_PAIEMENT', now()
FROM comptes;
ROLLBACK TO depart;

\echo '--- 2. Début 1 h après la fin, dans le tampon (attendu : refus, exclusion)'
INSERT INTO reservation (id, reference, vehicule_id, client_id, loueur_id, date_debut, date_fin, fin_bloquee, lieu_prise, lieu_retour, nb_jours, montant_location, montant_total, taux_commission, montant_commission, montant_loueur, mode_reservation, statut, updated_at)
SELECT gen_random_uuid(), 'T-3', 'aaaaaaaa-0000-0000-0000-000000000001', client, loueur, '2027-01-12 10:00Z', '2027-01-13 10:00Z', '2027-01-13 12:00Z', 'L', 'L', 1, 45000, 45000, 15, 6750, 38250, 'INSTANTANEE', 'EN_ATTENTE_PAIEMENT', now()
FROM comptes;
ROLLBACK TO depart;

\echo '--- 3. Début pile à la fin du tampon (attendu : accepté)'
INSERT INTO reservation (id, reference, vehicule_id, client_id, loueur_id, date_debut, date_fin, fin_bloquee, lieu_prise, lieu_retour, nb_jours, montant_location, montant_total, taux_commission, montant_commission, montant_loueur, mode_reservation, statut, updated_at)
SELECT gen_random_uuid(), 'T-4', 'aaaaaaaa-0000-0000-0000-000000000001', client, loueur, '2027-01-12 11:00Z', '2027-01-13 11:00Z', '2027-01-13 13:00Z', 'L', 'L', 1, 45000, 45000, 15, 6750, 38250, 'INSTANTANEE', 'EN_ATTENTE_PAIEMENT', now()
FROM comptes;
\echo 'OK accepté'
ROLLBACK TO depart;

\echo '--- 4. Même période, réservation de référence expirée (attendu : accepté)'
UPDATE reservation SET statut = 'EXPIREE' WHERE reference = 'T-1';
INSERT INTO reservation (id, reference, vehicule_id, client_id, loueur_id, date_debut, date_fin, fin_bloquee, lieu_prise, lieu_retour, nb_jours, montant_location, montant_total, taux_commission, montant_commission, montant_loueur, mode_reservation, statut, updated_at)
SELECT gen_random_uuid(), 'T-5', 'aaaaaaaa-0000-0000-0000-000000000001', client, loueur, '2027-01-10 09:00Z', '2027-01-12 09:00Z', '2027-01-12 11:00Z', 'L', 'L', 2, 90000, 90000, 15, 13500, 76500, 'INSTANTANEE', 'EN_ATTENTE_PAIEMENT', now()
FROM comptes;
\echo 'OK accepté'
ROLLBACK TO depart;

\echo '--- 5. Total différent de commission + part loueur (attendu : refus, CHECK)'
INSERT INTO reservation (id, reference, vehicule_id, client_id, loueur_id, date_debut, date_fin, fin_bloquee, lieu_prise, lieu_retour, nb_jours, montant_location, montant_total, taux_commission, montant_commission, montant_loueur, mode_reservation, statut, updated_at)
SELECT gen_random_uuid(), 'T-6', 'aaaaaaaa-0000-0000-0000-000000000001', client, loueur, '2027-02-10 09:00Z', '2027-02-12 09:00Z', '2027-02-12 11:00Z', 'L', 'L', 2, 90000, 90000, 15, 13500, 70000, 'INSTANTANEE', 'CONFIRMEE', now()
FROM comptes;
ROLLBACK TO depart;

\echo '--- 6. Recherche à 10 km autour de Libreville (attendu : index PostGIS utilisé)'
SET LOCAL enable_seqscan = off;
EXPLAIN (COSTS OFF)
SELECT id FROM vehicule
WHERE ST_DWithin(
  ST_SetSRID(ST_MakePoint(longitude, latitude), 4326)::geography,
  ST_SetSRID(ST_MakePoint(9.45, 0.40), 4326)::geography,
  10000
);

ROLLBACK;
