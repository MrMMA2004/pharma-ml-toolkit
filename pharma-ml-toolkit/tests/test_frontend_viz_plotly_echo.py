"""The VIZ-4 inline-preview drift guard (the roadmap's row 37).

The lane spans four sources that must never drift apart:

* the routes -- ``routes/visualization.py``'s stat / concentration /
  dose / md-series responses each carry a ``data`` echo of the arrays
  the figure was built from (the stat lane's per-kind shapes, the
  pharma lanes' times/conc, the dose curve through the engine's own
  pure ``dose_accumulation_points``, the parsed .xvg series);
* the engine -- ``viz/pharma_plots.py``'s ``dose_accumulation_points``
  (the pure curve function ``plot_dose_accumulation`` consumes);
* the client -- ``services/visualization/client.ts``'s parsers narrow
  the echoes strictly (``StatEchoData``, ``parseTimesConc``, the
  per-series x/y pairs);
* the page -- ``features/visualization/VisualizationPage.tsx`` renders
  the echoed arrays through the house ``PlotlyFigure`` (the §22.4
  ``hovermode: "closest"``), beside the unchanged artifact row.
  part23 phase 5.1 de-scoped the page to the general-purpose
  families, so the stat echo preview and the VIZ-5 interactive
  figure preview are the two render sites that remain; the
  concentration / dose / md-series previews moved out with their
  workflow families (their figures render in the PK/PD and MD
  workspaces that own them).
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "visualization.py"
ENGINE = REPO / "src" / "pharmaml" / "viz" / "pharma_plots.py"
CLIENT = REPO / "frontend" / "src" / "services" / "visualization" / "client.ts"
PAGE = REPO / "frontend" / "src" / "features" / "visualization" / (
    "VisualizationPage.tsx"
)
ROADMAP = REPO / "docs" / "QA" / "WORKFLOW_ENHANCEMENT_ROADMAP.md"


def test_the_routes_echo_the_plot_inputs() -> None:
    src = ROUTE.read_text(encoding="utf-8")
    # the stat lane's per-kind echo shapes
    assert '"data": (' in src, "the stat response lost its data echo"
    assert '{"x": req.x, "y": req.y}' in src, (
        "the regression echo lost its x/y field names"
    )
    assert '"matrix": req.matrix,' in src, (
        "the matrix-kind echo lost the matrix field"
    )
    assert '{"values": req.values}' in src, (
        "the values echo lost its field name"
    )
    # the pharma lanes
    assert '"data": {"times": req.times, "conc": req.conc},' in src, (
        "the concentration echo lost its field names"
    )
    assert "dose_accumulation_points(" in src, (
        "the dose lane stopped riding the engine's own curve function"
    )
    assert '"conc": json_safe(curve["conc"])' in src, (
        "the dose echo stopped carrying the engine's curve"
    )
    # the md lane's per-series echo
    assert '"x": json_safe(series.time),' in src, (
        "the md echo lost the per-series x"
    )
    assert '"y": json_safe(series.values),' in src, (
        "the md echo lost the per-series y"
    )


def test_the_engine_keeps_the_pure_curve_function() -> None:
    src = ENGINE.read_text(encoding="utf-8")
    assert "def dose_accumulation_points(" in src, (
        "the pure curve function left the pharma engine"
    )
    assert "curve = dose_accumulation_points(" in src, (
        "plot_dose_accumulation stopped consuming the shared curve"
    )


def test_the_client_narrows_the_echoes_strictly() -> None:
    src = CLIENT.read_text(encoding="utf-8")
    assert "export interface StatEchoData" in src, (
        "the client lost the stat echo shape"
    )
    assert "function asNumberArray(" in src, (
        "the client lost the strict numeric-array reader"
    )
    assert "function parseTimesConc(" in src, (
        "the client lost the times/conc echo reader"
    )
    assert "readonly data: StatEchoData;" in src
    assert (
        "readonly data: Readonly<Record<string, "
        "{ readonly x: readonly number[]; readonly y: readonly number[] }>>;"
        in src
    ), "the client lost the md per-series echo shape"


def test_the_page_renders_the_echoes_through_plotlyfigure() -> None:
    src = PAGE.read_text(encoding="utf-8")
    assert "function statEchoTraces(" in src, (
        "the page lost the stat echo trace builder"
    )
    assert 'layout={{ hovermode: "closest" }}' in src, (
        "the page lost the §22.4 hovermode contract"
    )
    # part23 phase 5.1 — two render sites remain on the de-scoped
    # page: the stat echo preview and the interactive figure preview
    # (the cp/da/md previews left with their workflow families)
    assert src.count("<PlotlyFigure") >= 2, (
        "the page lost an inline preview render site"
    )
    # the artifact rows stay beside the previews (the regression clause)
    assert (
        "digests[interactiveResult.artifact.artifact_id] ?? null" in src
    ), "the interactive artifact row left the Inspect stage"
    assert (
        "digest={digests[tableResult.artifact.artifact_id] ?? null}" in src
    ), "the table artifact row left the Inspect stage"
    assert (
        "digest={digests[reportBody.artifact.artifact_id] ?? null}" in src
    ), "the report artifact row left the Inspect stage"


def test_the_roadmap_row_stays_marked() -> None:
    src = ROADMAP.read_text(encoding="utf-8")
    assert re.search(r"VIZ-4.*Implemented", src) or (
        "PlotlyFigure reuse — the one workspace without an inline figure"
        " preview." in src
    ), "the roadmap's VIZ-4 row lost its Implemented marker"
