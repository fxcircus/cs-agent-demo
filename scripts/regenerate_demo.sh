#!/usr/bin/env bash
# Regenerate the demo CSV and refresh the copy the React app consumes.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

python3 data_pipeline/generate_demo_csv.py "$@"
echo "✓ Demo data regenerated"
