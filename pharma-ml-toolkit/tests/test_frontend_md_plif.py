"""The MD-2 plif-lane drift guard (the roadmap's row 33).

The lane spans four sources that must never drift apart:

* the route -- ``routes/md.py``'s ``POST /md/plif`` over the REAL
  ``pharmaml.md.plif`` engine (``interaction_fingerprint`` per frame,
  the typed selections validated up front -- out-of-range, repeated,
  ligand∩protein overlap are the route's own honest 422s);
* the engine -- ``md/plif.py``'s own surface
  (``interaction_fingerprint``, ``INTERACTION_ORDER``,
  ``INTERACTION_TYPES``);
* the client -- ``services/md/client.ts``'s ``plif`` method over the
  generated ``PlifRequest`` DTO with the strict
  ``parsePlifResponse``;
* the page -- ``features/md/MDPage.tsx``'s PLIF card (the typed
  `index:TYPE` paste lanes with their labeled pre-flight parser, the
  roadmap's fail-first demo fixture button, and the Inspect-stage
  PlotlyFigure occupancy heatmap + the census table).
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "md.py"
ENGINE = REPO / "src" / "pharmaml" / "md" / "plif.py"
CLIENT = REPO / "frontend" / "src" / "services" / "md" / "client.ts"
PAGE = REPO / "frontend" / "src" / "features" / "md" / "MDPage.tsx"
ROADMAP = REPO / "docs" / "QA" / "WORKFLOW_ENHANCEMENT_ROADMAP.md"


def test_the_route_serves_the_plif_lane() -> None:
    """The route + the engine call + the catalog entry stay."""
    src = ROUTE.read_text(encoding="utf-8")
    assert '@router.post("/plif")' in src, "the md plif route was removed"
    # the REAL engine rides the lane: the per-frame fingerprint
    assert "interaction_fingerprint(" in src, (
        "the route stopped riding the engine's own interaction_fingerprint"
    )
    # the engine's own bit order rides the answer verbatim
    assert "INTERACTION_ORDER" in src, (
        "the route stopped carrying the engine's own INTERACTION_ORDER"
    )
    # the degenerate selections are the route's own honest 422s
    assert "must be disjoint" in src, (
        "the route lost its ligand/protein disjointness 422"
    )
    assert "repeats an atom" in src, (
        "the route lost its repeated-selection 422"
    )
    # the catalog names the lane (the group + the backend module)
    assert '"/plif"' in src and "pharmaml.md.plif" in src, (
        "the catalog stopped naming the plif lane"
    )


def test_the_engine_keeps_its_surface() -> None:
    """The plif engine function + its order vocabulary stay."""
    engine = ENGINE.read_text(encoding="utf-8")
    assert "def interaction_fingerprint(" in engine
    assert "INTERACTION_ORDER" in engine
    assert "INTERACTION_TYPES" in engine


def test_the_client_carries_the_lane() -> None:
    """The client's plif method + the generated DTO + the parser stay."""
    src = CLIENT.read_text(encoding="utf-8")
    assert "async plif(options: PlifOptions)" in src, (
        "the client lost its plif method"
    )
    assert 'type PlifRequest = components["schemas"]["PlifRequest"];' in src, (
        "the client stopped typing the request from the generated DTO"
    )
    assert '"/api/v1/md/plif"' in src
    assert "export function parsePlifResponse(" in src, (
        "the client lost its strict plif parser"
    )


def test_the_page_carries_the_plif_card() -> None:
    """The Select Analysis stage's PLIF card + the Inspect heatmap stay."""
    page = PAGE.read_text(encoding="utf-8")
    # (the r548-549 lane moved the PLIF card's title, the two typed-
    # selection inputs' aria labels and the census table's row headers
    # into the mdSelectAnalysis + mdInspect branches — the page consumes
    # the analysisStrings/inspectStrings lookups and the frozen anchors
    # live in en.ts; the r498 truing class, the intent unchanged)
    assert "analysisStrings.plifCardTitle" in page, (
        "the stage lost its MD-2 card title"
    )
    # the typed-selection inputs + the card's own pre-flight parser
    assert "aria-label={analysisStrings.plifLigandAria}" in page
    assert "aria-label={analysisStrings.plifProteinAria}" in page
    _en = (REPO / "frontend" / "src" / "services" / "i18n" / "en.ts").read_text(
        encoding="utf-8"
    )
    assert "plifCardTitle: \"Protein–ligand interaction fingerprint\"," in _en
    assert 'plifLigandAria: "the PLIF ligand typed selection",' in _en
    assert 'plifProteinAria: "the PLIF protein typed selection",' in _en
    assert "function parseTypedSelections(" in page
    # the roadmap's fail-first demo fixture button
    assert "loadPlifDemoFixture" in page
    # the Inspect stage renders the heatmap + the census table (the
    # heatmap's aria label stayed page-local; the row headers ride the
    # mdInspect branch's lookups)
    assert "PlifOccupancyFigure" in page
    assert "the per-frame interaction-count heatmap" in page
    assert "inspectStrings.plifLigandHeader" in page
    assert "inspectStrings.plifProteinHeader" in page
    assert 'plifLigandHeader: "ligand row",' in _en
    assert 'plifProteinHeader: "protein row",' in _en


def test_roadmap_row_thirty_three_is_marked_implemented() -> None:
    """The roadmap's own row tracks the lane as Implemented."""
    src = ROADMAP.read_text(encoding="utf-8")
    match = re.search(
        r"\| Current status \| \*\*Implemented \(round 391[^\n]*"
        r"md/plif[^\n]*",
        src,
    )
    assert match is not None, (
        "the MD-2 row's status was not trued to the r391 implementation"
    )
