#!/usr/bin/env python3
"""Build skills/ecc/MANIFEST.json — the ECC import manifest (part23 Stage E, §8.1).

Provenance (update these constants when synchronizing with a newer upstream
commit — the full procedure is documented in skills/ecc/README.md §Sync):

  1. git clone https://github.com/affaan-m/ECC /tmp/ecc-upstream
  2. record `git -C /tmp/ecc-upstream rev-parse HEAD` below
  3. cp -a /tmp/ecc-upstream/skills/. skills/ecc/   (verbatim; never edit in place)
  4. cp /tmp/ecc-upstream/LICENSE skills/ecc/LICENSE
  5. python3 scripts/build_ecc_manifest.py          (regenerates MANIFEST.json)
  6. run the verification suite: pytest pharma-ml-toolkit/tests/test_ecc_manifest.py

The manifest is deterministic: skills sorted by name, files sorted by path,
skill_sha256 = sha256 over the newline-joined "relpath:filehash" lines.
"""
from __future__ import annotations

import hashlib
import json
import sys
from datetime import date
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ECC = REPO / "skills" / "ecc"
MANIFEST = ECC / "MANIFEST.json"

UPSTREAM_REPO = "https://github.com/affaan-m/ECC"
UPSTREAM_COMMIT = "4adeee6732a12d1540f49a4d50a38ce8c97f9a53"
UPSTREAM_COMMIT_DATE = "2026-11-19T20:13:45-05:00"
IMPORT_DATE = date.today().isoformat()
IMPORTED_BY = "part23 Stage E (§8.1) — the PharmaML repository ECC import"


def sha256_file(p: Path) -> str:
    h = hashlib.sha256()
    with p.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main() -> int:
    if not ECC.is_dir():
        print(f"FAIL: {ECC} missing")
        return 1
    skills: list[dict] = []
    for d in sorted(p for p in ECC.iterdir() if p.is_dir()):
        files = []
        for f in sorted(p for p in d.rglob("*") if p.is_file()):
            rel = f.relative_to(d).as_posix()
            files.append({"path": rel, "sha256": sha256_file(f), "bytes": f.stat().st_size})
        if not any(x["path"] == "SKILL.md" for x in files):
            print(f"WARN: {d.name} has no SKILL.md (imported verbatim anyway)")
        lines = "\n".join(f"{x['path']}:{x['sha256']}" for x in files)
        skills.append({
            "name": d.name,
            "upstream_path": f"skills/{d.name}",
            "local_path": f"skills/ecc/{d.name}",
            "skill_sha256": hashlib.sha256(lines.encode()).hexdigest(),
            "files": files,
        })
    license_path = ECC / "LICENSE"
    manifest = {
        "upstream": {
            "repository": UPSTREAM_REPO,
            "commit": UPSTREAM_COMMIT,
            "commit_date": UPSTREAM_COMMIT_DATE,
            "import_date": IMPORT_DATE,
            "imported_by": IMPORTED_BY,
            "license": "MIT — preserved verbatim at skills/ecc/LICENSE "
                       "(Copyright (c) 2026 Affaan Mustafa)",
            "license_sha256": sha256_file(license_path) if license_path.is_file() else None,
        },
        "skill_count": len(skills),
        "file_count": sum(len(s["files"]) for s in skills),
        "skills": skills,
    }
    MANIFEST.write_text(json.dumps(manifest, indent=1) + "\n", encoding="utf-8")
    print(f"MANIFEST.json written: {manifest['skill_count']} skills, "
          f"{manifest['file_count']} files, upstream {UPSTREAM_COMMIT[:12]}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
