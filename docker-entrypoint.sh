#!/bin/sh
set -eu
umask 077
SESSION_DIR="${SESSION_DIR:-/app/session}"
export SESSION_DIR
if [ -n "${RAILWAY_SERVICE_ID:-}" ]; then
  if [ "${RAILWAY_VOLUME_MOUNT_PATH:-}" != "$SESSION_DIR" ]; then
    echo "ERROR: agrega un volumen Railway en $SESSION_DIR antes de iniciar." >&2
    exit 1
  fi
fi
mkdir -p "$SESSION_DIR"
if [ "$(id -u)" = 0 ]; then
  chown -R node:node "$SESSION_DIR"
  chmod 700 "$SESSION_DIR"
  exec gosu node "$@"
fi
if [ ! -w "$SESSION_DIR" ]; then
  echo 'ERROR: el volumen de sesión no permite escritura.' >&2
  exit 1
fi
exec "$@"
