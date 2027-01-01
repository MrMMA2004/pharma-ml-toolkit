#!/usr/bin/env bash
# r772 component lane: the full vitest battery + the frontend tsc, one window.
cd /home/z/my-project/pharma-ml-toolkit/frontend
{ npx vitest run --reporter=default 2>&1; echo "VITEST_EXIT=$?"; } > /home/z/my-project/scratch/r772_vitest.txt
npx tsc --noEmit 2>&1; echo "TSC_EXIT=$?" > /home/z/my-project/scratch/r772_tsc.txt
echo "BATTERY DONE" >> /home/z/my-project/scratch/r772_tsc.txt
