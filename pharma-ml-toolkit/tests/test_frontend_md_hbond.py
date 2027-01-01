"""The MD-1 hbond-lane drift guard (the roadmap's row 31).

The lane spans four sources that must never drift apart:

* the route -- ``routes/md.py``'s ``POST /md/hbond`` over the REAL
  ``pharmaml.md.hbond`` engines (``hbond_timeline`` per frame,
  ``find_hbonds`` for the pair-occupancy table sorted worst-first,
  ``salt_bridge_timeline`` over the charged pairs -- both lists or
  neither, the selections validated by the engine's own rules);
* the engine -- ``md/hbond.py``'s own surface (``find_hbonds``,
  ``hbond_timeline``, ``salt_bridges``, ``salt_bridge_timeline``);
* the client -- ``services/md/client.ts``'s ``hbond`` method over the
  generated ``HbondRequest`` DTO with the strict
  ``parseHbondResponse``;
* the page -- ``features/md/MDPage.tsx``'s H-bond / salt-bridge
  timeline card (the two stage-3 checkboxes, the donor-pair paste
  lane with its labeled pre-flight parser, the roadmap's fail-first
  demo fixture button, and the Inspect-stage PlotlyFigure timeline).
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "md.py"
ENGINE = REPO / "src" / "pharmaml" / "md" / "hbond.py"
CLIENT = REPO / "frontend" / "src" / "services" / "md" / "client.ts"
PAGE = REPO / "frontend" / "src" / "features" / "md" / "MDPage.tsx"
ROADMAP = REPO / "docs" / "QA" / "WORKFLOW_ENHANCEMENT_ROADMAP.md"


def test_the_route_serves_the_hbond_lane() -> None:
    """The route + the three engine calls + the catalog entry stay."""
    src = ROUTE.read_text(encoding="utf-8")
    assert '@router.post("/hbond")' in src, "the md hbond route was removed"
    # the REAL engines ride the lane: the timeline, the per-frame pair
    # census, and the charged-pair salt timeline
    assert "hbond_timeline(" in src, (
        "the route stopped riding the engine's own hbond_timeline"
    )
    assert "find_hbonds(" in src, (
        "the route stopped riding the engine's own find_hbonds"
    )
    assert "salt_bridge_timeline(" in src, (
        "the route stopped riding the engine's own salt_bridge_timeline"
    )
    # the catalog names the lane (the group + the backend module)
    assert '"/hbond"' in src and "pharmaml.md.hbond" in src, (
        "the catalog stopped naming the hbond lane"
    )


def test_the_engine_keeps_its_surface() -> None:
    """The four hbond engine functions stay."""
    engine = ENGINE.read_text(encoding="utf-8")
    assert "def find_hbonds(" in engine
    assert "def hbond_timeline(" in engine
    assert "def salt_bridges(" in engine
    assert "def salt_bridge_timeline(" in engine


def test_the_client_carries_the_lane() -> None:
    """The client's hbond method + the generated DTO + the parser stay."""
    src = CLIENT.read_text(encoding="utf-8")
    assert "async hbond(options: HbondOptions)" in src, (
        "the client lost its hbond method"
    )
    assert 'type HbondRequest = components["schemas"]["HbondRequest"];' in src, (
        "the client stopped typing the request from the generated DTO"
    )
    assert '"/api/v1/md/hbond"' in src
    assert "export function parseHbondResponse(" in src, (
        "the client lost its strict hbond parser"
    )


def test_the_page_carries_the_timeline_card() -> None:
    """The Select Analysis stage's H-bond card + the Inspect timeline stay."""
    page = PAGE.read_text(encoding="utf-8")
    # (the r548-549 lane moved the H-bond card's title, the two
    # checkboxes' and the two selection inputs' aria labels into the
    # mdSelectAnalysis branch — the page consumes the analysisStrings
    # lookups and the frozen anchors live in en.ts; the r498 truing
    # class, the intent unchanged)
    assert "analysisStrings.hbondCardTitle" in page, (
        "the stage lost its MD-1 card title"
    )
    # the two timeline checkboxes + the interaction-selection inputs
    assert "aria-label={analysisStrings.hbondTimelineCheckAria}" in page
    assert "aria-label={analysisStrings.saltTimelineCheckAria}" in page
    assert "aria-label={analysisStrings.hbondDonorsAria}" in page
    assert "aria-label={analysisStrings.hbondAcceptorsAria}" in page
    _en = (REPO / "frontend" / "src" / "services" / "i18n" / "en.ts").read_text(
        encoding="utf-8"
    )
    assert 'hbondCardTitle: "H-bond / salt-bridge timeline",' in _en
    assert 'hbondTimelineCheckAria: "the H-bond timeline checkbox",' in _en
    assert 'saltTimelineCheckAria: "the salt-bridge timeline checkbox",' in _en
    assert 'hbondDonorsAria: "the H-bond donor pairs",' in _en
    assert 'hbondAcceptorsAria: "the H-bond acceptor indices",' in _en
    # the card's own donor-pair paste-lane parser (the pre-flight)
    assert "function parseDonorPairs(" in page
    # the roadmap's fail-first demo fixture button
    assert "loadHbondDemoFixture" in page
    # the Inspect stage renders the timeline through PlotlyFigure (the
    # trace names stayed page-local)
    assert "HbondTimelineFigure" in page
    assert "H-bonds per frame" in page
    assert "Salt bridges per frame" in page


def test_roadmap_row_thirty_one_is_marked_implemented() -> None:
    """The roadmap's own row tracks the lane as Implemented."""
    src = ROADMAP.read_text(encoding="utf-8")
    match = re.search(
        r"\| Current status \| \*\*Implemented \(round 390[^\n]*"
        r"md/hbond[^\n]*",
        src,
    )
    assert match is not None, (
        "the MD-1 row's status was not trued to the r390 implementation"
    )
