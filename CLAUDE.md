# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Bougna is a platform connecting customers with vehicle rental providers ("Plateforme de mise en relation client et loueur de véhicules"). The project is written and discussed in French.

## Commands

Run from the repo root (see `README.md` for first-time setup: `pnpm install`, `cp .env.example .env`, `pnpm infra:up`).

- `pnpm infra:up` / `pnpm infra:down` — Docker services from `infra/docker-compose.yml` (PostGIS, Redis, MinIO); needs a root `.env`.
- `pnpm dev` (all apps) or `pnpm dev:api` | `dev:admin` | `dev:mobile` — each first builds `packages/*`.
- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm format:check` — the same steps CI runs (`.github/workflows/ci.yml`).
- One project only: `pnpm --filter @bougna/api <script>` (also `@bougna/admin`, `@bougna/mobile`, `@bougna/shared`, `@bougna/ui`).
- No test runner yet: Vitest arrives with the domain services (ÉTAPE 3).

Ports: API 3000 (`/api/v1`, Swagger at `/api/docs`), admin 3001, Expo web 8081.

## Architecture notes

- Workspace packages (`@bougna/shared`, `@bougna/ui`) compile to CommonJS in `dist/`. Their `exports` carry a custom `@bougna/source` condition pointing at `src/index.ts`; every app tsconfig sets `customConditions` to include it, so `typecheck` reads sources directly while runtime (Nest, Next, Metro) uses `dist/`. After changing a package, rebuild it (or run its `dev` watcher) before running an app.
- TypeScript is pinned to `~6.0` because typescript-eslint does not support TS 7 yet. TS 6 defaults `types` to `[]`: add `"types": ["node"]` (or others) explicitly where Node globals are needed.
- `apps/api` loads the root `.env` itself (`src/config/env.ts`) and validates it with Zod; add new variables there and in `.env.example`. ESLint's `consistent-type-imports` is disabled in the API because Nest DI needs value imports for decorator metadata.
- `apps/mobile` uses Expo Router with routes in `src/app/`; `apps/admin` uses the Next.js App Router in `src/app/`.
- pnpm 12 blocks dependency build scripts by default; approve or deny them with `pnpm approve-builds` (recorded under `allowBuilds` in `pnpm-workspace.yaml`).
- Local S3 uses the archived `bitnamilegacy/minio` image because MinIO no longer publishes official Docker images; buckets are created from `MINIO_DEFAULT_BUCKETS`.
- Git hooks (Husky): lint-staged on pre-commit, commitlint (conventional commits) on commit-msg.

## Toolchain (Windows dev machine)

- Shell: PowerShell on Windows 11. Git is installed.
- Node.js 26 LTS (project requirement: Node 20+).
- Package manager: **pnpm** (12.x), provided through Corepack. Corepack is no longer bundled with Node 25+, so it was installed with `npm install -g corepack`; its shims (`pnpm`, `yarn`) live in `%APPDATA%\npm`. Use pnpm, not npm or yarn, for project dependencies.
- Docker Desktop (with WSL 2) is installed for containerized services.

## Décisions d'architecture (section 23, figées)

- Monorepo pnpm : apps/mobile (Expo + Expo Router + React Native Web, client + loueur), apps/admin (Next.js), apps/api (NestJS), packages/shared (types, schémas Zod, enums de statuts), packages/ui (thème/design system), infra (docker-compose, migrations).
- PostgreSQL + PostGIS, Prisma, Redis, MinIO en local. TanStack Query + Zustand côté front.
- TypeScript strict, ESLint + Prettier, Husky/lint-staged, commits conventionnels.
- PayPal, caution en séquestre, multi-agences, anglais/multi-devises : hors périmètre (V2).
- Périmètre : MVP de la section 21 uniquement (Airtel Money / Moov Money, versement déclenché manuellement par l'admin).

## Règles non négociables

- Montants en entiers XAF ; dates en UTC (timestamptz), affichage Africa/Libreville.
- Le serveur recalcule toujours le prix (10.2) ; jamais confiance au montant client.
- Règles RG-01 à RG-06 et 10.1 à 10.6 implémentées dans des services purs et testés unitairement (prix, jours facturés par tranche de 24 h avec tolérance, commission, chevauchement + tampon, annulation, éligibilité).
- Machines à états backend (section 11) avec historisation de chaque transition ; seules les transitions listées sont autorisées.
- Anti-double réservation : contrainte d'exclusion PostgreSQL sur plage de dates par véhicule ; expiration à 15 min ; HTTP 409 en conflit.
- Paiement : interface PaymentProvider (initier, vérifier, rembourser, verser) + adaptateur MOCK complet (sandbox simulée) ; webhooks signés et idempotents ; statut final jamais fixé par le client ; en-tête Idempotency-Key obligatoire sur réservation/paiement/remboursement ; job de polling après 3 min.
- API REST /api/v1, OpenAPI généré, erreurs { code, message, details, traceId }, pagination ?page&limit (max 50), guards par rôle + vérification de propriété (section 13), rate limiting sur auth/OTP/recherche.
- Paramètres métier lus depuis la table parametre (pas de constantes en dur).
- i18n dès le départ (français), états loading/vide/erreur/hors-ligne sur chaque écran.
- Aucun secret dans le code ; .env.example documenté.

## Méthode de travail

Procède par étapes et arrête-toi à la fin de chacune pour validation. Ne passe pas à l'étape suivante sans mon accord.

ÉTAPE 0 — Revue : liste en moins de 15 lignes les incohérences ou zones floues du cahier des charges qui bloquent le MVP, et tes hypothèses.
ÉTAPE 1 — Socle : arborescence du monorepo, configuration (tsconfig strict, lint, CI GitHub Actions), docker-compose, README (installation < 30 min).
ÉTAPE 2 — Données : schéma Prisma du MVP (section 12) + migration PostGIS/contrainte d'exclusion + seed (villes, catégories, équipements, un compte par rôle).
ÉTAPE 3 — Domaine : packages/shared (enums, Zod) + services purs (prix, commission, chevauchement, annulation) avec tests Vitest/Jest, couverture ≥ 70 %.
ÉTAPE 4 — API : modules auth (OTP SMS mocké), users/kyc, vehicles, search, bookings (machine à états), payments (mock + webhook), payouts manuels, notifications (journalisées).
ÉTAPE 5 — Mobile : thème/tokens (#1B2A4A, #E8752C), écrans CLI-01 à CLI-06 puis LOU-02/03/04, GEN-01/02.
ÉTAPE 6 — Admin web : ADM-01 à ADM-05.

## Format de réponse

Pour chaque étape : 1) plan court, 2) arborescence des fichiers créés/modifiés, 3) code complet (pas de "..."), 4) commandes pour lancer et tester, 5) points à valider.

## Arbitrages validés (ÉTAPE 0)

- Charte : suivre les maquettes (`docs/maquettes/`) — bleu #1E6FE0, encre #241E1C, polices Manrope (titres) et Inter (texte) — plutôt que #1B2A4A / #E8752C.
- Écrans sans maquette (GEN-01, GEN-02, LOU-07, ADM-05) : construits avec le design system ; correspondance écran ↔ identifiant établie par nous.
- KYC : la pièce d'identité valide le KYC du loueur ; carte grise, assurance, visite technique et carte d'extincteur sont des documents du véhicule, exigés avant soumission de l'annonce.
- Paiement : seul l'adaptateur MOCK au MVP ; remboursements via la même interface PaymentProvider.
- Annulation : pas de frais de service ; entre 48 h et 24 h, 50 % remboursés au client, les 50 % restants répartis 85 % loueur / 15 % Bougna.
- Jours facturés à la réservation = ceil(heures / 24) ; la tolérance d'1 h ne joue qu'à la restitution ; pas de frais de retard au MVP.
- Auth : OTP SMS à l'inscription et pour la réinitialisation ; connexion par téléphone ou email + mot de passe ; 2FA back-office reportée en V1.1.
- Rôles : uniquement via `utilisateur_role` (un compte peut être client et loueur) ; rôles back-office au MVP : ADMIN, MODERATEUR, FINANCE.
- Recherche : par ville de référence ou par rayon PostGIS autour de la position du véhicule.
- Tarifs : le service de prix gère BASE / SAISON / WEEKEND, mais seul le tarif de base est saisissable au MVP.
- Modifier une annonce publiée ne la renvoie pas en modération au MVP.
- Écrans des maquettes hors MVP (litiges, notifications, graphiques de revenus) : non développés au MVP.
- Git : branche `develop`, branches `feature/BGN-xx-…`, commits conventionnels.

## Références

- Le cahier des charges est dans `docs/Bougna_Cahier_des_charges_v1.1.pdf` et fait foi. Relis-le avant chaque étape.
- En cas d'ambiguïté ou de contradiction, la signaler à l'utilisateur avant de coder.
