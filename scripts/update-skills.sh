#!/usr/bin/env bash
# Controlled check/update procedure for pinned upstream Skills.
# Usage: bash scripts/update-skills.sh <superpowers|ecc> [--fetch] [--apply --upstream-dir <path>]
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
PYTHON_BIN="${PYTHON_BIN:-python3}"
if [[ $# -lt 1 ]]; then
  echo "usage: $0 <superpowers|ecc> [--fetch] [--apply --upstream-dir <path>]" >&2
  exit 2
fi
exec "$PYTHON_BIN" scripts/update_skills.py "$@"
