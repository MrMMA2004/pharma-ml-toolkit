"""Part 35 Phase 4 -- the active-learning vertical slice's source pins.

Pins the four legs of the active-learning capability end to end: the
FastAPI route thin over `pharmaml.ml.active_learning` (real engine,
no RDKit), the generated-contract ML client, the typed parser, the
Datasets Clean-stage panel, and the bilingual dictionary twins.
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
SRC = REPO / "src" / "pharmaml"
FRONTEND = REPO / "frontend" / "src"
ROUTES = SRC / "api" / "routes" / "ml.py"
CLIENT = FRONTEND / "services" / "ml" / "client.ts"
PANEL = FRONTEND / "features" / "datasets" / "ActiveLearningPanel.tsx"
PAGE = FRONTEND / "features" / "datasets" / "DatasetsPage.tsx"
TYPES = FRONTEND / "types" / "api.d.ts"
EN = FRONTEND / "services" / "i18n" / "en.ts"
FA = FRONTEND / "services" / "i18n" / "fa.ts"


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def _ts_branch(path: Path, name: str) -> dict[str, str]:
    """Flat `key: "value"` pairs inside one top-level dictionary branch."""
    text = _read(path)
    match = re.search(rf"^  {name}: \{{(.*?)^  \}},", text, re.S | re.M)
    assert match, f"{name} branch missing from {path.name}"
    return dict(re.findall(r'^\s{4}(\w+): "(.*)",$', match.group(1), re.M))


class TestActiveLearningRoutePins:
    def test_route_exists_under_the_ml_router(self) -> None:
        src = _read(ROUTES)
        assert '@router.post("/active-learning/query")' in src
        # the tests/api file carries the path (connection-audit A lane)
        api_tests = _read(REPO / "tests" / "api" / "test_active_learning_api.py")
        assert "/api/v1/ml/active-learning/query" in api_tests
        types = _read(TYPES)
        assert (
            "active_learning_query_api_v1_ml_active_learning_query_post" in types
        )

    def test_route_is_thin_over_the_existing_active_learning_engine(self) -> None:
        src = _read(ROUTES)
        assert "from pharmaml.ml.active_learning import (" in src
        assert "ActiveLearningLoop(" in src
        assert "loop.query(n_query=req.n_query, strategy=req.strategy)" in src
        # no re-implementation of the loop in the route module
        assert "def query(" not in src
        assert "def _scores_uncertainty(" not in src
        assert '"engine": "pharmaml.ml.active_learning"' in src

    def test_route_maps_engine_validation_errors_to_422(self) -> None:
        src = _read(ROUTES)
        assert "except (ValueError, DataValidationError) as exc:" in src
        api_tests = _read(REPO / "tests" / "api" / "test_active_learning_api.py")
        # the real query path is covered (no RDKit gating, no skip)
        assert "test_real_query_returns_ranked_candidates_with_retention_set" in api_tests
        assert "pytest.skip" not in api_tests
        assert "QUERY_STRATEGIES" in api_tests


class TestActiveLearningFrontendPins:
    def test_client_mirrors_the_route_with_generated_request_types(self) -> None:
        client = _read(CLIENT)
        assert "/api/v1/ml/active-learning/query" in client
        assert (
            'type ActiveLearningQueryRequestDto =\n'
            '  components["schemas"]["ActiveLearningQueryRequest"]'
            in client
        )
        assert "async activeLearningQuery(" in client
        assert "export function parseActiveLearningQueryResult(" in client

    def test_panel_calls_the_verb_and_renders_refusals(self) -> None:
        panel = _read(PANEL)
        assert "mlApi.activeLearningQuery(" in panel
        assert 'role="alert"' in panel
        assert "describeError" in panel and "instanceof ApiError" in panel
        # panel strings ride the dictionary branch, not frozen literals
        assert "t.datasetsActiveLearning" in panel
        assert 'title: "Active learning"' not in panel
        assert "useTranslation" in panel

    def test_panel_is_mounted_in_the_datasets_workflow(self) -> None:
        page = _read(PAGE)
        assert (
            'import { ActiveLearningPanel } from "./ActiveLearningPanel";'
            in page
        )
        assert (
            "<ActiveLearningPanel datasets={datasets} selectedId={selectedId} />"
            in page
        )
        # mounted in the Clean stage (the same stage as SAR + scaffold + similarity)
        clean = page.index('{stage === "clean" && (')
        descriptor = page.index('{stage === "descriptor-generation" && (')
        assert clean < page.index("<ActiveLearningPanel") < descriptor

    def test_dictionary_twins_carry_the_active_learning_branch(self) -> None:
        en_branch = _ts_branch(EN, "datasetsActiveLearning")
        fa_branch = _ts_branch(FA, "datasetsActiveLearning")
        assert sorted(en_branch) == sorted(fa_branch)
        assert len(en_branch) >= 33
        assert en_branch["runButton"] == "Rank candidates"
        assert "{0}" in en_branch["summaryTemplate"]
        assert "{1}" in en_branch["summaryTemplate"]
        assert "{2}" in en_branch["summaryTemplate"]
        assert "{0}" in fa_branch["summaryTemplate"]
        assert any("\u0600" <= ch <= "\u06ff" for ch in fa_branch["runButton"])
