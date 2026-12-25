#!/usr/bin/env bash
# Start the Python backend and the Vite dev server for full-stack Playwright runs.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SRC="$ROOT/src"
PORT="${PHARMAML_DEV_BACKEND_PORT:-8123}"
TOKEN="${VITE_PHARMAML_TOKEN:-dev-token}"
FRONTEND_PORT="${FRONTEND_PORT:-4173}"

# Backend
PYTHONPATH="$SRC" nohup python3 -c \
  "import asyncio; from pharmaml.api.server import serve; asyncio.run(serve(token='$TOKEN', port=$PORT))" \
  > /tmp/pharmaml-backend.log 2>&1 &
BACKEND_PID=$!
echo "backend pid $BACKEND_PID" >&2

# Wait for backend ready
for i in $(seq 1 30); do
  if curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:$PORT/api/v1/datasets" -H "X-Session-Token: $TOKEN" | grep -q "200"; then
    break
  fi
  sleep 1
done

# Frontend
cd "$ROOT/frontend"
PHARMAML_DEV_HOST=127.0.0.1 \
PHARMAML_DEV_BACKEND_PORT="$PORT" \
VITE_PHARMAML_TOKEN="$TOKEN" \
  nohup npm run dev -- --port "$FRONTEND_PORT" --strictPort --host 127.0.0.1 \
  > /tmp/pharmaml-vite.log 2>&1 &
VITE_PID=$!
echo "vite pid $VITE_PID" >&2

# Wait for vite ready
for i in $(seq 1 30); do
  if curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:$FRONTEND_PORT/" | grep -q "200"; then
    break
  fi
  sleep 1
done

# Keep alive
wait $VITE_PID