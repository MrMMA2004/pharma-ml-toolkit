#!/usr/bin/env bash
# Start the Python backend and the Vite dev server for full-stack Playwright runs.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SRC="$ROOT/src"
PORT="${PHARMAML_DEV_BACKEND_PORT:-8123}"
TOKEN="${VITE_PHARMAML_TOKEN:-dev-token}"
FRONTEND_PORT="${FRONTEND_PORT:-4173}"

PID_FILE="/tmp/pharmaml-fullstack.pids"
LOG_DIR="/tmp"
BACKEND_LOG="$LOG_DIR/pharmaml-backend.log"
VITE_LOG="$LOG_DIR/pharmaml-vite.log"

# Kill any stale processes recorded by a previous run.
if [[ -f "$PID_FILE" ]]; then
  while read -r pid; do
    [[ -z "$pid" ]] && continue
    if kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
      wait "$pid" 2>/dev/null || true
    fi
  done < "$PID_FILE"
  rm -f "$PID_FILE"
fi

BACKEND_PID=""
VITE_PID=""

cleanup() {
  if [[ -n "${VITE_PID:-}" ]] && kill -0 "$VITE_PID" 2>/dev/null; then
    kill "$VITE_PID" 2>/dev/null || true
    wait "$VITE_PID" 2>/dev/null || true
  fi
  if [[ -n "${BACKEND_PID:-}" ]] && kill -0 "$BACKEND_PID" 2>/dev/null; then
    kill "$BACKEND_PID" 2>/dev/null || true
    wait "$BACKEND_PID" 2>/dev/null || true
  fi
  rm -f "$PID_FILE"
}
trap cleanup EXIT INT TERM

# Backend
PYTHONPATH="$SRC" python3 -c \
  "import asyncio; from pharmaml.api.server import serve; asyncio.run(serve(token='$TOKEN', port=$PORT))" \
  > "$BACKEND_LOG" 2>&1 &
BACKEND_PID=$!
echo "backend pid $BACKEND_PID" >&2
echo "$BACKEND_PID" > "$PID_FILE"

# Wait for backend ready (up to 60s).
ready=0
for i in $(seq 1 60); do
  code=$(curl -s -o /dev/null -w "%{http_code}" \
    "http://127.0.0.1:$PORT/api/v1/datasets" \
    -H "X-Session-Token: $TOKEN" 2>/dev/null || echo "000")
  if [[ "$code" == "200" ]]; then
    ready=1
    break
  fi
  if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
    echo "backend exited early; log:" >&2
    cat "$BACKEND_LOG" >&2
    exit 1
  fi
  sleep 1
done
if [[ "$ready" -ne 1 ]]; then
  echo "backend not ready after 60s; log:" >&2
  cat "$BACKEND_LOG" >&2
  exit 1
fi

# Frontend
cd "$ROOT/frontend"
PHARMAML_DEV_HOST=127.0.0.1 \
PHARMAML_DEV_BACKEND_PORT="$PORT" \
VITE_PHARMAML_TOKEN="$TOKEN" \
  npm run dev -- --port "$FRONTEND_PORT" --strictPort --host 127.0.0.1 \
  > "$VITE_LOG" 2>&1 &
VITE_PID=$!
echo "vite pid $VITE_PID" >&2
echo "$VITE_PID" >> "$PID_FILE"

# Wait for vite ready (up to 90s).
ready=0
for i in $(seq 1 90); do
  code=$(curl -s -o /dev/null -w "%{http_code}" \
    "http://127.0.0.1:$FRONTEND_PORT/" 2>/dev/null || echo "000")
  if [[ "$code" == "200" ]]; then
    ready=1
    break
  fi
  if ! kill -0 "$VITE_PID" 2>/dev/null; then
    echo "vite exited early; log:" >&2
    cat "$VITE_LOG" >&2
    exit 1
  fi
  sleep 1
done
if [[ "$ready" -ne 1 ]]; then
  echo "vite not ready after 90s; log:" >&2
  cat "$VITE_LOG" >&2
  exit 1
fi

# Keep alive until vite exits or we are signalled.
wait "$VITE_PID"
