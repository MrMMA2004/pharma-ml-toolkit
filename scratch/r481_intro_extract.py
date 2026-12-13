#!/usr/bin/env python3
"""r481: extract the ten workflow INTRODUCTION arrays from
definitions.ts -> the evidence JSON + the en.ts workflowIntroductions
branch (byte-identical lines, mechanical extraction like r480's)."""

from __future__ import annotations

import json
import re
from pathlib import Path

DEFS = Path(
    "/home/z/my-project/pharma-ml-toolkit/frontend/src/features/workflows/definitions.ts"
)
OUT = Path("/home/z/my-project/scratch")
STRING = r'"(?:[^"\\]|\\.)*"'

ORDER = [
    "introduction",
    "datasets",
    "machine-learning",
    "deep-learning",
    "generative-ai",
    "molecular-docking",
    "pkpd",
    "molecular-dynamics",
    "bacteriology-amr",
    "visualization",
]


def main() -> None:
    src = DEFS.read_text(encoding="utf-8")
    evidence: dict[str, list[str]] = {}
    # each definition block: find `id: "<wid>"` then the following
    # `introduction: [ ... ],` array
    for wid in ORDER:
        m = re.search(
            r'id: "' + re.escape(wid) + r'".*?introduction: \[(.*?)\],\n',
            src,
            re.S,
        )
        assert m, f"no introduction for {wid}"
        lines = [json.loads(x) for x in re.findall(STRING, m.group(1))]
        assert lines and all(isinstance(x, str) and x for x in lines), wid
        evidence[wid] = lines

    OUT.joinpath("r481_intro_evidence.json").write_text(
        json.dumps(evidence, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    total = sum(len(v) for v in evidence.values())
    lines_out = []
    for wid in ORDER:
        key = wid if re.match(r"^[a-z]+$", wid) else f'"{wid}"'
        lines_out.append(f"    {key}: [")
        for line in evidence[wid]:
            esc = line.replace("\\", "\\\\").replace('"', '\\"')
            lines_out.append(f'      "{esc}",')
        lines_out.append("    ],")
    OUT.joinpath("r481_en_branch.txt").write_text(
        "\n".join(lines_out) + "\n", encoding="utf-8"
    )
    print(f"workspaces: {len(evidence)}  intro lines total: {total}")
    for wid in ORDER:
        print(f"  {wid}: {len(evidence[wid])} lines")


if __name__ == "__main__":
    main()
