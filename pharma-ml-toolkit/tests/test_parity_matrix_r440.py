"""R440 / part27 Phase 1 — the parity-matrix guard.

The machine-readable Playground/Studio parity matrix
(docs/QA/R440_PLAYGROUND_STUDIO_PARITY_MATRIX.json) is a shipped QA
artifact: this suite pins its schema, its row counts, its classification
vocabulary, and — the part that keeps it honest — cross-checks every
machine-derived column against the live tree:

* the 62 studio rows must be exactly the live capability registry's ids;
* every claimed React surface file must exist under frontend/src/;
* every claimed backend prefix must exist as a real router prefix in
  src/pharmaml/api/routes/ (measured, never asserted by fiat);
* the historical-source anchors (the retirement suite, the R433 matrix,
  the connection audit, the quarantine README) must exist;
* the retired roots must stay absent (the round-304 pins, re-asserted
  here so this suite alone would catch a resurrection).
"""

from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

TOOLKIT = Path(__file__).resolve().parents[1]
MATRIX_PATH = (TOOLKIT / "docs" / "QA" /
               "R440_PLAYGROUND_STUDIO_PARITY_MATRIX.json")

REQUIRED_ROW_KEYS = {
    "legacy_feature", "historical_source", "underlying_engine",
    "current_backend_api", "current_react_workflow", "tests", "status",
    "scientific_validity", "migration_decision",
}
VOCABULARY = {
    "already-present", "missing-but-valid", "superseded-by-safer-method",
    "deprecated-unsafe", "duplicate", "not-applicable",
}


def _matrix() -> dict:
    assert MATRIX_PATH.is_file(), MATRIX_PATH
    return json.loads(MATRIX_PATH.read_text(encoding="utf-8"))


def _rows(m: dict) -> list[dict]:
    return (m["playground_tabs"] + m["studio_capabilities"]
            + m["cross_cutting_features"])


def _router_prefixes() -> set[str]:
    routes = TOOLKIT / "src" / "pharmaml" / "api" / "routes"
    prefixes = set()
    for f in routes.glob("*.py"):
        m = re.search(r'APIRouter\(prefix="([^"]+)"', f.read_text("utf-8"))
        if m:
            prefixes.add(f"/api/v1{m.group(1)}")
    return prefixes


class TestSchema:
    def test_the_classification_vocabulary_is_the_spec_s_own(self) -> None:
        assert set(_matrix()["classification_vocabulary"]) == VOCABULARY

    def test_every_row_carries_every_spec_column(self) -> None:
        for row in _rows(_matrix()):
            missing = REQUIRED_ROW_KEYS - set(row)
            assert not missing, (row["legacy_feature"], missing)

    def test_every_status_is_in_the_vocabulary(self) -> None:
        for row in _rows(_matrix()):
            assert row["status"] in VOCABULARY, row["legacy_feature"]

    def test_the_row_counts_are_pinned(self) -> None:
        m = _matrix()
        assert len(m["playground_tabs"]) == 13
        # r772 truing: the registry-honesty audit split the legacy
        # bestofml row into the integrated algorithm catalog (ml.bestofml
        # -> pharmaml.ml.algorithm_catalog) and the api-only Python
        # library catalogue (ml.python_catalog -> pharmaml.ml.catalog) --
        # the matrix now carries both rows (62 -> 63).
        # r774: the part35-followups absorption added the dataset-card row
        # (ml.dataset_card -> pharmaml.ml.dataset_card, the backend-first
        # card export with the SPA lane the registered next step).
        # r781: the absorbed uncertainty-compare seat added the saved-report
        # comparison row (studio uncertainty: Compare saved uncertainty
        # reports) -- the matrix regenerated with the seat's merge (64 -> 65;
        # the builder's own summary total rides it 84 -> 86).
        assert len(m["studio_capabilities"]) == 65
        assert len(m["cross_cutting_features"]) == 7
        assert m["summary"]["total_rows"] == 86

    def test_the_historical_anchors_are_pinned(self) -> None:
        h = _matrix()["historical_sources"]
        assert h["playground_final_commit"].startswith("3d64ad86^")
        assert h["playground_lines"] == 30047
        assert h["retirement_round"] == 304
        assert "legacy/" in h["studio_quarantine"]
        # measured against the tree: the quarantine pages dir carries
        # exactly the recorded file count (the page modules + dialogs)
        pages = TOOLKIT / "legacy" / "ui" / "pages"
        assert len(list(pages.glob("*.py"))) == h["studio_pages"]
        assert h["studio_sections"] == 18


class TestCrossChecks:
    def test_the_studio_rows_are_exactly_the_live_registry(self) -> None:
        from pharmaml.studio.capability_registry import CAPABILITIES
        matrix_ids = {
            re.search(r"\(([^)]+)\)$", r["legacy_feature"]).group(1)
            for r in _matrix()["studio_capabilities"]
        }
        assert matrix_ids == {c.capability_id for c in CAPABILITIES}

    def test_every_claimed_react_surface_exists(self) -> None:
        for row in _rows(_matrix()):
            p = row["current_react_workflow"].get("surface_path", "")
            if not p:
                continue  # the cross-cutting rows name their own anchors
            assert (TOOLKIT / p).is_file(), (row["legacy_feature"], p)

    def test_every_claimed_backend_api_is_covered_by_a_real_router(self) -> None:
        prefixes = _router_prefixes()
        for row in _rows(_matrix()):
            for api in row["current_backend_api"]:
                # a claim is honest when it IS a router prefix (the
                # studio rows) or a concrete path UNDER one (the
                # playground rows name full route paths)
                assert any(api == p or api.startswith(p + "/")
                           for p in prefixes), (row["legacy_feature"], api)

    def test_the_evidence_carriers_exist(self) -> None:
        for rel in _matrix()["evidence_carriers"]:
            name = rel.split(" (")[0]
            assert (TOOLKIT / name).is_file(), name

    def test_the_ten_current_workspaces_are_the_bridge_targets(self) -> None:
        m = _matrix()
        workspaces = {r["current_react_workflow"]["workspace"]
                      for r in m["studio_capabilities"]}
        expected = {"introduction", "datasets", "machine-learning",
                    "deep-learning", "generative-ai", "molecular-docking",
                    "pkpd", "molecular-dynamics", "visualization"}
        assert expected <= workspaces


class TestTheRetirementStays:
    """The spec's Phase-1 exit gate: the retired roots stay absent."""

    def test_no_root_playground_or_studio_launcher(self) -> None:
        assert not (TOOLKIT / "playground.py").exists()
        assert not (TOOLKIT / "studio.py").exists()
        assert not (TOOLKIT / "tests" / "test_playground.py").exists()

    def test_the_quarantine_stays_quarantined(self) -> None:
        readme = (TOOLKIT / "legacy" / "README.md").read_text("utf-8")
        assert "UNSUPPORTED" in readme
        banner = (TOOLKIT / "legacy" / "studio.py").read_text("utf-8")
        assert "RETIRED" in banner

    def test_no_pyside6_pin_in_the_active_requirements(self) -> None:
        # requirements.txt carries the archival install recipe as
        # COMMENTS (lines 93-101); only active pins count
        active = [ln for ln in
                  (TOOLKIT / "requirements.txt").read_text("utf-8").splitlines()
                  if ln.strip() and not ln.strip().startswith("#")]
        assert not any("pyside6" in ln.lower() for ln in active)


class TestTheVerdict:
    def test_zero_missing_but_valid_rows(self) -> None:
        m = _matrix()
        assert m["summary"]["by_status"].get("missing-but-valid", 0) == 0
        assert "ZERO" in m["summary"]["verdict"]

    def test_the_supersessions_name_their_safer_method(self) -> None:
        superseded = [r for r in _rows(_matrix())
                      if r["status"] == "superseded-by-safer-method"]
        assert len(superseded) == 3
        for row in superseded:
            assert row["scientific_validity"] in {
                "corrected", "engine-valid-gui-retired"}
            assert len(row["migration_decision"]) > 40
        # the two scientific corrections + the one retired GUI surface
        feats = "\n".join(r["legacy_feature"] for r in superseded)
        assert "flat Top-K" in feats
        assert "auto-remove-bad-residues" in feats
        assert "viz.images" in feats


if __name__ == "__main__":
    raise SystemExit(pytest.main([__file__, "-v"]))
