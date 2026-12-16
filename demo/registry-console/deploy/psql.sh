#!/bin/sh
# Run psql as the database owner inside the db container. The password comes from the
# container's own environment, never from the command line. PSQL_WORKDIR sets psql's directory
# (for \copy with relative paths).
cd "$(dirname "$0")" || exit 1
exec docker compose -f compose.yaml exec -T -w "${PSQL_WORKDIR:-/}" db \
  sh -c 'PGPASSWORD="$POSTGRES_PASSWORD" exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" "$@"' psql "$@"
