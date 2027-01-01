#!/bin/sh
# Only restores a trusted custom-format dump to an isolated, temporary container.
set -eu
file=${1:?Pass a dump produced by backup.sh}
test -s "$file"
id=$(docker run --detach --network none --env POSTGRES_HOST_AUTH_METHOD=trust postgres:17-alpine)
trap 'docker rm -fv "$id" >/dev/null' EXIT
# Wait for the final postgres process, not the bootstrap server on the Unix socket.
docker exec "$id" sh -ec '
  for i in $(seq 1 60); do
    if pg_isready -h 127.0.0.1 -U postgres >/dev/null; then exit 0; fi
    sleep 1
  done
  exit 1'
docker exec -i "$id" pg_restore --single-transaction --exit-on-error --no-owner --no-acl -U postgres -d postgres < "$file"
result=$(docker exec "$id" psql -X -U postgres -At -v ON_ERROR_STOP=1 -c "
  SELECT EXISTS (SELECT 1 FROM schema_migrations WHERE version='031_offer_prices.sql')
    AND to_regclass('public.users') IS NOT NULL
    AND to_regclass('public.offer_prices') IS NOT NULL
    AND to_regclass('public.commerce_clicks') IS NOT NULL")
[ "$result" = t ] || { echo "Incomplete Trove schema"; exit 1; }
echo "Restored dump and checked core schema in disposable PostgreSQL"
