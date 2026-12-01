#!/usr/bin/env bash
# r405 Stage-D browser-acceptance chain: boot the real backend + the Vite
# dev server (the r404 chain's boot, unchanged), then verify the Mineral
# identity and capture the §6.2 viewport sweep — everything inside ONE
# reaper window.
set -u
cd /home/z/my-project/pharma-ml-toolkit

HANDSHAKE=/tmp/pharmaml-handshake.json
rm -f "$HANDSHAKE"

setsid bash -c '
  /home/z/.venv/bin/python -m pharmaml.api 2>/tmp/pharmaml-backend.err \
    | stdbuf -oL tee /tmp/pharmaml-handshake.raw >/dev/null
' >/dev/null 2>&1 < /dev/null &

for i in $(seq 1 60); do
  if grep -q "PHARMAML-READY" /tmp/pharmaml-handshake.raw 2>/dev/null; then break; fi
  sleep 1
done
if ! grep -q "PHARMAML-READY" /tmp/pharmaml-handshake.raw 2>/dev/null; then
  echo "HANDSHAKE-FAILED" >&2; tail -5 /tmp/pharmaml-backend.err >&2 || true; exit 1
fi
grep "PHARMAML-READY" /tmp/pharmaml-handshake.raw | head -1 \
  | sed 's/.*PHARMAML-READY //' > "$HANDSHAKE"
chmod 600 "$HANDSHAKE"
PORT=$(/home/z/.venv/bin/python -c "import json;print(json.load(open('$HANDSHAKE'))['port'])")
TOKEN=$(/home/z/.venv/bin/python -c "import json;print(json.load(open('$HANDSHAKE'))['token'])")
echo "backend-up port=$PORT"

cd frontend
setsid env PHARMAML_DEV_BACKEND_PORT="$PORT" VITE_PHARMAML_TOKEN="$TOKEN" \
  bun run dev >/tmp/pharmaml-vite.log 2>&1 < /dev/null &
for i in $(seq 1 60); do
  CODE=$(curl -s -o /dev/null -w "%{http_code}" --max-time 3 http://localhost:5174/ || true)
  if [ "$CODE" = "200" ]; then echo "frontend-up GET / -> 200"; break; fi
  sleep 1
done

# ---- the Mineral identity verification ----
agent-browser open http://localhost:5174/ 2>&1 | tail -1
sleep 9
echo "--- identity probes ---"
agent-browser eval "JSON.stringify({
  mark: !!document.querySelector('header svg'),
  markPaths: document.querySelectorAll('header svg path').length,
  font: getComputedStyle(document.body).fontFamily.slice(0, 40),
  primary: getComputedStyle(document.documentElement).getPropertyValue('--primary').trim(),
  radius: getComputedStyle(document.documentElement).getPropertyValue('--radius').trim(),
  bg: getComputedStyle(document.body).backgroundColor,
  title: document.title,
})" 2>&1 | tail -1

# ---- the §6.2 viewport sweep (the directive's six sizes) ----
for vp in "1920 1080 desktop-1920" "1440 900 desktop-1440" "1024 768 desktop-1024" "768 900 tablet-768" "390 844 mobile-390"; do
  set -- $vp
  agent-browser set viewport "$1" "$2" 2>&1 | head -1
  sleep 3
  agent-browser screenshot "/home/z/my-project/download/web-r405-stage-d-$3.png" 2>&1 | tail -1
done

echo "--- overflow probe (390px must not scroll horizontally) ---"
agent-browser set viewport 390 844 2>&1 | head -1
sleep 2
agent-browser eval "JSON.stringify({hScroll: document.documentElement.scrollWidth > document.documentElement.clientWidth, scrollW: document.documentElement.scrollWidth})" 2>&1 | tail -1

agent-browser errors 2>&1 | tail -3
agent-browser close 2>&1 | head -1
echo "STAGE-D-CHAIN-DONE $(date +%H:%M:%S)"
