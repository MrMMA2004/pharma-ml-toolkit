"""The ML-2 AD sub-lane drift guard (the roadmap's row 10).

The lane spans three sources that must never drift apart:

* the client -- ``services/ml/client.ts``'s two new operations
  (``knnDomain`` over ``POST /applicability-domain/knn`` and
  ``domainBoxCheck`` over ``POST /applicability-domain/domain-box``)
  with their strict parsers (``parseKnnDomainResult`` /
  ``parseDomainBoxReport``);
* the lane module -- ``features/ml/CompareApplicabilityLane.tsx``
  (the MLPage stage-10 body since the part35 fifth wave) -- the two
  sub-lane
  cards (the distance-only kNN card + the domain-box check card),
  rendered beside the analyze/Williams lanes and OUTSIDE the
  trained-model gate (the matrix-only user the roadmap names);
* the lane's own vitest pair -- ``AdDistanceBoxLane.test.tsx`` (the
  matrix-only verdict + the honest-422 + the pre-flight + the box
  clauses) and the client pair ``ad-distance-box.test.ts``.

Plus the roadmap's own honesty clauses:

* the pre-flight mirrors the route's own bounds (the 10-row minimum,
  the feature-count match, the 1..50 k, the 50..<100 percentile) --
  a doomed request is refused client-side, honestly;
* every backend 422 surfaces verbatim through ``describeError``,
  never swallowed;
* the box lane's unchecked answer carries the route's own reason,
  never an implied verdict;
* the consumption pin (the cross-check this roadmap opened with)
  rides ``tests/test_ml_workspace.py`` -- the two paths stay
  consumed by the ml client.
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
PAGE = REPO / "frontend" / "src" / "features" / "ml" / "MLPage.tsx"
# r766 re-point: the part35 fifth wave (e46f0190, absorbed ff309d56) moved
# the AD sub-lane cards out of MLPage.tsx into CompareApplicabilityLane.tsx
# -- the lane-module pins follow the content (the r765 stale-source-pin
# precedent).
LANE = REPO / "frontend" / "src" / "features" / "ml" / "CompareApplicabilityLane.tsx"
# r769 merge: the part35 Phase 3 split moved the parsers into mlPageParsers
# and re-named the lane pin -- both constants kept, the helpers below use each.
PARSERS = REPO / "frontend" / "src" / "features" / "ml" / "mlPageParsers.ts"
AD_LANE = (
    REPO / "frontend" / "src" / "features" / "ml" / "CompareApplicabilityLane.tsx"
)
CLIENT = REPO / "frontend" / "src" / "services" / "ml" / "client.ts"
VITEST_PAGE = (
    REPO / "frontend" / "src" / "features" / "ml" / "__tests__"
    / "AdDistanceBoxLane.test.tsx"
)
VITEST_CLIENT = (
    REPO / "frontend" / "src" / "services" / "ml" / "__tests__"
    / "ad-distance-box.test.ts"
)
STAGE_NAV = (
    REPO / "frontend" / "src" / "features" / "ml" / "__tests__"
    / "mlStageNav.tsx"
)
ROADMAP = REPO / "docs" / "QA" / "WORKFLOW_ENHANCEMENT_ROADMAP.md"


def _page() -> str:
    return (
        PAGE.read_text(encoding="utf-8")
        + "\n"
        + AD_LANE.read_text(encoding="utf-8")
        + "\n"
        + PARSERS.read_text(encoding="utf-8")
    )


def _lane() -> str:
    return LANE.read_text(encoding="utf-8")


def _client() -> str:
    return CLIENT.read_text(encoding="utf-8")


def test_client_carries_the_two_operations_and_parsers() -> None:
    """The two ML-2 operations + their strict parsers stay in the client."""
    src = _client()
    assert "async knnDomain(" in src, "the knnDomain operation was removed"
    assert "async domainBoxCheck(" in src, (
        "the domainBoxCheck operation was removed"
    )
    assert "export function parseKnnDomainResult(" in src, (
        "the kNN answer parser was removed"
    )
    assert "export function parseDomainBoxReport(" in src, (
        "the domain-box report parser was removed"
    )
    assert (
        '"/api/v1/applicability-domain/knn"' in src
    ), "the knn route literal was lost"
    assert (
        '"/api/v1/applicability-domain/domain-box"' in src
    ), "the domain-box route literal was lost"


def test_page_carries_both_sub_lane_cards() -> None:
    """Stage 10 renders the two ML-2 sub-lanes beside the analyze lane."""
    # r766: the sub-lane cards ride CompareApplicabilityLane.tsx now.
    src = _lane()
    assert "adStrings.knnHeader" in src, (
        "the distance-only sub-lane title lookup was lost"
    )
    assert "adStrings.boxHeader" in src, (
        "the domain-box sub-lane title lookup was lost"
    )
    # (r501-530 lanes, the r498 truing class: the sub-lane titles moved to
    # the ``mlApplicabilityDomain`` branch -- the lookup pins, intent
    # unchanged)
    for label in (
        '{adStrings.knnTrainMatrixAria}',
        '{adStrings.knnTestMatrixAria}',
        '{adStrings.knnMetricAria}',
        # (r562-591, the aria long-tail class: the literals moved to
        # the ``mlApplicabilityDomain`` branch -- the lookup pins)
        '{adStrings.boxBridgeDatasetAria}',
    ):
        assert f'aria-label={label}' in src, (
            f"the ML-2 sub-lane lost its aria-labelled control {label}"
        )
    # the box sub-lane's visible label lookups (the r562-591 truing:
    # the labels render as text inside the wrapping <label> elements,
    # so the accessible name rides the text content, not aria-label)
    assert "adStrings.boxMetadataLabel" in src
    assert "adStrings.boxRowsLabel" in src
    assert "adStrings.knnButton" in src, (
        "the kNN sub-lane lost its run button lookup"
    )
    assert "adStrings.boxButton" in src, (
        "the box sub-lane lost its check button lookup"
    )
    assert "adStrings.boxBridgeButton" in src, (
        "the box bridge lost its assemble button lookup"
    )
    # (r501-530 lanes, the r498 truing class: the bridge button's literal
    # moved to the ``mlApplicabilityDomain`` branch -- the lookup pin,
    # intent unchanged)


def test_the_sub_lanes_render_without_a_trained_model() -> None:
    """The matrix-only clause: the sub-lanes live outside the gate."""
    # r766: the chip and the gate line ride CompareApplicabilityLane.tsx now.
    src = _lane()
    # the no-model chip the lane carries (the unsupervised case)
    assert "adStrings.knnBadge" in src, (
        "the distance-only lane lost its no-model chip lookup"
    )
    # the gate line the analyze lane rides sits above the sub-lanes --
    # the sub-lane JSX follows the gate's closing, not inside it
    gate = src.find("adStrings.emptyState")
    knn_card = src.find("adStrings.knnHeader")
    analyze_button = src.find("adStrings.analyzeButton")
    # (r501-530 lanes, the r498 truing class: the gate/chip/button prose
    # moved to the ``mlApplicabilityDomain`` branch -- the ordering rides
    # the lookup pins, intent unchanged)
    assert gate != -1 and knn_card != -1 and analyze_button != -1
    assert gate < analyze_button < knn_card, (
        "the ML-2 sub-lanes drifted inside the trained-model gate"
    )


def test_the_preflight_mirrors_the_routes_own_bounds() -> None:
    """The honest pre-flight: the 10-row minimum, the feature match,
    the k bound, the percentile bound."""
    src = _page()
    assert "the route's own minimum is 10" in src, (
        "the 10-row pre-flight clause was lost"
    )
    assert "(they must match)" in src, (
        "the feature-count pre-flight clause was lost"
    )
    assert "1…50 bound" in src, (
        "the k bound pre-flight clause was lost"
    )
    assert "50…<100 bound" in src, (
        "the percentile bound pre-flight clause was lost"
    )
    assert "self-match" in src, (
        "the self-exclusion pre-flight clause was lost"
    )


def test_the_matrix_parser_is_row_labeled() -> None:
    """``parseMatrixLines`` labels every malformed cell by row/column."""
    src = _page()
    m = re.search(
        r"function parseMatrixLines\([^)]*\)[^{]*\{(.{0,1400}?)\n\}",
        src,
        re.DOTALL,
    )
    assert m, "the matrix parser drifted or was removed"
    body = m.group(1)
    assert "is not a finite number" in body, (
        "the labeled cell error was lost"
    )
    assert "at least 2 feature columns" in body, (
        "the single-column refusal was lost"
    )


def test_the_box_lane_names_the_unchecked_reason() -> None:
    """The unchecked answer renders the route's own reason."""
    # r766: the unchecked rendering rides CompareApplicabilityLane.tsx now.
    src = _lane()
    assert "adStrings.boxNotCheckedTemplate" in src, (
        "the unchecked rendering lane was lost"
    )
    # the parser's own honest fallback rides the client, not the page
    client = _client()
    assert "the metadata carries no box" in client, (
        "the parser's honest fallback reason was lost"
    )
    # the box bridge refuses honestly when the metadata carries no box
    # (r766: the bridge JSX stayed on MLPage.tsx while the unchecked
    # template moved to the lane module -- both sources carry one clause)
    page = _page()
    assert "nothing to bridge the columns against" in page, (
        "the box-bridge no-box refusal was lost"
    )


def test_page_never_hand_rolls_the_http_lane() -> None:
    """The page itself never issues raw ``fetch`` calls."""
    src = _page()
    assert "fetch(" not in src, (
        "the page hand-rolled an HTTP call — the typed client is the "
        "only lane (§11.1's control-plane rule)"
    )


def test_vitest_pair_pins_the_acceptance_clauses() -> None:
    """Both vitest files carry the roadmap's acceptance clauses."""
    assert VITEST_PAGE.exists() and VITEST_CLIENT.exists(), (
        "the ML-2 vitest pair is gone — the acceptance clauses lost "
        "their fail-first pins"
    )
    page_src = VITEST_PAGE.read_text(encoding="utf-8")
    for clause in (
        "without a trained model",
        "surfaces the backend's own 422 verbatim",
        "no request fired",
        "never an implied verdict",
        # trued r754: the part33 PERF-01 batch-columns close reworded the
        # title ("one batch request, rows fill verbatim") — the clause
        # pin follows the measurement
        "rows fill verbatim",
    ):
        assert clause in page_src, (
            f"the page vitest lost its acceptance clause: {clause}"
        )
    # the r446 WorkflowShell migration: only one stage renders at a
    # time, so every clause drives the page through the shared
    # stage-nav helper (renderAtStage) — which itself mounts the FULL
    # page (the helper's own render(<MLPage />)); the full-mount
    # intent carries, factored
    assert page_src.count("renderAtStage(") >= 6, (
        "the page vitest no longer drives the full page on every clause"
    )
    nav_src = STAGE_NAV.read_text(encoding="utf-8")
    assert "render(<MLPage />)" in nav_src, (
        "the stage-nav helper must mount the full MLPage"
    )
    assert 'from "./mlStageNav"' in page_src, (
        "the page vitest must import the shared stage-nav helper"
    )
    client_src = VITEST_CLIENT.read_text(encoding="utf-8")
    for clause in (
        "POSTs the two raw matrices verbatim",
        "payload narrowing",
        "malformed-throw",
        "surfaces the backend's own 422 verbatim",
    ):
        assert clause in client_src, (
            f"the client vitest lost its acceptance clause: {clause}"
        )


def test_roadmap_row_10_status_records_this_round() -> None:
    """The roadmap's ML-2 row is marked Implemented for this round."""
    src = ROADMAP.read_text(encoding="utf-8")
    m = re.search(
        r"\| ID / Feature \| ML-2 — Expose `POST /applicability-domain/"
        r"knn` and `/domain-box` in the AD stage \|\n\| Current status "
        r"\| ([^|]+)\|",
        src,
    )
    assert m, "the roadmap's ML-2 row header drifted"
    status = m.group(1)
    assert "Implemented" in status and "382" in status, (
        f"the ML-2 row status must record round 382 honestly, got: {status!r}"
    )
