#!/bin/sh
set -eu
: "${BACKUP_DIRECTORY:?Set the backup directory}"
query() {
    psql -X -qAt -v ON_ERROR_STOP=1 -c "$1"
}
while true; do
    due=$(query "update backup_schedule set heartbeat = now()
        returning requested or ((verified_at is null or verified_at < now() - interval '1 day')
        and (failed_at is null or failed_at < now() - interval '1 hour'))")
    if [ "$due" = t ]; then
        if sh /verified-backup.sh; then
            keep=$(query "update backup_schedule set requested = false, verified_at = now(), failed_at = null returning keep_count")
            if [ "$keep" -gt 0 ]; then
                # Only rotate completed worker archives after a successful restore check.
                find "$BACKUP_DIRECTORY" -maxdepth 1 -type f -name 'raftaar-*.dump' |
                    grep -E '/raftaar-[0-9]{8}T[0-9]{6}Z-[0-9]+\.dump$' |
                    sort -r | tail -n "+$((keep + 1))" |
                    while IFS= read -r archive; do rm -- "$archive"; done
            fi
        else
            query "update backup_schedule set requested = false, failed_at = now()"
        fi
    fi
    sleep 60
done
