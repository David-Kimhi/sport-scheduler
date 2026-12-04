#!/usr/bin/env bash
# Pre-deploy check for the website image. Builds the exact image that ships
# (linux/amd64) and runs it with the production memory limit (160MB), the logo
# folder mounted and the local dev API behind it, then checks pages, logos,
# the API proxy and memory. Needs the backend dev stack running
# (../sports-scheduler-be: docker compose -f docker-compose.dev.yml up -d).
#
#   ./scripts/predeploy-check.sh [image]   default: build sports-scheduler-be-web:candidate
#   An image from ghcr.io (the one CI built, e.g. ...:sha-<commit>) is pulled, not built.
set -euo pipefail
cd "$(dirname "$0")/.."

IMAGE="${1:-sports-scheduler-be-web:candidate}"
NET=sport-scheduler-dev_default
PORT=8099
LOG="$(mktemp -t web-predeploy.XXXX)"
TEST_CADDY="$(mktemp -t Caddyfile.XXXX)"
cleanup() { docker rm -f ss-web-candidate >/dev/null 2>&1 || true; rm -f "$TEST_CADDY"; }
trap cleanup EXIT
fail() { echo "FAIL: $*" >&2; echo "(details: $LOG)" >&2; exit 1; }

echo "[1/5] typecheck"
npx tsc -p tsconfig.app.json --noEmit >"$LOG" 2>&1 || fail "typescript errors"

echo "[2/5] production Caddyfile is valid"
docker run --rm -e DOMAIN=example.com -v "$PWD/Caddyfile:/etc/caddy/Caddyfile:ro" caddy:2.8-alpine \
  caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >"$LOG" 2>&1 || fail "Caddyfile invalid"

if [[ "$IMAGE" == ghcr.io/* ]]; then
  echo "[3/5] pull $IMAGE (built by CI)"
  docker pull -q --platform linux/amd64 "$IMAGE" >"$LOG" 2>&1 || fail "image pull"
else
  echo "[3/5] build $IMAGE for linux/amd64"
  docker buildx build --platform linux/amd64 -t "$IMAGE" --load . >"$LOG" 2>&1 || fail "image build"
fi
echo "      image size: $(docker image inspect -f '{{.Size}}' "$IMAGE" | awk '{printf "%.0f MB", $1/1e6}')"

echo "[4/5] run it (160MB limit) with logos mounted and the local API behind it"
# Same site block as production, served on plain :80 (no certificates locally).
awk '/^# 2\) Portfolio Chat app/{exit} {print}' Caddyfile | sed '/^# ─*$/d' > "$TEST_CADDY"
docker network inspect "$NET" >/dev/null 2>&1 || fail "backend dev stack not running"
docker run -d --name ss-web-candidate --platform linux/amd64 --network "$NET" --memory 160m -e DOMAIN=:80 \
  -p "127.0.0.1:$PORT:80" -v "$PWD/src/assets/logos:/srv/logos:ro" -v "$TEST_CADDY:/etc/custom/Caddyfile:ro" \
  "$IMAGE" caddy run --config /etc/custom/Caddyfile --adapter caddyfile >/dev/null
for _ in $(seq 1 30); do curl -sf -o /dev/null "localhost:$PORT/" && break; sleep 1; done

echo "[5/5] pages, logos, API proxy, memory"
B="http://localhost:$PORT"
expect() { # expect <path> <status> [content-type prefix]
  local out; out="$(curl -s -o /dev/null -w '%{http_code} %{content_type}' "$B$1")"
  [[ "${out%% *}" == "$2" && ( -z "${3:-}" || "${out#* }" == "$3"* ) ]] || fail "$1 -> $out (expected $2 ${3:-})"
  echo "      ok $1 -> $out"
}
expect / 200 text/html
expect /dashboard 200 text/html            # SPA route falls back to index.html
expect /logos/team/33.png 200 image/png
expect /logos/league/39.png 200 image/png
expect /logos/country/il.svg 200 image/svg
expect /logos/team/does-not-exist.png 404
expect "/api/football/search?word=real" 200 application/json
expect /api/health 200
JS="$(curl -s "$B/" | grep -o 'assets/index-[^"]*\.js' | head -1)"
# the page must be re-checked on every visit (or browsers keep the previous deploy);
# hashed assets can be cached forever
curl -sI "$B/" | grep -qi '^cache-control: no-cache' || fail "/ is missing Cache-Control: no-cache"
curl -sI "$B/$JS" | grep -qi '^cache-control:.*immutable' || fail "$JS is not cached as immutable"
echo "      ok cache headers (page: no-cache, assets: immutable)"
echo "      main JS bundle: $(curl -s "$B/$JS" | wc -c | awk '{printf "%.0f KB", $1/1024}')"
for _ in $(seq 1 3); do curl -s "$B/logos/team/[1-400].png" -o /dev/null; done
echo "      memory after 1,200 logo requests: $(docker stats --no-stream --format '{{.MemUsage}}' ss-web-candidate)"
[[ "$(docker inspect -f '{{.State.OOMKilled}} {{.RestartCount}}' ss-web-candidate)" == "false 0" ]] || fail "OOM-killed or restarted"
echo "PASS: $IMAGE is safe to deploy"
