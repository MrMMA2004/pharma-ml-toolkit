"""The PK-4 sensitivity-lane drift guard (the roadmap's row 30).

The lane spans four sources that must never drift apart:

* the route -- ``routes/pkpd.py``'s ``POST /pkpd/sensitivity`` over
  the REAL ``pharmaml.pkpd.sensitivity`` engine (the OSP-Suite
  elasticity convention ``d ln(PK) / d ln(p)``, the ``sa.csv`` schema,
  the cumulative-0.9 ``thresholded`` ranking, the 31-entry
  standard-PK-parameter registry frame);
* the engine -- ``pkpd/sensitivity.py``'s own surface (the registry,
  the frame, the analysis, the ``value_for``/``thresholded``
  comparators);
* the client -- ``services/pkpd/client.ts``'s ``sensitivity`` method
  over the generated ``SensitivityRequest`` DTO with the strict
  ``parseSensitivityResponse``;
* the page -- ``features/pkpd/PKPDPage.tsx``'s Configure-stage tornado
  card (the model select over the route's own two-model vocabulary,
  the model's own parameter inputs, the pk_parameter select over the
  model's own supported subset, the horizontal-bar tornado through the
  shared PlotlyFigure, the collapsible 31-entry registry table).
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "pkpd.py"
ENGINE = REPO / "src" / "pharmaml" / "pkpd" / "sensitivity.py"
CLIENT = REPO / "frontend" / "src" / "services" / "pkpd" / "client.ts"
PAGE = REPO / "frontend" / "src" / "features" / "pkpd" / "PKPDPage.tsx"
ROADMAP = REPO / "docs" / "QA" / "WORKFLOW_ENHANCEMENT_ROADMAP.md"


def test_the_route_serves_the_sensitivity_lane() -> None:
    """The route + the engine's own calls stay."""
    src = ROUTE.read_text(encoding="utf-8")
    assert '@router.post("/sensitivity")' in src, (
        "the pkpd sensitivity route was removed"
    )
    # the engine's own analysis rides the lane
    assert "sensitivity_analysis(" in src, (
        "the route stopped riding the engine's own sensitivity_analysis"
    )
    # the cumulative-0.9 ranking + the registry frame ride the answer
    assert "result.thresholded()" in src
    assert "pk_parameter_frame()" in src
    # the model's own metric vocabulary stays the route's honest 422
    assert "_IV_METRICS" in src and "_BATEMAN_METRICS" in src
    # the catalog names the lane
    assert '"/sensitivity"' in src and "pharmaml.pkpd.sensitivity" in src


def test_the_engine_keeps_its_surface() -> None:
    """The sensitivity engine's own functions + registry stay."""
    engine = ENGINE.read_text(encoding="utf-8")
    for surface in (
        "PK_PARAMETER_REGISTRY",
        "def pk_parameter_frame(",
        "class SensitivityAnalysisResult",
        "def value_for(",
        "def thresholded(",
        "def sensitivity_analysis(",
    ):
        assert surface in engine, f"the sensitivity engine lost {surface}"


def test_the_client_carries_the_lane() -> None:
    """The client's sensitivity method + the generated DTO + the parser stay."""
    src = CLIENT.read_text(encoding="utf-8")
    assert "async sensitivity(options: SensitivityOptions)" in src, (
        "the client lost its sensitivity method"
    )
    assert (
        'type SensitivityRequest = components["schemas"]'
        '["SensitivityRequest"];' in src
    ), "the client stopped typing the request from the generated DTO"
    assert '"/api/v1/pkpd/sensitivity"' in src
    assert "export function parseSensitivityResponse(" in src
    # the sa.csv schema narrows row-for-row
    assert "readonly QuantityPath: string;" in src
    assert "readonly Value: number;" in src


def test_the_page_carries_the_tornado_card() -> None:
    """The Configure stage's parameter-sensitivity card stays."""
    page = PAGE.read_text(encoding="utf-8")
    # (the r553-555 lane moved the sensitivity card's title and its two
    # aria labels into the pkpdConfigure branch — the page consumes the
    # configureStrings lookups and the frozen anchors live in en.ts;
    # the r498 truing class, the intent unchanged)
    assert "configureStrings.sensTitle" in page, (
        "the stage lost its PK-4 card title"
    )
    assert "aria-label={configureStrings.sensModelAria}" in page
    assert "aria-label={configureStrings.sensPkParameterAria}" in page
    _en = (REPO / "frontend" / "src" / "services" / "i18n" / "en.ts").read_text(
        encoding="utf-8"
    )
    assert 'sensTitle: "Parameter sensitivity",' in _en
    assert 'sensModelAria: "the sensitivity model",' in _en
    assert 'sensPkParameterAria: "the sensitivity PK parameter",' in _en
    # the model's own supported metric subset (never all 31)
    assert "SENSITIVITY_METRICS" in page
    assert '"AUC_inf", "C_max", "Thalf", "MRT", "Vss", "Vd"' in page
    assert '"AUC_inf", "C_max", "t_max", "Thalf"' in page
    # the tornado rides the shared PlotlyFigure as horizontal bars
    assert 'orientation: "h"' in page
    assert 'type: "bar"' in page
    # the house long-list rule for the 31-entry registry table
    assert "max-h-96 overflow-y-auto" in page


def test_roadmap_row_thirty_is_marked_implemented() -> None:
    """The roadmap's own row tracks the lane as Implemented."""
    src = ROADMAP.read_text(encoding="utf-8")
    match = re.search(
        r"\| Current status \| \*\*Implemented \(round 390[^\n]*"
        r"pkpd/sensitivity[^\n]*",
        src,
    )
    assert match is not None, (
        "the PK-4 row's status was not trued to the r390 implementation"
    )
