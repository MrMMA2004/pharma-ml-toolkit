"""The DS-5 endpoint-lane drift guard (the roadmap's row 24).

The lane spans four sources that must never drift apart:

* the route -- ``routes/datasets.py``'s
  ``POST /api/v1/datasets/{id}/endpoint`` over the REAL
  ``prepare_pic50_dataset`` engine (the pIC50/Ki-to-pKi preparation
  the tree has always shipped, never a route-side re-implementation);
* the engine -- ``chem/converters.py``'s exact-decimal-powers
  guarantee (nM 1000 -> pIC50 6.0) and its honest report buckets;
* the client -- ``services/datasets/client.ts``'s ``endpoint`` lane +
  the strict ``parseEndpointReport``;
* the page -- ``DatasetsPage.tsx``'s stage-4 endpoint card (the
  auto-detect column, the unit, the output column, the aggregate
  rule, the honest report counts, the derived-dataset select action);

plus the page-pair clause in ``DatasetsPage.test.tsx``.
"""

from __future__ import annotations

from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "datasets.py"
CLIENT = (
    REPO / "frontend" / "src" / "services" / "datasets" / "client.ts"
)
PAGE = REPO / "frontend" / "src" / "features" / "datasets" / "DatasetsPage.tsx"
VITEST_PAGE = (
    REPO / "frontend" / "src" / "features" / "datasets" / "__tests__"
    / "DatasetsPage.test.tsx"
)


def test_the_route_rides_the_real_engine() -> None:
    """The endpoint route projects prepare_pic50_dataset, never a copy."""
    src = ROUTE.read_text(encoding="utf-8")
    assert "from pharmaml.chem.converters import prepare_pic50_dataset" in src, (
        "the route stopped importing the REAL endpoint engine"
    )
    assert '@router.post("/{dataset_id}/endpoint")' in src
    # the derived registration rides the same load-and-register path
    assert "load_dataset(path, target=out_col, task=\"regression\")" in src
    # the honest refusal lane: the engine's DataValidationError is a 422
    assert "except DataValidationError as exc" in src
    # the derived provenance kind
    assert '"kind": "endpoint-prepared"' in src
    # the report rides the answer verbatim
    assert "report.as_dict()" in src


def test_the_engines_exact_decimal_powers_guarantee() -> None:
    """The acceptance's own pin: nM IC50 1000 -> pIC50 6.0 exactly."""
    import sys

    sys.path.insert(0, str(REPO / "src"))
    from pharmaml.chem.converters import ic50_to_pic50, ki_to_pki

    # the engine's own doctest pins, verbatim (exact decimal powers)
    assert ic50_to_pic50(1000, unit="nM") == 6.0
    assert ic50_to_pic50("<10") == 8.0  # censored magnitude, same guarantee
    assert ki_to_pki("<10") == 8.0  # same math, different label


def test_the_client_carries_the_lane_and_the_strict_parser() -> None:
    """The endpoint client + the report parser stay."""
    src = CLIENT.read_text(encoding="utf-8")
    assert "/api/v1/datasets/${encodeURIComponent(datasetId)}/endpoint" in src
    assert "async endpoint(" in src
    assert "export function parseEndpointReport(" in src
    # the honest report's own fields parse, never half-accounted rows
    for field in (
        "rows_in", "rows_unparsable", "rows_missing_smiles",
        "rows_out_of_range", "rows_censored", "duplicates_collapsed",
    ):
        assert f'"{field}"' in src, f"the report lost its {field} bucket"


def test_the_page_carries_the_stage4_endpoint_card() -> None:
    """The stage-4 area gains the lane (the roadmap's own wording)."""
    src = PAGE.read_text(encoding="utf-8")
    assert "handleEndpoint" in src
    # r538 trued (the r498 lookup class): the lane's literals moved into
    # the ``datasetsClean`` branch — the guard pins the consumption form
    assert "cleanStrings.endpointTitle" in src
    assert "datasetsApi.endpoint(" in src
    # the honest note: the target IS the converted column
    assert "cleanStrings.endpointNote" in src
    # the derived-dataset select action (the standardize precedent)
    assert "cleanStrings.selectDerivedButton" in src


def test_the_page_pair_clause_exists() -> None:
    """The DS-5 page-pair clauses stay in the tree."""
    test = VITEST_PAGE.read_text(encoding="utf-8")
    assert "DS-5's endpoint-preparation lane" in test
    # r538 trued (the r498 lookup class): the twin rides the dictionary
    assert "en.datasetsClean.prepareButton" in test
    assert "datasetsMocks.endpoint" in test
