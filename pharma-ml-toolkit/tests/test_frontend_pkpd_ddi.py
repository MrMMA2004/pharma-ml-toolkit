"""The PK-3 DDI-lane drift guard (the roadmap's row 29).

The lane spans four sources that must never drift apart:

* the route -- ``routes/pkpd.py``'s ``POST /pkpd/ddi`` over the REAL
  DDI stack (the FDA-2020 basic model ``1 / (fm/R + 1 - fm)`` over the
  engine's own ``R = 1 + I/Ki``, the Cheng-Prusoff Ki derivation, the
  Guest et al. window verdict, the GMFE qualification scorecard, the
  real 34-record digoxin P-gp network block);
* the engine -- ``pkpd/ddi.py``'s own surface (the classification, the
  Guest limits, the Cheng-Prusoff derivation, the GMFE metrics, the
  network summary, the records);
* the client -- ``services/pkpd/client.ts``'s ``ddi`` method over the
  generated ``DdiRequest`` DTO with the strict ``parseDdiResponse``;
* the page -- ``features/pkpd/PKPDPage.tsx``'s Diagnostics-stage
  verdict card (the mode select, the Ki/[I]/fm + Cheng-Prusoff
  inputs, the qualification ratio-list textareas with their own
  honest pre-flight parser, the strong-inhibition sample loader, the
  network table).
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "pkpd.py"
ENGINE = REPO / "src" / "pharmaml" / "pkpd" / "ddi.py"
CLIENT = REPO / "frontend" / "src" / "services" / "pkpd" / "client.ts"
PAGE = REPO / "frontend" / "src" / "features" / "pkpd" / "PKPDPage.tsx"
ROADMAP = REPO / "docs" / "QA" / "WORKFLOW_ENHANCEMENT_ROADMAP.md"


def test_the_route_serves_the_ddi_lane() -> None:
    """The route + the engine's own calls stay."""
    src = ROUTE.read_text(encoding="utf-8")
    assert '@router.post("/ddi")' in src, "the pkpd DDI route was removed"
    # the engine's own Ki derivation rides the inhibition lane
    assert "chen_prusoff(" in src, (
        "the route stopped deriving Ki through the engine's own "
        "Cheng-Prusoff lane"
    )
    # the GMFE scorecard rides both lanes
    assert "qualification_metrics(" in src, (
        "the route stopped riding the engine's own GMFE scorecard"
    )
    # the real network block rides include_network
    assert "ddi_network_summary()" in src, (
        "the route stopped serving the real P-gp network block"
    )
    # the catalog names the lane
    assert '"/ddi"' in src and "pharmaml.pkpd.ddi" in src


def test_the_engine_keeps_its_surface() -> None:
    """The DDI engine's own functions + records stay."""
    engine = ENGINE.read_text(encoding="utf-8")
    for surface in (
        "def gmfe(",
        "def guest_et_al_limits(",
        "def within_guest(",
        "def within_twofold(",
        "def ddi_classification(",
        "def chen_prusoff(",
        "def competitive_inhibition_factor(",
        "def ddi_network_summary(",
        "def qualification_metrics(",
        "P_GP_DDI_RECORDS",
    ):
        assert surface in engine, f"the DDI engine lost {surface}"


def test_the_client_carries_the_lane() -> None:
    """The client's ddi method + the generated DTO + the parser stay."""
    src = CLIENT.read_text(encoding="utf-8")
    assert "async ddi(options: DdiOptions)" in src, (
        "the client lost its ddi method"
    )
    assert 'type DdiRequest = components["schemas"]["DdiRequest"];' in src, (
        "the client stopped typing the request from the generated DTO"
    )
    assert '"/api/v1/pkpd/ddi"' in src
    assert "export function parseDdiResponse(" in src
    # the optional per-group network field narrows to null, never a guess
    assert "readonly median_cmax_ratio: number | null;" in src


def test_the_page_carries_the_verdict_card() -> None:
    """The Diagnostics stage's DDI verdict card stays."""
    page = PAGE.read_text(encoding="utf-8")
    # (the r553-555 lane moved the DDI card's title, the four aria
    # labels and the sample loader's button label into the
    # pkpdDiagnostics branch — the page consumes the diagnosticsStrings
    # lookups and the frozen anchors live in en.ts; the r498 truing
    # class, the intent unchanged)
    assert "diagnosticsStrings.ddiTitle" in page, (
        "the stage lost its PK-3 card title"
    )
    assert "aria-label={diagnosticsStrings.ddiModeAria}" in page
    assert "aria-label={diagnosticsStrings.ddiObservedListAria}" in page
    assert "aria-label={diagnosticsStrings.ddiPredictedListAria}" in page
    assert "aria-label={diagnosticsStrings.ddiIncludeNetworkAria}" in page
    _en = (REPO / "frontend" / "src" / "services" / "i18n" / "en.ts").read_text(
        encoding="utf-8"
    )
    assert 'ddiTitle: "DDI risk assessment",' in _en
    assert 'ddiModeAria: "the DDI mode",' in _en
    assert 'ddiObservedListAria: "the DDI observed ratio list",' in _en
    assert 'ddiPredictedListAria: "the DDI predicted ratio list",' in _en
    assert 'ddiIncludeNetworkAria: "the DDI include-network toggle",' in _en
    # the qualification lane's own honest pre-flight parser
    assert "function parseRatioList(" in page
    # the strong-inhibition sample loader (ki 1 / [I] 10 / observed 11)
    assert "diagnosticsStrings.ddiSampleButton" in page
    assert 'ddiSampleButton: "Load the strong-inhibition sample",' in _en
    # the verdict rendering rides the engine's own numbers
    assert "ddiResult.auc_ratio" in page
    assert "guest_limits" in page and "within_guest" in page


def test_roadmap_row_twenty_nine_is_marked_implemented() -> None:
    """The roadmap's own row tracks the lane as Implemented."""
    src = ROADMAP.read_text(encoding="utf-8")
    match = re.search(
        r"\| Current status \| \*\*Implemented \(round 390[^\n]*"
        r"pkpd/ddi[^\n]*",
        src,
    )
    assert match is not None, (
        "the PK-3 row's status was not trued to the r390 implementation"
    )
