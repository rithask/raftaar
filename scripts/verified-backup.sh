#!/bin/sh
# Uses standard PostgreSQL environment variables. Never restores over an existing database.
set -eu
umask 077
: "${PGDATABASE:?Set PGDATABASE to the source database}"
directory=${BACKUP_DIRECTORY:-./backups}
mkdir -p "$directory"
timestamp=$(date -u +%Y%m%dT%H%M%SZ)
verification_database="raftaar_verify_${timestamp}_$$"
archive="$directory/raftaar-$timestamp-$$.dump"
pg_dump --no-owner --no-privileges --format=custom --file="$archive.partial" "$PGDATABASE"
createdb --maintenance-db="$PGDATABASE" "$verification_database"
cleanup() {
    dropdb --maintenance-db="$PGDATABASE" "$verification_database"
}
trap cleanup EXIT
pg_restore --exit-on-error --no-owner --no-privileges --dbname="$verification_database" "$archive.partial"
psql -X -v ON_ERROR_STOP=1 -d "$verification_database" -c 'select count(*) from vehicle; select count(*) from trip; select count(*) from fuel_entry;'
mv "$archive.partial" "$archive"
echo "Verified $archive"
