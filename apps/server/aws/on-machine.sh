#!/bin/bash
# Runs on the machine, sent by release.sh: VERSION=... COMPOSE=(compose.yaml in base64). If the new version does not work, the last one comes back.
set -euo pipefail
mountpoint -q /data
cd "${HOME_OF_CHATDRAW:-/opt/chatdraw}"

# The first page and the scripts that it names
works() {
  for _ in $(seq "${TRIES:-30}"); do curl -sf 127.0.0.1:8080/health > /dev/null && break; sleep 1; done
  local page files
  page=$(curl -sf 127.0.0.1:8080/) || return 1
  files=$(grep -oE '/live/assets/[A-Za-z0-9._-]+\.(js|css)' <<< "$page" | sort -u) || return 1
  for file in $files; do curl -sf -o /dev/null "127.0.0.1:8080$file" || return 1; done
}
back() {
  trap - ERR
  echo "$VERSION does not work."
  docker compose logs --tail 40 server || true
  [ -f last.env ] || exit 1
  cp last.env .env && cp last.yaml compose.yaml
  docker compose up -d --remove-orphans
  works && echo "The last version is back: $(grep VERSION= .env)"
  exit 1
}

rm -f last.env last.yaml
if [ -f .env ]; then cp .env last.env && cp compose.yaml last.yaml; fi
trap back ERR
base64 -d <<< "$COMPOSE" > compose.yaml
(cat machine.env; echo "VERSION=$VERSION") > .env
docker compose pull -q
# The database changes first, while the last version still runs. So a migration may only add things, never take away what the last version uses.
# Without the empty input it would read the rest of this script, and nothing below would run.
docker compose run --rm server npx prisma db migrate --no-advance-ref < /dev/null
docker compose up -d --remove-orphans
works
trap - ERR
docker image prune -af > /dev/null
echo "$VERSION works."
