#!/usr/bin/env bash
# R419 close-out web verification: the reaper kills the dev tree between
# tool calls, so the whole ritual rides ONE call — install (double pass),
# daemon restart, then the probes with in-call retries.
set -u
cd /home/z/my-project
bun install >/dev/null 2>&1
bun install >/dev/null 2>&1
python3 scratch/scripts/dev_daemon.py start >/dev/null 2>&1
CODE="(no probe)"
for i in 1 2 3 4 5 6; do
  sleep 8
  CODE=$(curl -s -o /dev/null -w "%{http_code}" --max-time 30 http://localhost:3000/)
  echo "attempt $i: GET / -> $CODE"
  [ "$CODE" = "200" ] && break
  python3 scratch/scripts/dev_daemon.py start >/dev/null 2>&1
done
if [ "$CODE" = "200" ]; then
  echo "== zip-size =="
  curl -s --max-time 30 "http://localhost:3000/api/toolkit/zip-size"; echo
  echo "== version stamp in SSR HTML =="
  curl -s --max-time 30 http://localhost:3000/ | grep -oE "1\.2\.28[0-9]" | sort | uniq -c
else
  echo "SERVER NEVER REACHED 200"
  tail -5 dev.log
fi
