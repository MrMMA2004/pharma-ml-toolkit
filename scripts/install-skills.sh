#!/usr/bin/env bash
# Idempotent project-local PharmaML Skills installation and validation.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
PYTHON_BIN="${PYTHON_BIN:-python3}"
"$PYTHON_BIN" scripts/install_skills.py
if [[ "${1:-}" != "--skip-validation" ]]; then
  "$PYTHON_BIN" scripts/validate-skills.py
fi
echo "PharmaML Skills installation complete."
