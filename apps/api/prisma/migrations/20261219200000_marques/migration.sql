-- CreateTable
CREATE TABLE "marque" (
    "id" UUID NOT NULL,
    "nom" TEXT NOT NULL,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,
    "deleted_at" TIMESTAMPTZ,

    CONSTRAINT "marque_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "marque_nom_key" ON "marque"("nom");

-- SQL ajouté à la main ------------------------------------------------------

-- « toyota » et « Toyota » sont la même marque.
CREATE UNIQUE INDEX "marque_nom_minuscule_key" ON "marque" (lower("nom"));

-- Liste de départ, posée une seule fois : le back-office la fait évoluer ensuite,
-- et relancer le seed ne doit pas rétablir une marque renommée.
INSERT INTO "marque" ("id", "nom", "updated_at")
SELECT gen_random_uuid(), nom, now()
FROM unnest(ARRAY[
  'Audi', 'BMW', 'BYD', 'Changan', 'Chery', 'Chevrolet', 'Citroën', 'Dacia', 'Daihatsu',
  'Dodge', 'Fiat', 'Ford', 'Foton', 'Geely', 'GMC', 'Great Wall', 'Haval', 'Hino', 'Honda',
  'Hyundai', 'Infiniti', 'Isuzu', 'Iveco', 'JAC', 'Jaguar', 'Jeep', 'Jetour', 'Kia',
  'Land Rover', 'Lexus', 'Mahindra', 'Mazda', 'Mercedes-Benz', 'MG', 'Mini', 'Mitsubishi',
  'Nissan', 'Opel', 'Peugeot', 'Porsche', 'Renault', 'Seat', 'Skoda', 'SsangYong', 'Subaru',
  'Suzuki', 'Tata', 'Toyota', 'Volkswagen', 'Volvo'
]) AS nom;

-- Les marques déjà saisies : rattachées à la liste sans tenir compte des majuscules
-- ni des espaces, et ajoutées si elles n'y sont pas.
UPDATE "vehicule" SET "marque" = regexp_replace(btrim("marque"), '\s+', ' ', 'g')
WHERE "marque" <> regexp_replace(btrim("marque"), '\s+', ' ', 'g');
INSERT INTO "marque" ("id", "nom", "updated_at")
SELECT gen_random_uuid(), nom, now()
FROM (SELECT DISTINCT ON (lower("marque")) "marque" AS nom FROM "vehicule" ORDER BY lower("marque"), "created_at") AS saisies
ON CONFLICT DO NOTHING;
UPDATE "vehicule" v SET "marque" = m."nom"
FROM "marque" m
WHERE lower(v."marque") = lower(m."nom") AND v."marque" <> m."nom";

-- AddForeignKey : renommer une marque corrige toutes ses annonces.
ALTER TABLE "vehicule" ADD CONSTRAINT "vehicule_marque_fkey" FOREIGN KEY ("marque") REFERENCES "marque"("nom") ON DELETE RESTRICT ON UPDATE CASCADE;
