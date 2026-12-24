"""The DOCK-4 docking-figures-lane drift guard (the roadmap's row 27).

The lane spans four sources that must never drift apart:

* the route -- ``routes/docking.py``'s ``POST /docking/figures/{family}``
  over the seven REAL ``viz/docking_plots.py`` engines (part26 R17
  adds the two-panel poses-vs-control figure), registered through
  the shared ``export_figure`` four-format stack + the artifact store;
* the engine -- ``viz/docking_plots.py``'s own ``plot_*`` functions
  + the ``_check_contacts`` gate that keeps an empty contact map an
  honest 422, never a blank figure;
* the client -- ``services/docking/client.ts``'s ``dockingFigure`` over
  the generated ``DockFigureRequest`` DTO (the family rides the path);
* the page -- ``features/docking/DockingPage.tsx``'s plot buttons (the
  Inspect Poses energy-distribution lane + the Analyze Interactions
  contact-map / PLIF-heatmap lanes) + the page-level figure-format
  select, the results riding the artifact-row download lane.
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "docking.py"
ENGINE = REPO / "src" / "pharmaml" / "viz" / "docking_plots.py"
CLIENT = REPO / "frontend" / "src" / "services" / "docking" / "client.ts"
PAGE = REPO / "frontend" / "src" / "features" / "docking" / "DockingPage.tsx"
ROADMAP = REPO / "docs" / "QA" / "WORKFLOW_ENHANCEMENT_ROADMAP.md"

FAMILIES = (
    "energy-distribution",
    "top-ligands",
    "consensus-ranking",
    "contact-map",
    "plif-heatmap",
    "receptor-atom-types",
    "poses-vs-control",
)


def test_the_route_serves_all_seven_families() -> None:
    """The route + the family registry + the export stack stay."""
    src = ROUTE.read_text(encoding="utf-8")
    assert '@router.post("/figures/{family}")' in src, (
        "the docking figures route was removed"
    )
    for family in FAMILIES:
        assert f'"{family}"' in src, (
            f"the {family} family left the served registry"
        )
    # the shared four-format export stack + the artifact registration
    assert "from pharmaml.viz.export import export_figure" in src
    assert 'kind="figure"' in src
    assert 'filename=f"docking-{family}{extension}"' in src
    # the engine's own empty-contact 422 surfaces verbatim (the
    # DataValidationError handler catches it)
    assert "(DockingError, DependencyError, DataValidationError)" in src


def test_the_engine_keeps_the_seven_families() -> None:
    """The engine's own plot functions + the contacts gate stay."""
    src = ENGINE.read_text(encoding="utf-8")
    for func in (
        "def plot_receptor_atom_types(",
        "def plot_energy_distribution(",
        "def plot_top_ligands(",
        "def plot_consensus_ranking(",
        "def plot_contact_map(",
        "def plot_plif_heatmap(",
        # part26 R17 -- the two-panel all-poses / best-pose vs control
        "def plot_pose_scores_vs_control(",
        "def pose_control_statistics(",
    ):
        assert func in src, f"the engine lost {func}"
    # the empty-map guard (the roadmap's own acceptance clause)
    assert "def _check_contacts(" in src
    assert "the contact map has no data" in src


def test_the_client_carries_the_figure_lane() -> None:
    """The client's dockingFigure + the generated DTO stay."""
    src = CLIENT.read_text(encoding="utf-8")
    assert "async dockingFigure(" in src, (
        "the client lost its dockingFigure method"
    )
    assert 'type DockFigureRequest = components["schemas"]["DockFigureRequest"];' in src, (
        "the client stopped typing the request from the generated DTO"
    )
    assert "`/api/v1/docking/figures/${family}`" in src, (
        "the request stopped riding the family path segment"
    )
    for family in FAMILIES:
        assert f'"{family}"' in src, (
            f"the client's DockFigureFamily lost the {family} literal"
        )
    # part26 R17 -- the poses-vs-control payload fields ride the DTO
    assert "pose_rows:" in src and "control_score:" in src
    assert "control_source:" in src


def test_the_page_carries_the_plot_buttons_and_the_download_lane() -> None:
    """The two stages' plot buttons + the artifact-row cards stay."""
    page = PAGE.read_text(encoding="utf-8")
    # (the r544-547 lane moved the plot-button labels and the format
    # select's aria label into the dockingResultsExport branch — the
    # page consumes the lookups and the frozen anchors live in en.ts;
    # the r498 truing class, the intent unchanged)
    assert "resultsExportStrings.energyButton" in page, (
        "the Inspect Poses stage lost its energy-distribution plot button"
    )
    assert "resultsExportStrings.contactMapButton" in page, (
        "the Analyze Interactions stage lost its contact-map plot button"
    )
    assert "resultsExportStrings.plifHeatmapButton" in page, (
        "the Analyze Interactions stage lost its PLIF-heatmap plot button"
    )
    assert "resultsExportStrings.topLigandsButton" in page, (
        "the Inspect Poses stage lost its top-ligands plot button"
    )
    assert "resultsExportStrings.consensusRankingButton" in page, (
        "the Analyze Interactions stage lost its consensus-ranking plot button"
    )
    assert "resultsExportStrings.receptorAtomTypesButton" in page, (
        "the Prepare Receptor stage lost its receptor-atom-types plot button"
    )
    assert "aria-label={resultsExportStrings.figuresFormatAria}" in page, (
        "the page-level docking-figures format select was removed"
    )
    _en = (REPO / "frontend" / "src" / "services" / "i18n" / "en.ts").read_text(
        encoding="utf-8"
    )
    assert 'energyButton: "Plot energy distribution",' in _en
    assert 'contactMapButton: "Plot contact map",' in _en
    assert 'plifHeatmapButton: "Plot PLIF heatmap",' in _en
    assert 'figuresFormatAria: "docking figures format",' in _en
    assert 'await dockingApi.dockingFigure("energy-distribution"' in page
    assert 'await dockingApi.dockingFigure("top-ligands"' in page
    assert 'await dockingApi.dockingFigure("consensus-ranking"' in page
    assert 'await dockingApi.dockingFigure("receptor-atom-types"' in page
    assert 'await dockingApi.dockingFigure(family' in page
    # the scan-vocabulary adapter (one row per pose, the finite affinities)
    assert "best_lowest_energy: pose.affinity," in page
    assert 'folder: `mode ${pose.mode}`' in page
    # the artifact-row download lane (digest-verified)
    assert "await verifiedDownload(posesFigure)" in page
    assert "await verifiedDownload(contactsFigure)" in page


def test_roadmap_row_twenty_seven_is_marked_implemented() -> None:
    """The roadmap's own row tracks the lane as Implemented."""
    src = ROADMAP.read_text(encoding="utf-8")
    match = re.search(
        r"\| Current status \| \*\*Implemented \(round 389[^\n]*"
        r"figures/\{family\}[^\n]*",
        src,
    )
    assert match is not None, (
        "the DOCK-4 row's status was not trued to the r389 implementation"
    )
