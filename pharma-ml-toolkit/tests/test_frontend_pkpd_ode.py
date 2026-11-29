"""The PK-2 ODE-lane drift guard (the roadmap's row 28).

The lane spans four sources that must never drift apart:

* the route -- ``routes/pkpd.py``'s ``POST /pkpd/ode`` over the REAL
  ``ODEModel`` + ``solve_ode`` engines (the event-table grammar: the
  ``EventSchedule.dose`` factory expands ``ii``/``addl`` regimens,
  a zero-``amt`` event is a missed dose, the NCA-on-top rides
  ``nca_summary`` over the requested column);
* the engine -- ``pharma/odesim.py``'s own ``ODEModel``/``solve_ode``
  + ``pharma/eventtable.py``'s ``find_steady_state`` (the acceptance
  clause's own comparator);
* the client -- ``services/pkpd/client.ts``'s ``ode`` method over the
  generated ``OdeRequest`` DTO with the strict ``parseOdeResponse``;
* the page -- ``features/pkpd/PKPDPage.tsx``'s custom-compartmental-
  model card (the model source + the event-list paste lane + the NCA
  column input, riding the stage-4 time grid).
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "pkpd.py"
ENGINE = REPO / "src" / "pharmaml" / "pharma" / "odesim.py"
EVENTTABLE = REPO / "src" / "pharmaml" / "pharma" / "eventtable.py"
CLIENT = REPO / "frontend" / "src" / "services" / "pkpd" / "client.ts"
PAGE = REPO / "frontend" / "src" / "features" / "pkpd" / "PKPDPage.tsx"
ROADMAP = REPO / "docs" / "QA" / "WORKFLOW_ENHANCEMENT_ROADMAP.md"


def test_the_route_serves_the_ode_lane() -> None:
    """The route + the event factory + the NCA-on-top stay."""
    src = ROUTE.read_text(encoding="utf-8")
    assert '@router.post("/ode")' in src, "the pkpd ODE route was removed"
    # the engine's own factory rides each row (ii/addl expansion)
    assert "schedule + EventSchedule.dose(" in src, (
        "the route stopped riding the engine's own dose factory"
    )
    # the NCA-on-top over the requested column
    assert "nca_column" in src and "nca_summary(result.times, series)" in src
    # the catalog names the lane
    assert '"/ode"' in src and "odesim" in src


def test_the_engines_keep_their_surface() -> None:
    """The ODEModel/solve_ode engines + the steady-state helper stay."""
    engine = ENGINE.read_text(encoding="utf-8")
    assert "class ODEModel:" in engine
    assert "def solve_ode(" in engine
    assert "class EventSchedule:" in engine
    table = EVENTTABLE.read_text(encoding="utf-8")
    assert "def find_steady_state(" in table


def test_the_client_carries_the_lane() -> None:
    """The client's ode method + the generated DTO + the parser stay."""
    src = CLIENT.read_text(encoding="utf-8")
    assert "async ode(options: OdeOptions)" in src, (
        "the client lost its ode method"
    )
    assert 'type OdeRequest = components["schemas"]["OdeRequest"];' in src, (
        "the client stopped typing the request from the generated DTO"
    )
    assert '"/api/v1/pkpd/ode"' in src
    assert "export function parseOdeResponse(" in src
    assert "readonly ncaColumn?: string | null;" in src


def test_the_page_carries_the_model_card() -> None:
    """The Fit/Simulate stage's custom-compartmental-model card stays."""
    page = PAGE.read_text(encoding="utf-8")
    assert "Custom compartmental model" in page, (
        "the stage lost its PK-2 card title"
    )
    assert 'aria-label="the ODE model source"' in page
    assert 'aria-label="the ODE dosing event list"' in page
    assert 'aria-label="the ODE NCA column"' in page
    # the card's own honest event-list parser (the pre-flight)
    assert "function parseOdeEvents(" in page
    # the request rides the stage-4 grid + the NCA column
    assert "times: grid," in page
    assert "ncaColumn: odeNcaColumn.trim()" in page
    # the answer's NCA readout
    assert "NCA over {odeResult.nca.column}" in page


def test_roadmap_row_twenty_eight_is_marked_implemented() -> None:
    """The roadmap's own row tracks the lane as Implemented."""
    src = ROADMAP.read_text(encoding="utf-8")
    match = re.search(
        r"\| Current status \| \*\*Implemented \(round 389[^\n]*"
        r"pkpd/ode[^\n]*",
        src,
    )
    assert match is not None, (
        "the PK-2 row's status was not trued to the r389 implementation"
    )
