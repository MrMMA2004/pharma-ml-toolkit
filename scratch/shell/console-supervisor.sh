#!/bin/bash
# r332 console supervisor: self-healing dev-server loop (the reaper's dense cadence countered)
# r719 true-up: `bun run dev` dies in the detached shell — bun's pipe-fallback
# /usr/bin/bash loses the node_modules/.bin PATH ("next: command not found",
# the r531/r463 class, re-hit live this round). The dev_daemon's own r531 fix
# launches the next binary by ABSOLUTE path; the supervisor now does the same.
cd /home/z/my-project
while true; do
  if [ ! -x node_modules/.bin/next ]; then
    bun install >> scratch/console-supervisor.log 2>&1
  fi
  /home/z/my-project/node_modules/.bin/next dev -p 3000 2>&1 | tee -a dev.log
  sleep 3
done
