#!/usr/bin/env bash
# fe1.sh — the one-call vitest window (the r395 recycle class: this
# sandbox instance reaps BOTH node_modules trees at tool-call
# boundaries, so an install and a test run must share ONE call).
# Usage: bash scratch/shell/fe1.sh "<vitest args>"   (e.g. "src/features/... .test.tsx")
set -euo pipefail
cd /home/z/my-project/pharma-ml-toolkit/frontend
if [ ! -x node_modules/.bin/vitest ]; then
  npm ci --no-audit --no-fund --loglevel=error > /dev/null 2>&1 \
    || npm install --no-audit --no-fund --loglevel=error > /dev/null 2>&1
fi
./node_modules/.bin/vitest run ${1:-} --maxWorkers=6
