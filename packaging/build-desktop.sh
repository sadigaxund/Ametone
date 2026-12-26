#!/bin/sh
# The Linux desktop app as one folder and tarball, which the Flatpak and the AppImage are made from. Python, ffmpeg and
# Deno are not in it. Needs frontend/dist and desktop/ installed (npm ci). Usage: packaging/build-desktop.sh <version>
set -eu
VERSION=${1:?usage: packaging/build-desktop.sh <version>}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
NAME=ametone-desktop-$VERSION-linux-x64
OUT=$ROOT/dist/$NAME
rm -rf "$OUT" "$OUT.tar.gz"
mkdir -p "$OUT/app/frontend" "$OUT/app/desktop" "$OUT/share/applications" "$OUT/share/metainfo" "$OUT/share/icons/hicolor/512x512/apps"

[ -f "$ROOT/frontend/dist/index.html" ] || { echo "frontend/dist is missing: build the frontend first" >&2; exit 1; }
# Electron's package no longer fetches its binary when installed (45+): its install.js does, checked against the
# package's own checksums.
[ -x "$ROOT/desktop/node_modules/electron/dist/electron" ] || [ ! -f "$ROOT/desktop/node_modules/electron/install.js" ] ||
  (cd "$ROOT/desktop" && node node_modules/electron/install.js)
[ -x "$ROOT/desktop/node_modules/electron/dist/electron" ] || { echo "Electron is missing: run npm ci in desktop/" >&2; exit 1; }

cp -r "$ROOT/desktop/node_modules/electron/dist" "$OUT/electron"
node "$ROOT/desktop/fuses.mjs" "$OUT/electron/electron" # features the app never uses, off in the binary
# The backend's code only (no tests, no caches).
mkdir -p "$OUT/app/backend"
cp -r "$ROOT/backend/ametone" "$OUT/app/backend/ametone"
find "$OUT/app/backend" -name __pycache__ -prune -exec rm -rf {} +
cp -r "$ROOT/frontend/dist" "$OUT/app/frontend/dist"
cp -r "$ROOT/frontend/public" "$OUT/app/frontend/public"
cp "$ROOT/desktop/main.js" "$ROOT/desktop/preload.js" "$ROOT/desktop/tray.js" "$ROOT/desktop/package.json" "$OUT/app/desktop/"
cp "$ROOT/LICENSE" "$OUT/"
install -m755 "$ROOT/packaging/linux/ametone" "$ROOT/packaging/linux/ametone-backend" "$OUT/"

ID=io.github.sadigaxund.Ametone
install -m644 "$ROOT/packaging/linux/$ID.desktop" "$OUT/share/applications/$ID.desktop"
sed -e "s/@VERSION@/$VERSION/" -e "s/@DATE@/$(date -u +%Y-%m-%d)/" "$ROOT/packaging/linux/$ID.metainfo.xml" > "$OUT/share/metainfo/$ID.metainfo.xml"
install -m644 "$ROOT/frontend/public/icon-rounded-512.png" "$OUT/share/icons/hicolor/512x512/apps/$ID.png"

tar -C "$ROOT/dist" -czf "$OUT.tar.gz" "$NAME"
echo "$OUT.tar.gz"
