#!/usr/bin/env bash
# r404 Stage C browser-acceptance chain: boot the toolkit backend (the
# port-0 handshake runner), capture the PHARMAML-READY line to a 0600
# scratch file, then boot the Vite dev server with the backend proxy +
# the session token so the browser session rides the REAL API
# same-origin. All processes double-fork detached (the reaper lesson).
set -u
cd /home/z/my-project/pharma-ml-toolkit

HANDSHAKE=/tmp/pharmaml-handshake.json
rm -f "$HANDSHAKE"

# 1. backend: run the handshake server, tee its stdout to the capture
#    file inside a detached double-forked shell
setsid bash -c '
  /home/z/.venv/bin/python -m pharmaml.api 2>/tmp/pharmaml-backend.err \
    | stdbuf -oL tee /tmp/pharmaml-handshake.raw >/dev/null
' >/dev/null 2>&1 < /dev/null &

# 2. wait for the handshake line (PHARMAML-READY {...})
for i in $(seq 1 60); do
  if grep -q "PHARMAML-READY" /tmp/pharmaml-handshake.raw 2>/dev/null; then
    break
  fi
  sleep 1
done

if ! grep -q "PHARMAML-READY" /tmp/pharmaml-handshake.raw 2>/dev/null; then
  echo "HANDSHAKE-FAILED" >&2
  tail -5 /tmp/pharmaml-backend.err >&2 || true
  exit 1
fi

# extract the JSON payload from the handshake line
grep "PHARMAML-READY" /tmp/pharmaml-handshake.raw | head -1 \
  | sed 's/.*PHARMAML-READY //' > "$HANDSHAKE"
chmod 600 "$HANDSHAKE"
PORT=$(/home/z/.venv/bin/python -c "import json;print(json.load(open('$HANDSHAKE'))['port'])")
TOKEN=$(/home/z/.venv/bin/python -c "import json;print(json.load(open('$HANDSHAKE'))['token'])")

echo "backend-up port=$PORT"

# 3. frontend: Vite dev on 5174 with the backend proxy + token
cd frontend
setsid env PHARMAML_DEV_BACKEND_PORT="$PORT" VITE_PHARMAML_TOKEN="$TOKEN" \
  bun run dev >/tmp/pharmaml-vite.log 2>&1 < /dev/null &

# 4. wait for the vite server
for i in $(seq 1 60); do
  CODE=$(curl -s -o /dev/null -w "%{http_code}" --max-time 3 http://localhost:5174/ || true)
  if [ "$CODE" = "200" ]; then
    echo "frontend-up GET / -> 200"
    exit 0
  fi
  sleep 1
done
echo "FRONTEND-FAILED" >&2
tail -10 /tmp/pharmaml-vite.log >&2
exit 1
