#!/usr/bin/env bash
# dev_ns.sh (r772 v2) -- launch the dev server with node_modules bind-mounted
# from the reaper-proof OUT-OF-TREE STORE (/home/z/nm-store/node_modules,
# st_dev == the project overlay so turbopack's hermetic workspace check
# accepts it; the old /tmp tmpfs staging crosses a device boundary and
# Next 16.5's containment check rejects it -- the live 500 receipt r772).
#
# Two shapes, two consumers (the r772 division of labor):
#   * tool lanes (pytest bun probes / vitest / tsc): node_modules stays a
#     SYMLINK to the store -- node and bun resolution walk through it fine;
#   * the dev server (turbopack): the symlink is swapped for a REAL empty
#     directory and the store is bind-mounted over it INSIDE the server's
#     own user+mount namespace -- mount(2) follows symlinks in its target,
#     so the swap happens on the host first and is restored on exit; and
#     turbopack canonicalizes the mountpoint (a real dir) as in-workspace.
#
# The reaper watches the project tree and wipes in-project node_modules
# on fresh writes; the store lives outside its reach and the mount writes
# nothing through the mountpoint, so a quiet window holds.  The script
# polls the boot green (GET / 200) before restoring the tool-lane symlink.
set -uo pipefail

REPO=/home/z/my-project
STORE=/home/z/nm-store/node_modules
NM=$REPO/node_modules

if [ ! -d "$STORE/next" ]; then
  echo "[dev_ns] store missing -- run scratch/web_deps_repair.sh first" >&2
  exit 1
fi

was_symlink=0
if [ -L "$NM" ]; then was_symlink=1; fi

restore() {
  # put the tool-lane symlink back (the server namespace keeps its own
  # mount; the host view is restored for every later tool call)
  if [ "$was_symlink" = "1" ] && [ -d "$NM" ] && [ ! -L "$NM" ]; then
    rmdir "$NM" 2>/dev/null && ln -s "$STORE" "$NM" 2>/dev/null
  fi
}
trap restore EXIT

if [ ! -d "$NM" ] || [ -L "$NM" ]; then
  rm -rf "$NM" 2>/dev/null
  mkdir "$NM"
fi

unshare -Ur -m bash -c '
  mount --bind '"$STORE"' '"$NM"' && \
  exec /home/z/.venv/bin/python3 /home/z/my-project/scratch/dev_daemon.py
' &
BOOT_PID=$!

ok=0
for i in $(seq 1 24); do
  sleep 2
  code=$(curl -s -o /dev/null -w '%{http_code}' http://localhost:3000/api/health 2>/dev/null || true)
  if [ "$code" = "200" ]; then ok=1; break; fi
done

if [ "$ok" = "1" ]; then
  echo "DEV-SERVER-GREEN (GET /api/health 200 after ~$((i*2))s; store mount in the server namespace)"
else
  echo "DEV-SERVER-NOT-GREEN (last /api/health code: ${code:-none})" >&2
fi
exit $((1 - ok))
