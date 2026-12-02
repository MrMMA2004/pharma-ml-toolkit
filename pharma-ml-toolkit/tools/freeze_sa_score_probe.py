"""The part25 Phase 4 freeze-equivalent probe for the SA Score database.

THE HONEST TIER (the freeze_equivalent.py precedent, scoped to one
property).  The Windows installer and the installed Tauri sidecar are
BLOCKED on this Linux sandbox; what this script proves on the platform
we DO have is the PyInstaller mechanics the Phase depends on:

1. ``--build``  derive a minimal onedir spec in ``/tmp/freeze-sa-score``
                whose datas list is EXACTLY the row the Windows specs
                consume -- ``pharmaml.chem.sa_score_data.build_guard()``
                (the same guard, the same pin, the same destination
                ``rdkit/Contrib/SA_Score``) -- and freeze
                ``tools/freeze_sa_score_driver.py`` with it;
2. ``--run``    run the frozen driver from inside the bundle with cwd=/
                and a scrubbed environment (no ``PHARMAML_SA_FSCORES``),
                parse its ``SA-PROBE`` line and verify: the file landed
                at ``<bundle>/_internal/rdkit/Contrib/SA_Score/``, the
                resolver found it from the frozen ``rdkit`` package
                directory (``rdkit_dir`` inside the bundle), the digest
                verified, and the reference values reproduce;
3. ``--all``    build -> run -> evidence JSON at
                ``packaging/windows/evidence/freeze-sa-score-r414.json``.

Exit code 0 = the frozen bundle scores from the official database;
anything else is a loud failure (a bundle that lost or mangled the file
answers non-zero here, never a degraded score).
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

TOOLKIT = Path(__file__).resolve().parents[1]
SRC = TOOLKIT / "src"
sys.path.insert(0, str(SRC))

from pharmaml.chem.sa_score_data import FSCORES_BUNDLE_DEST

BUILD_DIR = Path(os.environ.get("SA_FREEZE_BUILD_DIR", "/tmp/freeze-sa-score"))
DIST = BUILD_DIR / "dist" / "sa-probe"
BIN = DIST / "sa-probe"
EVIDENCE = TOOLKIT / "packaging" / "windows" / "evidence" / "freeze-sa-score-r414.json"

EXPECTED = {"aspirin": 1.58, "ethanol": 1.98, "caffeine": 2.298}

SPEC = '''# -*- mode: python ; coding: utf-8 -*-
# derived by tools/freeze_sa_score_probe.py -- the SA Score data row is
# the Windows specs' own guarded row (build_guard()), nothing else.
import sys
from pathlib import Path

TOOLKIT = Path(r"{toolkit}")
sys.path.insert(0, str(TOOLKIT / "src"))
from pharmaml.chem.sa_score_data import build_guard  # noqa: E402

_sa_score_datas = build_guard()

a = Analysis(
    [str(TOOLKIT / "tools" / "freeze_sa_score_driver.py")],
    pathex=[str(TOOLKIT / "src")],
    binaries=[],
    datas=list(_sa_score_datas),
    hiddenimports=["pharmaml.chem.sa_scoring", "pharmaml.chem.sa_score_data"],
    hookspath=[],
    runtime_hooks=[],
    # the SA path touches NONE of these at runtime (measured: the
    # heavy-module footprint of sa_score("CCO") after import is empty);
    # modulegraph follows their lazy imports elsewhere in pharmaml, so
    # they are excluded here to keep the probe bundle small.  The Windows
    # specs never exclude them -- the sidecar needs the full stack.
    excludes=["pytest", "_pytest", "mypy", "ruff", "tkinter", "pip",
              "torch", "catboost", "xgboost", "lightgbm", "shap", "numba",
              "llvmlite", "matplotlib", "seaborn", "mordred", "PySide6",
              "pyqtgraph", "scipy", "sklearn", "statsmodels"],
    noarchive=False,
)
pyz = PYZ(a.pure)
exe = EXE(
    pyz, a.scripts, [], exclude_binaries=True, name="sa-probe",
    debug=False, strip=False, upx=False, console=True,
)
coll = COLLECT(exe, a.binaries, a.datas, strip=False, upx=False, name="sa-probe")
'''


def build() -> int:
    BUILD_DIR.mkdir(parents=True, exist_ok=True)
    spec = BUILD_DIR / "sa_probe.spec"
    spec.write_text(SPEC.format(toolkit=str(TOOLKIT)), encoding="utf-8")
    cmd = [
        sys.executable, "-m", "PyInstaller", str(spec),
        "--noconfirm", "--distpath", str(BUILD_DIR / "dist"),
        "--workpath", str(BUILD_DIR / "build"),
    ]
    print(" ".join(cmd), flush=True)
    proc = subprocess.run(cmd, check=False)
    if proc.returncode != 0:
        print(f"FAIL: PyInstaller rc={proc.returncode}", file=sys.stderr)
        return proc.returncode
    internal = DIST / "_internal"
    landed = internal / FSCORES_BUNDLE_DEST / "fpscores.pkl.gz"
    print(f"bundle: {DIST}")
    print(f"landed: {landed} ({'present' if landed.is_file() else 'ABSENT'})")
    return 0 if landed.is_file() else 1


def run() -> int:
    if not BIN.is_file():
        print(f"FAIL: frozen probe {BIN} missing -- run --build first", file=sys.stderr)
        return 2
    env = {k: v for k, v in os.environ.items() if k != "PHARMAML_SA_FSCORES"}
    proc = subprocess.run(
        [str(BIN)], cwd="/", env=env, capture_output=True, text=True, check=False,
    )
    line = next((l for l in proc.stdout.splitlines() if l.startswith("SA-PROBE ")), None)
    if proc.returncode != 0 or line is None:
        print(f"FAIL: frozen probe rc={proc.returncode}\n{proc.stdout[-800:]}\n{proc.stderr[-800:]}",
              file=sys.stderr)
        return 1
    payload = json.loads(line[len("SA-PROBE "):])
    located = payload["located"]
    internal = str((DIST / "_internal").resolve())
    checks = {
        "probe_ran_frozen": payload["frozen"] is True,
        "rdkit_dir_inside_bundle": str(Path(payload["rdkit_dir"]).resolve()).startswith(internal),
        "database_under_rdkit_package_dir": str(Path(located["path"]).resolve())
        == str((DIST / "_internal" / FSCORES_BUNDLE_DEST / "fpscores.pkl.gz").resolve()),
        "digest_verified": located["verified"] is True,
        "source_is_rdkit_wheel": located["source"] == "rdkit-wheel",
        "reference_values": all(
            payload["scores"][k] is not None and abs(payload["scores"][k] - v) <= 0.01
            for k, v in EXPECTED.items()
        ),
        "invalid_accounted": payload["n_invalid"] == 1
        and payload["invalid_score"] is None
        and payload["n_scored"] == 3,
    }
    for key, ok in checks.items():
        print(f"  {'PASS' if ok else 'FAIL'}  {key}")
    payload["checks"] = checks
    payload["verdict"] = "PASS" if all(checks.values()) else "FAIL"
    print(f"frozen SA probe: {payload['verdict']} -- {payload['scores']} "
          f"database={located['path'].replace(internal, '<bundle>')} "
          f"sha256={located['sha256'][:12]}")
    if not all(checks.values()):
        return 1
    EVIDENCE.parent.mkdir(parents=True, exist_ok=True)
    EVIDENCE.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print(f"evidence: {EVIDENCE.relative_to(TOOLKIT)}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--build", action="store_true")
    parser.add_argument("--run", action="store_true")
    parser.add_argument("--all", action="store_true")
    args = parser.parse_args()
    if args.all or not (args.build or args.run):
        return build() or run()
    if args.build:
        return build()
    return run()


if __name__ == "__main__":
    raise SystemExit(main())
