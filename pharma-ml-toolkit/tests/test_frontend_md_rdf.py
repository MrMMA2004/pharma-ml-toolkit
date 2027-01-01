"""The MD-4 rdf/dihedral-lane drift guard (the roadmap's row 35).

The lane spans four sources that must never drift apart:

* the route -- ``routes/md.py``'s ``/md/analyze`` extension (and the
  study job's own include lane) over the REAL
  ``pharmaml.md.metrics`` engines (``radial_distribution_function``
  per frame, the time-averaged g(r); ``dihedral`` per frame, the
  per-dihedral series + histogram; absent include keeps the answer
  byte-identical -- the roadmap's own regression clause);
* the engine -- ``md/metrics.py``'s own exported surface;
* the client -- ``services/md/client.ts``'s analyze/study option
  extension (the include fields riding the generated DTOs) with the
  shared ``parseRdfView``/``parseDihedralRows`` narrowing;
* the page -- ``features/md/MDPage.tsx``'s structure-selections card
  (the include checkboxes, the g(r) group inputs, the dihedral
  quadruple paste lane with its labeled pre-flight parser) and the
  Inspect-stage g(r) curve + dihedral histograms through
  PlotlyFigure.
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "md.py"
ENGINE = REPO / "src" / "pharmaml" / "md" / "metrics.py"
CLIENT = REPO / "frontend" / "src" / "services" / "md" / "client.ts"
PAGE = REPO / "frontend" / "src" / "features" / "md" / "MDPage.tsx"
ROADMAP = REPO / "docs" / "QA" / "WORKFLOW_ENHANCEMENT_ROADMAP.md"


def test_the_analyze_route_carries_the_include_lane() -> None:
    """The include selections + the two engine calls stay."""
    src = ROUTE.read_text(encoding="utf-8")
    # the include lane on the analyze DTO + the study DTO
    assert 'include: list[Literal["rdf", "dihedrals"]] | None' in src, (
        "the analyze DTO lost its include selection"
    )
    # the REAL engines ride the lane
    assert "radial_distribution_function(" in src, (
        "the route stopped riding the engine's own g(r)"
    )
    assert "dihedral(" in src, (
        "the route stopped riding the engine's own dihedral"
    )
    # the extras ride BOTH the analyze answer and the study body
    assert "_structure_extras(traj, req)" in src, (
        "the analyze lane stopped computing the structure extras"
    )
    assert "_structure_extras(traj, structure) if structure is not None" in (
        src
    ), "the study job stopped answering the structure extras"
    # the regression clause: absent include answers no extra keys
    assert "if not req.include:" in src, (
        "the include gate vanished -- the byte-identical regression "
        "clause is unpinned"
    )
    # the honest refusals
    assert "needs both rdf_a and rdf_b" in src
    assert "needs the dihedrals list" in src


def test_the_engine_keeps_its_surface() -> None:
    """The metrics engine exports stay."""
    engine = ENGINE.read_text(encoding="utf-8")
    assert "def radial_distribution_function(" in engine
    assert "def dihedral(" in engine
    assert '"radial_distribution_function"' in engine
    assert '"dihedral"' in engine


def test_the_client_carries_the_include_lane() -> None:
    """The analyze/study options + the shared parsers stay."""
    src = CLIENT.read_text(encoding="utf-8")
    assert "rdfA?: readonly number[] | null;" in src, (
        "the analyze options lost their rdf group fields"
    )
    assert "dihedrals?: readonly (readonly number[])[] | null;" in src, (
        "the analyze options lost their dihedral field"
    )
    assert "function parseRdfView(" in src, (
        "the client lost its shared g(r) parser"
    )
    assert "function parseDihedralRows(" in src, (
        "the client lost its shared dihedral-rows parser"
    )


def test_the_page_carries_the_structure_card() -> None:
    """The structure-selections card + the two figure blocks stay."""
    page = PAGE.read_text(encoding="utf-8")
    # (the r548-549 lane moved the structure card's title, the two
    # include checkboxes' and the two group/quads inputs' aria labels
    # into the mdSelectAnalysis branch — the page consumes the
    # analysisStrings lookups and the frozen anchors live in en.ts; the
    # r498 truing class, the intent unchanged)
    assert "analysisStrings.structureCardTitle" in page, (
        "the stage lost its MD-4 card title"
    )
    # the include checkboxes + the g(r) group inputs + the quads lane
    assert "aria-label={analysisStrings.rdfIncludeCheckAria}" in page
    assert "aria-label={analysisStrings.dihedralsIncludeCheckAria}" in page
    assert "aria-label={analysisStrings.rdfGroupAAria}" in page
    assert "aria-label={analysisStrings.dihedralQuadruplesAria}" in page
    _en = (REPO / "frontend" / "src" / "services" / "i18n" / "en.ts").read_text(
        encoding="utf-8"
    )
    assert 'structureCardTitle: "Structure selections (g(r) + dihedrals)",' in _en
    assert 'rdfIncludeCheckAria: "the g(r) include checkbox",' in _en
    assert (
        'dihedralsIncludeCheckAria: "the dihedral-distributions include '
        'checkbox",'
    ) in _en
    assert 'rdfGroupAAria: "the g(r) group A indices",' in _en
    assert 'dihedralQuadruplesAria: "the dihedral quadruples",' in _en
    # the card's own pre-flight parser
    assert "function parseStructureSelections(" in page
    # the Inspect stage renders both figure families (the histograms'
    # aria label stayed page-local)
    assert "DihedralHistogramFigure" in page
    assert "the dihedral-angle histograms" in page
    # the roadmap's own regression clause is stated in the card
    assert "byte-identical" in page


def test_roadmap_row_thirty_five_is_marked_implemented() -> None:
    """The roadmap's own row tracks the lane as Implemented."""
    src = ROADMAP.read_text(encoding="utf-8")
    match = re.search(
        r"\| Current status \| \*\*Implemented \(round 391[^\n]*"
        r"radial_distribution_function[^\n]*",
        src,
    )
    assert match is not None, (
        "the MD-4 row's status was not trued to the r391 implementation"
    )
