#!/usr/bin/env python3
"""r781 seat-2 absorb: resolve the six merge-conflict files per hunk.

Policy per file (hunk = <<<<<<< HEAD ... ======= ... >>>>>>> seat):
  ours   : keep the HEAD side, drop the seat side
  theirs : keep the seat side, drop the HEAD side
  union  : keep BOTH sides (markers removed)
"""
from pathlib import Path

ROOT = Path("/home/z/my-project")

POLICY = {
    # seat's compare feature needs the import (2 uses in merged body)
    "pharma-ml-toolkit/frontend/src/features/ml/AdvancedValidationPanel.tsx": "theirs",
    # whitespace-only hunk
    "pharma-ml-toolkit/frontend/src/features/ml/__tests__/AdvancedValidationPanel.test.tsx": "ours",
    # HEAD's a11y help-id refinement is newer than the seat's branch point
    "pharma-ml-toolkit/frontend/src/features/datasets/DatasetTableToolsPanel.tsx": "ours",
    # HEAD's prose is the newer union narrative
    "pharma-ml-toolkit/docs/QA/WINDOWS_GUI_PARITY_REVIEW_2026-12-30.md": "ours",
    # generated from openapi.json — HEAD's canonical layout wins
    "pharma-ml-toolkit/frontend/src/types/api.d.ts": "ours",
    # seat's fixture matches the merged client's real payload (model+metric)
    "pharma-ml-toolkit/frontend/src/services/ml/__tests__/nested-validation.test.ts": "theirs",
}

def resolve(text: str, policy: str) -> str:
    out, mode = [], None
    for line in text.splitlines(keepends=True):
        s = line.rstrip("\n")
        if s.startswith("<<<<<<<"):
            mode = "head"
            continue
        if s.startswith("=======") and mode == "head":
            mode = "seat"
            if policy == "ours":
                continue
            continue
        if s.startswith(">>>>>>>") and mode == "seat":
            mode = None
            continue
        if mode == "head":
            if policy in ("ours", "union"):
                out.append(line)
        elif mode == "seat":
            if policy in ("theirs", "union"):
                out.append(line)
        else:
            out.append(line)
    return "".join(out)

for rel, policy in POLICY.items():
    p = ROOT / rel
    raw = p.read_text()
    n = raw.count("<<<<<<<")
    fixed = resolve(raw, policy)
    assert "<<<<<<<" not in fixed and ">>>>>>>" not in fixed, rel
    p.write_text(fixed)
    print(f"resolved {rel}: {n} hunks {policy}")
