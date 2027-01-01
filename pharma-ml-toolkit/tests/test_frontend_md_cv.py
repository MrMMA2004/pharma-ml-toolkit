"""The MD-3 cv-lane drift guard (the roadmap's row 34).

The lane spans four sources that must never drift apart:

* the route -- ``routes/md.py``'s ``POST /md/cv`` over the REAL
  ``pharmaml.md.cv`` engines (``parse_plumed_cvs`` for the pasted
  ``plumed.dat`` lane with 1-based numbering, the six structured
  action calls with 0-based indices, ``cv_table`` assembling the
  engine's own CVTable, both-at-once and neither the route's own
  honest 422s);
* the engine -- ``md/cv.py``'s own surface (the six cv_* functions,
  ``CVTable``, ``cv_table``, ``parse_plumed_cvs``);
* the client -- ``services/md/client.ts``'s ``cv`` method over the
  generated ``CvRequest`` DTO with the strict ``parseCvResponse``;
* the page -- ``features/md/MDPage.tsx``'s collective-variables card
  (the PLUMED/structured mode toggle, the two declaration textareas,
  the demo fixture button, and the Inspect-stage PlotlyFigure series
  + the stats table + the COLVAR reveal).
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "md.py"
ENGINE = REPO / "src" / "pharmaml" / "md" / "cv.py"
CLIENT = REPO / "frontend" / "src" / "services" / "md" / "client.ts"
PAGE = REPO / "frontend" / "src" / "features" / "md" / "MDPage.tsx"
ROADMAP = REPO / "docs" / "QA" / "WORKFLOW_ENHANCEMENT_ROADMAP.md"


def test_the_route_serves_the_cv_lane() -> None:
    """The route + the engine calls + the catalog entry stay."""
    src = ROUTE.read_text(encoding="utf-8")
    assert '@router.post("/cv")' in src, "the md cv route was removed"
    # the REAL engines ride the lane: the PLUMED parser + the six
    # structured action calls + the table assembly
    assert "parse_plumed_cvs(" in src, (
        "the route stopped riding the engine's own plumed parser"
    )
    for fn in ("cv_distance(", "cv_angle(", "cv_dihedral(",
               "cv_coordination(", "cv_rmsd(", "cv_gyration("):
        assert fn in src, f"the route stopped riding the engine's own {fn}"
    assert "cv_table(" in src, (
        "the route stopped assembling the engine's own CVTable"
    )
    # the either/or refusal is the route's own honest 422
    assert "not both" in src, "the route lost its either/or 422"
    # the catalog names the lane (the group + the backend module)
    assert '"/cv"' in src and "pharmaml.md.cv" in src, (
        "the catalog stopped naming the cv lane"
    )


def test_the_engine_keeps_its_surface() -> None:
    """The cv engine functions + the CVTable stay."""
    engine = ENGINE.read_text(encoding="utf-8")
    assert "def cv_distance(" in engine
    assert "def cv_angle(" in engine
    assert "def cv_dihedral(" in engine
    assert "def cv_coordination(" in engine
    assert "def cv_rmsd(" in engine
    assert "def cv_gyration(" in engine
    assert "class CVTable" in engine
    assert "def cv_table(" in engine
    assert "def parse_plumed_cvs(" in engine


def test_the_client_carries_the_lane() -> None:
    """The client's cv method + the generated DTO + the parser stay."""
    src = CLIENT.read_text(encoding="utf-8")
    assert "async cv(options: CvOptions)" in src, (
        "the client lost its cv method"
    )
    assert 'type CvRequest = components["schemas"]["CvRequest"];' in src, (
        "the client stopped typing the request from the generated DTO"
    )
    assert '"/api/v1/md/cv"' in src
    assert "export function parseCvResponse(" in src, (
        "the client lost its strict cv parser"
    )


def test_the_page_carries_the_cv_card() -> None:
    """The Select Analysis stage's CV card + the Inspect series stay."""
    page = PAGE.read_text(encoding="utf-8")
    # (the r548-549 lane moved the CV card's title, the mode-toggle
    # labels, the two textareas' aria labels and the COLVAR note into
    # the mdSelectAnalysis + mdInspect branches — the page consumes the
    # analysisStrings/inspectStrings lookups and the frozen anchors
    # live in en.ts; the r498 truing class, the intent unchanged)
    assert "analysisStrings.cvCardTitle" in page, (
        "the stage lost its MD-3 card title"
    )
    # the mode toggle + the two declaration lanes
    assert "analysisStrings.cvModePlumedLabel" in page
    assert "analysisStrings.cvModeStructuredLabel" in page
    assert "aria-label={analysisStrings.cvDefinitionsAria}" in page
    assert "aria-label={analysisStrings.cvSpecsAria}" in page
    _en = (REPO / "frontend" / "src" / "services" / "i18n" / "en.ts").read_text(
        encoding="utf-8"
    )
    assert 'cvCardTitle: "Collective variables (PLUMED-style)",' in _en
    assert 'cvModePlumedLabel: "PLUMED definitions paste (1-based)",' in _en
    assert 'cvModeStructuredLabel: "Structured specs JSON (0-based)",' in _en
    assert 'cvDefinitionsAria: "the PLUMED CV definitions text",' in _en
    assert 'cvSpecsAria: "the structured CV spec rows as JSON",' in _en
    assert "cvColvarSummary: \"the COLVAR text (PLUMED's own PRINT output)\"," in _en
    # the card's own pre-flight parser for the structured lane
    assert "function parseCvSpecs(" in page
    # the demo fixture button
    assert "loadCvDemoFixture" in page
    # the Inspect stage renders the series + the COLVAR reveal (the
    # series aria label stayed page-local; the COLVAR note rides the
    # mdInspect branch's lookup)
    assert "CvSeriesFigure" in page
    assert "the collective-variable series over time" in page
    assert "inspectStrings.cvColvarSummary" in page


def test_roadmap_row_thirty_four_is_marked_implemented() -> None:
    """The roadmap's own row tracks the lane as Implemented."""
    src = ROADMAP.read_text(encoding="utf-8")
    match = re.search(
        r"\| Current status \| \*\*Implemented \(round 391[^\n]*"
        r"md/cv[^\n]*",
        src,
    )
    assert match is not None, (
        "the MD-3 row's status was not trued to the r391 implementation"
    )
