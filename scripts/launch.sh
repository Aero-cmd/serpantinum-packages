#!/usr/bin/env bash
# Launch the Packages desktop app.
set -u

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
STATE_DIR="${XDG_STATE_HOME:-$HOME/.local/state}/serpantinum-packages"
LOG="$STATE_DIR/app.log"
INSTALLED="$HOME/.local/share/serpantinum-packages/app/serpantinum-packages"
DEV_ELECTRON="$ROOT/node_modules/.bin/electron"

mkdir -p "$STATE_DIR"

if [ -x "$INSTALLED" ]; then
  setsid -f "$INSTALLED" "$@" >>"$LOG" 2>&1 < /dev/null || true
  exit 0
fi

if [ -x "$DEV_ELECTRON" ]; then
  setsid -f "$DEV_ELECTRON" "$ROOT" "$@" >>"$LOG" 2>&1 < /dev/null || true
  exit 0
fi

if command -v notify-send >/dev/null 2>&1; then
  notify-send -a "Packages" "Packages is not installed" "Run npm install, then npm run pack:dir and npm run launcher." >/dev/null 2>&1 || true
fi
exit 1
