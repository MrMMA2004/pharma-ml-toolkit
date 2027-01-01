"""The VIZ-5 figure-as-data drift guard (the roadmap's row 42).

The lane spans four sources that must never drift apart:

* the route -- ``routes/visualization.py``'s ``POST /interactive`` over
  the REAL ``viz/interactive.py`` engine (the traces lane validated
  through the engine's own constructors, the express lane through
  ``express_figure`` over the session's own dataset bridge, the
  self-contained HTML registered as the artifact with the
  byte-determinism sha256 riding both the response and the meta, the
  layout vocabulary refused-not-dropped, the route's own caps, and the
  catalog's interactive family row);
* the engine -- ``viz/interactive.py``'s ``Figure`` /
  ``save_interactive_html`` (the deterministic, no-CDN, no-JavaScript
  export the whole lane rides) and ``express_figure`` (the
  plotly.express one-liner, server-side);
* the client -- ``services/visualization/client.ts``'s ``interactive``
  method, the ``InteractiveFigureOptions``/``InteractiveFigureResponse``
  pair, ``assertInteractiveBounds`` with the mirrored caps and layout
  vocabulary, and the generated-contract ``InteractiveFigureRequest``
  (the one-DTO-source rule);
* the page -- ``features/visualization/VisualizationPage.tsx``'s
  interactive family (the two source chips, the traces JSON paste lane,
  the express dataset picker + kind chips, the layout fields, the
  preview through the house ``PlotlyFigure`` beside the determinism
  line and the HTML artifact row) — including the ``handleGenerate``
  dependency entries (the stale-closure class the vitest pair caught).
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "visualization.py"
ENGINE = REPO / "src" / "pharmaml" / "viz" / "interactive.py"
CLIENT = REPO / "frontend" / "src" / "services" / "visualization" / "client.ts"
PAGE = REPO / "frontend" / "src" / "features" / "visualization" / (
    "VisualizationPage.tsx"
)
CONTRACT = REPO / "contracts" / "openapi.json"
ROADMAP = REPO / "docs" / "QA" / "WORKFLOW_ENHANCEMENT_ROADMAP.md"


def test_the_route_serves_the_engine_lane() -> None:
    src = ROUTE.read_text(encoding="utf-8")
    assert '@router.post("/interactive")' in src, (
        "the interactive route left the visualization surface"
    )
    # the engine imports — the REAL engines, never a reimplementation
    for symbol in (
        "Figure",
        "express_figure",
        "save_interactive_html",
        "TEMPLATES",
    ):
        assert symbol in src, (
            f"the interactive route lost the engine symbol {symbol}"
        )
    # the determinism pin rides the response AND the artifact meta
    assert '"html_sha256": digest,' in src, (
        "the response lost its determinism fingerprint"
    )
    assert 'digest = hashlib.sha256(data).hexdigest()' in src, (
        "the route stopped hashing the exported bytes"
    )
    # the round-trip pin
    assert '"json": figure.to_json(),' in src, (
        "the response lost the round-trip figure JSON"
    )
    # the layout vocabulary is refused, never silently dropped
    assert "layout carries unknown key(s)" in src, (
        "the layout vocabulary check left the route"
    )
    assert "_INTERACTIVE_LAYOUT_KEYS" in src, (
        "the route lost its layout vocabulary mirror"
    )
    # the traces lane validates through the engine's own constructors
    assert "figure.add_scatter(" in src and "figure.add_bar(" in src, (
        "the traces lane stopped rebuilding through the constructors"
    )
    assert "Figure.from_json(" in src, (
        "the structural validation (from_json) left the route"
    )
    # the route's own honest caps
    assert "_INTERACTIVE_MAX_TRACES = 12" in src, (
        "the trace-count cap left the route"
    )
    assert "_INTERACTIVE_MAX_HEATMAP_ROWS = 200" in src, (
        "the heatmap row cap left the route"
    )
    # the express lane over the session's own dataset bridge
    assert "request.app.state.dataset_store" in src, (
        "the express lane stopped riding the dataset bridge"
    )
    # the catalog's interactive family row
    assert '"family": "interactive",' in src, (
        "the catalog lost the interactive family row"
    )
    assert '"backend": "pharmaml.viz.interactive",' in src, (
        "the interactive family row lost its backend module"
    )


def test_the_engine_keeps_the_deterministic_export() -> None:
    src = ENGINE.read_text(encoding="utf-8")
    assert "def save_interactive_html(" in src, (
        "the offline HTML export left the engine"
    )
    assert "references no CDN" in src, (
        "the no-CDN guarantee left the export's contract"
    )
    assert (
        "deterministic — the same figures always produce the same file."
        in src
    ), "the determinism guarantee left the export's contract"
    assert "No JavaScript is generated, no CDN is referenced" in src, (
        "the no-JavaScript guarantee left the engine's stated scope"
    )
    assert "def from_json(cls, text: str) -> Figure:" in src, (
        "the round-trip constructor left the engine"
    )
    assert "def express_figure(" in src, (
        "the express one-liner left the engine"
    )


def test_the_client_rides_the_generated_dto() -> None:
    src = CLIENT.read_text(encoding="utf-8")
    assert '"/api/v1/visualization/interactive"' in src, (
        "the client lost the interactive POST path"
    )
    assert "async interactive(" in src, (
        "the client lost the interactive method"
    )
    assert "export interface InteractiveFigureOptions" in src, (
        "the client lost the options shape"
    )
    assert "export interface InteractiveFigureResponse" in src, (
        "the client lost the response shape"
    )
    assert "export function assertInteractiveBounds(" in src, (
        "the client lost the pre-flight"
    )
    assert "export function parseInteractiveResponse(" in src, (
        "the client lost the strict response parser"
    )
    # the caps mirror the route's own constants
    assert "export const INTERACTIVE_MAX_TRACES = 12;" in src, (
        "the client's trace cap drifted from the route's"
    )
    assert "export const INTERACTIVE_MAX_POINTS = 5000;" in src, (
        "the client's point cap drifted from the route's"
    )
    assert "export const INTERACTIVE_MAX_HEATMAP_ROWS = 200;" in src, (
        "the client's heatmap row cap drifted from the route's"
    )
    # the layout vocabulary mirror
    assert "export const INTERACTIVE_LAYOUT_KEYS" in src, (
        "the client lost the layout vocabulary mirror"
    )
    # the one-DTO-source rule: the request body is the generated type
    assert 'type InteractiveFigureRequest =' in src, (
        "the client stopped riding the generated DTO"
    )
    # the sha256 digest is pinned to its shape
    assert "/^[0-9a-f]{64}$/" in src, (
        "the parser lost the sha256 shape pin"
    )


def test_the_generated_contract_carries_the_route() -> None:
    src = CONTRACT.read_text(encoding="utf-8")
    assert "/api/v1/visualization/interactive" in src, (
        "the committed contract lost the interactive path — re-run "
        "tools/export_openapi.py"
    )
    assert "InteractiveFigureRequest" in src, (
        "the committed contract lost the interactive DTO"
    )


def test_the_page_serves_the_family_end_to_end() -> None:
    src = PAGE.read_text(encoding="utf-8")
    # the family chip + the two source chips
    assert '"interactive"' in src, (
        "the interactive family left the FamilyKey union"
    )
    # (r562-591, the aria long-tail class: the chip label moved to the
    # ``vizVariables`` branch -- the lookup pin + the raw anchor)
    assert "chooseStrings.familyInteractiveOption" in src, (
        "the interactive family chip left the Configure stage"
    )
    # the two source chips
    # (the r559-561 lane moved the chips' labels into the vizVariables
    # branch — the page consumes the variableStrings lookups and the
    # frozen anchors live in en.ts; the r498 truing class, the intent
    # unchanged)
    assert "variableStrings.interactiveTracesOption" in src, (
        "the traces source chip left the family section"
    )
    assert "variableStrings.interactiveExpressOption" in src, (
        "the express source chip left the family section"
    )
    _en = (REPO / "frontend" / "src" / "services" / "i18n" / "en.ts").read_text(
        encoding="utf-8"
    )
    assert 'interactiveTracesOption: "pasted traces (scatter / bar / heatmap)",' in _en
    assert 'interactiveExpressOption: "express over a registered dataset",' in _en
    # the traces JSON paste lane with its own labeled parser
    assert "function parseTracesJson(" in src, (
        "the page lost the traces JSON parser"
    )
    assert "SAMPLE_TRACES_JSON" in src, (
        "the editable sample left the traces lane"
    )
    # the preview through the house PlotlyFigure + the determinism line
    assert "function interactiveTraces(" in src, (
        "the page lost the preview trace builder"
    )
    assert "function interactivePlotLayout(" in src, (
        "the page lost the layout translation"
    )
    assert "html_sha256.slice(0, 16)" in src, (
        "the determinism line left the Inspect stage"
    )
    assert (
        "digest={\n                      digests["
        "interactiveResult.artifact.artifact_id] ?? null\n                    }"
        in src
    ), "the HTML artifact row left the Inspect stage"
    # the stale-closure lesson: the interactive states ride the
    # handleGenerate dependency array (the vitest pair caught the
    # omission — never again)
    for dep in (
        "interactiveSource",
        "tracesJsonText",
        "interactiveLayoutTitle",
        "interactiveTemplate",
        "expressDatasetId",
        "expressKind",
        "expressX",
        "expressY",
        "expressColor",
    ):
        assert re.search(
            rf"^\s+{dep},$", src, re.MULTILINE
        ), (
            f"the handleGenerate dependency array lost {dep} — the "
            "stale-closure class the vitest pair caught"
        )


def test_the_roadmap_row_stays_marked() -> None:
    src = ROADMAP.read_text(encoding="utf-8")
    assert re.search(r"VIZ-5.*Implemented", src) or (
        "Figure-as-data / offline interactive HTML export — "
        "determinism-pinned." in src
    ), "the roadmap's VIZ-5 row lost its Implemented marker"
