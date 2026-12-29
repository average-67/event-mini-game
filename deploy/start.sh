#!/bin/sh
# Root only hands the volume over; what answers the internet runs as nobody.
set -e
data=$(dirname "$OFFMETA_DB")
mkdir -p "$data"
chown -R 65534:65534 "$data"
exec setpriv --reuid=65534 --regid=65534 --clear-groups \
  offmeta serve --host 0.0.0.0 --port "${PORT:-8300}"
