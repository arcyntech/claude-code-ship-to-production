# MongoDB backups that actually restore

## Nightly dump script

```bash
#!/usr/bin/env bash
# /srv/myapp/backup.sh — run from cron: 15 2 * * * /srv/myapp/backup.sh >> /var/log/mongo-backup.log 2>&1
set -euo pipefail
cd /srv/myapp
source .env
STAMP=$(date -u +%Y%m%dT%H%MZ)
FILE="backups/mongo-$STAMP.archive.gz"
mkdir -p backups

docker compose exec -T mongo mongodump \
  --username "$MONGO_ROOT_USER" --password "$MONGO_ROOT_PASSWORD" \
  --authenticationDatabase admin --archive --gzip > "$FILE"

# sanity: refuse to ship an empty/tiny dump
[ "$(stat -c%s "$FILE")" -gt 1024 ] || { echo "dump too small"; exit 1; }

rclone copy "$FILE" remote:myapp-backups/daily/
# weekly copy on Sundays
[ "$(date +%u)" = 7 ] && rclone copy "$FILE" remote:myapp-backups/weekly/

# local retention: 3 days
find backups -name 'mongo-*.archive.gz' -mtime +3 -delete
```

Remote retention: use bucket lifecycle rules (daily/ expires after 7 days, weekly/ after 35) rather than scripting deletes with credentials that can delete.

Use a backup credential that can **write but not delete** where the provider supports it (B2 application keys, S3 bucket policy + object lock) so a compromised server cannot wipe history.

## Restore drill (do this once after setup, then quarterly)

```bash
docker run -d --name restore-test mongo:7
docker cp backups/mongo-<stamp>.archive.gz restore-test:/tmp/d.gz
docker exec restore-test mongorestore --archive=/tmp/d.gz --gzip
docker exec restore-test mongosh --quiet --eval 'db.getMongo().getDBNames()'
docker rm -f restore-test
```
Compare collection counts against production. Write the date of the last successful drill in the runbook.

## Migrating from Atlas

```bash
mongodump --uri "mongodb+srv://USER:PASS@cluster.example.mongodb.net/mydb" --archive --gzip > atlas.gz
docker compose exec -T mongo mongorestore --username ... --password ... \
  --authenticationDatabase admin --archive --gzip --nsInclude 'mydb.*' < atlas.gz
```
Put the app in maintenance mode (or read-only) during the final dump to avoid losing writes.

## Uploads
Back up the `uploads` volume the same way (`tar czf - -C /var/lib/docker/volumes/myapp_uploads/_data .`) or, better, store uploads in object storage with versioning on.
