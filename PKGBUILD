# Maintainer: minted
pkgname=serpantinum-packages
pkgver=0.1.0
pkgrel=1
pkgdesc="Desktop package manager for pacman and yay with desktop theme sync"
arch=('x86_64')
license=('MIT')
depends=(
  'alsa-lib'
  'at-spi2-core'
  'brotli'
  'c-ares'
  'cairo'
  'dbus'
  'expat'
  'flac'
  'fontconfig'
  'freetype2'
  'gcc-libs'
  'glib2'
  'glibc'
  'gtk3'
  'harfbuzz'
  'libcups'
  'libdrm'
  'libevent'
  'libffi'
  'libjpeg-turbo'
  'libpulse'
  'libx11'
  'libxcb'
  'libxcomposite'
  'libxdamage'
  'libxext'
  'libxfixes'
  'libxkbcommon'
  'libxrandr'
  'libxml2'
  'libxslt'
  'mesa'
  'nspr'
  'nss'
  'opus'
  'pacman'
  'pango'
  'systemd-libs'
  'zlib'
)
optdepends=(
  'sudo: install, upgrade, and remove official packages from the app'
  'yay: search for and install AUR packages'
  'kitty: optional terminal for password handoff (other terminals are detected)'
  'xdg-utils: open package links in your default browser'
)
options=('!strip' '!debug')
source=()

package() {
  local appdir="$pkgdir/opt/$pkgname"
  local size

  install -d "$appdir" "$pkgdir/usr/bin" "$pkgdir/usr/share/applications"
  cp -a "$startdir/release/linux-unpacked/." "$appdir/"
  chmod 755 "$appdir/serpantinum-packages"

  install -Dm755 /dev/stdin "$pkgdir/usr/bin/$pkgname" <<'EOF'
#!/bin/sh
exec /opt/serpantinum-packages/serpantinum-packages "$@"
EOF

  install -Dm644 /dev/stdin "$pkgdir/usr/share/applications/$pkgname.desktop" <<'EOF'
[Desktop Entry]
Type=Application
Version=1.0
Name=Packages
GenericName=Package Manager
Comment=Search and manage pacman and yay packages with desktop theme sync
Exec=/usr/bin/serpantinum-packages %U
Icon=serpantinum-packages
Terminal=false
Categories=Settings;PackageManager;
Keywords=package;pacman;yay;aur;wayland;install;remove;upgrade;
StartupNotify=true
StartupWMClass=serpantinum-packages
EOF

  for size in 16 32 48 64 128 256 512; do
    install -Dm644 "$startdir/build/icons/${size}x${size}.png" \
      "$pkgdir/usr/share/icons/hicolor/${size}x${size}/apps/$pkgname.png"
  done
  install -Dm644 "$startdir/assets/$pkgname.svg" \
    "$pkgdir/usr/share/icons/hicolor/scalable/apps/$pkgname.svg"
}
