#!/usr/bin/env bash
# Build a pacman-installable Arch package and a hostable repository in release/.
set -euo pipefail

ROOT="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [ ! -x "$ROOT/release/linux-unpacked/serpantinum-packages" ] || [ "${REBUILD:-0}" = "1" ]; then
  npm run pack:dir
fi

if ! command -v makepkg >/dev/null 2>&1; then
  echo "makepkg is missing. Install base-devel first." >&2
  exit 1
fi

mkdir -p "$ROOT/release"
# Keep makepkg's src/ and pkg/ directories outside the project so project sources are never touched.
BUILD_ROOT="${TMPDIR:-/tmp}/serpantinum-packages-makepkg"
rm -rf "$BUILD_ROOT"
mkdir -p "$BUILD_ROOT"

PKGDEST="$ROOT/release" BUILDDIR="$BUILD_ROOT" makepkg -f --nodeps
rm -rf "$BUILD_ROOT"

pkgfile="$(ls -t "$ROOT"/release/serpantinum-packages-*.pkg.tar.zst | head -1)"
pkgbase="$(basename "$pkgfile")"
repo_name="serpantinum"
repo_x86="$ROOT/release/repo/x86_64"
repo_gh="$ROOT/release/repo/github"

# Static host layout: https://host/serpantinum/x86_64/
rm -rf "$ROOT/release/repo"
mkdir -p "$repo_x86" "$repo_gh"
cp -f "$pkgfile" "$repo_x86/$pkgbase"
(
  cd "$repo_x86"
  repo-add -q "$repo_name.db.tar.gz" "$pkgbase" >/dev/null
  # Some static hosts do not serve symlinks. Use real files with the names pacman requests.
  rm -f "$repo_name.db" "$repo_name.files"
  cp -f "$repo_name.db.tar.gz" "$repo_name.db"
  if [ -f "$repo_name.files.tar.gz" ]; then
    cp -f "$repo_name.files.tar.gz" "$repo_name.files"
  fi
)

# GitHub Releases layout: upload these flat files as release assets.
cp -f "$repo_x86/$pkgbase" "$repo_gh/$pkgbase"
cp -f "$repo_x86/$repo_name.db" "$repo_gh/$repo_name.db"
if [ -f "$repo_x86/$repo_name.files" ]; then
  cp -f "$repo_x86/$repo_name.files" "$repo_gh/$repo_name.files"
fi
cp -f "$ROOT/scripts/install-from-repo.sh" "$ROOT/release/repo/install.sh"
cp -f "$ROOT/scripts/install-from-repo.sh" "$repo_gh/install.sh"
chmod 755 "$ROOT/release/repo/install.sh" "$repo_gh/install.sh"

# Remove older flat repo files; the package file stays for pacman -U.
rm -f "$ROOT"/release/serpantinum-packages.db \
      "$ROOT"/release/serpantinum-packages.db.tar.gz \
      "$ROOT"/release/serpantinum-packages.files \
      "$ROOT"/release/serpantinum-packages.files.tar.gz

ls -lh "$pkgfile" "$repo_x86/$repo_name.db" "$repo_gh/$pkgbase"
