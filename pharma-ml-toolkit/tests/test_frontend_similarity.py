"""Part 35 Phase 4 -- the similarity vertical slice's source pins.

Pins the four legs of the similarity capability end to end: the
FastAPI route thin over `pharmaml.chem.similarity` (with the typed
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
PANEL = FRONTEND / "features" / "datasets" / "SimilarityPanel.tsx"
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


class TestSimilarityRoutePins:
    def test_route_exists_under_the_chemistry_router(self) -> None:
        src = _read(ROUTES)
        assert '@router.post("/similarity/scan")' in src
        # the tests/api file carries the path (connection-audit A lane)
        api_tests = _read(REPO / "tests" / "api" / "test_chemistry_similarity.py")
        assert "/api/v1/chemistry/similarity/scan" in api_tests
        types = _read(TYPES)
        assert (
            "similarity_scan_route_api_v1_chemistry_similarity_scan_post" in types
        )

    def test_route_is_thin_over_the_existing_similarity_engine(self) -> None:
        src = _read(ROUTES)
        assert "from pharmaml.chem.similarity import run_similarity_campaign" in src
        assert "from pharmaml.chem.similarity import similarity_scan as scan" in src
        assert "run_similarity_campaign(" in src
        assert "pairs = scan(" in src
        # no re-implementation of the engine in the route module
        assert "def similarity_scan(" not in src
        assert "def run_similarity_campaign(" not in src
        assert '"engine": "pharmaml.chem.similarity"' in src

    def test_rdkit_refusal_is_the_typed_dependency_error_as_422(self) -> None:
        src = _read(ROUTES)
        assert src.count("except (DataValidationError, DependencyError) as exc:") >= 4
        api_tests = _read(REPO / "tests" / "api" / "test_chemistry_similarity.py")
        assert "RDKit is required for the SMILES-based similarity scan" in api_tests
        assert "DependencyError" in api_tests


class TestSimilarityFrontendPins:
    def test_client_mirrors_the_route_with_generated_request_types(self) -> None:
        client = _read(CLIENT)
        assert "/api/v1/chemistry/similarity/scan" in client
        assert (
            'type SimilarityScanRequestDto = components["schemas"]["SimilarityScanRequest"]'
            in client
        )
        assert "async similarityScan(" in client
        assert "export function parseSimilarityScanResult(" in client

    def test_panel_calls_the_verb_and_renders_refusals(self) -> None:
        panel = _read(PANEL)
        assert "chemistryApi.similarityScan(" in panel
        assert 'role="alert"' in panel
        assert "describeError" in panel and "instanceof ApiError" in panel
        # panel strings ride the dictionary branch, not frozen literals
        assert "t.datasetsSimilarity" in panel
        assert 'title: "Similarity scan"' not in panel
        assert "useTranslation" in panel

    def test_panel_is_mounted_in_the_datasets_workflow(self) -> None:
        page = _read(PAGE)
        assert 'import { SimilarityPanel } from "./SimilarityPanel";' in page
        # trued this absorb (the image-lab parity tranche): the panel
        # now reports its result upward (onResult={setSimilarityResult})
        # so the visualize stage can consume the benchmark's rows.
        assert (
            "<SimilarityPanel datasetId={selectedId} columns={selectedColumns} onResult={setSimilarityResult} />"
            in page
        )
        # mounted in the Clean stage (the same stage as SAR + scaffold)
        clean = page.index('{stage === "clean" && (')
        descriptor = page.index('{stage === "descriptor-generation" && (')
        assert clean < page.index("<SimilarityPanel") < descriptor

    def test_dictionary_twins_carry_the_similarity_branch(self) -> None:
        en_branch = _ts_branch(EN, "datasetsSimilarity")
        fa_branch = _ts_branch(FA, "datasetsSimilarity")
        assert sorted(en_branch) == sorted(fa_branch)
        assert len(en_branch) >= 24
        assert en_branch["runButton"] == "Run similarity scan"
        assert "{0}" in en_branch["summaryTemplate"]
        assert "{1}" in en_branch["summaryTemplate"]
        assert "{2}" in en_branch["summaryTemplate"]
        assert "{0}" in fa_branch["summaryTemplate"]
        assert any("\u0600" <= ch <= "\u06ff" for ch in fa_branch["runButton"])
