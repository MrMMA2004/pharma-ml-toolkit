#!/usr/bin/env python3
"""R410 — regenerate contracts/openapi.json from the live FastAPI app.

The part24 Batch-1 lanes (the G-9 environment-card path + the G-7
compare path) shift the contract counts; the committed contract and the
frontend's generated api.d.ts must ride the same re-export.
"""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

TOOLKIT = Path("/home/z/my-project/pharma-ml-toolkit")
sys.path.insert(0, str(TOOLKIT / "src"))

from pharmaml.api import create_app  # noqa: E402


def main() -> int:
    app = create_app(token="contract-export-only")
    schema = app.openapi()
    paths = len(schema["paths"])
    schemas = len(schema["components"]["schemas"])
    out = TOOLKIT / "contracts" / "openapi.json"
    out.write_text(json.dumps(schema, indent=2, ensure_ascii=False) + "\n",
                   encoding="utf-8")
    print(f"contract written: {paths} paths / {schemas} schemas")

    # the frontend d.ts re-export (openapi-typescript, via bun)
    r = subprocess.run(
        ["bun", "run", "generate:types"],
        cwd=TOOLKIT / "frontend",
        capture_output=True, text=True, check=False,
    )
    if r.returncode != 0:
        print("d.ts regeneration FAILED:", (r.stderr or "")[:400])
        return 1
    dts = TOOLKIT / "frontend" / "src" / "types" / "api.d.ts"
    print(f"api.d.ts regenerated: {dts.stat().st_size} B")
    print("compare path present:", '"/api/v1/runs/compare"' in dts.read_text())
    print("card path present:",
          '"/api/v1/runs/{run_id}/environment-card"' in dts.read_text())
    return 0


if __name__ == "__main__":
    sys.exit(main())
