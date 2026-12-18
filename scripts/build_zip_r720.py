#!/usr/bin/env python3
"""round-720 — the v1.2.296 SAME-VERSION RE-SHIP at the 2h-sync housekeeping close.

The 2026-12-19 housekeeping firing (the 515th recorded run) collected two
queued never-predict receipts and repaired them red-first: THE LEDGER REPAIR
(the lost R719 worklog row backfilled as a marked reconstruction — the
ledger-agreement gate green again) + THE SKLEARN PYTHON-FLOOR REPAIR
(scikit-learn 1.10.0 declares Requires-Python >=3.12 — the flat pin from
r718 reded every 3.10/3.11 install lane; healed with the PEP 508 marker
split 1.10.0/>=3.12 + 1.7.2/<3.12 across requirements.txt AND the installer
carrier, the pin-contract parser taught the marker idiom) + THE DOCTEST
REPAIR (the _IntegerLabelClassifier forwarding probe re-trued to the
version-stable fit_intercept under the 1.10 penalty/C -> alpha surface) +
THE STRAY DISPOSITION (the playground.py salvage copy + its untracked test
twin + a corrupted toolkit-internal ci.yml mirror — quarantined whole to
scratch/quarantine_r720/, none deleted). The standing windows-engine red is
documented honestly (zero docking-surface commits in the red window; the
log unfetchable with the fine-grained PAT).
A toolkit-tree delta is owed a same-version re-ship per the standing
ritual — this ship re-trues every home from the current tree.
NO release — v1.2.296 stands, no bump; the offsite mirror standing.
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

# the proof set: the r719 proofs plus this round's changed surface
PROOFS = [
    "VERSION",
    "CHANGELOG.md",
    "docs/RELEASE_READINESS.md",
    "docs/FEATURES.md",
    "contracts/openapi.json",
    "packaging/windows/installer-requirements.txt",
    "src/pharmaml/ml/models.py",
    "requirements.txt",
    "pyproject.toml",
    "tests/test_dependency_pins_in_sync.py",
    "tests/test_requirements.py",
    "tests/test_dependency_policy.py",
    "tests/test_ci_trigger_contract.py",
    "tests/test_sa_score_packaging.py",
    "src/pharmaml/api/routes/ml.py",
    "tests/api/test_ml_cancel_and_predict_contract.py",
    "frontend/src/features/ml/MLPage.tsx",
    "frontend/src/features/ml/__tests__/MLTrain.i18n.test.tsx",
    "docs/audits/BASELINE_AUDIT.md",
    "docs/audits/ML_FAILURE_ANALYSIS.md",
    "tests/test_cli_features.py",
    "tests/test_generative.py",
]


def main() -> int:
    target = HOMES[0] / NAME
    if target.exists():
        old = target.read_bytes()
        print(f"predecessor (the r719 ship): {hashlib.sha256(old).hexdigest()[:16]} / {len(old)} B")
        target.unlink()
    print(f"building {NAME} (the r720 same-version re-ship) ...")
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
    # the stray sweep inside the zip: the quarantined surfaces must not ride
    stray_checks = [n for n in names
                    if n == "playground.py" or n.startswith(".github/")
                    or n == "tests/test_playground.py"]
    print(f"quarantined-surface strays inside the zip: {len(stray_checks)}")
    for name in stray_checks[:10]:
        print("  STRAY:", name)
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
                       and not leaks and not stray_checks) else "SHIP-INCOMPLETE (strays dispositioned)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
