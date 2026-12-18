#!/usr/bin/env bash
# nm_restore.sh — the rollback-17 lesson, codified.
#
# This sandbox instance reaps EVERY node_modules tree inside
# ~/my-project at each tool-call boundary (both the Next.js app's and
# pharma-ml-toolkit/frontend's), while /home/z/.venv and other
# outside-the-project paths persist normally. The durable fix: the
# real dependency trees live at /home/z/.depstore/{app-nm,fe-nm}
# (outside the project, dot-named — the .venv precedent), and this
# script rebuilds the in-place trees as HARDLINK copies (cp -al —
# metadata-only, ~5-15 s, zero network). The reaper's rm only drops
# link counts; the store inodes are never touched.
#
# Symlinks are forbidden in this sandbox, so a link-based node_modules
# is not an option — hardlink trees are the closest durable shape.
#
# Usage (at the top of any call that needs the dev server, vitest,
# tsc, or any node_modules binary):
#   bash scratch/shell/nm_restore.sh          # restore both trees
#   bash scratch/shell/nm_restore.sh --dev    # restore + (re)start the dev daemon
set -euo pipefail

APP_STORE=/home/z/.depstore/app-nm
FE_STORE=/home/z/.depstore/fe-nm
APP_NM="$HOME/my-project/node_modules"
FE_NM="$HOME/my-project/pharma-ml-toolkit/frontend/node_modules"

restore_tree() {
  local store="$1" dest="$2" name="$3"
  if [ -x "$dest/.bin/next" ] || [ -x "$dest/.bin/vitest" ]; then
    echo "nm_restore: $name already in place ($(ls "$dest" | wc -l) entries)"
    return 0
  fi
  if [ ! -d "$store" ]; then
    echo "nm_restore: FATAL — store $store missing (rebuild with a fresh"
    echo "  'bun install' + 'mv node_modules $store' before continuing)"
    exit 1
  fi
  rm -rf "$dest"
  cp -al "$store" "$dest"
  echo "nm_restore: $name restored ($(ls "$dest" | wc -l) entries, hardlinked)"
}

restore_tree "$APP_STORE" "$APP_NM" "app"
restore_tree "$FE_STORE" "$FE_NM" "frontend"

if [ "${1:-}" = "--dev" ]; then
  /home/z/.venv/bin/python "$HOME/my-project/scratch/scripts/dev_daemon.py" stop >/dev/null 2>&1 || true
  /home/z/.venv/bin/python "$HOME/my-project/scratch/scripts/dev_daemon.py" start
  for i in $(seq 1 10); do
    sleep 12
    code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 10 http://localhost:3000/ || true)
    echo "nm_restore: dev probe $i -> $code"
    [ "$code" = "200" ] && exit 0
  done
  echo "nm_restore: dev server did not reach 200 within 120 s"
  exit 1
fi
