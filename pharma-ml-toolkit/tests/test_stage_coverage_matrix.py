"""Stage-coverage matrix consistency (part31 §7.3 / §12.4 — the
no-untracked-producer guard the STAGE_LEVEL_VISUALIZATION_TEST_REPORT
names as the standing artifact's automated check).

The machine-readable producer inventory
``docs/QA/STAGE_COVERAGE_STATUS.json`` is generated from the live
frontend source by ``scripts/build_stage_coverage_matrix.py``. This
suite re-derives the stage registries from the SAME source and fails
when:

* a stage ships without a matrix row — a newly introduced workflow
  stage that the coverage matrix never tracked (the §7.3
  "no untracked producer operation" rule);
* a matrix row references a stage id the live source no longer
  carries — the stale-row face (a removed/renamed stage leaving a
  ghost row that reads as coverage);
* the committed matrix's workflow set drifts from the generator's
  own WORKFLOWS registry — a new workflow page shipped without
  re-running the matrix builder;
* a real (non-NOT_APPLICABLE) row's status is MISSING — the matrix
  itself must never stand between a producer and its contract.

The guard is deliberately structural: it never re-runs the whole
extraction (that is the builder's own job — idempotent over the same
tree), it re-derives only the stage registries (the same
``WorkflowStageDef[]`` parsing the builder uses) and cross-checks the
committed JSON against them.
"""
from __future__ import annotations

import importlib.util
import json
from pathlib import Path

REPO = Path(__file__).resolve().parents[1]
TOOLKIT_ROOT = REPO.parent
MATRIX = REPO / "docs" / "QA" / "STAGE_COVERAGE_STATUS.json"
BUILDER = REPO / "scripts" / "build_stage_coverage_matrix.py"


def _load_builder():
    spec = importlib.util.spec_from_file_location(
        "stage_coverage_builder_under_test", BUILDER
    )
    module = importlib.util.module_from_spec(spec)
    assert spec.loader is not None
    spec.loader.exec_module(module)
    return module


def _live_stage_ids(builder) -> dict[str, set[str]]:
    """The stage registries re-derived from the live page sources."""
    live: dict[str, set[str]] = {}
    for workflow, cfg in builder.WORKFLOWS.items():
        rel = str(cfg["page"])
        text = (REPO / "frontend" / "src" / "features" / rel).read_text(
            encoding="utf-8", errors="replace"
        )
        stages = builder.extract_registry(text)
        live[workflow] = {s["id"] for s in stages}
    return live


def test_every_live_stage_has_a_matrix_row_and_every_row_tracks_a_live_stage():
    builder = _load_builder()
    live = _live_stage_ids(builder)
    document = json.loads(MATRIX.read_text(encoding="utf-8"))

    rows_by_workflow: dict[str, dict[str, dict[str, object]]] = {}
    for row in document["producers"]:
        rows_by_workflow.setdefault(
            str(row["workflow_id"]), {}
        )[str(row["navigation_stage"])] = row

    untracked: list[str] = []
    stale: list[str] = []
    for workflow, stage_ids in live.items():
        # the generator emits the shell's own synthetic "overview"
        # chrome row per workflow (NOT_APPLICABLE — navigation chrome,
        # not a producer); the live registries don't carry it, so the
        # cross-check admits it explicitly
        tracked = rows_by_workflow.get(workflow, {})
        for stage_id in stage_ids | {"overview"}:
            if stage_id not in tracked:
                untracked.append(f"{workflow}/{stage_id}")
        for stage_id in tracked:
            if stage_id not in stage_ids | {"overview"}:
                stale.append(f"{workflow}/{stage_id}")

    assert untracked == [], (
        "part31 §7.3 — stages shipped without a coverage-matrix row "
        f"(re-run scripts/build_stage_coverage_matrix.py): {untracked}"
    )
    assert stale == [], (
        "stale matrix rows reference stages the live source no longer "
        f"carries: {stale}"
    )


def test_the_matrix_workflow_set_matches_the_generators_registry():
    builder = _load_builder()
    document = json.loads(MATRIX.read_text(encoding="utf-8"))
    matrix_workflows = {str(w["workflow_id"]) for w in document["workflows"]}
    builder_workflows = set(builder.WORKFLOWS.keys())
    assert matrix_workflows == builder_workflows, (
        "the committed matrix's workflow set drifted from the "
        "generator's WORKFLOWS registry — a workflow page shipped "
        "without re-running the matrix builder"
    )


def test_no_real_row_is_missing_its_contract():
    document = json.loads(MATRIX.read_text(encoding="utf-8"))
    missing = [
        f"{row['workflow_id']}/{row['navigation_stage']}"
        for row in document["producers"]
        if row["status"] == "MISSING"
    ]
    assert missing == [], (
        f"part31 §7.2 — producers carried as MISSING: {missing}"
    )


def test_every_status_uses_the_vocabulary():
    document = json.loads(MATRIX.read_text(encoding="utf-8"))
    vocabulary = set(document["status_vocabulary"])
    off_vocabulary = [
        f"{row['workflow_id']}/{row['navigation_stage']}={row['status']}"
        for row in document["producers"]
        if str(row["status"]) not in vocabulary
    ]
    assert off_vocabulary == [], (
        f"statuses outside the §7.2 vocabulary: {off_vocabulary}"
    )
