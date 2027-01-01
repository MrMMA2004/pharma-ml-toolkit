#!/usr/bin/env bash
# r400 web-verify window: install -> daemon -> probe -> API -> screenshots.
# Everything node_modules-dependent in ONE tool-call window (the reaper class).
set -u
cd /home/z/my-project

echo "=== clean stale servers ==="
pkill -f 'next dev' 2>/dev/null; pkill -f 'next-server' 2>/dev/null; sleep 1

echo "=== install ==="
bun install 2>&1 | tail -1

echo "=== boot daemon ==="
python3 scratch/scripts/dev_daemon.py start
for i in $(seq 1 12); do
  sleep 6
  code=$(curl -s -o /dev/null -w '%{http_code}' http://localhost:3000/ || echo 000)
  echo "probe $i: $code"
  [ "$code" = "200" ] && break
done

echo "=== zip-size API ==="
curl -s http://localhost:3000/api/toolkit/zip-size; echo

echo "=== browser: desktop ==="
agent-browser open http://localhost:3000/ 2>&1 | tail -1 || { agent-browser install 2>&1 | tail -1; agent-browser open http://localhost:3000/ 2>&1 | tail -1; }
agent-browser set viewport 1440 900
agent-browser wait --load networkidle 2>&1 | tail -1
agent-browser wait 2500
agent-browser screenshot download/r400-desktop.png 2>&1 | tail -1
agent-browser errors 2>&1 | tail -3

echo "=== banner + pins text check ==="
agent-browser snapshot -c 2>&1 | grep -oE '1\.2\.27[01]|8,?907|2,?011|641,?760' | sort | uniq -c | head -8

echo "=== mobile ==="
agent-browser set viewport 390 844
agent-browser reload 2>&1 | tail -1
agent-browser wait --load networkidle 2>&1 | tail -1
agent-browser wait 2000
agent-browser screenshot download/r400-mobile-pins.png 2>&1 | tail -1

echo "=== explorer view (best effort) ==="
agent-browser set viewport 1440 900
agent-browser find text "Explorer" click 2>&1 | tail -1 || agent-browser find text "Code" click 2>&1 | tail -1
agent-browser wait 2500
agent-browser screenshot download/r400-explorer.png 2>&1 | tail -1

echo "=== close ==="
agent-browser close 2>&1 | tail -1
ls -la download/r400-*.png 2>/dev/null
echo "WINDOW DONE"
