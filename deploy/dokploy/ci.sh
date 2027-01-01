#!/bin/sh
# Test prebuilt local images only. No GHCR login, public routes or provider credentials.
set -eu
[ "${GITHUB_ACTIONS:-}" = true ] || exit 1
export TROVE_RELEASE=${GITHUB_SHA:?}
project="trove-dokploy-${GITHUB_RUN_ID:?}-${GITHUB_RUN_ATTEMPT:?}"
export TROVE_EDGE_NETWORK="$project-edge"
export POSTGRES_PASSWORD=ci_dokploy_postgres_password_1 REDIS_PASSWORD=ci_dokploy_redis_password_2
export TROVE_ALLOWED_CIDRS=192.0.2.1/32
dir=$(mktemp -d)
compose() { docker compose -p "$project" -f deploy/dokploy/compose.yml "$@"; }
cleanup() {
  compose down --volumes
  docker network rm "$TROVE_EDGE_NETWORK"
  rm -rf "$dir"
}
export TROVE_ENV=production TROVE_DOMAIN=trove.example.test
docker network create "$TROVE_EDGE_NETWORK"
trap cleanup EXIT
for env in production staging; do
  export TROVE_ENV="$env"
  if [ "$env" = staging ]; then export TROVE_DOMAIN=stage.trove.example.test; fi
  sed -e "s/^TROVE_RELEASE=.*/TROVE_RELEASE=$TROVE_RELEASE/" \
    -e "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$POSTGRES_PASSWORD/" \
    -e "s/^REDIS_PASSWORD=.*/REDIS_PASSWORD=$REDIS_PASSWORD/" \
    -e "s/^OPS_METRICS_TOKEN=.*/OPS_METRICS_TOKEN=$OPS_METRICS_TOKEN/" \
    "deploy/dokploy/$env.env.example" > "$dir/$env"
  node deploy/dokploy/check.mjs "$dir/$env"
  compose config --format json > "$dir/rendered.json"
  node deploy/dokploy/check-compose.mjs "$dir/rendered.json"
done
compose up --wait --wait-timeout 180 --no-build frontend || {
  compose ps -a
  compose logs --tail 30 guard migrate backend frontend
  exit 1
}
compose exec -T frontend node --input-type=module <<'JS'
import assert from 'node:assert/strict'
const response = await fetch(process.env.NUXT_API_INTERNAL_BASE_URL+'/api/ready')
assert.equal((await response.json()).status,'ready')
assert.equal((await fetch('http://127.0.0.1:3000/tours')).status,200)
JS
compose exec -T backend node --input-type=module < deploy/dokploy/diagnose.mjs
compose exec -T backend node --input-type=module < deploy/dokploy/load.mjs
dump=$(sh deploy/dokploy/backup.sh "$(compose ps -q postgres)" "$dir")
sh deploy/dokploy/restore-check.sh "$dump"
# Truncated backups must fail even when their table of contents is readable.
bytes=$(wc -c < "$dump")
head -c "$((bytes / 2))" "$dump" > "$dir/truncated.dump"
if sh deploy/dokploy/restore-check.sh "$dir/truncated.dump" > "$dir/negative.log" 2>&1; then
  echo "Truncated backup was accepted"
  exit 1
fi
echo "Rejected truncated backup"
