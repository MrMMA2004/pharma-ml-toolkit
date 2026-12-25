"""Part 35 Phase 1 — visualization applicability contract checks.

Pins the capability-to-producer matrix against the machine-readable stage
inventory, pins the stat-matrix column cap across server, client, UI and
documentation so the carriers cannot drift apart, and pins the shared stage
block's producer-result applicability guards.
"""

from __future__ import annotations

import json
import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
STATUS = REPO / "docs" / "QA" / "STAGE_COVERAGE_STATUS.json"
MATRIX_DOC = (
    REPO / "docs" / "QA" / "PART35_VISUALIZATION_CAPABILITY_MATRIX.md"
)
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "visualization.py"
STATPLOTS = REPO / "src" / "pharmaml" / "viz" / "statplots.py"
CLIENT = (
    REPO / "frontend" / "src" / "services" / "visualization" / "client.ts"
)
PAGE = (
    REPO / "frontend" / "src" / "features" / "visualization"
    / "VisualizationPage.tsx"
)
SHARED_BLOCK = (
    REPO / "frontend" / "src" / "components" / "workflow"
    / "StageVisualizationDownload.tsx"
)
EN = REPO / "frontend" / "src" / "services" / "i18n" / "en.ts"
FA = REPO / "frontend" / "src" / "services" / "i18n" / "fa.ts"


def test_matrix_column_cap_is_nine_across_server_client_ui_and_docs() -> None:
    route = ROUTE.read_text(encoding="utf-8")
    assert "_MAX_STAT_MATRIX_COLUMNS = 9" in route
    assert "width > _MAX_STAT_MATRIX_COLUMNS" in route
    assert "width > 9" not in route
    assert "a numeric matrix of 2–200 rows x 2–9 columns" in route

    client = CLIENT.read_text(encoding="utf-8")
    assert "export const STAT_MATRIX_MAX_COLUMNS = 9;" in client
    assert "export const STAT_MATRIX_MAX_ROWS = 200;" in client

    page = PAGE.read_text(encoding="utf-8")
    assert "STAT_MATRIX_MAX_COLUMNS" in page
    # no hard-coded bridge column bound left behind in the page
    assert "picked.slice(0, 8)" not in page
    assert "[...bridgeMatrixCols].slice(0, 8)" not in page
    assert "requested.length > 9" not in page
    assert "selectedCount >= 9" not in page

    shared = SHARED_BLOCK.read_text(encoding="utf-8")
    assert "STAT_MATRIX_MAX_COLUMNS" in shared
    assert "STAT_MATRIX_MAX_ROWS" in shared

    en = EN.read_text(encoding="utf-8")
    assert "multi-select 2–9 numeric columns" in en
    assert "2–8 numeric columns" not in en
    fa = FA.read_text(encoding="utf-8")
    assert "۲ تا ۹ ستونِ عددی" in fa
    assert "۲ تا ۸ ستونِ عددی" not in fa

    matrix = MATRIX_DOC.read_text(encoding="utf-8")
    assert "2–200 rows × 2–9 columns" in matrix
    assert "_MAX_STAT_MATRIX_COLUMNS = 9" in matrix
    assert "STAT_MATRIX_MAX_COLUMNS" in matrix


def test_capability_matrix_names_only_real_producers_and_operations() -> None:
    status = json.loads(STATUS.read_text(encoding="utf-8"))
    producer_ids = {p["producer_id"] for p in status["producers"]}
    operation_ids = {
        op["operation_id"]
        for p in status["producers"]
        for op in p["operations"]
    }
    doc = MATRIX_DOC.read_text(encoding="utf-8")
    refs = set(re.findall(r"`([a-z][a-z0-9-]*:[a-z0-9-]+)`", doc))
    assert refs, "the capability matrix names no producer operations"
    unknown = sorted(
        ref
        for ref in refs
        if ref not in producer_ids and ref not in operation_ids
    )
    assert unknown == [], (
        f"capability matrix names unknown producers/operations: {unknown}"
    )


def test_capability_matrix_accounts_for_every_producer_and_operation() -> None:
    status = json.loads(STATUS.read_text(encoding="utf-8"))
    doc = MATRIX_DOC.read_text(encoding="utf-8")
    producer_ids = {p["producer_id"] for p in status["producers"]}
    operation_ids = {
        op["operation_id"]
        for p in status["producers"]
        for op in p["operations"]
    }
    assert len(producer_ids) == 110
    assert len(operation_ids) == 147
    missing_producers = sorted(
        pid for pid in producer_ids if f"`{pid}`" not in doc
    )
    missing_operations = sorted(
        oid for oid in operation_ids if f"`{oid}`" not in doc
    )
    assert missing_producers == [], (
        f"capability matrix omits producers: {missing_producers}"
    )
    assert missing_operations == [], (
        f"capability matrix omits operations: {missing_operations}"
    )


def test_capability_matrix_covers_all_six_stat_kinds_and_engines() -> None:
    doc = MATRIX_DOC.read_text(encoding="utf-8")
    for kind in (
        "histogram",
        "box",
        "ecdf",
        "regression",
        "pairgrid",
        "clustermap",
    ):
        assert kind in doc, f"the capability matrix lost the {kind} kind"
    engines = STATPLOTS.read_text(encoding="utf-8")
    for fn in (
        "plot_histogram",
        "plot_box",
        "plot_ecdf",
        "plot_regression",
        "plot_pairgrid",
        "plot_clustermap",
    ):
        assert f"def {fn}(" in engines, f"the engines lost {fn}"
    assert "/api/v1/visualization/stat" in doc


def test_stage_inventory_operations_are_complete() -> None:
    status = json.loads(STATUS.read_text(encoding="utf-8"))
    summary = status["summary"]
    assert summary["producers"] == len(status["producers"])
    op_count = 0
    for producer in status["producers"]:
        assert producer["status"] in {
            "PASS",
            "PARTIAL",
            "MISSING",
            "BLOCKED",
            "NOT_APPLICABLE",
        }, producer["producer_id"]
        assert producer["visualizations"], producer["producer_id"]
        assert producer["downloads"], producer["producer_id"]
        if producer["status"] == "NOT_APPLICABLE":
            continue
        assert producer["operations"], producer["producer_id"]
        for op in producer["operations"]:
            op_count += 1
            assert op["operation_id"] and op["operation"]
            assert op["input_form"] and op["artifact_owner"]
            assert op["supported_formats"], op["operation_id"]
    assert op_count == summary["operations"]


def test_shared_block_applies_producer_result_applicability_guards() -> None:
    src = SHARED_BLOCK.read_text(encoding="utf-8")
    # matrix kinds are bounded by the same client constants as the page
    assert "STAT_MATRIX_MAX_COLUMNS" in src
    assert "STAT_MATRIX_MAX_ROWS" in src
    assert "rowLabels: boundedRows.map" in src
    assert "colLabels: usedColumns" in src
    # regression uses aligned pairs, never two independently filtered arrays
    assert "pairedValues" in src
    assert "x: backendKind === \"regression\" ? pairedValues.x : null" in src
    assert "y: backendKind === \"regression\" ? pairedValues.y : null" in src
    assert "selectedValues.length >= STAT_MIN_POINTS" in src
    assert "pairedValues.x.length >= STAT_MIN_POINTS" in src
    # inapplicable views state the missing field requirement honestly
    assert "statUnavailableReason" in src
    assert "aligned finite pairs" in src


def test_producer_schema_registry_pins_the_shared_block_only_producers() -> None:
    """The P2 closure: the per-producer result-schema registry exists,
    is consulted by the shared block, and every registered producer is
    a real shared-block-only producer in the capability matrix."""
    registry = (
        REPO / "frontend" / "src" / "services" / "visualization"
        / "producerSchemas.ts"
    )
    src = registry.read_text(encoding="utf-8")
    block = SHARED_BLOCK.read_text(encoding="utf-8")
    # the block consults the registry (disclosure + pre-selection)
    assert "producerSchemaFor" in block
    assert "preferredNumericColumn" in block
    assert "data-producer-schema" in block
    # the registry's verified anchors (source-audited on the merge tree)
    for anchor in (
        '"machine-learning:train"',
        '"machine-learning:select-algorithm"',
        '"pkpd:select-model"',
        '"datasets:split-leakage-audit"',
        '"deep-learning:configure-training"',
        '"visualization:compare"',
    ):
        assert anchor in src, anchor
    # every registered producer must be a producer the capability matrix
    # accounts for (the registry never invents producers)
    matrix = MATRIX_DOC.read_text(encoding="utf-8")
    registered = re.findall(r'producer: "([a-z-]+:[a-z-]+)"', src)
    assert len(registered) >= 18
    for producer in registered:
        assert f"`{producer}`" in matrix, (
            f"registry producer {producer} missing from the capability matrix"
        )
    # the render cache exists route-side and is bounded + honest
    route = ROUTE.read_text(encoding="utf-8")
    assert "_STAT_CACHE_MAX_ENTRIES" in route
    assert "_STAT_CACHE_MAX_BYTES" in route
    assert '"render": "cache-hit"' in route


def test_producer_policy_blocks_non_observational_stages_consistently() -> None:
    src = SHARED_BLOCK.read_text(encoding="utf-8")
    match = re.search(
        r"NON_OBSERVATIONAL_STAGE_SUFFIXES[^=]*=\s*\[(.*?)\];",
        src,
        re.DOTALL,
    )
    assert match is not None, "the non-observational producer list was removed"
    suffixes = set(re.findall(r'"([a-z0-9-]+)"', match.group(1)))
    assert suffixes, "the non-observational producer list is empty"
    assert "backendChartsAllowedForProducer" in src
    assert "if (!backendChartsAllowed)" in src

    status = json.loads(STATUS.read_text(encoding="utf-8"))
    inventory_stages = {
        producer["producer_id"].split(":", 1)[1]
        for producer in status["producers"]
    }
    assert suffixes <= inventory_stages, (
        "producer policy names stages missing from the inventory: "
        f"{sorted(suffixes - inventory_stages)}"
    )

    doc = MATRIX_DOC.read_text(encoding="utf-8")
    documented = set()
    for line in doc.splitlines():
        if "Producer policy:" not in line:
            continue
        row = re.match(r"^\| `[^:`]+:([^`]+)` \|", line)
        assert row is not None, line
        documented.add(row.group(1))
    assert documented == suffixes, (
        "capability matrix producer-policy rows drifted from the shared block: "
        f"matrix-only={sorted(documented - suffixes)}, "
        f"code-only={sorted(suffixes - documented)}"
    )
