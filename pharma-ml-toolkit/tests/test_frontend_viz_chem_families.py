"""The VIZ-3 chem-figure-family drift guard (the roadmap's row 36).

The lane spans four sources that must never drift apart:

* the route -- ``routes/visualization.py``'s ``POST /chem`` over the
  four REAL ``viz/chem_plots.py`` engines, the dataset bridge through
  the session's own ``dataset_store``, the similarity kind computing
  the Tanimoto matrix server-side through the toolkit's own
  fingerprints + ``tanimoto_matrix``, the non-SMILES column's honest
  422, and the catalog's chem-figures family row;
* the engines -- ``viz/chem_plots.py``'s four plot functions;
* the client -- ``services/visualization/client.ts``'s ``chem``
  method, the ``ChemFigureOptions``/``ChemFigureResponse`` pair, and
  ``assertChemFigureBounds``;
* the page -- part23 phase 5.1 relocated the page-level lane to
  ``features/datasets/DatasetsPage.tsx``'s "Chemistry figures" card
  (the chem figures belong to the dataset they describe): the three
  dataset-owning kinds -- descriptor-distributions /
  similarity-heatmap / table-comparison -- plus the dataset pickers,
  the per-kind inputs, and the generate payload, alongside the
  generated contract's ``ChemFigureRequest`` mirror. The
  Visualization workspace no longer renders chem figures (no
  duplicated scientific plot).
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "visualization.py"
ENGINES = REPO / "src" / "pharmaml" / "viz" / "chem_plots.py"
CLIENT = REPO / "frontend" / "src" / "services" / "visualization" / "client.ts"
# part23 phase 5.1 — the chem figures lane moved to the Datasets
# workflow (its figures describe that workflow's own datasets)
PAGE = REPO / "frontend" / "src" / "features" / "datasets" / "DatasetsPage.tsx"
CONTRACT = REPO / "frontend" / "src" / "types" / "api.d.ts"
ROADMAP = REPO / "docs" / "QA" / "WORKFLOW_ENHANCEMENT_ROADMAP.md"

THE_FOUR = [
    "descriptor-distributions",
    "similarity-heatmap",
    "table-comparison",
    "selfies-robustness",
]

#: part23 phase 5.1 — the page-level lane offers the three
#: dataset-owning kinds (the selfies-robustness experiment stays a
#: client/route kind; no page chip re-adds it here)
THE_PAGE_KINDS = [
    "descriptor-distributions",
    "similarity-heatmap",
    "table-comparison",
]


def test_the_route_serves_the_chem_family() -> None:
    src = ROUTE.read_text(encoding="utf-8")
    assert '@router.post("/chem")' in src, "the chem route was removed"
    literal = re.search(
        r'kind: Literal\[\s*\n\s*"descriptor-distributions",\s*\n\s*'
        r'"similarity-heatmap",\s*\n\s*"table-comparison",\s*\n\s*'
        r'"selfies-robustness",\s*\n\s*\]',
        src,
    )
    assert literal is not None, "the chem route's kind literal lost a kind"
    # the four REAL engines ride the lane
    for engine in (
        "plot_descriptor_distributions(",
        "plot_similarity_heatmap(",
        "plot_table_comparison(",
        "plot_selfies_robustness(",
    ):
        assert engine in src, f"the route stopped riding {engine}"
    # the dataset bridge + the server-side similarity computation
    assert "dataset_store.get(req.dataset_id)" in src, (
        "the route stopped bridging the session's own dataset store"
    )
    assert "compute_fingerprints(" in src, (
        "the similarity kind stopped computing fingerprints server-side"
    )
    assert "tanimoto_matrix(" in src, (
        "the similarity kind stopped riding the toolkit's own matrix"
    )
    assert "compare_tables(" in src, (
        "the comparison kind stopped riding the toolkit's own reconciliation"
    )
    assert "selfies_robustness_experiment(" in src, (
        "the robustness kind stopped riding the REAL experiment"
    )
    # the honest refusals
    assert "carries no valid " in src, (
        "the route lost the non-SMILES column's own 422"
    )
    assert "needs smiles_column" in src, "the route lost the smiles 422"
    assert "needs dataset_b_id" in src, "the route lost the comparison 422"
    assert "needs id_column" in src, "the route lost the id-column 422"
    assert "Unknown dataset_id." in src, (
        "the route lost the datasets route's own 404"
    )
    # the shared export stack + the catalog row
    assert "_export_and_register(" in src, (
        "the chem lane stopped registering through the shared stack"
    )
    assert '"chem-figures"' in src, "the catalog lost the chem-figures row"


def test_the_engines_keep_their_surface() -> None:
    src = ENGINES.read_text(encoding="utf-8")
    for engine in (
        "def plot_descriptor_distributions(",
        "def plot_similarity_heatmap(",
        "def plot_table_comparison(",
        "def plot_selfies_robustness(",
    ):
        assert engine in src, f"{engine} left the chem engines"


def test_the_client_carries_the_chem_lane() -> None:
    src = CLIENT.read_text(encoding="utf-8")
    assert "async chem(options: ChemFigureOptions)" in src, (
        "the client lost the chem method"
    )
    assert '"/api/v1/visualization/chem"' in src, (
        "the client stopped posting the chem route"
    )
    assert "export interface ChemFigureOptions" in src
    assert "export interface ChemFigureResponse" in src
    assert "export function assertChemFigureBounds(" in src, (
        "the client lost the chem pre-flight"
    )
    assert "pick a registered dataset first" in src, (
        "the client lost the no-dataset refusal"
    )
    for kind in THE_FOUR:
        assert f'"{kind}"' in src, f"the client lost the {kind} kind"
    # the request fields mirror the route's own pydantic model
    for field in (
        "dataset_id: options.datasetId",
        "smiles_column: options.smilesColumn",
        "dataset_b_id: options.datasetBId",
        "id_column: options.idColumn",
    ):
        assert field in src, f"the client's chem payload lost {field}"


def test_the_page_renders_the_chem_family() -> None:
    src = PAGE.read_text(encoding="utf-8")
    # part23 phase 5.1 — the lane lives in the Datasets workflow now;
    # the Visualization workspace keeps no chem chip (no duplicate)
    # (the r559-561 lane moved the chem card's title + the picker's
    # empty option into the datasetsVisualize branch — the page
    # consumes the vizStrings lookups and the frozen anchors live in
    # en.ts; the r498 truing class, the intent unchanged)
    assert "vizStrings.chemTitle" in src, "the Datasets page lost the chem card"
    assert "assertChemFigureBounds(" in src, (
        "the page lost the chem pre-flight call"
    )
    assert "vizStrings.chemDatasetEmptyOption" in src, (
        "the page lost the dataset picker"
    )
    _en = (REPO / "frontend" / "src" / "services" / "i18n" / "en.ts").read_text(
        encoding="utf-8"
    )
    assert 'chemTitle: "Chemistry figures",' in _en
    assert 'chemDatasetEmptyOption: "— pick a registered dataset —",' in _en
    for kind in THE_PAGE_KINDS:
        assert f'"{kind}"' in src, f"the page's kind chips lost {kind}"
    # the stale-closure lesson: the generate callback's deps carry the
    # chem lanes
    deps_zone = src[src.index("const handleChemFigure = useCallback"):]
    deps_array = deps_zone[deps_zone.index("}, ["):]
    for dep in ("chemKind", "chemDatasetId", "chemSmilesColumn"):
        assert dep in deps_array.split("]);")[0], (
            f"the generate callback's deps lost {dep} (the stale-closure lesson)"
        )


def test_the_generated_contract_mirrors_the_request() -> None:
    src = CONTRACT.read_text(encoding="utf-8")
    assert "ChemFigureRequest" in src, (
        "the generated contract lost ChemFigureRequest"
    )
    schema = re.search(r"ChemFigureRequest: \{.*?\n    \}", src, re.DOTALL)
    assert schema is not None, "the ChemFigureRequest schema vanished"
    block = schema.group(0)
    for field in ("dataset_id", "smiles_column", "dataset_b_id", "id_column"):
        assert field in block, f"the contract's ChemFigureRequest lost {field}"
    for kind in THE_FOUR:
        assert f'"{kind}"' in block, f"the contract's kind literal lost {kind}"


def test_the_roadmap_row_stays_marked() -> None:
    src = ROADMAP.read_text(encoding="utf-8")
    assert re.search(r"VIZ-3.*Implemented", src) or (
        "chem figure families (descriptor distributions, similarity heatmap)"
        " unrouted." in src
    ), "the roadmap's VIZ-3 row lost its Implemented marker"
