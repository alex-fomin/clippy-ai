#!/bin/sh
# Grok Build starts hooks with a short PATH, so nvm and Homebrew node are invisible.
NODE=""
if command -v node >/dev/null 2>&1; then
  NODE=$(command -v node)
else
  NODE=$(ls -d "$HOME"/.nvm/versions/node/*/bin/node 2>/dev/null | sort -V | tail -n 1)
fi
if [ -z "$NODE" ]; then
  for candidate in /opt/homebrew/bin/node /usr/local/bin/node; do
    if [ -x "$candidate" ]; then
      NODE=$candidate
      break
    fi
  done
fi
if [ -z "$NODE" ]; then
  printf '%s\n' '{}'
  exit 0
fi
ROOT=$(CDPATH= cd -- "$(dirname "$0")" && pwd)
exec "$NODE" "$ROOT/grok-notify.js" "$@"
