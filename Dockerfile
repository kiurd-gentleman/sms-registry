# SMS Registry: production image (D-137).
# Build + run everything with:  docker compose up -d --build   (see README "Option A")

FROM node:24-bookworm-slim AS base
# Prisma's migrate engine needs OpenSSL; slim images don't ship it.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# ── Build ──
FROM base AS build
# Prisma reads DATABASE_URL from prisma.config.ts even for `prisma generate`; nothing connects during the build.
ENV DATABASE_URL="postgresql://build:build@localhost:5432/build"
# Install first (cached until the lockfile or schema changes). postinstall runs `prisma generate`.
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci
COPY . .
RUN npm run build

# ── Run ──
FROM base AS run
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
# Full node_modules on purpose: migrations (prisma CLI) and the demo seed (tsx) run inside the container.
COPY --from=build --chown=node:node /app /app
RUN mkdir -p /app/uploads && chown node:node /app/uploads
USER node
EXPOSE 3000
# Apply migrations, load demo data on the very first start only, then serve.
CMD ["sh", "-c", "npx prisma migrate deploy && node docker/seed-if-empty.mjs && npm start"]
