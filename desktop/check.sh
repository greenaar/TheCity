#!/usr/bin/env bash
# Starts the packed Linux client for real and lets check.cjs use it: password, login, reload, redirect, window, retry … About a minute.
# Usage: desktop/check.sh <TheCity-linux-x64.zip>      needs unzip, xvfb and, for the maximised window, openbox
set -euo pipefail
ZIP="$(realpath "${1:?which zip?}")"; HERE="$(cd "$(dirname "$0")" && pwd)"; command -v xvfb-run >/dev/null || { echo "missing: xvfb-run" >&2; exit 2; }
TMP="$(mktemp -d "${TMPDIR:-/tmp}/thecity-check.XXXXXX")"; trap 'rm -rf "${TMP:?}"' EXIT; unzip -q "$ZIP" -d "$TMP"; APP="$TMP/TheCity"
# the packed files stay as they are; only the start goes through check.cjs
cp "$HERE/check.cjs" "$APP/resources/app/"; sed -i 's/"main": "main.cjs"/"main": "check.cjs"/' "$APP/resources/app/package.json"
# fixed screen numbers: letting Xvfb look for a free one fails under WSL
SCREEN=$((200 + RANDOM % 800))
one() { # <case> <screen>: a screen of its own for each
    local out="$TMP/$1.txt" code=0 wm=:; if [ "$1" = maximised ]; then command -v openbox >/dev/null || { echo "skip $1: no openbox"; return 0; }; wm='openbox & sleep 1'; fi
    env -u NODE_OPTIONS -u THECITY_URL -u WAYLAND_DISPLAY CASE="$1" DATA="$TMP/data-$1" xvfb-run -n "$2" -s "-screen 0 1600x1000x24" bash -c "$wm; exec timeout 60 \"\$0\" --no-sandbox --ozone-platform=x11" "$APP/thecity" >"$out" 2>&1 || code=$?
    if [ "$code" = 0 ] && grep -q '^CASE ok$' "$out"; then echo "ok   $1"; else echo "FAIL $1 (code $code)"; grep -E '^CASE' "$out" || tail -5 "$out"; return 1; fi
}
fail=0; run() { local p=() i; for i in "$@"; do SCREEN=$((SCREEN + 1)); one "$i" "$SCREEN" & p+=($!); done; for i in "${p[@]}"; do wait "$i" || fail=1; done; }
run prompt login cancel reload redirect; run env offscreen null maximised zoom; run crash retry cert
[ "$fail" = 0 ] || { echo "FAILED"; exit 1; }; echo "all ok"
