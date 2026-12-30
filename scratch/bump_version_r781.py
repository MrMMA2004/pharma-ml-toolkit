#!/usr/bin/env python3
"""r781 — the v1.2.314 version pump (the release firing's carrier sweep).

Bumps 1.2.313 -> 1.2.314 across the thirteen text carriers + the
version_info.txt quadruple lockstep + the sbom JSON walk. Deliberately
EXCLUDED from the blind sweep (historical records, kept as-is):
CHANGELOG.md (gets the dedicated [1.2.314] release entry),
docs/RELEASE_READINESS.md (gets the dedicated R781 addendum),
docs/QA/PART36_PHASE0_BASELINE.md (point-in-time QA record),
the tracked versioned zips, the examples/ notebooks (their version pin
lives in EXECUTED CELL OUTPUTS — the re-execution lane refreshes them,
never a text edit), and scratch evidence files.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

REPO = Path("/home/z/my-project")
TK = REPO / "pharma-ml-toolkit"
OLD, NEW = "1.2.313", "1.2.314"

TEXT_CARRIERS = [
    TK / "VERSION",
    TK / "pyproject.toml",
    TK / "src/pharmaml/__init__.py",
    TK / "frontend/package.json",
    TK / "frontend/package-lock.json",
    TK / "frontend/src/lib/version.ts",
    TK / "frontend/src/components/system/__tests__/SessionReportPanel.test.tsx",
    TK / "src-tauri/tauri.conf.json",
    TK / "src-tauri/Cargo.toml",
    TK / "README.md",
    TK / "docs/FEATURES.md",
    REPO / "README.md",
    REPO / "src/lib/toolkit-version.ts",
]


def sub_text(p: Path) -> bool:
    s = p.read_text(encoding="utf-8")
    n = s.replace(OLD, NEW)
    if n != s:
        p.write_text(n, encoding="utf-8")
        return True
    return False


def main() -> int:
    for p in TEXT_CARRIERS:
        if p.is_file():
            print(("bumped " if sub_text(p) else "no-op   ") + str(p.relative_to(REPO)))
        else:
            print("MISSING " + str(p))

    # version_info.txt: the numeric quadruple lockstep + the string pair
    vi = TK / "packaging/windows/version_info.txt"
    s = vi.read_text(encoding="utf-8")
    n = s.replace("(1, 2, 313, 0)", "(1, 2, 314, 0)").replace(OLD, NEW)
    if n != s:
        vi.write_text(n, encoding="utf-8")
        q = len(re.findall(r"\(1, 2, 314, 0\)", n))
        print(f"bumped  packaging/windows/version_info.txt (quadruples={q})")
    else:
        print("no-op   version_info.txt")

    # sbom (JSON version-shaped fields, walk)
    sb = TK / "packaging/sbom/sbom.cdx.json"
    m = json.loads(sb.read_text(encoding="utf-8"))
    changed = []

    def walk(o):
        if isinstance(o, dict):
            for k, v in o.items():
                if isinstance(v, str) and OLD in v and (
                    "version" in k.lower() or v.startswith("pharmaml")
                ):
                    o[k] = v.replace(OLD, NEW)
                    changed.append(k)
                else:
                    walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)

    walk(m)
    if changed:
        sb.write_text(json.dumps(m, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"bumped  packaging/sbom/sbom.cdx.json (fields: {sorted(set(changed))})")
    else:
        print("no-op   sbom.cdx.json")

    # report any stragglers in the shipped tree (excluding the deliberate
    # historical records + the executed-notebook outputs + archives)
    stragglers = []
    for p in TK.rglob("*"):
        if not p.is_file() or p.suffix not in {".py", ".ts", ".tsx", ".json",
                                                ".toml", ".txt", ".md", ".yml"}:
            continue
        rel = str(p.relative_to(REPO))
        if any(x in rel for x in (
            "CHANGELOG.md", "RELEASE_READINESS.md", "PART36_PHASE0_BASELINE.md",
            "dist-archive/", "download/", "/data/", "node_modules",
            ".venv", "examples/", "scratch/")):
            continue
        try:
            if OLD in p.read_text(encoding="utf-8", errors="ignore"):
                stragglers.append(rel)
        except OSError:
            pass
    print("stragglers:", stragglers if stragglers else "none")
    print("VERSION PUMP DONE -> " + NEW)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
