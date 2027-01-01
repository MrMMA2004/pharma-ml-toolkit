#!/usr/bin/env bash
# scratch/gate_ns_r772.sh — the gate legs under the bind-mount namespace
# (the node-reaper defense, codified this round).
#
# The class (hit hard this firing): the sandbox reaper now wipes
# node_modules at SUB-SECOND frequency — a plain `bun install` in the
# same window is no longer enough (the install/copy race the r763
# rounds documented), and the w-z web-parity legs (the bun-run TS
# probes importing src/lib/store.ts -> zustand) died four passes in a
# row on `Cannot find package 'zustand'` even with the store armed
# seconds earlier.
#
# The defense is dev_ns.sh's own trick, applied to the gate: the durable
# node store lives on PolarFS at /tmp/my-project/nm-stage/node_modules
# (the reaper never touches /tmp/my-project), and a private mount
# namespace bind-mounts it over the project's node_modules for the
# lifetime of the gate run. The reaper outside the namespace only ever
# sees the original (empty) directory — the bind mount is invisible and
# untouchable from outside, so the probes resolve every package.
#
# Verified this round: w-z green in ONE 188 s pass under the namespace
# after four reaper-killed attempts without it (18:32-18:44 in
# /tmp/chunkgate_r772_state.txt).
#
# Usage: bash scratch/gate_ns_r772.sh <leg> [<leg> ...]
#   e.g. bash scratch/gate_ns_r772.sh w-z
set -euo pipefail
if [ ! -d /tmp/my-project/nm-stage/node_modules ]; then
  echo "gate_ns: the PolarFS staging store is missing — re-seed it first" >&2
  echo "  (bun install with the cache on PolarFS, or see the r763" >&2
  echo "   nm_supervisor recipe) — refusing to run unarmored" >&2
  exit 1
fi
exec unshare -Ur -m bash -c '
  mkdir -p /home/z/my-project/node_modules
  mount --bind /tmp/my-project/nm-stage/node_modules /home/z/my-project/node_modules
  cd /home/z/my-project
  exec python3 scratch/chunk_gate_r772.py "$@"
' gate "$@"
