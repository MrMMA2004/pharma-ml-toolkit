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
API_INIT = SRC / "api" / "__init__.py"
RUNTIME_STORES = SRC / "runtime" / "stores.py"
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
    match = re.search(rf"^  {name}: \{{(.*?)^  \}},", text, re.DOTALL | re.MULTILINE)
    assert match, f"{name} branch missing from {path.name}"
    return dict(re.findall(r'^\s{4}(\w+): "(.*)",$', match.group(1), re.MULTILINE))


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


class TestActiveLearningImportPins:
    def test_import_route_exists_and_uses_the_run_store(self) -> None:
        src = _read(ROUTES)
        assert '@router.post("/active-learning/import-labels")' in src
        assert "request.app.state.active_learning_runs" in src
        assert "import_experimental_labels" in src
        # the exported-ID ledger is verified before the engine is called
        assert "was never exported by query() — refusing" in src
        assert "was already imported for run" in src
        api_tests = _read(REPO / "tests" / "api" / "test_active_learning_api.py")
        assert "/api/v1/ml/active-learning/import-labels" in api_tests
        assert "test_import_moves_measured_rows_and_skips_missing_values" in api_tests
        assert "test_unexported_id_is_a_typed_422_refusal_and_no_row_moves" in api_tests
        types = _read(TYPES)
        assert (
            "active_learning_import_labels_api_v1_ml_active_learning_import_labels_post"
            in types
        )
        assert '"ActiveLearningImportLabelsRequest"' in types

    def test_run_store_is_registered_on_the_app_state(self) -> None:
        init = _read(API_INIT)
        assert "from .stores import (" in init
        assert "ActiveLearningRunStore," in init
        assert (
        "app.state.active_learning_runs = ActiveLearningRunStore(" in init
        and "persistence=persistence" in init
    ), "the run-store registration left the app state"
        stores = _read(RUNTIME_STORES)
        assert "class ActiveLearningRunStore:" in stores
        assert "class ActiveLearningRunRecord:" in stores
        assert "MAX_ACTIVE_LEARNING_RUNS" in stores
        assert "def mark_imported(" in stores


class TestActiveLearningRetrainPins:
    def test_retrain_route_refits_the_stored_loop(self) -> None:
        src = _read(ROUTES)
        assert '@router.post("/active-learning/retrain")' in src
        assert "request.app.state.active_learning_runs" in src
        assert "model = run.loop.retrain()" in src
        assert "runs.mark_retrained(run.run_id" in src
        # refusals: no imported labels yet, and no new labels since last retrain
        assert "has no imported labels yet — " in src
        assert "no new imported labels since the " in src
        api_tests = _read(REPO / "tests" / "api" / "test_active_learning_api.py")
        assert "/api/v1/ml/active-learning/retrain" in api_tests
        assert "test_retrain_refits_the_stored_loop_after_import" in api_tests
        assert "test_retrain_without_imported_labels_is_a_typed_422" in api_tests
        types = _read(TYPES)
        assert (
            "active_learning_retrain_api_v1_ml_active_learning_retrain_post" in types
        )
        assert '"ActiveLearningRetrainRequest"' in types

    def test_run_store_records_the_retrain_state(self) -> None:
        stores = _read(RUNTIME_STORES)
        assert "retrained_import_count" in stores
        assert "retrained_round" in stores
        assert "def mark_retrained(" in stores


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
        assert "/api/v1/ml/active-learning/import-labels" in client
        assert (
            'type ActiveLearningImportLabelsRequestDto =\n'
            '  components["schemas"]["ActiveLearningImportLabelsRequest"]'
            in client
        )
        assert "async importActiveLearningLabels(" in client
        assert "export function parseActiveLearningLabelImportResult(" in client
        assert "/api/v1/ml/active-learning/retrain" in client
        assert (
            'type ActiveLearningRetrainRequestDto =\n'
            '  components["schemas"]["ActiveLearningRetrainRequest"]'
            in client
        )
        assert "async retrainActiveLearning(" in client
        assert "export function parseActiveLearningRetrainResult(" in client

    def test_panel_calls_the_verb_and_renders_refusals(self) -> None:
        panel = _read(PANEL)
        assert "mlApi.activeLearningQuery(" in panel
        assert "mlApi.importActiveLearningLabels(" in panel
        assert "mlApi.retrainActiveLearning(" in panel
        assert "fmtN(s.importSummaryTemplate" in panel
        assert "fmtN(s.retrainSummaryTemplate" in panel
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
        assert len(en_branch) >= 44
        assert en_branch["runButton"] == "Rank candidates"
        assert en_branch["importButton"] == "Import experimental labels"
        assert en_branch["retrainButton"] == "Retrain model"
        for slot in ("{0}", "{1}", "{2}", "{3}"):
            assert slot in en_branch["importSummaryTemplate"]
            assert slot in fa_branch["importSummaryTemplate"]
            assert slot in en_branch["retrainSummaryTemplate"]
            assert slot in fa_branch["retrainSummaryTemplate"]
        assert "{0}" in en_branch["summaryTemplate"]
        assert "{1}" in en_branch["summaryTemplate"]
        assert "{2}" in en_branch["summaryTemplate"]
        assert "{0}" in fa_branch["summaryTemplate"]
        assert any("\u0600" <= ch <= "\u06ff" for ch in fa_branch["runButton"])
