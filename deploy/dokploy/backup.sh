#!/bin/sh
# Usage: sh backup.sh POSTGRES_CONTAINER PRIVATE_DIRECTORY
set -eu
umask 077
db=${1:?PostgreSQL container required}
dir=${2:?Private backup directory required}
mkdir -p "$dir"
part=$(mktemp "$dir/.trove.XXXXXXXX")
trap 'rm -f "$part"' EXIT
docker exec "$db" sh -ec '
  exec pg_dump --format=custom --no-owner --no-acl -U "$POSTGRES_USER" -d "$POSTGRES_DB"
' > "$part"
docker exec -i "$db" pg_restore --list < "$part" >/dev/null
out="$dir/trove-$(date -u +%Y%m%dT%H%M%SZ)-${part##*.}.dump"
mv "$part" "$out"
printf '%s\n' "$out"
