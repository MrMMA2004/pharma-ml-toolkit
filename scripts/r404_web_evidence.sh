#!/usr/bin/env bash
# r404 root-web evidence chain: everything inside ONE reaper window.
set -u
cd /home/z/my-project

echo "[1] install $(date +%H:%M:%S)"
bun install >/tmp/root-bun5.log 2>&1 || { echo INSTALL-FAILED; exit 1; }
ls node_modules/.bin/next >/dev/null 2>&1 || { echo NEXT-MISSING; exit 1; }

echo "[2] launch $(date +%H:%M:%S)"
(setsid bash -c 'cd /home/z/my-project && exec ./node_modules/.bin/next dev -p 3000 2>&1 | tee dev.log' >/dev/null 2>&1 < /dev/null &)

echo "[3] wait for compile"
for i in $(seq 1 30); do
  CODE=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 http://localhost:3000/ || true)
  if [ "$CODE" = "200" ]; then echo "GET / -> 200 at $(date +%H:%M:%S)"; break; fi
  sleep 3
done

echo "[4] warm the API lanes + verify"
curl -s --max-time 60 "http://localhost:3000/api/toolkit/zip-size" > /tmp/web-zipsize.json
cat /tmp/web-zipsize.json; echo
curl -s --max-time 60 "http://localhost:3000/api/toolkit/tree?fresh=1" | head -c 300; echo

echo "[5] browser evidence $(date +%H:%M:%S)"
agent-browser open http://localhost:3000/ 2>&1 | tail -2
sleep 8
agent-browser eval "document.body.innerText.slice(0,600).replace(/\n+/g,' | ')" 2>&1 | tail -1
agent-browser screenshot /home/z/my-project/download/web-r404-verify-desktop.png 2>&1 | tail -1
agent-browser set viewport 390 844 2>&1 | head -1
sleep 3
agent-browser screenshot /home/z/my-project/download/web-r404-verify-mobile.png 2>&1 | tail -1
agent-browser errors 2>&1 | tail -3
agent-browser close 2>&1 | head -1
echo "CHAIN-DONE $(date +%H:%M:%S)"
