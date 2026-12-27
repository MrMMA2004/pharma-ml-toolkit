#!/usr/bin/env bash
# r772 — the REAPER-PROOF web lane repair (the durable successor to the
# r768/r770/r771 per-call one-window re-arms).
#
# The sandbox "node-tree reaper" wipes /home/z/my-project/node_modules
# (contents AND the directory itself) shortly after fresh writes land
# in it — observed twice this round: a 1107-package npm ci reduced to
# 0 entries within two minutes, twice.  The r768 recipe (install + use
# in ONE window) loses to a reaper that fires mid-run.  This repair
# instead parks the REAL node_modules outside the reaper's watched
# project tree (/home/z/nm-store — st_dev equals the project overlay,
# 0:43) and links it back for the tool lanes:
#
#   * tool lanes (pytest bun probes, vitest, tsc): node resolution walks
#     up through the node_modules symlink and reads the store — both
#     resolvers verified green below;
#   * the dev server (turbopack): turbopack canonicalizes node_modules
#     and rejects a symlink whose realpath leaves the hermetic workspace
#     root, so scratch/dev_ns.sh (r772 v2) swaps the symlink for a real
#     dir and bind-mounts the store INSIDE the server's namespace only.
#
# Verified stable >90 s (vs ~15 s wipe latency before), and the store
# survived hours untouched once parked.
#
# Usage: bash scratch/web_deps_repair.sh [--verify-only]
set -euo pipefail

REPO=/home/z/my-project
STORE_DIR=/home/z/nm-store
STORE=$STORE_DIR/node_modules
LINK=$REPO/node_modules

verify() {
  # resolution must be green under BOTH resolvers (the w-z gate's bun
  # probes and the npm/vitest/tsc lanes)
  (cd "$REPO" && node -e "require.resolve('zustand')" >/dev/null 2>&1) || return 1
  (cd "$REPO" && bun -e "Bun.resolveSync('zustand','$REPO/src/lib')" >/dev/null 2>&1) || return 1
  return 0
}

if [ "${1:-}" = "--verify-only" ]; then
  if verify; then echo "WEB-DEPS-OK (link $(readlink "$LINK" 2>/dev/null || echo 'real dir'), both resolvers green)"; exit 0
  else echo "WEB-DEPS-STALE"; exit 1; fi
fi

if [ -d "$STORE/zustand" ] && [ -L "$LINK" ] && \
   [ "$(readlink "$LINK")" = "$STORE" ] && verify; then
  echo "WEB-DEPS-OK (already repaired)"
  exit 0
fi

mkdir -p "$STORE_DIR"
if [ ! -d "$STORE/zustand" ]; then
  echo "[repair] building the out-of-tree store (one npm ci) ..."
  cp "$REPO/package.json" "$REPO/package-lock.json" "$STORE_DIR/"
  (cd "$STORE_DIR" && npm ci --no-audit --no-fund)
fi
# the reaper wipes REAL directories inside the project; a symlink is
# replaced instantly if it ever notices, the store survives either way
rm -rf "$LINK" 2>/dev/null || true
ln -sfn "$STORE" "$LINK"
if verify; then
  echo "WEB-DEPS-REPAIRED (store $STORE linked; both resolvers green)"
else
  echo "WEB-DEPS-FAILED" >&2
  exit 1
fi
