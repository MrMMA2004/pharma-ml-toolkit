"""Part 35 Phase 4 -- the scaffold-network vertical slice's source pins.

Pins the four legs of the scaffold-network capability end to end: the
FastAPI route thin over `pharmaml.ml.scaffold_network` (with the typed
RDKit refusal mapped to a 422), the generated-contract client, the
typed parser, the Datasets Clean-stage panel, and the bilingual
dictionary twins.
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
SRC = REPO / "src" / "pharmaml"
FRONTEND = REPO / "frontend" / "src"
ROUTES = SRC / "api" / "routes" / "chemistry.py"
CLIENT = FRONTEND / "services" / "chemistry" / "client.ts"
PANEL = FRONTEND / "features" / "datasets" / "ScaffoldNetworkPanel.tsx"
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


class TestScaffoldNetworkRoutePins:
    def test_route_exists_under_the_chemistry_router(self) -> None:
        src = _read(ROUTES)
        assert '@router.post("/scaffold-network")' in src
        # the tests/api file carries the path (connection-audit A lane)
        api_tests = _read(
            REPO / "tests" / "api" / "test_chemistry_scaffold_network.py"
        )
        assert "/api/v1/chemistry/scaffold-network" in api_tests
        types = _read(TYPES)
        assert "scaffold_network_api_v1_chemistry_scaffold_network_post" in types

    def test_route_is_thin_over_the_existing_scaffold_engine(self) -> None:
        src = _read(ROUTES)
        assert "from pharmaml.ml.scaffold_network import (" in src
        assert "build_scaffold_network(" in src
        assert "scaffold_network_summary(network)" in src
        # no re-implementation of the engine in the route module
        assert "def build_scaffold_network(" not in src
        assert '"engine": "pharmaml.ml.scaffold_network"' in src

    def test_rdkit_refusal_is_the_typed_dependency_error_as_422(self) -> None:
        src = _read(ROUTES)
        assert src.count("except (DataValidationError, DependencyError) as exc:") >= 3
        api_tests = _read(
            REPO / "tests" / "api" / "test_chemistry_scaffold_network.py"
        )
        assert "scaffold networks require RDKit" in api_tests
        assert "DependencyError" in api_tests


class TestScaffoldNetworkFrontendPins:
    def test_client_mirrors_the_route_with_generated_request_types(self) -> None:
        client = _read(CLIENT)
        assert "/api/v1/chemistry/scaffold-network" in client
        assert (
            'type ScaffoldNetworkRequestDto = components["schemas"]["ScaffoldNetworkRequest"]'
            in client
        )
        assert "async scaffoldNetwork(" in client
        assert "export function parseScaffoldNetworkResult(" in client

    def test_panel_calls_the_verb_and_renders_refusals(self) -> None:
        panel = _read(PANEL)
        assert "chemistryApi.scaffoldNetwork(" in panel
        assert 'role="alert"' in panel
        assert "describeError" in panel and "instanceof ApiError" in panel
        # panel strings ride the dictionary branch, not frozen literals
        assert "t.datasetsScaffold" in panel
        assert 'title: "Scaffold network"' not in panel
        assert "useTranslation" in panel

    def test_panel_is_mounted_in_the_datasets_workflow(self) -> None:
        page = _read(PAGE)
        assert 'import { ScaffoldNetworkPanel } from "./ScaffoldNetworkPanel";' in page
        assert (
            "<ScaffoldNetworkPanel datasetId={selectedId} columns={selectedColumns} />"
            in page
        )
        # mounted in the Clean stage (the same stage as SAR + standardization)
        clean = page.index('{stage === "clean" && (')
        descriptor = page.index('{stage === "descriptor-generation" && (')
        assert clean < page.index("<ScaffoldNetworkPanel") < descriptor

    def test_dictionary_twins_carry_the_scaffold_branch(self) -> None:
        en_branch = _ts_branch(EN, "datasetsScaffold")
        fa_branch = _ts_branch(FA, "datasetsScaffold")
        assert sorted(en_branch) == sorted(fa_branch)
        assert len(en_branch) >= 19
        assert en_branch["runButton"] == "Build scaffold network"
        assert "{0}" in en_branch["summaryTemplate"]
        assert "{1}" in en_branch["summaryTemplate"]
        assert "{2}" in en_branch["summaryTemplate"]
        assert "{0}" in fa_branch["summaryTemplate"]
        assert any("\u0600" <= ch <= "\u06ff" for ch in fa_branch["runButton"])
