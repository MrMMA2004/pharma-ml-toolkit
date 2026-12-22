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


def _load_builder():
    """Import the authoritative builder module (its WORKFLOW_IDS /
    STAGE_ARRAY / STAGE_OBJECT parsing is the same source the builder
    itself uses, so the guard re-derives exactly what it derives)."""
    import importlib.util

    spec = importlib.util.spec_from_file_location(
        "build_stage_coverage_under_test", TOOL
    )
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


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


def test_matrix_documents_operation_level_evidence_honestly() -> None:
    text = MATRIX_MD.read_text(encoding="utf-8")
    data = json.loads(STATUS_JSON.read_text(encoding="utf-8"))
    assert "PASS" in text
    assert "NOT_APPLICABLE" in text
    assert "Producer Operation Inventory" in text
    assert "StageVisualizationDownload.serializers.test.tsx" in text
    assert "StageVisualizationDownload.tsx" in text
    assert data["summary"]["status_counts"].get("PARTIAL", 0) == 0
    assert data["summary"]["status_counts"].get("PASS", 0) >= 100
    assert data["summary"]["operations"] > data["summary"]["producers"] - 4


def test_computational_producers_enumerate_operations_with_evidence() -> None:
    data = json.loads(STATUS_JSON.read_text(encoding="utf-8"))
    computational = [
        p for p in data["producers"] if p["workflow_id"] != "introduction"
    ]
    serializer = TOOLKIT_ROOT / (
        "frontend/src/components/workflow/__tests__/"
        "StageVisualizationDownload.serializers.test.tsx"
    )
    assert serializer.is_file()
    serializer_text = serializer.read_text(encoding="utf-8")
    for token in (
        "EXPORT_FORMATS",
        "HTML report",
        "Save cancelled.",
        "Download failed:",
        "compareDocumentPosition",
    ):
        assert token in serializer_text

    seen_operation_ids: set[str] = set()
    for producer in computational:
        assert producer["status"] == "PASS", producer["producer_id"]
        assert producer["dom_order_verified"] is True
        assert producer["frontend_tests"], producer["producer_id"]
        assert producer["backend_tests"], producer["producer_id"]
        assert producer["operations"], producer["producer_id"]
        for operation in producer["operations"]:
            for field in (
                "operation_id",
                "operation",
                "input_form",
                "backend_routes",
                "artifact_owner",
                "supported_formats",
            ):
                assert operation[field], (producer["producer_id"], field)
            assert operation["operation_id"] not in seen_operation_ids
            seen_operation_ids.add(operation["operation_id"])
            assert operation["artifact_owner"] == producer["workflow_id"]
            assert operation["supported_formats"] == [
                "csv",
                "tsv",
                "xlsx",
                "md",
                "json",
                "html",
            ]
            assert all(
                route.startswith("/api/v1/")
                for route in operation["backend_routes"]
            ), operation["operation_id"]

    informational = [
        p for p in data["producers"] if p["workflow_id"] == "introduction"
    ]
    assert informational
    assert all(p["status"] == "NOT_APPLICABLE" for p in informational)
    assert all(not p["operations"] for p in informational)


def test_multi_operation_stages_are_enumerated_beyond_the_stage_label() -> None:
    data = json.loads(STATUS_JSON.read_text(encoding="utf-8"))
    by_id = {p["producer_id"]: p for p in data["producers"]}
    expected = {
        "bacteriology-amr:genomics": {"Genome upload", "Genomics"},
        "molecular-docking:interactions": {
            "Contact analysis",
            "Consensus scoring",
        },
        "pkpd:diagnostics": {"DDI risk assessment", "NLME estimation"},
        "machine-learning:experimental-design": {
            "RSM experimental design generation",
            "RSM joblib bundle export",
        },
        "generative-ai:generate": {
            "RNN generation",
            "MCTS optimization",
        },
    }
    for producer_id, operation_names in expected.items():
        actual = {op["operation"] for op in by_id[producer_id]["operations"]}
        assert operation_names <= actual, (producer_id, actual)
        assert len(by_id[producer_id]["operations"]) > 1


def _live_stage_ids() -> dict[str, set[str]]:
    """The stage registries re-derived from the live page sources.

    Migrated from the retired part31 matrix guard (its bidirectional
    no-untracked/no-stale invariant, now pinned against the
    authoritative operation-level builder's schema).
    """
    builder = _load_builder()
    features = TOOLKIT_ROOT / "frontend" / "src" / "features"
    live: dict[str, set[str]] = {}
    for page in sorted(features.glob("*/*Page.tsx")):
        folder = page.parent.name
        if folder not in builder.WORKFLOW_IDS:
            continue
        text = page.read_text(encoding="utf-8", errors="replace")
        match = builder.STAGE_ARRAY.search(text)
        if match is None:
            continue
        stages = builder.STAGE_OBJECT.findall(match.group(1))
        live[builder.WORKFLOW_IDS[folder]] = {s[0] for s in stages}
    return live


def test_every_live_stage_has_a_producer_row_and_every_row_tracks_a_live_stage() -> None:
    """part31 §7.3's bidirectional guard, carried onto the part32
    operation-level model: no shipped stage may lack a producer row,
    and no producer row may reference a stage the live source no
    longer carries (a ghost row that reads as coverage).
    """
    live = _live_stage_ids()
    assert live, "no live stage registries re-derived"
    data = json.loads(STATUS_JSON.read_text(encoding="utf-8"))

    rows_by_workflow: dict[str, set[str]] = {}
    for producer in data["producers"]:
        rows_by_workflow.setdefault(
            producer["workflow_id"], set()
        ).add(producer["stage_id"])

    untracked: list[str] = []
    stale: list[str] = []
    for workflow, stage_ids in live.items():
        tracked = rows_by_workflow.get(workflow, set())
        for stage_id in stage_ids:
            if stage_id not in tracked:
                untracked.append(f"{workflow}/{stage_id}")
        for stage_id in tracked:
            if stage_id not in stage_ids:
                stale.append(f"{workflow}/{stage_id}")

    assert untracked == [], (
        "stages shipped without a producer row (re-run "
        "tools/build_stage_coverage.py): "
        f"{untracked}"
    )
    assert stale == [], (
        "stale producer rows reference stages the live source no "
        f"longer carries: {stale}"
    )
