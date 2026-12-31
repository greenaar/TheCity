#!/usr/bin/env bash
# Packs the desktop client: official Electron download (checksum verified) + the files of this folder. Runs on Linux, macOS and WSL; Windows is not needed.
# Usage: desktop/build.sh [win32-x64|win32-arm64|linux-x64|linux-arm64|darwin-x64|darwin-arm64] [output folder]   →  <output>/TheCity-<platform>.zip
set -euo pipefail
VERSION=45.8.3; PLATFORM="${1:-win32-x64}"; HERE="$(cd "$(dirname "$0")" && pwd)"; OUT="${2:-$HERE/dist}"; CACHE="${XDG_CACHE_HOME:-$HOME/.cache}/thecity-electron"
case "$PLATFORM" in win32-x64|win32-arm64|linux-x64|linux-arm64|darwin-x64|darwin-arm64) ;; *) echo "unknown platform: $PLATFORM" >&2; exit 2 ;; esac
for t in curl unzip zip; do command -v "$t" >/dev/null || { echo "missing: $t" >&2; exit 2; }; done
if command -v sha256sum >/dev/null; then SHA256=(sha256sum); elif command -v shasum >/dev/null; then SHA256=(shasum -a 256); else echo "missing: sha256sum or shasum" >&2; exit 2; fi
FILES=(package.json main.cjs lib.cjs preload.cjs setup.html ask.html icon.png); APP_VERSION="$(awk -F'"' '/^[[:space:]]*"version"/ { print $4; exit }' "$HERE/package.json")"
case "$PLATFORM" in win32-*) JS="$(command -v node || command -v bun)" || { echo "missing: node or bun (icon and name of the Windows program)" >&2; exit 2; } ;; esac
NAME="electron-v$VERSION-$PLATFORM.zip"; URL="https://github.com/electron/electron/releases/download/v$VERSION"; mkdir -p "$CACHE" "$OUT"; OUT="$(cd "$OUT" && pwd)"
TMP="$(mktemp -d "${TMPDIR:-/tmp}/thecity-desktop.XXXXXX")"; trap 'rm -rf "${TMP:?}"' EXIT; APP="$TMP/TheCity"; mkdir -p "$APP"
curl -fsSL "$URL/SHASUMS256.txt" -o "$TMP/sums"; WANT="$(awk -v n="$NAME" '{f=$2; sub(/^\*/,"",f)} f==n {print $1}' "$TMP/sums")"; [ -n "$WANT" ] || { echo "no checksum for $NAME" >&2; exit 1; }
good() { [ -f "$1" ] && [ "$("${SHA256[@]}" "$1" | awk '{print $1}')" = "$WANT" ]; }
# only a download with the right checksum gets into the cache
good "$CACHE/$NAME" || { echo "downloading $NAME"; curl -fsSL "$URL/$NAME" -o "$TMP/electron.zip"; good "$TMP/electron.zip" || { echo "wrong checksum: $NAME" >&2; exit 1; }; mv -f "$TMP/electron.zip" "$CACHE/$NAME"; }
unzip -q "$CACHE/$NAME" -d "$APP"; rm -f "$APP/resources/default_app.asar" "$APP/Electron.app/Contents/Resources/default_app.asar"
if [ "${PLATFORM#darwin-}" != "$PLATFORM" ]; then
    # Electron's macOS download is Electron.app; give the bundle our name, files and plist entries.
    mv "$APP/Electron.app" "$APP/TheCity.app"; APPDIR="$APP/TheCity.app"; PLIST="$APPDIR/Contents/Info.plist"
    mkdir -p "$APPDIR/Contents/Resources/app"; cp "${FILES[@]/#/$HERE/}" "$APPDIR/Contents/Resources/app/"
    rm -f "$APPDIR/Contents/Resources/default_app.asar"; mv "$APPDIR/Contents/MacOS/Electron" "$APPDIR/Contents/MacOS/TheCity"
    set_plist() { awk -v key="$1" -v val="$2" '$0 ~ "<key>" key "</key>" { print; getline; if ($0 ~ /<string>/) sub(/<string>[^<]*<\/string>/, "<string>" val "</string>"); print; next } { print }' "$PLIST" > "$PLIST.tmp"; mv "$PLIST.tmp" "$PLIST"; }
    set_plist CFBundleDisplayName TheCity; set_plist CFBundleExecutable TheCity; set_plist CFBundleName TheCity
    set_plist CFBundleIdentifier com.thecity.desktop; set_plist CFBundleShortVersionString "$APP_VERSION"
    set_plist CFBundleVersion "$APP_VERSION"; set_plist LSApplicationCategoryType public.app-category.games
    rm -f "$APPDIR/Contents/Resources/electron.icns"; cp "$HERE/icon.icns" "$APPDIR/Contents/Resources/thecity.icns"; set_plist CFBundleIconFile thecity.icns
    mv "$APP/LICENSE" "$APP/LICENSES.chromium.html" "$APPDIR/Contents/Resources/" # they lie next to the program in the download and have to come along
    (cd "$APP" && zip -qry "$TMP/out.zip" TheCity.app)
else
    mkdir -p "$APP/resources/app"; cp "${FILES[@]/#/$HERE/}" "$APP/resources/app/"
    case "$PLATFORM" in win32-*) mv "$APP/electron.exe" "$APP/TheCity.exe"; "$JS" "$HERE/brand.mjs" "$APP/TheCity.exe" "$HERE/icon.ico" "$APP_VERSION" ;; *) mv "$APP/electron" "$APP/thecity" ;; esac
    (cd "$TMP" && zip -qry out.zip TheCity)
fi
FILE="$OUT/TheCity-$PLATFORM.zip"; mv -f "$TMP/out.zip" "$FILE"; echo "$FILE ($(du -h "$FILE" | cut -f1))"
