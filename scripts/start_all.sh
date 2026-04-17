#!/usr/bin/env bash
# Start the mock backend and the React app concurrently for a full demo session.
# Requires: python3, uvicorn (pip install -r mock_backend/requirements.txt),
#           and node + npm install already run in web/.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"

cleanup() {
  echo "Stopping demo..."
  [[ -n "${BACKEND_PID:-}" ]] && kill "$BACKEND_PID" 2>/dev/null || true
  [[ -n "${FRONTEND_PID:-}" ]] && kill "$FRONTEND_PID" 2>/dev/null || true
}
trap cleanup EXIT

echo "→ Starting FastAPI mock backend on :8080"
(cd "$ROOT/mock_backend" && uvicorn main:app --port 8080 --reload) &
BACKEND_PID=$!

echo "→ Starting React dev server on :3000"
(cd "$ROOT/web" && npm start) &
FRONTEND_PID=$!

wait
