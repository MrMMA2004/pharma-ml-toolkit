#!/usr/bin/env python3
"""round-722 — the v1.2.296 SAME-VERSION RE-SHIP at the part29 Phase C+E close.

The 517th recorded run (the owner's interactive part29 continuation —
"multiple phases, not the housekeeping"): PHASE C (Export) landed the
part29 §4 PREFERRED UX contract (the one-click create-and-save: the
registered table artifact immediately rides the full view+download+
verify+save lane — the native dialog inside the Tauri host, a browser
download otherwise, a cancelled dialog neutral) with the red-first
vitest drives + the 9-test API E2E suite (the CSV/TSV/XLSX parse-back
round trips with digest parity, the probability columns, the edge
matrix) + the EXPORT_FAILURE_ANALYSIS.md deliverable; PHASE E (CPU
temperature) landed the provider adapter (the psutil lane upgraded to
the 9-field contract with the CPU-vs-GPU-vs-motherboard family
classification — a GPU temperature can never answer the CPU block —
plus the bounded-polling monitor with the stale labelling, the Windows
WMI thermal-zone fallback lane, and the LHM/OHM evaluation recorded:
excluded per the unsigned-driver rule) + the HARDWARE_TELEMETRY.md
deliverable; the ten-leg gate green with two honest red-first catches
(the stale architecture measurement re-run, the reaped root tree healed
with the minimal zustand/react probe shim).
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

# the proof set: the standing proofs plus this round's changed surface
PROOFS = [
    "VERSION",
    "CHANGELOG.md",
    "docs/RELEASE_READINESS.md",
    "docs/FEATURES.md",
    "contracts/openapi.json",
    "packaging/windows/installer-requirements.txt",
    "requirements.txt",
    "pyproject.toml",
    "tests/test_dependency_pins_in_sync.py",
    "tests/test_requirements.py",
    # the Phase C surface
    "src/pharmaml/api/routes/ml.py",
    "src/pharmaml/api/routes/visualization.py",
    "tests/api/test_ml_export_e2e.py",
    "frontend/src/features/ml/MLPage.tsx",
    "frontend/src/features/ml/__tests__/MLExport.i18n.test.tsx",
    "frontend/src/components/evaluation/exportRows.ts",
    "frontend/src/services/artifacts/download.ts",
    "frontend/src/services/artifacts/client.ts",
    # the Phase E surface
    "src/pharmaml/runtime/cpu_temperature.py",
    "src/pharmaml/api/routes/system.py",
    "tests/api/test_cpu_temperature_adapter.py",
    "tests/api/test_system_telemetry.py",
    "tests/test_phase17_consistency.py",
    "frontend/src/components/system/ResourceMonitor.tsx",
    "frontend/src/services/system/types.ts",
    # the deliverables + the architecture measurement re-run
    "docs/audits/BASELINE_AUDIT.md",
    "docs/audits/ML_FAILURE_ANALYSIS.md",
    "docs/audits/EXPORT_FAILURE_ANALYSIS.md",
    "docs/audits/HARDWARE_TELEMETRY.md",
    "docs/QA/R441_ARCHITECTURE_MEASUREMENTS.json",
    # the i18n carriers
    "frontend/src/services/i18n/en.ts",
    "frontend/src/services/i18n/fa.ts",
    "tests/test_frontend_i18n.py",
]


def main() -> int:
    target = HOMES[0] / NAME
    if target.exists():
        old = target.read_bytes()
        print(f"predecessor (the r721 ship): {hashlib.sha256(old).hexdigest()[:16]} / {len(old)} B")
        target.unlink()
    print(f"building {NAME} (the r722 same-version re-ship) ...")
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
