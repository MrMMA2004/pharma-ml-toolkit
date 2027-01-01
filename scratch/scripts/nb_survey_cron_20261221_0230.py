#!/usr/bin/env python3
"""Survey every 1.2.x version string printed in the committed notebook
outputs of examples/*.ipynb, grouped per notebook. Read-only survey."""
import json
import re
from pathlib import Path

ROOT = Path("/home/z/my-project/pharma-ml-toolkit")
pattern = re.compile(r"1\.2\.\d+")

for path in sorted((ROOT / "examples").glob("*.ipynb")):
    notebook = json.loads(path.read_text(encoding="utf-8"))
    hits = []
    for cell in notebook.get("cells", []):
        if cell.get("cell_type") != "code":
            continue
        for output in cell.get("outputs", []):
            chunks = []
            text = output.get("text", "")
            chunks.append("".join(text) if isinstance(text, list) else (text or ""))
            plain = (output.get("data") or {}).get("text/plain", "")
            chunks.append("".join(plain) if isinstance(plain, list) else (plain or ""))
            hits.extend(pattern.findall("\n".join(chunks)))
    if hits:
        from collections import Counter
        print(f"{path.name}: {dict(Counter(hits))}")
