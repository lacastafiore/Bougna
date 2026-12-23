# syntax=docker/dockerfile:1
# Images de Bougna en ligne : api, admin, web (application web et HTTPS) et
# preparation (migrations et données de référence). Contexte : racine du dépôt.

FROM node:26-slim AS outils
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && npm install -g pnpm@12.30.1

FROM outils AS dependances
ENV HUSKY=0 CI=1
WORKDIR /depot
# Les dépendances ne sont réinstallées que si l'un de ces fichiers change.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/admin/package.json apps/admin/
COPY apps/mobile/package.json apps/mobile/
COPY packages/shared/package.json packages/shared/
COPY packages/ui/package.json packages/ui/
RUN pnpm install --frozen-lockfile

FROM dependances AS sources
COPY . .
RUN pnpm --filter "./packages/*" build

# --- API ---
FROM sources AS construction-api
# Exigée par prisma.config.ts, même pour générer le client ; aucune base n'est jointe.
ENV DATABASE_URL=postgresql://construction@localhost/construction
RUN pnpm --filter @bougna/api build \
  && pnpm --filter @bougna/api deploy --prod --legacy /sortie \
  && rm -rf /sortie/src /sortie/test /sortie/prisma /sortie/dist \
  && cp -r apps/api/dist /sortie/dist

FROM node:26-slim AS api
ENV NODE_ENV=production
WORKDIR /app
COPY --from=construction-api /sortie ./
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]

# --- Migrations et données de référence, avant chaque démarrage de l'API ---
FROM construction-api AS construction-preparation
RUN pnpm --filter @bougna/api deploy --legacy /preparation \
  && rm -rf /preparation/dist /preparation/test \
  && cp -r apps/api/src/generated /preparation/src/

FROM outils AS preparation
WORKDIR /app
COPY --from=construction-preparation /preparation ./
ENV NODE_ENV=production
USER node
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && node_modules/.bin/tsx prisma/seed.ts"]

# --- Back-office ---
FROM sources AS construction-admin
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL NEXT_SORTIE=standalone NEXT_TELEMETRY_DISABLED=1
RUN test -n "$NEXT_PUBLIC_API_URL" && pnpm --filter @bougna/admin build

FROM node:26-slim AS admin
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3001 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=construction-admin /depot/apps/admin/.next/standalone ./
COPY --from=construction-admin /depot/apps/admin/.next/static ./apps/admin/.next/static
USER node
EXPOSE 3001
CMD ["node", "apps/admin/server.js"]

# --- Application web, servie par Caddy ---
FROM sources AS construction-web
ARG EXPO_PUBLIC_API_URL
ENV EXPO_PUBLIC_API_URL=$EXPO_PUBLIC_API_URL EXPO_NO_TELEMETRY=1
RUN test -n "$EXPO_PUBLIC_API_URL" && pnpm --filter @bougna/mobile build \
  && node infra/production/compresser.mjs apps/mobile/dist

FROM caddy:2-alpine AS web
COPY infra/production/Caddyfile /etc/caddy/Caddyfile
COPY --from=construction-web /depot/apps/mobile/dist /srv/app
