#!/usr/bin/env python3
"""Stamp the printed version in the eight executed example notebooks:
1.2.298 -> 1.2.299 in CODE-CELL OUTPUTS only (output.text and
output.data['text/plain'], both str and list shapes). Source and
markdown cells untouched. Rewrites each file in nbformat canonical
form (indent=1, ensure_ascii=False, trailing newline)."""
import json
from pathlib import Path

ROOT = Path("/home/z/my-project/pharma-ml-toolkit")
OLD, NEW = "1.2.298", "1.2.299"
TARGETS = [
    "complete_cellline_workflow.ipynb",
    "complete_deep_learning_workflow.ipynb",
    "complete_docking_workflow.ipynb",
    "complete_generative_workflow.ipynb",
    "complete_ml_workflow.ipynb",
    "complete_pk_workflow.ipynb",
    "complete_tuning_workflow.ipynb",
    "pharmaml_walkthrough.ipynb",
]


def stamp_chunks(chunks: list[str]) -> int:
    n = 0
    for i, c in enumerate(chunks):
        if OLD in c:
            chunks[i] = c.replace(OLD, NEW)
            n += 1
    return n


total = 0
for name in TARGETS:
    path = ROOT / "examples" / name
    nb = json.loads(path.read_text(encoding="utf-8"))
    changed = 0
    for cell in nb.get("cells", []):
        if cell.get("cell_type") != "code":
            continue
        for output in cell.get("outputs", []):
            text = output.get("text", "")
            if isinstance(text, str) and OLD in text:
                output["text"] = text.replace(OLD, NEW)
                changed += 1
            elif isinstance(text, list):
                changed += stamp_chunks(text)
            data = output.get("data") or {}
            plain = data.get("text/plain", "")
            if isinstance(plain, str) and OLD in plain:
                data["text/plain"] = plain.replace(OLD, NEW)
                changed += 1
            elif isinstance(plain, list):
                changed += stamp_chunks(plain)
    path.write_text(json.dumps(nb, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"{name}: {changed} output chunk(s) stamped")
    total += changed
print(f"TOTAL: {total} chunks across {len(TARGETS)} notebooks")
