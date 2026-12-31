#!/usr/bin/env bash
ROOT="${THECITY_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}"
# Starts the TheCity server and restarts it after a crash.
cd $ROOT || exit 1
export THECITY_NO_RESPAWN=1 # the game menu restarts the server by exiting; this loop brings it back
while true; do
  echo "[$(date -Is)] server starting" >> server.log
  "$HOME/.bun/bin/bun" run server/main.ts >> server.log 2>&1
  echo "[$(date -Is)] server exited (code $?), restarting in 5 s" >> server.log
  sleep 5
done
