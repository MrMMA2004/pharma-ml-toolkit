#!/usr/bin/env python3
"""R687 (part27 Phase 15 — the provenance.run_id writers) — regenerate
contracts/openapi.json from the live FastAPI app.

The API surface gains one ADDITIVE, optional request field
(``DockFigureRequest.job_id`` — the caller's run context riding the
figure's provenance) plus the new ``POST /datasets/bulk-preview`` path
from r680; the committed contract and the frontend's generated api.d.ts
re-export together so the typed clients carry the new surfaces.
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
    # The app's OpenAPI version is a literal "1" (create_app) — the
    # contract does NOT ride the carrier bump; assert that literal so a
    # future accidental carrier leak fails loudly instead.
    assert schema["info"]["version"] == "1", schema["info"]["version"]
    # the round's own additive surface: the pre-execution bulk preview
    assert "/api/v1/datasets/bulk-preview" in schema["paths"], (
        "the r680 bulk-preview path is missing from the live schema"
    )
    dock_fig = schema["components"]["schemas"]["DockFigureRequest"]
    assert "job_id" in dock_fig["properties"], dock_fig["properties"].keys()
    out = TOOLKIT / "contracts" / "openapi.json"
    out.write_text(json.dumps(schema, indent=2, ensure_ascii=False) + "\n",
                   encoding="utf-8")
    print(f"contract written: {paths} paths / {schemas} schemas")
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
    return 0


if __name__ == "__main__":
    sys.exit(main())
