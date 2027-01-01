"""The DOCK-1 spacing-lane drift guard (the roadmap's row 19).

The lane spans four sources that must never drift apart:

* the route -- ``routes/docking.py``'s ``DockRequest.spacing`` field
  (the AutoDock4 grid quantization the engine has always carried,
  forwarded verbatim into ``dock_smiles_array``; vina's ignoring it
  stated in the route's own docstring);
* the engine -- ``docking/smiles_docking.py``'s own ``spacing``
  parameter + the ``npts = round(size / spacing) + 1`` quantization
  the autodock branch computes;
* the client -- ``services/docking/client.ts``'s ``DockOptions``
  carries the field and the request builder serializes it;
* the page -- ``features/docking/DockingPage.tsx``'s engine-stage
  spacing input + the ``GridBoxViewer``'s LIVE-value note (the
  spacing the request will serialize, never an imagined default);
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "docking.py"
USE_CASE = REPO / "src" / "pharmaml" / "application" / "docking.py"
ENGINE = REPO / "src" / "pharmaml" / "docking" / "smiles_docking.py"
CLIENT = REPO / "frontend" / "src" / "services" / "docking" / "client.ts"
PAGE = REPO / "frontend" / "src" / "features" / "docking" / "DockingPage.tsx"
VIEWER = (
    REPO / "frontend" / "src" / "components" / "docking" / "GridBoxViewer.tsx"
)
GRIDBOX = REPO / "frontend" / "src" / "services" / "docking" / "gridBox.ts"
ROADMAP = REPO / "docs" / "QA" / "WORKFLOW_ENHANCEMENT_ROADMAP.md"


def test_the_route_carries_and_forwards_the_field() -> None:
    """The DockRequest spacing field reaches the engine verbatim.

    R463 (the part27 Phase-4 docking route-family migration): the
    forwarding into ``dock_smiles_array`` moved with the dock body
    into ``pharmaml/application/docking.py`` — the forwarding pin
    follows the OWNING module (the r460/r462 collision-truing class)
    while the route keeps the DTO field + the job-configuration echo
    + the honest vina docstring pin.
    """
    src = ROUTE.read_text(encoding="utf-8")
    own = USE_CASE.read_text(encoding="utf-8")
    assert "spacing: float = Field(default=0.375, gt=0.0, le=2.0)" in src, (
        "the DockRequest lost its spacing field (or its engine-mirrored bounds)"
    )
    # the forwarding into the REAL engine call (the owning module now)
    assert "spacing=spacing," in own, (
        "the dock use case stopped forwarding spacing into dock_smiles_array"
    )
    # the job configuration echo carries it
    assert '"spacing": req.spacing,' in src
    # vina's ignoring is stated in the route's own docstring, never silent
    assert "vina ignores it" in src.lower()


def test_the_engine_keeps_the_quantization() -> None:
    """The engine's own spacing parameter + npts formula stay."""
    src = ENGINE.read_text(encoding="utf-8")
    assert "spacing: float = 0.375" in src, (
        "the engine's own spacing default changed"
    )
    assert "round(edge / spacing) + 1" in src, (
        "the engine's own npts quantization formula changed"
    )


def test_the_client_serializes_the_field() -> None:
    """The client's DockOptions + request builder carry the field."""
    src = CLIENT.read_text(encoding="utf-8")
    assert "readonly spacing: number;" in src, (
        "the DockOptions lost its spacing field"
    )
    assert "spacing: options.spacing," in src, (
        "the request builder stopped serializing spacing"
    )


def test_the_page_and_viewer_carry_the_live_value() -> None:
    """The engine-stage input + the viewer's LIVE-value note stay."""
    page = PAGE.read_text(encoding="utf-8")
    assert "gridSpacing" in page, (
        "the page lost its grid-spacing state"
    )
    # (the r544-547 lane moved the spacing input's aria label + its npts
    # note into the dockingEngineDock branch — the page consumes the
    # lookups and the frozen anchors live in en.ts; the r498 truing
    # class, the intent unchanged)
    assert "aria-label={engineDockStrings.spacingAria}" in page, (
        "the engine stage lost its accessible spacing input"
    )
    assert "engineDockStrings.nptsNote" in page, (
        "the input's own npts rule note was dropped"
    )
    _en = (REPO / "frontend" / "src" / "services" / "i18n" / "en.ts").read_text(
        encoding="utf-8"
    )
    assert 'spacingAria: "grid spacing",' in _en
    assert (
        'nptsNote: "npts = round(size / spacing) + 1 per axis — vina '
        'ignores this (its box is sized in Å directly)",'
    ) in _en
    assert "spacing: gridSpacing," in page, (
        "the dock request call stopped carrying the live spacing"
    )
    assert "spacing={gridSpacing}" in page, (
        "the viewer stopped receiving the live spacing"
    )

    viewer = VIEWER.read_text(encoding="utf-8")
    assert "readonly spacing: number;" in viewer, (
        "the viewer props lost the spacing field"
    )
    assert "spacingNoteFor(spacing)" in viewer, (
        "the viewer stopped rendering the LIVE-value note"
    )

    gridbox = GRIDBOX.read_text(encoding="utf-8")
    assert "export function spacingNoteFor(" in gridbox, (
        "the live-spacing readout helper was removed"
    )
    assert "npts = round(size / spacing) + 1" in gridbox


def test_roadmap_row_nineteen_is_marked_implemented() -> None:
    """The roadmap's own row tracks the lane as Implemented."""
    src = ROADMAP.read_text(encoding="utf-8")
    match = re.search(
        r"\| Current status \| \*\*Implemented \(round 385[^\n]*"
        r"spacing[^\n]*npts",
        src,
    )
    assert match is not None, (
        "the DOCK-1 row's status was not trued to the r385 implementation"
    )
