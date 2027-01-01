#!/usr/bin/env python3
"""r480: extract the ten page stage registries -> the evidence JSON +
the en.ts stageVocabulary branch (byte-identical labels/descriptions).

The flight-4 source of truth is the pages' own STAGES arrays; this
script generates the dictionary branch mechanically so the English
side can never drift from the registry (the vitest parity suite and
the Python twin re-prove it, this is the authoring pass)."""

from __future__ import annotations

import json
import re
from pathlib import Path

FE = Path("/home/z/my-project/pharma-ml-toolkit/frontend/src/features")
OUT = Path("/home/z/my-project/scratch")

# (workflowId, page path) in the WORKSPACES registry order
PAGES = [
    ("introduction", FE / "introduction" / "IntroductionPage.tsx"),
    ("datasets", FE / "datasets" / "DatasetsPage.tsx"),
    ("machine-learning", FE / "ml" / "MLPage.tsx"),
    ("deep-learning", FE / "dl" / "DLPage.tsx"),
    ("generative-ai", FE / "generative" / "GenerativePage.tsx"),
    ("molecular-docking", FE / "docking" / "DockingPage.tsx"),
    ("pkpd", FE / "pkpd" / "PKPDPage.tsx"),
    ("molecular-dynamics", FE / "md" / "MDPage.tsx"),
    ("bacteriology-amr", FE / "bacteriology" / "BacteriologyPage.tsx"),
    ("visualization", FE / "visualization" / "VisualizationPage.tsx"),
]

STRING = r'"(?:[^"\\]|\\.)*"'


def extract_stages(src: str) -> list[dict]:
    m = re.search(
        r"const [A-Z_]+_STAGES: readonly WorkflowStageDef\[\] = \[(.*?)^\];",
        src,
        re.S | re.M,
    )
    if not m:
        raise SystemExit("no STAGES array found")
    body = m.group(1)
    stages = []
    # entries carry no nested braces — split on the flat blocks
    for block in re.finditer(r"\{([^{}]*)\}", body):
        inner = block.group(1)
        if not re.search(r"\bid:\s*" + STRING, inner):
            continue
        sid = json.loads(re.search(r"\bid:\s*(" + STRING + ")", inner).group(1))
        label = json.loads(re.search(r"\blabel:\s*(" + STRING + ")", inner).group(1))
        d_at = inner.index("description:")
        parts = re.findall(STRING, inner[d_at:])
        description = "".join(json.loads(p) for p in parts)
        stages.append({"id": sid, "label": label, "description": description})
    return stages


def ts_str(s: str) -> str:
    return '"' + s.replace("\\", "\\\\").replace('"', '\\"') + '"'


def main() -> None:
    evidence: dict[str, list[dict]] = {}
    for wid, path in PAGES:
        src = path.read_text(encoding="utf-8")
        # confirm the page wires this exact workflowId to the shell
        assert f'workflowId="{wid}"' in src, f"{path} does not wire {wid}"
        evidence[wid] = extract_stages(src)

    total = sum(len(v) for v in evidence.values())
    OUT.joinpath("r480_stage_evidence.json").write_text(
        json.dumps(evidence, ensure_ascii=False, indent=2), encoding="utf-8"
    )

    lines = []
    for wid, stages in evidence.items():
        key = wid if re.match(r"^[a-z]+$", wid) else ts_str(wid)
        lines.append(f"    {key}: {{")
        for s in stages:
            lines.append(
                f"      {ts_str(s['id'])}: {{"
                f" label: {ts_str(s['label'])},"
                f" description: {ts_str(s['description'])} }},"
            )
        lines.append("    },")
    branch = "\n".join(lines) + "\n"
    OUT.joinpath("r480_en_branch.txt").write_text(branch, encoding="utf-8")
    print(f"workspaces: {len(evidence)}  stages total: {total}")
    for wid, stages in evidence.items():
        print(f"  {wid}: {len(stages)}")


if __name__ == "__main__":
    main()
