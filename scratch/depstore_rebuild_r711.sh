#!/usr/bin/env bash
# depstore_rebuild_r711.sh — the documented reaper-race retry loop (r710 pattern).
# Both durable stores at /home/z/.depstore were wiped by the eleventh rollback;
# the frontend in-place tree is gone entirely, the app in-place tree stands but
# its durable store is empty (a partial reap would be unrecoverable).
# Fresh bun installs, stores re-moved into place, nm_restore hardlinks back.
set -uo pipefail

APP_NM="$HOME/my-project/node_modules"
FE_NM="$HOME/my-project/pharma-ml-toolkit/frontend/node_modules"
APP_STORE=/home/z/.depstore/app-nm
FE_STORE=/home/z/.depstore/fe-nm

store_ok() { [ -d "$1" ] && [ -n "$(ls -A "$1" 2>/dev/null)" ]; }

# the r711/r712 drill gap: rollbacks can wipe /home/z/.depstore INCLUDING its
# parent dir, which makes every store mv fail 'No such file or directory';
# recreate the parent before the retry loop (the r711 ad-hoc fix, codified r712)
mkdir -p /home/z/.depstore

for attempt in 1 2 3 4 5; do
  echo "[depstore] attempt $attempt"
  # --- app store ---
  if ! store_ok "$APP_STORE"; then
    cd "$HOME/my-project" || exit 1
    rm -rf "$APP_NM"
    if bun install 2>&1 | tail -1; then
      if [ -x "$APP_NM/.bin/next" ]; then
        rm -rf "$APP_STORE"
        mv "$APP_NM" "$APP_STORE" && echo "[depstore] app-nm landed ($(ls "$APP_STORE" | wc -l) entries)"
      else
        echo "[depstore] app install finished but .bin/next missing — retry"
      fi
    else
      echo "[depstore] app bun install FAILED — retry"
    fi
  fi
  # --- frontend store ---
  if ! store_ok "$FE_STORE"; then
    cd "$HOME/my-project/pharma-ml-toolkit/frontend" || exit 1
    rm -rf "$FE_NM"
    if bun install 2>&1 | tail -1; then
      if [ -x "$FE_NM/.bin/vitest" ]; then
        rm -rf "$FE_STORE"
        mv "$FE_NM" "$FE_STORE" && echo "[depstore] fe-nm landed ($(ls "$FE_STORE" | wc -l) entries)"
      else
        echo "[depstore] fe install finished but .bin/vitest missing — retry"
      fi
    else
      echo "[depstore] frontend bun install FAILED — retry"
    fi
  fi
  if store_ok "$APP_STORE" && store_ok "$FE_STORE"; then
    echo "[depstore] BOTH STORES LANDED on attempt $attempt"
    break
  fi
done

# --- hardlink both trees back in place ---
cd "$HOME/my-project" && bash scratch/nm_restore.sh
rc=$?
echo "[depstore] nm_restore rc=$rc"
exit $rc
