#!/bin/sh
# Run only on a disposable GitHub runner. No public ports, bot or provider credentials.
set -eu
[ "${GITHUB_ACTIONS:-}" = true ] || { echo "Disposable GitHub runner required"; exit 1; }
project="trove-ci-${GITHUB_RUN_ID:?}-${GITHUB_RUN_ATTEMPT:?}"
compose() { docker compose -p "$project" -f deploy/docker-compose.production.yml "$@"; }
trap 'compose down --volumes' EXIT
compose up --build --wait --wait-timeout 180 frontend || {
  compose ps -a
  compose logs --tail 50 backend migrate frontend
  exit 1
}
compose exec -T frontend node --input-type=module <<'JS'
import assert from 'node:assert/strict'
const get=async path=>{
  const res=await fetch('http://backend:3001/api/'+path,{redirect:'error',signal:AbortSignal.timeout(10000)})
  assert.equal(res.status,200,path)
  return res.json()
}
assert.equal((await get('ready')).database.migrationsReady,true)
assert.equal((await get('health')).payment.newRealCheckout,false)
assert.equal((await get('commerce/inquiries/config')).enabled,false)
assert.deepEqual((await get('commerce/partners')).items,[])
assert.equal((await get('telegram/status')).enabled,false)
for(const route of ['/','/hot','/tours','/support','/legal/terms','/legal/privacy','/robots.txt','/sitemap.xml']) {
  const response=await fetch('http://127.0.0.1:3000'+route,{signal:AbortSignal.timeout(10000)})
  assert.equal(response.status,200,route)
}
console.log('Production images started with the disposable database, no live integrations')
JS

# Reuse the exact runtime images that passed the smoke test for Dokploy and GHCR.
for part in backend frontend; do
  image=$(docker inspect -f '{{.Image}}' "$(compose ps -q "$part")")
  docker tag "$image" "ghcr.io/egormarich/trove-$part:${GITHUB_SHA:?}"
done
