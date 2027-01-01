#!/usr/bin/env python3
"""r774 — the v1.2.312 version pump across the twelve carriers."""
from __future__ import annotations

import json
import re
from pathlib import Path

REPO = Path("/home/z/my-project")
TK = REPO / "pharma-ml-toolkit"
OLD, NEW = "1.2.311", "1.2.312"

CARRIERS = [
    TK / "VERSION",
    TK / "pyproject.toml",
    TK / "src/pharmaml/__init__.py",
    REPO / "src/lib/toolkit-version.ts",
    TK / "frontend/package.json",
    TK / "src-tauri/tauri.conf.json",
    TK / "src-tauri/Cargo.toml",
    TK / "README.md",
    TK / "docs/FEATURES.md",
]

def sub_text(p: Path) -> bool:
    s = p.read_text(encoding="utf-8")
    n = s.replace(f"{OLD}", NEW)
    if n != s:
        p.write_text(n, encoding="utf-8")
        return True
    return False

for p in CARRIERS:
    if p.is_file():
        print(("bumped " if sub_text(p) else "no-op   ") + str(p.relative_to(REPO)))
    else:
        print("MISSING " + str(p))

# version_info.txt (the Windows VersionInfo quadruple)
vi = TK / "packaging/windows/version_info.txt"
s = vi.read_text(encoding="utf-8")
n = s.replace(f"'{OLD}.0'", f"'{NEW}.0'").replace(
    f"StringStruct('ProductVersion', '{OLD}')",
    f"StringStruct('ProductVersion', '{NEW}')")
if n != s:
    vi.write_text(n, encoding="utf-8")
    print("bumped  packaging/windows/version_info.txt")
else:
    print("no-op   version_info.txt")

# sbom (JSON version fields)
sb = TK / "packaging/sbom/sbom.cdx.json"
m = json.loads(sb.read_text(encoding="utf-8"))
changed = False
def walk(o):
    global changed
    if isinstance(o, dict):
        for k, v in o.items():
            if isinstance(v, str) and OLD in v and ("version" in k.lower() or v.startswith("pharmaml")):
                o[k] = v.replace(OLD, NEW); changed = True
            else:
                walk(v)
    elif isinstance(o, list):
        for v in o: walk(v)
walk(m)
if changed:
    sb.write_text(json.dumps(m, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print("bumped  packaging/sbom/sbom.cdx.json")
else:
    print("no-op   sbom.cdx.json")
print("VERSION PUMP DONE")
