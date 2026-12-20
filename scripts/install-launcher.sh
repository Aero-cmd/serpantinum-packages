#!/usr/bin/env bash
# Install the Packages desktop app, desktop entry, icon, and dock shortcut.
set -euo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
DATA_DIR="${XDG_DATA_HOME:-$HOME/.local/share}"
APP_DIR="$DATA_DIR/applications"
ICON_DIR="$DATA_DIR/icons/hicolor"
DESKTOP_FILE="$APP_DIR/serpantinum-packages.desktop"
APP_HOME="$DATA_DIR/serpantinum-packages"
APP_DIR_INSTALL="$APP_HOME/app"
ICON_PNG="$ICON_DIR/512x512/apps/serpantinum-packages.png"
ICON_SVG="$ICON_DIR/scalable/apps/serpantinum-packages.svg"
LAUNCHER="$ROOT/scripts/launch.sh"
SETTINGS="${NEST_SERPANTINUM_CONFIG:-$HOME/.config/serpantinum}/settings.json"

mkdir -p "$APP_DIR" "$ICON_DIR/512x512/apps" "$ICON_DIR/scalable/apps"
chmod +x "$LAUNCHER"

cp "$ROOT/assets/serpantinum-packages.png" "$ICON_PNG"
cp "$ROOT/assets/serpantinum-packages.svg" "$ICON_SVG"

if [ -x "$ROOT/release/linux-unpacked/serpantinum-packages" ]; then
  rm -rf "$APP_DIR_INSTALL"
  mkdir -p "$APP_DIR_INSTALL"
  cp -a "$ROOT/release/linux-unpacked/." "$APP_DIR_INSTALL/"
  EXEC="$APP_DIR_INSTALL/serpantinum-packages"
else
  EXEC="$LAUNCHER"
fi

cat > "$DESKTOP_FILE" <<EOF
[Desktop Entry]
Type=Application
Version=1.0
Name=Packages
GenericName=Package Manager
Comment=Search and manage pacman and yay packages with desktop theme sync
Exec=$EXEC
Icon=serpantinum-packages
Terminal=false
Categories=Settings;PackageManager;
Keywords=package;pacman;yay;aur;wayland;install;remove;upgrade;
StartupNotify=true
StartupWMClass=serpantinum-packages
EOF

chmod 644 "$DESKTOP_FILE"

if command -v desktop-file-validate >/dev/null 2>&1; then
  desktop-file-validate "$DESKTOP_FILE"
fi

if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$APP_DIR" >/dev/null 2>&1 || true
fi

if command -v gtk-update-icon-cache >/dev/null 2>&1; then
  gtk-update-icon-cache -f -t "$ICON_DIR" >/dev/null 2>&1 || true
fi

# Add Packages to the Serpantinum dock if the shell settings file exists.
if [ -f "$SETTINGS" ] && command -v python3 >/dev/null 2>&1; then
  python3 - "$SETTINGS" "$ICON_PNG" <<'PY'
import json
import os
import sys

path, icon = sys.argv[1], sys.argv[2]
try:
    with open(path, 'r', encoding='utf-8') as handle:
        data = json.load(handle)
except Exception:
    sys.exit(0)

dock = data.setdefault('dock', {})
apps = dock.setdefault('apps', [])
entry = {
    'name': 'Packages',
    'comment': 'Search and manage pacman and yay packages with desktop theme sync',
    'desktop_id': 'serpantinum-packages.desktop',
    'icon': icon,
}
changed = False
found = False
for index, app in enumerate(apps):
    if not isinstance(app, dict):
        continue
    desktop_id = str(app.get('desktop_id', '')).lower()
    if desktop_id.removesuffix('.desktop') == 'serpantinum-packages':
        if apps[index] != entry:
            apps[index] = entry
            changed = True
        found = True
        break
if not found:
    apps.append(entry)
    changed = True

if changed:
    tmp = path + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as handle:
        json.dump(data, handle, indent=2)
        handle.write('\n')
    os.replace(tmp, path)
PY
fi

echo "Installed launcher: $DESKTOP_FILE"
echo "Exec: $EXEC"
echo "Icon: $ICON_PNG"
