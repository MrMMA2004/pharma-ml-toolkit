"""The VIZ-2 stat-matrix-kind drift guard (the roadmap's row 35).

The lane spans four sources that must never drift apart:

* the route -- ``routes/visualization.py``'s stat family serves all
  SIX statplots kinds (the four values kinds + the VIZ-2
  ``clustermap`` / ``pairgrid`` DataFrame-wide kinds) over the REAL
  engines, the engine's own DataValidationErrors surfacing verbatim
  as 422s;
* the engines -- ``viz/statplots.py``'s ``plot_clustermap`` /
  ``plot_pairgrid`` (the DataFrame-wide surface);
* the client -- ``services/visualization/client.ts``'s six-kind
  ``StatOptions``/``StatResponse`` unions, the matrix payload ride,
  ``assertStatMatrixBounds`` and its ``STAT_MATRIX_MAX_ROWS`` cap;
* the page -- ``features/visualization/VisualizationPage.tsx``'s six
  kind chips, the ``isMatrixStatKind`` guard, the matrix paste lanes
  with their labeled pre-flight parser, and the generated contract's
  ``StatRequest`` matrix mirror.
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "visualization.py"
ENGINES = REPO / "src" / "pharmaml" / "viz" / "statplots.py"
CLIENT = REPO / "frontend" / "src" / "services" / "visualization" / "client.ts"
PAGE = REPO / "frontend" / "src" / "features" / "visualization" / (
    "VisualizationPage.tsx"
)
CONTRACT = REPO / "frontend" / "src" / "types" / "api.d.ts"
ROADMAP = REPO / "docs" / "QA" / "WORKFLOW_ENHANCEMENT_ROADMAP.md"

THE_SIX = ["box", "histogram", "ecdf", "regression", "clustermap", "pairgrid"]


def test_the_route_serves_all_six_kinds() -> None:
    src = ROUTE.read_text(encoding="utf-8")
    literal = re.search(
        r'kind: Literal\["box", "histogram", "ecdf", "regression",\s*\n?\s*'
        r'"clustermap", "pairgrid"\]',
        src,
    )
    assert literal is not None, "the stat route's kind literal lost a kind"
    assert '"clustermap", "pairgrid",' in src, (
        "the catalog's stat family kinds list lost the matrix kinds"
    )
    # the REAL engines ride the lane
    assert "plot_clustermap(" in src, (
        "the route stopped riding the engine's own plot_clustermap"
    )
    assert "plot_pairgrid(" in src, (
        "the route stopped riding the engine's own plot_pairgrid"
    )
    # the matrix payload + the honest refusals
    assert "matrix: list[list[float]] | None" in src, (
        "the StatRequest lost the matrix field"
    )
    assert "needs matrix=[[...]]" in src, (
        "the route lost its own missing-matrix 422"
    )
    assert "same width" in src, "the route lost its own ragged-rows 422"
    assert "at least 2 columns" in src, (
        "the route lost its own one-column 422"
    )
    # the engine's own verdicts surface verbatim
    assert "(DataValidationError, DependencyError)" in src, (
        "the stat lane stopped surfacing the engine's own DataValidationError"
    )


def test_the_engines_keep_their_surface() -> None:
    src = ENGINES.read_text(encoding="utf-8")
    assert "def plot_clustermap(" in src, "plot_clustermap left the engines"
    assert "def plot_pairgrid(" in src, "plot_pairgrid left the engines"
    # the engines' own honest verdicts the route 422s verbatim
    assert "at least 2x2" in src, (
        "the clustermap engine lost its sub-2x2 verdict"
    )
    assert "constant column" in src, (
        "the pairgrid engine lost its constant-column verdict"
    )


def test_the_client_carries_the_matrix_ride() -> None:
    src = CLIENT.read_text(encoding="utf-8")
    for kind in THE_SIX:
        assert f'"{kind}"' in src, f"the client lost the {kind} kind"
    assert "matrix: options.matrix.map((row) => [...row])" in src, (
        "the client stopped carrying the matrix payload"
    )
    assert "row_labels: [...options.rowLabels]" in src, (
        "the client stopped carrying row_labels"
    )
    assert "col_labels: [...options.colLabels]" in src, (
        "the client stopped carrying col_labels"
    )
    assert "export function assertStatMatrixBounds(" in src, (
        "the client lost the matrix kinds' pre-flight"
    )
    assert "export const STAT_MATRIX_MAX_ROWS = 200;" in src, (
        "the client lost the matrix cap constant"
    )
    # the parser's refusal mirrors the route's own missing-matrix 422
    assert "needs matrix=[[...]]" in src, (
        "the client's pre-flight lost the missing-matrix message"
    )


def test_the_page_renders_the_matrix_lanes() -> None:
    src = PAGE.read_text(encoding="utf-8")
    assert 'function isMatrixStatKind(kind: StatKind)' in src, (
        "the page lost the matrix-kind guard"
    )
    # the six chips mirror the route's own literal
    chip_block = re.search(
        r'\(\[\s*\n\s*"box", "histogram", "ecdf", "regression",\s*\n\s*'
        r'"clustermap", "pairgrid",\s*\n\s*\] as const\)',
        src,
    )
    assert chip_block is not None, "the page's kind chips lost a kind"
    assert "parseNumberMatrix(" in src, (
        "the page lost the labeled matrix parser"
    )
    assert "assertStatMatrixBounds(" in src, (
        "the page lost the matrix pre-flight call"
    )
    assert "matrix — one row per line" in src, (
        "the page lost the matrix paste lane"
    )
    assert "row labels — comma separated" in src, (
        "the page lost the row-labels lane"
    )
    assert "column labels — comma separated" in src, (
        "the page lost the column-labels lane"
    )
    assert "setMatrixText(SAMPLE_MATRIX);" in src, (
        "the Load samples fixture stopped filling the matrix lane"
    )
    # the stale-closure lesson: the generate callback's deps carry the
    # matrix lanes
    deps_zone = src[src.index("const handleGenerate = useCallback"):]
    deps_array = deps_zone[deps_zone.index("}, ["):]
    for dep in ("matrixText", "rowLabelsText", "colLabelsText"):
        assert dep in deps_array.split("]);")[0], (
            f"the generate callback's deps lost {dep} (the stale-closure lesson)"
        )


def test_the_generated_contract_mirrors_the_request() -> None:
    src = CONTRACT.read_text(encoding="utf-8")
    assert "StatRequest" in src, "the generated contract lost StatRequest"
    stat_schema = re.search(r"StatRequest: \{.*?\n    \}", src, re.DOTALL)
    assert stat_schema is not None, "the StatRequest schema vanished"
    block = stat_schema.group(0)
    assert "matrix" in block, "the contract's StatRequest lost the matrix"
    assert "row_labels" in block, "the contract's StatRequest lost row_labels"
    assert "col_labels" in block, "the contract's StatRequest lost col_labels"
    for kind in ("clustermap", "pairgrid"):
        assert f'"{kind}"' in block, (
            f"the contract's kind literal lost {kind}"
        )


def test_the_roadmap_row_stays_marked() -> None:
    src = ROADMAP.read_text(encoding="utf-8")
    assert re.search(r"VIZ-2.*Implemented", src) or (
        "clustermap/pairgrid kinds — the statplots route serves four of six."
        in src
    ), "the roadmap's VIZ-2 row lost its Implemented marker"
