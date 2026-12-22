#!/usr/bin/env bash
# r740 gate wrapper: clean leaked loky workers before AND after each group,
# run the named group(s) with XDIST_N=2, print verdict.
set -u
cd /home/z/my-project

clean_workers() {
  pkill -9 -f "joblib.externals.loky" 2>/dev/null
  pkill -9 -f "pytest-xdist" 2>/dev/null
  sleep 1
}

for group in "$@"; do
  clean_workers
  echo "=== pre-group memory: $(free -m | awk 'NR==2{print $7"MB available"}')"
  XDIST_N="${GATE_XDIST-2}" python3 scratch/r740_chunk_gate.py "$group" 2>&1 | tail -2
  clean_workers
done
echo "=== final memory: $(free -m | awk 'NR==2{print $7"MB available"}')"
