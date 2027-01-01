"""Part 35 Phase 4 queue item 8 -- the offline connector vertical slice pins.

Pins the four legs of the connector capability end to end: the FastAPI
route thin over ``pharmaml.connectors``, the generated-contract
connector client, the typed parser, the Datasets Import-stage panel,
and the bilingual dictionary twins.
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
SRC = REPO / "src" / "pharmaml"
FRONTEND = REPO / "frontend" / "src"
ROUTES = SRC / "api" / "routes" / "connectors.py"
ROUTE_INIT = SRC / "api" / "routes" / "__init__.py"
CLIENT = FRONTEND / "services" / "connectors" / "client.ts"
PANEL = FRONTEND / "features" / "datasets" / "ConnectorsPanel.tsx"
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


class TestConnectorRoutePins:
    def test_route_exists_under_the_connectors_router(self) -> None:
        route_init = _read(ROUTE_INIT)
        assert "connectors," in route_init
        assert "api_router.include_router(connectors.router)" in route_init
        src = _read(ROUTES)
        assert 'router = APIRouter(prefix="/connectors", tags=["connectors"])' in src
        assert '@router.post("/pubchem/import")' in src
        assert '@router.post("/chembl/import")' in src
        api_tests = _read(REPO / "tests" / "api" / "test_connectors_api.py")
        assert "/api/v1/connectors/pubchem/import" in api_tests
        assert "/api/v1/connectors/chembl/import" in api_tests
        assert (
            "import_chembl_csv_api_v1_connectors_chembl_import_post"
            in _read(TYPES)
        )
        types = _read(TYPES)
        assert (
            "import_pubchem_csv_api_v1_connectors_pubchem_import_post" in types
        )
        assert (
            "Body_import_pubchem_csv_api_v1_connectors_pubchem_import_post"
            in types
        )

    def test_route_is_thin_over_the_offline_connector_mapper(self) -> None:
        src = _read(ROUTES)
        for name in (
            "PubChemColumnMapping",
            "map_pubchem_compounds",
            "ChemblColumnMapping",
            "map_chembl_compounds",
        ):
            assert name in src, name
        assert "mapped = _mapped(source, map_pubchem_compounds, mapping)" in src
        assert "mapped = _mapped(source, map_chembl_compounds, mapping)" in src
        # no re-implementation of the mappers in the route module
        assert "def map_pubchem_compounds(" not in src
        assert "def map_chembl_compounds(" not in src
        assert '"engine": "pharmaml.connectors"' in src
        # offline-first: no network client import in the route or the mapper
        assert "import requests" not in src
        assert "import httpx" not in src
        assert "urllib.request" not in src

    def test_route_caches_artifact_and_never_fabricates_a_target(self) -> None:
        src = _read(ROUTES)
        assert 'kind=f"connector-{connector}"' in src
        assert 'connector="pubchem-csv"' in src
        assert 'connector="chembl-csv"' in src
        assert "if target_column:" in src
        assert '"target": target_column or None' in src
        assert "except ValueError as exc:" in src
        assert "except DataValidationError as exc:" in src
        api_tests = _read(REPO / "tests" / "api" / "test_connectors_api.py")
        assert "pytest.skip" not in api_tests
        for name in (
            "test_maps_local_csv_and_caches_the_mapped_artifact",
            "test_explicit_target_registers_a_dataset_with_provenance",
            "test_missing_smiles_column_is_a_typed_422",
        ):
            assert name in api_tests


class TestConnectorFrontendPins:
    def test_client_mirrors_the_route_with_generated_request_types(self) -> None:
        client = _read(CLIENT)
        assert "/api/v1/connectors/pubchem/import" in client
        assert "/api/v1/connectors/chembl/import" in client
        assert "async importPubchemCsv(" in client
        assert "async importChemblCsv(" in client
        assert "export function parsePubchemImportResult(" in client
        assert "api.postForm(" in client
        assert "parseDatasetView(" in client

    def test_panel_calls_the_client_and_renders_refusals(self) -> None:
        panel = _read(PANEL)
        assert "connectorsApi.importPubchemCsv(" in panel
        assert "connectorsApi.importChemblCsv(" in panel
        assert "saveArtifact(" in panel
        assert 'role="alert"' in panel
        assert "describeError" in panel and "instanceof ApiError" in panel
        assert "t.datasetsConnectors" in panel
        assert "useTranslation" in panel
        assert 'title: "External connectors' not in panel

    def test_panel_is_mounted_in_the_import_stage(self) -> None:
        page = _read(PAGE)
        assert 'import { ConnectorsPanel } from "./ConnectorsPanel";' in page
        assert "<ConnectorsPanel" in page
        import_stage = page.index('{stage === "import" && (')
        inspect_stage = page.index('{stage === "inspect" && (')
        assert import_stage < page.index("<ConnectorsPanel") < inspect_stage

    def test_installed_windows_acceptance_exercises_connector_import_and_verified_save(self) -> None:
        # trued r785: the installed acceptance runner lives at
        # frontend/scripts/ (not frontend/src/scripts/)
        acceptance = _read(REPO / "frontend" / "scripts" / "installed-studio-acceptance.mjs")
        assert "runInstalledOfflineConnectorSmoke" in acceptance
        assert "/api/v1/connectors/pubchem/import" in acceptance
        assert "Map and cache CSV" in acceptance
        assert "Download mapped CSV" in acceptance
        assert "native_save_dialog" in acceptance
        assert "artifact_sha256" in acceptance

    def test_dictionary_twins_carry_the_connectors_branch(self) -> None:
        en_branch = _ts_branch(EN, "datasetsConnectors")
        fa_branch = _ts_branch(FA, "datasetsConnectors")
        assert sorted(en_branch) == sorted(fa_branch)
        assert len(en_branch) >= 25
        assert en_branch["importButton"] == "Map and cache CSV"
        assert en_branch["sourceLabel"] == "Source dump"
        assert "chemblIdColumnLabel" in en_branch
        assert en_branch["downloadButton"] == "Download mapped CSV"
        for slot in ("{0}", "{1}", "{2}"):
            assert slot in en_branch["summaryTemplate"]
            assert slot in fa_branch["summaryTemplate"]
        assert fa_branch["importButton"] == "Map and cache CSV"
        assert not any("\u0600" <= ch <= "\u06ff" for ch in fa_branch["importButton"])

