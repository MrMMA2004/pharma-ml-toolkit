"""r775 — the SAME-VERSION v1.2.312 re-ship (the r761/r764/r765
NO-RELEASE precedent): the archive re-built from the
part35-followups-remaining-items TRUE-merge tree so every home
matches main HEAD, while the published v1.2.312 GitHub release and
its EXE/MSI installers stay exactly at their r774-built assets — no
tag, no release, no Windows dispatch (this round's directive carries
no exe/msi instruction)."""
from __future__ import annotations

import hashlib
import re as _re
import subprocess
import sys
import zipfile
from pathlib import Path

REPO = Path("/home/z/my-project")
TOOLKIT = REPO / "pharma-ml-toolkit"
VERSION = (TOOLKIT / "VERSION").read_text().strip()
NAME = f"pharma-ml-toolkit-v{VERSION}.zip"
OFFSITE = Path.home() / "pharma-ml-toolkit-zips"

EXCLUDES = [
    ".pytest_cache/*", "*/.pytest_cache/*", "__pycache__/*", "*/__pycache__/*",
    ".hypothesis", ".hypothesis/*", "*/.hypothesis/*",
    "*.pyc", "catboost_info/*", "*/catboost_info/*",
    "*.log", "*/*.log",
    "artifacts/*", "examples/artifacts/*", "frontend/dist/*",
    "build/theme-shots/*",
    "node_modules", "node_modules/*", "*/node_modules", "*/node_modules/*",
    "*.egg-info", "*.egg-info/*", "*/src/*.egg-info/*",
    "*.zip",
    ".venv/*", "*/.venv/*", "venv/*", "*/venv/*", "env/*", "*/env/*",
    ".git/*", "*/.git/*",
    ".ruff_cache/*", "*/.ruff_cache/*", ".mypy_cache/*", "*/.mypy_cache/*",
    ".tox/*", "*/.tox/*", ".idea/*", "*/.idea/*", ".vscode/*", "*/.vscode/*",
    "download/*", "*/download/*",
    "dist-archive/*", "*/dist-archive/*",
]

HOMES = [
    REPO / "download",
    TOOLKIT / "dist-archive",
    TOOLKIT / "download",
    REPO / "upload",
    REPO / "dist-archive",
]

R775_PROOFS = [
    "VERSION",
    "CHANGELOG.md",
    "contracts/openapi.json",
    "src/pharmaml/ml/dataset_card.py",
    "src/pharmaml/studio/capability_registry.py",
    "tools/connection_audit.py",
    "tools/architecture_metrics.py",
    "frontend/src/features/datasets/MultitaskPanel.tsx",
    "frontend/src/components/registry/ModelRegistry.tsx",
    "frontend/src/services/downloadJson.ts",
    "frontend/src/services/artifacts/download.ts",
    "frontend/src/types/api.d.ts",
    "frontend/src/features/datasets/__tests__/DatasetsClean.i18n.test.tsx",
    "frontend/src/features/datasets/__tests__/DatasetsFeatureSelection.i18n.test.tsx",
    "tests/api/test_card_export_api.py",
    "tests/api/test_multitask_api.py",
    "tests/test_connection_audit.py",
    "tests/test_frontend_services.py",
    "tests/test_phase2_architecture_findings.py",
    "tests/test_frontend_i18n.py",
    "docs/QA/BACKEND_FRONTEND_CONNECTION_AUDIT_R424.md",
    "docs/QA/R441_ARCHITECTURE_MEASUREMENTS.json",
    "docs/QA/STAGE_COVERAGE_STATUS.json",
]


def main() -> int:
    target = HOMES[0] / NAME
    target.unlink(missing_ok=True)
    print(f"building {NAME} (the r775 same-version re-ship) ...")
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
    missing = [p for p in R775_PROOFS if p not in names]
    print(f"proof files missing: {len(missing)}")
    for name in missing:
        print("  MISSING:", name)
    for home in HOMES[1:] + [OFFSITE]:
        home.mkdir(parents=True, exist_ok=True)
        copy = home / NAME
        copy.write_bytes(data)
        with zipfile.ZipFile(copy) as zf:
            assert zf.testzip() is None, f"testzip failed in {copy}"
        assert hashlib.sha256(copy.read_bytes()).hexdigest() == digest
        print(f"home (byte-identical, testzip OK): {copy}")
    forbidden = ("download/", "dist-archive/")
    violations = sorted(n for n in names if n.split("/")[0] in forbidden)
    print(f"composition violations: {len(violations)}")
    for name in violations[:10]:
        print("  VIOLATION:", name)
    token_shapes = {
        "github_pat_": _re.compile(r"github_pat_[A-Za-z0-9_]{8,}"),
        "ghp_": _re.compile(r"ghp_[A-Za-z0-9]{8,}"),
        "AKIA": _re.compile(r"AKIA[0-9-A-Z]{8,}"),
    }
    leaks = []
    with zipfile.ZipFile(target) as zf:
        for name in files:
            if name.endswith((".png", ".jpg", ".zip", ".db", ".pcap", ".parquet")):
                continue
            try:
                text = zf.read(name).decode("utf-8", errors="ignore")
            except Exception:
                continue
            if "/home/z/" in text:
                leaks.append((name, "/home/z/"))
            for label, rx in token_shapes.items():
                if rx.search(text):
                    leaks.append((name, label))
    print(f"real token-shaped leaks: {len(leaks)}")
    for name, needle in leaks[:10]:
        print("  LEAK:", name, needle)
    if leaks or violations or bad is not None or missing:
        return 1
    print("R775-SHIP-OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
