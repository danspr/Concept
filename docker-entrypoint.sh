#!/bin/sh
set -e

DATA_DIR="$(dirname "${DATABASE_PATH:-/app/data/concept.db}")"
mkdir -p "$DATA_DIR"

if [ "$(id -u)" = "0" ]; then
  chown -R node:node "$DATA_DIR"
  exec su-exec node "$@"
fi

exec "$@"
