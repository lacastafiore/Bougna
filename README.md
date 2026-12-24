# Bougna

Plateforme de mise en relation client et loueur de véhicules.

Monorepo pnpm : application mobile/web Expo (client + loueur), back-office Next.js, API NestJS.
Le cahier des charges de référence est dans [`docs/`](docs/Bougna_Cahier_des_charges_v1.1.pdf).

## Structure

| Dossier           | Contenu                                                               |
| ----------------- | --------------------------------------------------------------------- |
| `apps/mobile`     | Expo + Expo Router + React Native Web — iOS, Android, Web (port 8081) |
| `apps/admin`      | Back-office Next.js (port 3001)                                       |
| `apps/api`        | API REST NestJS, préfixe `/api/v1` (port 3000)                        |
| `packages/shared` | Types, schémas Zod, énumérations et constantes partagés               |
| `packages/ui`     | Thème et design system (tokens issus des maquettes)                   |
| `infra`           | docker-compose (PostgreSQL + PostGIS, Redis, MinIO), scripts SQL      |

## Prérequis

- [Git](https://git-scm.com/)
- [Node.js](https://nodejs.org/) 20 ou plus (version de référence : `.nvmrc`)
- pnpm via Corepack :
  ```bash
  npm install -g corepack   # inutile avec Node < 25, Corepack y est inclus
  corepack enable
  ```
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (WSL 2 sous Windows)
- Pour tester sur téléphone : l'application Expo Go, ou un émulateur Android / simulateur iOS

## Installation (environ 15 minutes)

```bash
git clone https://github.com/lacastafiore/bougna.git
cd bougna
pnpm install
cp .env.example .env        # PowerShell : Copy-Item .env.example .env
pnpm infra:up               # PostgreSQL + PostGIS, Redis, MinIO
pnpm db:migrate             # crée les tables
pnpm db:seed                # villes, catégories, équipements, paramètres, comptes de test
pnpm db:demo                # facultatif : 12 véhicules de démonstration
```

Vérifier que les services sont prêts : `docker compose -f infra/docker-compose.yml ps` doit montrer
`postgres`, `redis` et `minio` à l'état `healthy`.

## Base de données

Le schéma Prisma est dans [`apps/api/prisma/schema.prisma`](apps/api/prisma/schema.prisma) et les
migrations dans `apps/api/prisma/migrations/`.

| Commande          | Effet                                                                                        |
| ----------------- | -------------------------------------------------------------------------------------------- |
| `pnpm db:migrate` | Applique les migrations ; après une modification du schéma, en crée une nouvelle             |
| `pnpm db:seed`    | Remplit les référentiels et crée les comptes de test (rejouable)                             |
| `pnpm db:demo`    | Ajoute 12 véhicules publiés au compte `loueur@bougna.test` (rejouable, jamais en production) |
| `pnpm db:reset`   | Vide la base et rejoue toutes les migrations (puis relancer le seed et la démonstration)     |
| `pnpm db:studio`  | Ouvre Prisma Studio pour explorer les données                                                |

Le back-office valide les pièces d'identité et les annonces, suit les transactions, verse aux loueurs
et règle les paramètres. Un agent ajouté dans l'écran Agents choisit son mot de passe avec « Première
connexion » ; en développement, le code s'affiche dans la console de l'API.

À la première connexion au back-office, chaque agent associe une application d'authentification (Google
Authenticator, Microsoft Authenticator…) en scannant un QR code, puis garde ses codes de secours. Un code
est ensuite demandé à chaque connexion, en développement aussi. Téléphone perdu : un code de secours, ou
« Téléphone perdu » dans l'écran Agents par un autre administrateur. En dernier recours,
`pnpm admin:secours` efface la double authentification d'un agent depuis le serveur.

Pour aller plus vite en testant le parcours loueur, `pnpm dev:valider` remplace le back-office, avec l'API démarrée : la commande valide les pièces d'identité et les annonces en attente,
puis verse ce qui est dû aux loueurs. Elle ne s'adresse qu'à l'API de cet ordinateur et refuse
`NODE_ENV=production`.

Comptes de test créés par le seed, tous avec le mot de passe `SEED_MOT_DE_PASSE` du `.env` :

| Email                    | Rôle(s)                       |
| ------------------------ | ----------------------------- |
| `client@bougna.test`     | Client                        |
| `loueur@bougna.test`     | Loueur (KYC validé) et client |
| `admin@bougna.test`      | Administrateur                |
| `moderateur@bougna.test` | Modérateur / KYC              |
| `finance@bougna.test`    | Finance                       |

Certaines contraintes sont écrites en SQL dans la migration, car Prisma ne sait pas les exprimer :
anti-double réservation (contrainte d'exclusion), index géographique PostGIS et contrôles de
cohérence des dates et des montants. Le script
[`apps/api/prisma/verifications/contraintes.sql`](apps/api/prisma/verifications/contraintes.sql)
permet de les vérifier.

### Nouvelle installation en production

Sur un serveur, tout se fait avec Docker : voir [`infra/production/README.md`](infra/production/README.md).
Ce qui suit décrit les mêmes étapes sans Docker.

Avec `NODE_ENV=production`, `pnpm db:seed` charge les villes, catégories, équipements et paramètres,
mais ne crée aucun compte de test. Une fois l'API construite (`pnpm build`) :

```bash
pnpm --filter @bougna/api db:deploy
pnpm db:seed
pnpm admin:premier
```

`pnpm admin:premier` demande le nom, l'email, le téléphone et le mot de passe du tout premier
administrateur. À lancer dans un terminal (`docker exec -it` dans un conteneur). Elle refuse dès qu'un
administrateur existe : les agents suivants s'ajoutent dans l'écran Agents, et choisissent leur mot de
passe avec un code reçu par email, d'où une clé Resend obligatoire (voir « Emails »). Prévoir au moins deux
administrateurs : l'un peut aider l'autre s'il perd son téléphone.

## Lancer les applications

| Commande          | Effet                                                     |
| ----------------- | --------------------------------------------------------- |
| `pnpm dev`        | Construit les packages partagés puis lance les trois apps |
| `pnpm dev:api`    | API seule — santé : http://localhost:3000/api/v1/health   |
| `pnpm dev:admin`  | Back-office — http://localhost:3001                       |
| `pnpm dev:mobile` | Expo — `w` pour le web, `s` pour passer à Expo Go         |

L'application mobile a besoin de l'API (`pnpm dev:api`). Le code d'inscription part par
email ; sans clé Resend, il s'affiche dans la console de l'API. Sur un téléphone relié au même réseau Wi-Fi, l'adresse
`localhost` de l'API est remplacée d'elle-même par celle de l'ordinateur ; si l'application ne
répond pas, vérifier que le pare-feu laisse passer les ports 3000 et 8081.

Documentation OpenAPI de l'API : http://localhost:3000/api/docs

### Emails

Les emails partent avec [Resend](https://resend.com) ; les SMS restent simulés. Dans le `.env` :
`RESEND_API_KEY` (clé « Sending access ») et `EMAIL_ESSAIS_AUTORISES`, la liste des adresses qui
reçoivent de vrais emails hors production. Pour toutes les autres, l'email est seulement écrit dans la
console de l'API. Les réponses arrivent à l'email de contact réglé dans les paramètres du back-office.

En production, créer aussi un webhook dans Resend vers `<API>/api/v1/webhooks/email/resend`
(événements `email.bounced`, `email.complained`, `email.suppressed`) et copier son secret dans
`RESEND_WEBHOOK_SECRET` : l'API cesse alors d'écrire aux adresses en erreur.

### Notifications du téléphone (push)

Elles passent par Expo, puis Firebase sur Android. Expo Go ne les reçoit pas : il faut installer une
version d'essai, à refaire seulement quand un module natif, `app.json` ou une icône change. Le code, lui,
arrive toujours de l'ordinateur par `pnpm dev:mobile`. Commandes à lancer depuis `apps/mobile` :

1. `npx eas-cli@latest login`, puis `npx eas-cli@latest init`. L'identifiant du projet va dans
   `app.json`, sous `extra.eas.projectId` (il n'est pas secret).
2. Firebase, Paramètres du projet > Comptes de service : générer une clé privée, la déposer sur
   [expo.dev](https://expo.dev) (projet > Credentials > Android > `ga.bougna.app` > FCM V1 service
   account key), puis supprimer le fichier. Cette clé est secrète.
3. Donner `google-services.json` (hors de git) à EAS :
   `npx eas-cli@latest env:set development --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --visibility secret`
4. `npx eas-cli@latest build --platform android --profile development`, puis ouvrir le lien sur le
   téléphone pour installer l'application.
5. `PUSH_ACTIF=oui` dans le `.env`, et redémarrer l'API.

### Application Android reliée au serveur en ligne

Le profil `essai` de `eas.json` construit une application autonome, reliée à `https://api.bougna.co` :
elle n'a besoin ni de l'ordinateur ni du Wi-Fi. Depuis `apps/mobile`, une fois les étapes 1 à 3
ci-dessus faites :

`npx eas-cli@latest build --platform android --profile essai`

Elle porte le même identifiant que la version de développement et **la remplace** sur le téléphone ; le
lien de l'autre version permet de revenir en arrière. Toute modification de l'application demande une
nouvelle construction ; une modification de l'API, non.

Paiements : au MVP, ils sont simulés et aucun argent ne circule. Le numéro du payeur choisit le
résultat, quelques secondes après la demande : fin en `00` = refusé, `98` = payé sans notification
(confirmé après 3 min), `99` = jamais validé, autre = payé.

Console MinIO : http://localhost:9001 (identifiants `S3_ACCESS_KEY` / `S3_SECRET_KEY` du `.env`).

## Qualité

| Commande                | Effet                                                                  |
| ----------------------- | ---------------------------------------------------------------------- |
| `pnpm lint`             | ESLint sur tout le dépôt                                               |
| `pnpm typecheck`        | Vérification TypeScript (mode strict) par projet                       |
| `pnpm test:integration` | Tests de l'API sur une base PostgreSQL à part (services Docker requis) |
| `pnpm test`             | Tests de tous les projets, avec couverture (minimum 70 %)              |
| `pnpm build`            | Build de tous les projets                                              |
| `pnpm format`           | Formatage Prettier                                                     |
| `pnpm format:check`     | Vérifie le formatage (utilisé par la CI)                               |

Un hook Husky lance ESLint et Prettier sur les fichiers modifiés avant chaque commit, et
commitlint impose les [commits conventionnels](https://www.conventionalcommits.org/fr/)
(`feat:`, `fix:`, `chore:`…). La CI GitHub Actions (`.github/workflows/ci.yml`) rejoue ces
vérifications à chaque Pull Request et à chaque push sur `main` et `develop`.

## Branches

`main` (production, protégée) ← `develop` ← `feature/BGN-xx-description`, fusion par Pull Request.

## Variables d'environnement

Toutes les variables sont documentées dans [`.env.example`](.env.example). Le fichier `.env`
n'est jamais versionné.

## Arrêter les services

```bash
pnpm infra:down
```
