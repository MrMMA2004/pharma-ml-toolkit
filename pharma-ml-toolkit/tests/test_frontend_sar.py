"""Part 35 Phase 4 -- the SAR vertical slice's source pins.

Pins the four legs of the SAR capability end to end: the FastAPI route
thin over `pharmaml.ml.sar` (with the typed RDKit refusal mapped to a
422), the generated-contract client, the typed parsers, the Datasets
Clean-stage panel, and the bilingual dictionary twins.
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
SRC = REPO / "src" / "pharmaml"
FRONTEND = REPO / "frontend" / "src"
ROUTES = SRC / "api" / "routes" / "chemistry.py"
CLIENT = FRONTEND / "services" / "chemistry" / "client.ts"
PANEL = FRONTEND / "features" / "datasets" / "SarPanel.tsx"
PAGE = FRONTEND / "features" / "datasets" / "DatasetsPage.tsx"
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


class TestSarRoutePins:
    def test_routes_exist_under_the_chemistry_router(self) -> None:
        src = _read(ROUTES)
        assert '@router.post("/sar/mmp")' in src
        assert '@router.post("/sar/rgroups")' in src
        # the tests/api file carries the paths (connection-audit A lane)
        api_tests = _read(REPO / "tests" / "api" / "test_chemistry_sar.py")
        assert "/api/v1/chemistry/sar/mmp" in api_tests
        assert "/api/v1/chemistry/sar/rgroups" in api_tests

    def test_routes_are_thin_over_the_existing_sar_engine(self) -> None:
        src = _read(ROUTES)
        assert "from pharmaml.ml.sar import activity_cliffs, matched_pairs, mmp_deltas" in src
        assert "from pharmaml.ml.sar import rgroup_table" in src
        # no re-implementation of the engines in the route module
        assert "def matched_pairs(" not in src
        assert "def rgroup_decomposition(" not in src
        assert '"engine": "pharmaml.ml.sar"' in src

    def test_rdkit_refusal_is_the_typed_dependency_error_as_422(self) -> None:
        src = _read(ROUTES)
        # both SAR handlers translate the engine's typed errors to 422
        assert src.count("except (DataValidationError, DependencyError) as exc:") >= 2
        assert "raise HTTPException(status_code=422, detail=str(exc)) from exc" in src
        # and the tests prove the RDKit refusal text rides the 422 detail
        api_tests = _read(REPO / "tests" / "api" / "test_chemistry_sar.py")
        assert "R-group decomposition requires RDKit" in api_tests
        assert "DependencyError" in api_tests


class TestSarFrontendPins:
    def test_client_mirrors_both_routes_with_generated_request_types(self) -> None:
        client = _read(CLIENT)
        assert "/api/v1/chemistry/sar/mmp" in client
        assert "/api/v1/chemistry/sar/rgroups" in client
        assert 'type SarMmpRequestDto = components["schemas"]["SarMmpRequest"]' in client
        assert 'type SarRgroupsRequestDto = components["schemas"]["SarRgroupsRequest"]' in client
        assert "async sarMmp(" in client
        assert "async sarRgroups(" in client
        assert "export function parseSarMmpResult(" in client
        assert "export function parseSarRgroupResult(" in client

    def test_panel_calls_both_sar_verbs_and_renders_refusals(self) -> None:
        panel = _read(PANEL)
        assert "chemistryApi.sarMmp(" in panel
        assert "chemistryApi.sarRgroups(" in panel
        assert "role=\"alert\"" in panel
        assert "describeError" in panel and "instanceof ApiError" in panel
        # panel strings ride the dictionary branch, not frozen literals
        assert "t.datasetsSar" in panel
        assert 'title: "Structure-activity relationships (SAR)"' not in panel
        assert "useTranslation" in panel

    def test_panel_is_mounted_in_the_datasets_workflow(self) -> None:
        page = _read(PAGE)
        assert 'import { SarPanel } from "./SarPanel";' in page
        assert "<SarPanel datasetId={selectedId} columns={selectedColumns} />" in page
        # mounted in the Clean stage (the same stage as standardization)
        clean = page.index('{stage === "clean" && (')
        descriptor = page.index('{stage === "descriptor-generation" && (')
        assert clean < page.index("<SarPanel") < descriptor

    def test_dictionary_twins_carry_the_sar_branch(self) -> None:
        en_branch = _ts_branch(EN, "datasetsSar")
        fa_branch = _ts_branch(FA, "datasetsSar")
        assert sorted(en_branch) == sorted(fa_branch)
        assert len(en_branch) >= 25
        assert en_branch["runMmpButton"] == "Run matched pairs"
        assert en_branch["runRgroupsButton"] == "Decompose R-groups"
        assert "{0}" in en_branch["mmpSummaryTemplate"]
        assert "{0}" in fa_branch["mmpSummaryTemplate"]
        assert any("\u0600" <= ch <= "\u06ff" for ch in fa_branch["runRgroupsButton"])
