# --- STAGE 1: Install dependencies ---
FROM node:20-alpine AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.32.1 --activate

COPY package.json pnpm-lock.yaml* pnpm-workspace.yaml ./
COPY apps/dashboard/package.json ./apps/dashboard/
COPY packages/paddle-config/package.json ./packages/paddle-config/

RUN pnpm install --frozen-lockfile

# --- STAGE 2: Build ---
FROM node:20-alpine AS builder
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.32.1 --activate

COPY --from=deps /app /app
COPY apps/dashboard ./apps/dashboard
COPY packages/paddle-config ./packages/paddle-config
COPY turbo.json ./turbo.json

# Build-time variables for Next.js
ARG NEXT_PUBLIC_BASE_URL
ARG NEXT_PUBLIC_APP_DOMAIN
ARG NEXT_PUBLIC_SELF_HOSTED
ARG NEXT_PUBLIC_VPS_IP
ARG NEXT_PUBLIC_CNAME_TARGET
ARG NEXT_PUBLIC_RESERVED_SUBDOMAINS
ARG NEXT_PUBLIC_REDIRECTION_URL

ENV NEXT_PUBLIC_BASE_URL=$NEXT_PUBLIC_BASE_URL
ENV NEXT_PUBLIC_APP_DOMAIN=$NEXT_PUBLIC_APP_DOMAIN
ENV NEXT_PUBLIC_SELF_HOSTED=$NEXT_PUBLIC_SELF_HOSTED
ENV NEXT_PUBLIC_VPS_IP=$NEXT_PUBLIC_VPS_IP
ENV NEXT_PUBLIC_CNAME_TARGET=$NEXT_PUBLIC_CNAME_TARGET
ENV NEXT_PUBLIC_RESERVED_SUBDOMAINS=$NEXT_PUBLIC_RESERVED_SUBDOMAINS
ENV NEXT_PUBLIC_REDIRECTION_URL=$NEXT_PUBLIC_REDIRECTION_URL

RUN pnpm turbo run build --filter="@repo/dashboard"

# --- STAGE 3: Final Run ---
FROM node:20-alpine AS dashboard
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs

COPY --from=builder --chown=nextjs:nodejs /app/apps/dashboard/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/apps/dashboard/.next/static ./apps/dashboard/.next/static
COPY --from=builder --chown=nextjs:nodejs /app/apps/dashboard/public ./apps/dashboard/public

USER nextjs
EXPOSE 3000

CMD ["node", "apps/dashboard/server.js"]
