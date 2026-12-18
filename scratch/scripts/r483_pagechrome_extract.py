#!/usr/bin/env python3
"""r483 flight 7 — the pageChrome extractor (the r480 discipline verbatim).

Extracts the ten pages' WorkflowShell title/purpose/boundaryNotice prop
literals mechanically (no hand transcription -> no drift) and emits:
  1. the en.ts `pageChrome` branch block (to splice after resourceMonitor)
  2. scratch/data/r483_pagechrome_evidence.json (the extracted triples)
The Persian branch is a real hand translation under the flight-1 rules
(written by the session, checked by the twin's bilingual guard).
"""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path("/home/z/my-project/pharma-ml-toolkit/frontend/src")
PAGES: tuple[tuple[str, str], ...] = (
    ("introduction", "features/introduction/IntroductionPage.tsx"),
    ("datasets", "features/datasets/DatasetsPage.tsx"),
    ("machine-learning", "features/ml/MLPage.tsx"),
    ("deep-learning", "features/dl/DLPage.tsx"),
    ("generative-ai", "features/generative/GenerativePage.tsx"),
    ("molecular-docking", "features/docking/DockingPage.tsx"),
    ("pkpd", "features/pkpd/PKPDPage.tsx"),
    ("molecular-dynamics", "features/md/MDPage.tsx"),
    ("bacteriology-amr", "features/bacteriology/BacteriologyPage.tsx"),
    ("visualization", "features/visualization/VisualizationPage.tsx"),
)
ATTR = r'"((?:[^"\\]|\\.)*)"'


def extract(rel: str) -> dict[str, str]:
    src = (ROOT / rel).read_text(encoding="utf-8")
    m = re.search(r"<WorkflowShell\b", src)
    assert m, f"no WorkflowShell in {rel}"
    # the invocation block: up to the stages= line is plenty for the chrome props
    block = src[m.start(): m.start() + 4000]
    out: dict[str, str] = {}
    for prop in ("workflowId", "title", "purpose", "boundaryNotice"):
        pm = re.search(r"\b" + prop + r"=" + ATTR, block)
        assert pm, f"no {prop} prop in {rel}"
        out[prop] = pm.group(1)
    assert out["workflowId"] in {wid for wid, _ in PAGES}, out["workflowId"]
    return out


def esc(s: str) -> str:
    return s.replace("\\", "\\\\").replace('"', '\\"')


def main() -> int:
    triples: dict[str, dict[str, str]] = {}
    for wid, rel in PAGES:
        got = extract(rel)
        assert got["workflowId"] == wid, (wid, got["workflowId"])
        triples[wid] = {
            "title": got["title"],
            "purpose": got["purpose"],
            "boundaryNotice": got["boundaryNotice"],
        }
    lines = ["  pageChrome: {"]
    for wid, vals in triples.items():
        key = wid if re.fullmatch(r"[a-z]+", wid) else f'"{wid}"'
        lines.append(f"    {key}: {{")
        for field in ("title", "purpose", "boundaryNotice"):
            lines.append(f'      {field}: "{esc(vals[field])}",')
        lines.append("    },")
    lines.append("  },")
    block = "\n".join(lines)
    (Path("/home/z/my-project/scratch/logs") / "r483_pagechrome_en_branch.txt").write_text(
        block + "\n", encoding="utf-8"
    )
    Path("/home/z/my-project/scratch/data/r483_pagechrome_evidence.json").write_text(
        json.dumps(triples, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    for wid, vals in triples.items():
        print(f"{wid}: title {len(vals['title'])}B / purpose {len(vals['purpose'])}B / notice {len(vals['boundaryNotice'])}B")
    print(f"OK: {len(triples)} triples extracted; en branch + evidence written")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
