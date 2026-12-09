# ---- 1) Build with Node ----
# The builder only emits static files, so run it natively on the build machine
# even when targeting another platform (e.g. building amd64 on an arm64 Mac).
FROM --platform=$BUILDPLATFORM node:20-alpine AS builder
WORKDIR /app

COPY package*.json ./
RUN npm ci
COPY . .

# Logos are not part of the image: Caddy serves them from a mounted folder
# (/srv/logos). Download them with `npm run download:assets`.

# Type-check/transpile & build Vite
RUN npx tsc -p tsconfig.json --pretty false
RUN npx vite build

# ---- 2) Serve with Caddy ----
FROM caddy:2.8-alpine

# Static site
COPY --from=builder /app/dist /usr/share/caddy

# Caddy config (production mounts its own copy over /etc/custom/Caddyfile)
COPY Caddyfile /etc/caddy/Caddyfile

EXPOSE 80 443
# (Default CMD in caddy image runs the server)
