"""part27 Phase 11 — the docking input/execution/post-analysis lane's
consistency guards (source-level pins over the r664-r671 lanes).

The MOL2 import, the structured engine-failure report, the swept-lane
log preservation, the frontend diagnostic panel, the pose-quality
warnings, and the receptor display bonds — each pinned at the exact
files that carry it, so a regression in any lane answers a red test
here (the r562-591 lane-guard pattern).
"""
from __future__ import annotations

from pathlib import Path

from pharmaml.exceptions import DockingExecutionError

TOOLKIT = Path(__file__).resolve().parents[1]
APP = TOOLKIT / "src" / "pharmaml"
FRONTEND = TOOLKIT / "frontend" / "src"

IMPORT_ROUTE = APP / "api" / "routes" / "docking.py"
APPLICATION = APP / "application" / "docking.py"
WORKFLOW = APP / "docking" / "workflow.py"
SMILES_DOCKING = APP / "docking" / "smiles_docking.py"
DOCKING_PAGE = FRONTEND / "features" / "docking" / "DockingPage.tsx"
DOCKING_CLIENT = FRONTEND / "services" / "docking" / "client.ts"
GRID_VIEWER = FRONTEND / "components" / "docking" / "GridBoxViewer.tsx"
DIAGNOSTICS_PANEL = FRONTEND / "components" / "docking" / "EngineDiagnosticsPanel.tsx"
EN = FRONTEND / "services" / "i18n" / "en.ts"
FA = FRONTEND / "services" / "i18n" / "fa.ts"


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


class TestMol2ImportLane:
    """The MOL2 (SYBYL) ligand import — the ingest side."""

    def test_the_suffix_whitelists_agree(self) -> None:
        route = _read(IMPORT_ROUTE)
        assert '(".sdf", ".mol", ".mol2", ".smi", ".smiles")' in route
        page = _read(DOCKING_PAGE)
        assert '".sdf",' in page and '".mol2",' in page
        assert 'accept=".sdf,.mol,.mol2,.smi,.smiles"' in page

    def test_the_reader_lane_and_provenance(self) -> None:
        application = _read(APPLICATION)
        assert "def _split_mol2_blocks" in application
        assert "MolFromMol2Block" in application
        assert "def summarize_mol2" in application
        assert "mol2_provenance" in _read(IMPORT_ROUTE)
        # the cross-check parses with removeHs=False (the file's OWN
        # tables are the comparison surface, never the H-stripped parse)
        assert "removeHs=False" in application

    def test_the_mime_and_i18n_lists_carry_mol2(self) -> None:
        # trued r754: the part33 centralization moved the MIME values
        # into the shared CONTENT_TYPES registry the route imports —
        # the pin follows the canonical home (the mol2 entry lives in
        # api/content_types.py; the route rides it via _RECEPTOR/
        # _LIGAND_CONTENT_TYPES)
        assert '"chemical/x-mol2"' in _read(
            IMPORT_ROUTE.parent.parent / "content_types.py"
        )
        en = _read(EN)
        fa = _read(FA)
        assert "(.sdf / .mol / .mol2 / .smi)" in en
        assert ".mol2 / .smi" in fa


class TestStructuredEngineDiagnostics:
    """The DockingExecutionError + the structured report + the sweep."""

    def test_the_typed_error_carries_the_report(self) -> None:
        err = DockingExecutionError("engine failure: rc=1", {"returncode": 1})
        assert err.diagnostics == {"returncode": 1}
        assert isinstance(err, Exception)

    def test_the_workflow_exports_the_probe_and_translation(self) -> None:
        workflow = _read(WORKFLOW)
        assert "def engine_version" in workflow
        assert "def execution_error" in workflow
        assert '"failed_stage"' in workflow
        assert '"receptor_bytes"' in workflow
        assert '"expected_output_exists"' in workflow
        assert '"diagnostic_log"' in workflow

    def test_the_api_rows_carry_the_report(self) -> None:
        smiles = _read(SMILES_DOCKING)
        assert '"diagnostics",' in smiles
        assert 'entry["diagnostics"] = result.diagnostics' in smiles
        application = _read(APPLICATION)
        assert '"diagnostics": result.diagnostics,' in application

    def test_the_swept_lane_preserves_the_log_text(self) -> None:
        smiles = _read(SMILES_DOCKING)
        assert "_preserved_failure_log_text" in smiles
        assert "diagnostic_log_text" in smiles
        # the preservation runs BEFORE the rmtree (the order is the fix)
        sweep = smiles.index("if not keep_folders:")
        preserve = smiles.index("_preserved_failure_log_text(diag)")
        rmtree = smiles.index("shutil.rmtree(root, ignore_errors=True)", sweep)
        assert sweep < preserve < rmtree


class TestFrontendDiagnosticsSurface:
    """The panel, the client parser, the page wiring, the warnings."""

    def test_the_client_parser_and_view_exist(self) -> None:
        client = _read(DOCKING_CLIENT)
        assert "export interface DockingDiagnosticsView" in client
        assert "export function parseDockingDiagnostics" in client
        assert "Array.isArray(raw)" in client  # the array refusal
        assert "export function poseQualityWarnings" in client

    def test_the_panel_component_and_page_wiring(self) -> None:
        assert (DIAGNOSTICS_PANEL).is_file()
        page = _read(DOCKING_PAGE)
        assert 'from "@/components/docking/EngineDiagnosticsPanel"' in page
        assert 'data-testid="dock-diagnostics-section"' in page
        assert 'data-testid="campaign-diagnostics-section"' in page
        assert 'key !== "diagnostics"' in page  # the raw column filtered

    def test_the_i18n_branches_carry_the_panel_keys(self) -> None:
        for path in (EN, FA):
            src = _read(path)
            for key in (
                "diagnosticsTitle:",
                "diagnosticsStage:",
                "diagnosticsNotAvailable:",
                "diagnosticsPreservedLog:",
                "qualityPositiveWarning:",
                "qualitySinglePoseWarning:",
            ):
                assert key in src, f"{key} left {path.name}"

    def test_the_pose_quality_warnings_render(self) -> None:
        page = _read(DOCKING_PAGE)
        assert "poseQualityWarnings(vinaResult.poses)" in page
        assert 'pose-quality-' in page

    def test_the_receptor_display_bonds_lane(self) -> None:
        viewer = _read(GRID_VIEWER)
        assert "inferDisplayBonds(receptorAtoms)" in viewer
        assert "receptorBondGroup" in viewer
        assert "receptorBondMaterial" in viewer
