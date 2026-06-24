# syntax=docker/dockerfile:1

# Shared base
FROM node:22-alpine AS base
RUN apk add --no-cache libc6-compat
RUN corepack enable && corepack prepare pnpm@10.14.0 --activate
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# ---- Dependencies (incl. dev, so the worker/migrate stage has tsx + drizzle-kit) ----
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# ---- Build the Next.js standalone server ----
FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Dummy DATABASE_URL so env validation passes during build. No DB connection happens at build time.
ENV DATABASE_URL=postgresql://build:build@localhost:5432/build
RUN pnpm build

# ---- App runtime (minimal standalone image) ----
FROM base AS app
ENV NODE_ENV=production
WORKDIR /app
RUN addgroup -g 1001 -S nodejs && adduser -S nextjs -u 1001
COPY --from=build /app/public ./public
COPY --from=build --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=build --chown=nextjs:nodejs /app/.next/static ./.next/static
USER nextjs
EXPOSE 3000
ENV PORT=3000 HOSTNAME=0.0.0.0
CMD ["node", "server.js"]

# ---- Worker / migrations runtime (full deps + source, runs via tsx) ----
FROM base AS worker
ENV NODE_ENV=production
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Default command runs the price-refresh cron worker; compose overrides this for the migrate one-shot.
CMD ["pnpm", "worker"]
