#!/usr/bin/env bash
# Packs the desktop client: official Electron download (checksum verified) + the files of this folder. Runs on Linux, macOS and WSL; Windows is not needed.
# Usage: desktop/build.sh [win32-x64|win32-arm64|linux-x64] [output folder]   →  <output>/TheCity-<platform>.zip
set -euo pipefail
VERSION=45.8.3; PLATFORM="${1:-win32-x64}"; HERE="$(cd "$(dirname "$0")" && pwd)"; OUT="${2:-$HERE/dist}"; CACHE="${XDG_CACHE_HOME:-$HOME/.cache}/thecity-electron"
case "$PLATFORM" in win32-x64|win32-arm64|linux-x64) ;; *) echo "unknown platform: $PLATFORM" >&2; exit 2 ;; esac
for t in curl unzip zip sha256sum; do command -v "$t" >/dev/null || { echo "missing: $t" >&2; exit 2; }; done
NAME="electron-v$VERSION-$PLATFORM.zip"; URL="https://github.com/electron/electron/releases/download/v$VERSION"; mkdir -p "$CACHE" "$OUT"; OUT="$(cd "$OUT" && pwd)"
TMP="$(mktemp -d)"; trap 'rm -rf "${TMP:?}"' EXIT; APP="$TMP/TheCity"; mkdir -p "$APP/resources/app"
curl -fsSL "$URL/SHASUMS256.txt" -o "$TMP/sums"; WANT="$(awk -v n="$NAME" '{f=$2; sub(/^\*/,"",f)} f==n {print $1}' "$TMP/sums")"; [ -n "$WANT" ] || { echo "no checksum for $NAME" >&2; exit 1; }
good() { [ -f "$1" ] && [ "$(sha256sum "$1" | cut -d' ' -f1)" = "$WANT" ]; }
# only a download with the right checksum gets into the cache
good "$CACHE/$NAME" || { echo "downloading $NAME"; curl -fsSL "$URL/$NAME" -o "$TMP/electron.zip"; good "$TMP/electron.zip" || { echo "wrong checksum: $NAME" >&2; exit 1; }; mv -f "$TMP/electron.zip" "$CACHE/$NAME"; }
unzip -q "$CACHE/$NAME" -d "$APP" -x "resources/default_app.asar"
cp "$HERE"/{package.json,main.cjs,lib.cjs,preload.cjs,setup.html} "$APP/resources/app/"
case "$PLATFORM" in win32-*) mv "$APP/electron.exe" "$APP/TheCity.exe" ;; *) mv "$APP/electron" "$APP/thecity" ;; esac
(cd "$TMP" && zip -qry out.zip TheCity); FILE="$OUT/TheCity-$PLATFORM.zip"; mv -f "$TMP/out.zip" "$FILE"; echo "$FILE ($(du -h "$FILE" | cut -f1))"
