"""Stage-level visualization/download coverage guards.

These tests tie the generated QA matrix to the live frontend stage
registries and check that every computational workspace wires the shared
Visualization + Download block through ``WorkflowShell``.
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

TOOLKIT_ROOT = Path(__file__).resolve().parents[1]
TOOL = TOOLKIT_ROOT / "tools" / "build_stage_coverage.py"
STATUS_JSON = TOOLKIT_ROOT / "docs" / "QA" / "STAGE_COVERAGE_STATUS.json"
MATRIX_MD = TOOLKIT_ROOT / "docs" / "QA" / "STAGE_LEVEL_VISUALIZATION_DOWNLOAD_MATRIX.md"


def test_stage_coverage_matrix_matches_frontend_source() -> None:
    result = subprocess.run(
        [sys.executable, str(TOOL), "--check"],
        cwd=TOOLKIT_ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    assert result.returncode == 0, result.stdout + result.stderr


def test_no_computational_workflow_lacks_the_shared_block() -> None:
    data = json.loads(STATUS_JSON.read_text(encoding="utf-8"))
    computational = [
        w for w in data["workflows"] if w["workflow"] != "introduction"
    ]
    assert computational, "no computational workflows discovered"
    missing = [w["workflow"] for w in computational if not w["stage_result_wired"]]
    assert not missing, f"workflows without stageResult wiring: {missing}"
    assert data["summary"]["status_counts"].get("MISSING", 0) == 0
    assert data["summary"]["producers"] >= 100


def test_matrix_documents_partial_status_honestly() -> None:
    text = MATRIX_MD.read_text(encoding="utf-8")
    assert "PARTIAL" in text
    assert "NOT_APPLICABLE" in text
    assert "not exhaustive" in text
    assert "StageVisualizationDownload.tsx" in text
