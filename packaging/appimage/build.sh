#!/bin/sh
# The AppImage: the desktop folder (packaging/build-desktop.sh) plus its own Python (python-build-standalone, through
# uv), ffmpeg (a static GPL build) and Deno, so it runs on any recent Linux. Made in CI (.github/workflows/desktop.yml).
#
# Needs: dist/ametone-desktop-<version>-linux-x64 (build-desktop.sh), uv, curl, unzip, tar.
# Usage: packaging/appimage/build.sh <version>
set -eu
VERSION=${1:?usage: packaging/appimage/build.sh <version>}
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
SRC=$ROOT/dist/ametone-desktop-$VERSION-linux-x64
APPDIR=$ROOT/dist/AppDir
WORK=$ROOT/dist/appimage-work
ID=io.github.sadigaxund.Ametone
[ -d "$SRC" ] || { echo "$SRC is missing: run packaging/build-desktop.sh $VERSION first" >&2; exit 1; }
rm -rf "$APPDIR" "$WORK"
mkdir -p "$APPDIR/runtime/bin" "$WORK"
cp -r "$SRC" "$APPDIR/ametone"

# Python 3.13, relocatable, with the backend's packages.
uv python install 3.13
PY=$(uv python find 3.13)
# uv hands its Python out through a symlinked folder: copy what it points to, never the link (2026.12.2's AppImage
# shipped a link to the build machine's own folder and started no backend).
cp -r "$(readlink -f "$(dirname "$(dirname "$PY")")")" "$APPDIR/runtime/python"
[ ! -L "$APPDIR/runtime/python" ] && [ -x "$APPDIR/runtime/python/bin/python3" ] || { echo "runtime/python is not a real Python" >&2; exit 1; }
"$APPDIR/runtime/python/bin/python3" -m pip install --no-cache-dir --no-warn-script-location -r "$ROOT/packaging/requirements.txt"

# ffmpeg and ffprobe: a static GPL build (rubberband for speed and key effects, where the build has it).
# The newest numbered release build (BtbN keeps only the current ones, so a fixed version disappears).
# With GITHUB_TOKEN (the workflow's own, read-only) the API's rate limit is per repository, not per runner address.
FF=$(curl -sSfL ${GITHUB_TOKEN:+-H "Authorization: Bearer $GITHUB_TOKEN"} https://api.github.com/repos/BtbN/FFmpeg-Builds/releases/tags/latest |
  grep -oE '"browser_download_url": *"[^"]*/ffmpeg-n[0-9.]+-latest-linux64-gpl-[0-9.]+\.tar\.xz"' |
  grep -oE 'https://[^"]+' | sort -V | tail -1)
[ -n "$FF" ] || { echo "No ffmpeg release build found at BtbN" >&2; exit 1; }
echo "ffmpeg: $FF"
curl -sSfL -o "$WORK/ffmpeg.tar.xz" "$FF"
tar -C "$WORK" -xf "$WORK/ffmpeg.tar.xz"
cp "$WORK"/ffmpeg-*/bin/ffmpeg "$WORK"/ffmpeg-*/bin/ffprobe "$APPDIR/runtime/bin/"
echo "ffmpeg filters in this build:"
"$APPDIR/runtime/bin/ffmpeg" -hide_banner -filters 2>/dev/null | grep -E " (rubberband|sofalizer|loudnorm) " || true

# Deno, for source plugins that need a JavaScript runtime.
curl -sSfL -o "$WORK/deno.zip" https://github.com/denoland/deno/releases/download/v2.9.8/deno-x86_64-unknown-linux-gnu.zip
unzip -q -o "$WORK/deno.zip" -d "$APPDIR/runtime/bin"

cat > "$APPDIR/AppRun" <<'RUN'
#!/bin/sh
HERE=$(dirname "$(readlink -f "$0")")
export PATH="$HERE/runtime/bin:$PATH"
export AMETONE_PYTHON="$HERE/runtime/python/bin/python3"
export CHROME_DESKTOP=io.github.sadigaxund.Ametone.desktop
# An AppImage cannot keep Chromium's setuid sandbox helper (its files are mounted read-only without setuid).
export AMETONE_ELECTRON="$HERE/ametone/electron/electron --no-sandbox"
exec "$HERE/ametone/ametone" "$@"
RUN
chmod +x "$APPDIR/AppRun"
cp "$SRC/share/applications/$ID.desktop" "$APPDIR/$ID.desktop"
cp "$SRC/share/icons/hicolor/512x512/apps/$ID.png" "$APPDIR/$ID.png"
mkdir -p "$APPDIR/usr/share/metainfo"
cp "$SRC/share/metainfo/$ID.metainfo.xml" "$APPDIR/usr/share/metainfo/$ID.appdata.xml"

curl -sSfL -o "$WORK/appimagetool" https://github.com/AppImage/appimagetool/releases/download/continuous/appimagetool-x86_64.AppImage
chmod +x "$WORK/appimagetool"
OUTFILE="$ROOT/dist/Ametone-$VERSION-x86_64.AppImage"
ARCH=x86_64 APPIMAGE_EXTRACT_AND_RUN=1 "$WORK/appimagetool" --no-appstream "$APPDIR" "$OUTFILE"
echo "$OUTFILE"
