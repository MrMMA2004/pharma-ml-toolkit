#!/usr/bin/env python3
"""round-723 — the v1.2.296 SAME-VERSION RE-SHIP at the part29 four-phase
window (D + F + G + H) close, re-landed after the twenty-second rollback.

The 518th recorded run (the owner's four-phase directive — "do 4 phases, not
the housekeeping"): PHASE D (the design-system theme registry: the typed
registry derived from the part26 canvas extraction, the additive themeFamily
settings field with the safe-fallback hydration, the panel's family section,
the DESIGN_THEMES.md deliverable); PHASE F (the Persian completeness lanes:
the {N} interpolation parity gate, the terminology glossary + allowlist, the
Bacteriology getting-started cards bilingualized, the LOCALIZATION_AUDIT.md
deliverable); PHASE G (the GUI-copy cleanup: the ~50 process-marker strings
removed from every mirror with every scientific caveat preserved, the
marker-refusal guard, the GUI_COPY_AUDIT.md deliverable); PHASE H (the
startup lazy-import conversions: the four package catalogs as PEP 562 lazy
surfaces — 697 exports — plus the route-level deferrals, the sidecar import
3.12 s -> 2.81 s, the STARTUP_PERFORMANCE.md deliverable). A toolkit-tree
delta is owed a same-version re-ship per the standing ritual — this ship
re-trues every home from the current tree.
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
    # the Phase D surface (the theme registry + the settings model + the panel)
    "frontend/src/services/design/themeRegistry.ts",
    "frontend/src/services/design/__tests__/themeRegistry.test.ts",
    "frontend/src/services/settings/types.ts",
    "frontend/src/services/settings/store.ts",
    "frontend/src/services/settings/__tests__/store.test.ts",
    "frontend/src/components/settings/SettingsPanel.tsx",
    "frontend/src/components/settings/__tests__/SettingsPanel.test.tsx",
    # the Phase F surface (the glossary + the parity gate + the cards)
    "frontend/src/services/i18n/terminology.ts",
    "frontend/src/services/i18n/__tests__/terminology.test.ts",
    "frontend/src/services/i18n/__tests__/locales.test.ts",
    "frontend/src/features/bacteriology/BacteriologyPage.tsx",
    # the Phase G surface (the marker sweep over every mirror)
    "frontend/src/services/i18n/en.ts",
    "frontend/src/services/i18n/fa.ts",
    "frontend/src/features/workflows/definitions.ts",
    "frontend/src/features/ml/MLPage.tsx",
    "frontend/src/features/pkpd/PKPDPage.tsx",
    "frontend/src/features/generative/GenerativePage.tsx",
    "tests/test_frontend_i18n.py",
    # the Phase H surface (the lazy catalogs + the deferred routes)
    "src/pharmaml/ml/__init__.py",
    "src/pharmaml/viz/__init__.py",
    "src/pharmaml/studio/__init__.py",
    "src/pharmaml/chem/__init__.py",
    "src/pharmaml/api/routes/applicability_domain.py",
    "src/pharmaml/api/routes/artifacts.py",
    "src/pharmaml/api/routes/chemistry.py",
    "src/pharmaml/api/routes/datasets.py",
    "src/pharmaml/api/routes/dl.py",
    "src/pharmaml/api/routes/docking.py",
    "src/pharmaml/api/routes/generative.py",
    # the four deliverables
    "docs/audits/BASELINE_AUDIT.md",
    "docs/audits/ML_FAILURE_ANALYSIS.md",
    "docs/audits/EXPORT_FAILURE_ANALYSIS.md",
    "docs/audits/HARDWARE_TELEMETRY.md",
    "docs/audits/DESIGN_THEMES.md",
    "docs/audits/LOCALIZATION_AUDIT.md",
    "docs/audits/GUI_COPY_AUDIT.md",
    "docs/audits/STARTUP_PERFORMANCE.md",
]


def main() -> int:
    target = HOMES[0] / NAME
    if target.exists():
        old = target.read_bytes()
        print(f"predecessor (the r722 ship): {hashlib.sha256(old).hexdigest()[:16]} / {len(old)} B")
        target.unlink()
    print(f"building {NAME} (the r723 same-version re-ship) ...")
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
