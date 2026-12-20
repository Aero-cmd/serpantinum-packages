#!/usr/bin/env bash
# Add the Packages repository to pacman and install the app.
# Usage: sudo bash install.sh [repository-server-url]
# Default server: https://github.com/Aero-cmd/serpantinum-packages/releases/latest/download
set -euo pipefail

DEFAULT_SERVER="https://github.com/Aero-cmd/serpantinum-packages/releases/latest/download"
SERVER="${1:-${PACKAGES_REPO_SERVER:-$DEFAULT_SERVER}}"
CONF="/etc/pacman.conf"

if [ "$(id -u)" -ne 0 ]; then
  echo "Run this script with sudo." >&2
  exit 1
fi

if [ -z "$SERVER" ]; then
  echo "Usage: sudo bash install.sh [repository-server-url]" >&2
  exit 1
fi

if grep -q '^\[serpantinum\]' "$CONF"; then
  echo "The [serpantinum] repository is already in $CONF."
else
  {
    printf '\n[serpantinum]\n'
    printf 'SigLevel = Optional TrustAll\n'
    printf 'Server = %s\n' "$SERVER"
  } >> "$CONF"
  echo "Added the [serpantinum] repository to $CONF."
fi

pacman -Syu --needed serpantinum-packages

echo "Installed serpantinum-packages. Start 'Packages' from your app launcher."
