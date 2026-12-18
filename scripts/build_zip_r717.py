#!/usr/bin/env python
"""round-717 — the v1.2.296 SAME-VERSION RE-SHIP at the part29 Phase B close.

The 2026-12-18 part29 "all requests are approved" Phase B window (the 512th
recorded run, r717, on the seventeenth-rollback recovery — the lightest shape:
the PAT + the venv + both node_modules trees survived) landed the Phase B
code + docs delta: docs/audits/ML_FAILURE_ANALYSIS.md + the two backend fixes
in routes/ml.py (the fit-end cooperative cancel + the predict rows-column
contract) + the two frontend fixes in MLPage.tsx (the localized job-card
chrome + the failed-cancel banner) + tests/api/test_ml_cancel_and_predict_contract.py
+ the CHANGELOG r717 addendum + the RELEASE_READINESS R717 addendum. A
toolkit-tree delta is owed a same-version re-ship per the standing ritual —
this ship re-trues every home from the current tree. NO release — v1.2.296
stands, no bump; the offsite mirror re-trued to the fresh bytes.
"""
from __future__ import annotations

import hashlib
import subprocess
import zipfile
from pathlib import Path

REPO = Path("/home/z/my-project")
TOOLKIT = REPO / "pharma-ml-toolkit"
VERSION = (TOOLKIT / "VERSION").read_text().strip()
NAME = f"pharma-ml-toolkit-v{VERSION}.zip"
OFFSITE = Path.home() / "pharma-ml-toolkit-zips"

sys_path = __import__("sys").path
sys_path.insert(0, str(REPO / "scratch"))
from build_zip_r709 import EXCLUDES  # the exact r709 exclusion set

HOMES = [
    REPO / "download",
    TOOLKIT / "dist-archive",
    TOOLKIT / "download",
    REPO / "upload",
    REPO / "dist-archive",
]

# the proof set: the r709+r710 proofs plus the r716/r717 audit deliverables
PROOFS = [
    "VERSION",
    "CHANGELOG.md",
    "docs/RELEASE_READINESS.md",
    "docs/FEATURES.md",
    "contracts/openapi.json",
    "tests/test_frontend_services.py",
    "packaging/windows/installer-requirements.txt",
    "packaging/windows/packaging_validation.py",
    "src-tauri/tauri.conf.json",
    "frontend/package.json",
    "tests/api/test_ml_parallelism_safety.py",
    "tests/test_ml_parallelism_reproduction.py",
    "docs/QA/UNINSTALLER_DATA_POLICY.md",
    "packaging/windows/nsis/uninstaller-hooks.nsh",
    "tools/validate_uninstaller_hooks.py",
    "tests/test_ci_trigger_contract.py",
    "src/pharmaml/ml/models.py",
    "src/pharmaml/ml/multiresponse.py",
    "docs/QA/INDEPENDENT_REPOSITORY_AUDIT.md",
    "docs/QA/DEFECT_AND_GAP_REGISTER.md",
    "docs/QA/PROJECT_SKILLS_CATALOG.md",
    "docs/QA/SCRATCH_CLEANUP_AUDIT.md",
    "docs/design/DESIGN_SYSTEM_PART2_AUDIT.md",
    "frontend/src/components/charts/PlotlyFigure.tsx",
    "frontend/src/components/charts/__tests__/PlotlyFigure.test.tsx",
    "docs/audits/BASELINE_AUDIT.md",
    "docs/audits/ML_FAILURE_ANALYSIS.md",
    "tests/api/test_ml_cancel_and_predict_contract.py",
    "frontend/src/features/ml/MLPage.tsx",
    "frontend/src/features/ml/__tests__/MLTrain.i18n.test.tsx",
    "src/pharmaml/api/routes/ml.py",
]


def main() -> int:
    target = HOMES[0] / NAME
    if target.exists():
        old = target.read_bytes()
        print(f"predecessor (the r709 ship): {hashlib.sha256(old).hexdigest()[:16]} / {len(old)} B")
        target.unlink()
    print(f"building {NAME} (the r717 same-version re-ship) ...")
    proc = subprocess.run(
        ["zip", "-r", "-q", str(target), ".", "-x", *EXCLUDES],
        cwd=TOOLKIT,
    )
    if proc.returncode != 0:
        print("zip failed", proc.returncode)
        return proc.returncode
    data = target.read_bytes()
    digest = hashlib.sha256(data).hexdigest()
    with zipfile.ZipFile(target) as zf:
        names = zf.namelist()
        files = [n for n in names if not n.endswith("/")]
        bad = zf.testzip()
    print(f"entries={len(names)} files={len(files)} bytes={len(data)}")
    print(f"testzip first-bad-entry={bad!r}")
    print(f"sha-256={digest}")
    missing = [p for p in PROOFS if p not in names]
    print(f"proof files missing: {len(missing)}")
    for name in missing:
        print("  MISSING:", name)
    # byte-identical copies into every home + the offsite
    for home in HOMES[1:] + [HOMES[0], OFFSITE]:
        home.mkdir(parents=True, exist_ok=True)
        copy = home / NAME
        copy.write_bytes(data)
        with zipfile.ZipFile(copy) as zf:
            assert zf.testzip() is None, f"testzip failed in {copy}"
        assert hashlib.sha256(copy.read_bytes()).hexdigest() == digest
        print(f"home (byte-identical, testzip OK): {copy}")
    # the composition guard
    forbidden = ("scratch/", "download/", "dist-archive/")
    violations = sorted(
        n for n in names if n.split("/")[0] in forbidden
    )
    print(f"composition violations: {len(violations)}")
    for name in violations[:10]:
        print("  VIOLATION:", name)
    # the leak scan — token-SHAPED values only
    import re as _re
    token_shapes = {
        "github_pat_": _re.compile(r"github_pat_[A-Za-z0-9_]{8,}"),
        "ghp_": _re.compile(r"ghp_[A-Za-z0-9]{8,}"),
        "AKIA": _re.compile(r"AKIA[0-9A-Z]{8,}"),
    }
    leaks = []
    with zipfile.ZipFile(target) as zf:
        for name in files:
            if name.endswith((".png", ".jpg", ".zip", ".db", ".pcap", ".parquet")):
                continue
            blob = zf.read(name)
            try:
                text = blob.decode("utf-8", "ignore")
            except Exception:
                continue
            for label, pat in token_shapes.items():
                m = pat.search(text)
                if m:
                    leaks.append((name, label))
    print(f"token-shape leaks: {len(leaks)}")
    for name, label in leaks[:10]:
        print(f"  LEAK {label}: {name}")
    # the stray-artifact sweep: no old-version zips left in any home
    strays = []
    for home in HOMES + [OFFSITE]:
        if home.is_dir():
            strays += [p for p in home.glob("*.zip") if p.name != NAME]
    print(f"stray zips outside {NAME}: {len(strays)}")
    for p in strays:
        print("  STRAY:", p)
    print("SHIP-OK" if (bad is None and not missing and not violations
                       and not leaks and not strays) else "SHIP-INCOMPLETE")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
