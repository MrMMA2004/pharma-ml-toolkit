"""part25 Phase 7 — the PK/PD chart contract's frontend drift guard.

The registered contract (``docs/QA/PKPD_CHART_CONTRACT.md``, item 45)
spans four surfaces that must never drift apart:

* the route — every concentration-time family answers with its OWN
  time grid (the exact X the chart draws);
* the client — the strict parsers carry ``times`` and refuse mismatched
  series lengths (the honest transport error);
* the page — the charts consume the response's own arrays (never the
  mutable request-side grid, never an array index, never a fabricated
  0), the axes state the units, the population lane draws all three
  real series, and the tornado carries the signed-elasticity axis with
  the zero baseline;
* the contract doc — the registered endpoint/field-mapping/units
  statement each chart is trued against.
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "pkpd.py"
CLIENT = REPO / "frontend" / "src" / "services" / "pkpd" / "client.ts"
PAGE = REPO / "frontend" / "src" / "features" / "pkpd" / "PKPDPage.tsx"
CONTRACT = REPO / "docs" / "QA" / "PKPD_CHART_CONTRACT.md"


def test_the_route_carries_the_charts_own_grids() -> None:
    """Every concentration-time family answers with its own times."""
    src = ROUTE.read_text(encoding="utf-8")
    for lane in ("iv_bolus", "bateman_route", "superposition_route"):
        assert f'def {lane}(' in src
    # the times ride each answer (the chart's OWN X)
    assert src.count('"times": json_safe(') >= 4, (
        "a concentration-time family stopped carrying its own time grid"
    )
    # the population body carries it too (the job relay's grid)
    assert '"times": json_safe([float(t) for t in grid])' in src


def test_the_client_parsers_carry_and_check_the_grids() -> None:
    """The strict parsers: times required, lengths checked."""
    src = CLIENT.read_text(encoding="utf-8")
    for parser in (
        "parseIvBolusResponse",
        "parseBatemanResponse",
        "parseSuperpositionResponse",
        "parsePopulationBody",
    ):
        assert f"export function {parser}(" in src
        assert f"{parser}" in src
    # every sim parser reads times and refuses mismatched pairs
    assert src.count('numberArray(r["times"]') >= 3
    assert src.count("the chart draws exact pairs only") >= 4, (
        "a parser lost its exact-pairs length check"
    )


def test_the_page_never_fabricates_a_chart_value() -> None:
    """The no-fabrication rules: no index fallbacks, no zero-fill."""
    src = PAGE.read_text(encoding="utf-8")
    # the honest series zipper exists and is used
    assert "function pairsFromSeries(" in src
    assert src.count("pairsFromSeries(") >= 10, (
        "a chart lane stopped riding the honest pair zipper"
    )
    # the index fallback (x = the array index when the grid is gone)
    # and the zero-fill (y = 0 for a missing effect) are RETIRED
    assert "grid?.[i] ?? i" not in src, (
        "an array-index X fallback came back — the chart's X is the "
        "response's own times, never an index"
    )
    assert "effect[i] ?? 0" not in src, (
        "a missing effect was fabricated as 0 again"
    )
    # the PD lane zips the response's own two series
    assert "pairsFromSeries(pdResult.concentration, pdResult.effect)" in src


def test_the_page_states_the_units_on_every_axis() -> None:
    """The units statement (item 42): the axes carry them."""
    src = PAGE.read_text(encoding="utf-8")
    assert 'xLabel="time (h)"' in src
    assert 'yLabel="concentration (mg/L)"' in src
    # (the r553-555 lane moved the chart axis titles into the pkpdFit
    # branch — the page consumes the fitStrings lookups and the frozen
    # anchors live in en.ts; the r498 truing class, the intent
    # unchanged: every axis still states its units)
    assert "yLabel={fitStrings.yCplasmaLabel}" in src
    assert "xLabel={fitStrings.concLabel}" in src
    assert "yLabel={fitStrings.yEffectLabel}" in src
    _en = (REPO / "frontend" / "src" / "services" / "i18n" / "en.ts").read_text(
        encoding="utf-8"
    )
    assert 'yCplasmaLabel: "C_plasma (mg/L)",' in _en
    assert 'concLabel: "concentration (mg/L)",' in _en
    assert 'yEffectLabel: "effect (model units)",' in _en


def test_the_population_lane_charts_all_three_real_series() -> None:
    """The population envelope: mean/p5/p95 over the response's grid."""
    src = PAGE.read_text(encoding="utf-8")
    assert "pairsFromSeries(popBody.times, popBody.summary.mean)" in src
    assert "pairsFromSeries(popBody.times, popBody.summary.p5)" in src
    assert "pairsFromSeries(popBody.times, popBody.summary.p95)" in src
    # the percentile bands draw dashed (the same real points)
    assert 'name: "p5"' in src and 'name: "p95"' in src


def test_the_tornado_carries_the_zero_baseline() -> None:
    """The signed-effect contract (item 43): the dimensionless axis
    title, the zeroline, the explicit zero line, the ranking."""
    src = PAGE.read_text(encoding="utf-8")
    # (the r553-555 lane moved the elasticity axis title into the
    # pkpdConfigure branch's sensXAxisTemplate — the page consumes the
    # lookup and the frozen anchor lives in en.ts; the r498 truing
    # class, the intent unchanged)
    assert "configureStrings.sensXAxisTemplate" in src, (
        "the elasticity axis stopped stating its dimensionlessness"
    )
    _en = (REPO / "frontend" / "src" / "services" / "i18n" / "en.ts").read_text(
        encoding="utf-8"
    )
    assert (
        'sensXAxisTemplate: "elasticity d ln({0}) / d ln(p) — dimensionless",'
        in _en
    ), (
        "en.ts lost the elasticity axis's dimensionless statement"
    )
    assert "zeroline: true" in src
    # the explicit full-height baseline at x = 0
    zero_shape = re.search(
        r"shapes:\s*\[\s*\{\s*type: \"line\",[^}]*x0: 0,\s*x1: 0",
        src,
    )
    assert zero_shape is not None, (
        "the tornado lost its explicit zero-baseline line"
    )
    # the |Value| ranking (biggest at the top of the drawn chart)
    assert "Math.abs(b.Value) - Math.abs(a.Value)" in src


def test_the_contract_document_is_registered() -> None:
    """Item 45: the endpoint/field-mapping/units statement exists and
    names every family the tests pin."""
    doc = CONTRACT.read_text(encoding="utf-8")
    for endpoint in (
        "/api/v1/pkpd/iv-bolus",
        "/api/v1/pkpd/bateman",
        "/api/v1/pkpd/superposition",
        "/api/v1/pkpd/pbpk",
        "/api/v1/pkpd/pd",
        "/api/v1/pkpd/population",
        "/api/v1/pkpd/ode",
        "/api/v1/pkpd/sensitivity",
    ):
        assert endpoint in doc, f"the contract lost {endpoint}"
    # the units + the sorting + the zero baseline statements
    assert "time in hours (h)" in doc
    assert "concentration in mg/L" in doc
    assert "dimensionless" in doc
    assert "Sorted ascending by X" in doc
    assert "Zero baseline" in doc
    # the reproduction probe is named
    assert "tools/pkpd_stage4_probe.py" in doc
