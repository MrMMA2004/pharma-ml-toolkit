"""The PK-5 NLME estimation drift guard (the roadmap's row 40).

The lane spans four sources that must never drift apart:

* the engine -- ``pharma/nlme.py``'s ``fit_population`` (the bounded
  joint-likelihood estimator: every per-subject eta a free parameter
  on the toolkit's own autograd tape, conditional estimation with the
  interaction half honored) + the ``on_iteration`` hook the route's
  cancellation rides BETWEEN Adam steps;
* the routes -- ``routes/pkpd.py``'s ``POST /api/v1/pkpd/nlme/fit``
  (the demo ground-truth lane whose recovery block rides the answer,
  the records lane over pasted raw rows, the managed job with honest
  progress) + ``POST /api/v1/pkpd/nlme/diagnostics`` (the staged
  plan's step 1: the poppk blocks over user-supplied tables);
* the client -- ``services/pkpd/client.ts``'s ``nlmeFit`` operation
  with ``parseNlmeFitBody``'s strict narrowing (the fit block's own
  keys, the diagnostics pair, the honest null truth/recovery);
* the page -- ``features/pkpd/PKPDPage.tsx``'s estimation card (the
  source select, the seeded-demo knobs, the labeled 5-cell records
  parser with the route's own 6-row minimum, the Run estimation
  button, the theta table with the truth/recovery columns, the
  eta-shrinkage + Omega condition number line);

plus the lane's own vitest -- ``NlmeEstimationCard.test.tsx``.

Plus the roadmap's own honesty clauses:

* no estimation lane ships without the recovery test (the demo
  ground-truth acceptance is pinned by ``tests/api/test_pkpd_nlme.py``
  at the engine's own doctest tolerances);
* eta-shrinkage and the condition number are reported WITH every fit
  (never a separate unretrievable block);
* cancellation lands BETWEEN Adam steps (CANCELLED, never FAILED).
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ENGINE = REPO / "src" / "pharmaml" / "pharma" / "nlme.py"
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "pkpd.py"
CLIENT = REPO / "frontend" / "src" / "services" / "pkpd" / "client.ts"
PAGE = REPO / "frontend" / "src" / "features" / "pkpd" / "PKPDPage.tsx"
VITEST = (
    REPO / "frontend" / "src" / "features" / "pkpd" / "__tests__"
    / "NlmeEstimationCard.test.tsx"
)
API_TESTS = REPO / "tests" / "api" / "test_pkpd_nlme.py"
ROADMAP = REPO / "docs" / "QA" / "WORKFLOW_ENHANCEMENT_ROADMAP.md"


def _engine() -> str:
    return ENGINE.read_text(encoding="utf-8")


def _route() -> str:
    return ROUTE.read_text(encoding="utf-8")


def _client() -> str:
    return CLIENT.read_text(encoding="utf-8")


def _page() -> str:
    return PAGE.read_text(encoding="utf-8")


def _vitest() -> str:
    return VITEST.read_text(encoding="utf-8")


def _api_tests() -> str:
    return API_TESTS.read_text(encoding="utf-8")


# ---------------------------------------------------------------------------
# the engine
# ---------------------------------------------------------------------------

def test_engine_carries_the_estimator_and_the_hook() -> None:
    text = _engine()
    assert "def fit_population(" in text
    # the per-iteration hook the route's cancellation rides
    assert "on_iteration" in text
    # the joint -2LL objective (the FOCEI-flavored conditional estimate)
    assert "-2 log likelihood" in text or "joint" in text.lower()
    # the engine's own recovery doctest (the pre-registered tolerance)
    assert "tcl" in text and "0.30" in text


# ---------------------------------------------------------------------------
# the routes
# ---------------------------------------------------------------------------

def test_routes_register_the_estimation_lane() -> None:
    text = _route()
    assert '@router.post("/nlme/fit")' in text
    assert '@router.post("/nlme/diagnostics")' in text
    # the demo lane carries the truth; the records lane enforces the
    # engine's own minimums as a CLIENT error
    assert 'source: Literal["demo", "records"]' in text
    assert "at least 3 subjects x 2 observations" in text
    # the fit is a managed job with the honest progress reporting
    assert '"pkpd.nlme_fit"' in text
    # the diagnostics blocks are optional-but-paired (the honest 422s)
    assert "each optional" in text or "must arrive together" in text


def test_route_reports_diagnostics_with_every_fit() -> None:
    text = _route()
    # the acceptance clause: shrinkage + condition number ride the fit
    assert "eta_shrinkage_pct" in text
    assert "omega_condition_number" in text
    # the recovery block rides ONLY when the truth is known (the demo)
    assert '"recovery"' in text
    assert "if truth" in text


def test_route_cancellation_lands_between_adam_steps() -> None:
    text = _route()
    assert "on_iteration" in text
    assert "BackendJobCancelled" in text
    assert "CancelledJob(str(exc)) from exc" in text


# ---------------------------------------------------------------------------
# the client + the page
# ---------------------------------------------------------------------------

def test_client_strict_narrowing() -> None:
    text = _client()
    assert "async nlmeFit(" in text
    assert "/api/v1/pkpd/nlme/fit" in text
    assert "export function parseNlmeFitBody(" in text
    assert "export interface NlmeFitBodyView {" in text
    # the honest nulls: the records lane answers null truth/recovery
    assert (
        "readonly truth: Readonly<Record<string, number>> | null;" in text
    )
    assert (
        "readonly recovery: Readonly<Record<string, number>> | null;" in text
    )


def test_page_carries_the_estimation_card() -> None:
    text = _page()
    # (the r553-555 lane moved the estimation card's two aria labels
    # and the run button's label into the pkpdDiagnostics branch — the
    # page consumes the diagnosticsStrings lookups and the frozen
    # anchors live in en.ts; the r498 truing class, the intent
    # unchanged)
    assert "aria-label={diagnosticsStrings.nlmeSourceAria}" in text
    assert "aria-label={diagnosticsStrings.nlmeRecordsAria}" in text
    assert "diagnosticsStrings.nlmeRunButton" in text
    _en = (REPO / "frontend" / "src" / "services" / "i18n" / "en.ts").read_text(
        encoding="utf-8"
    )
    assert 'nlmeSourceAria: "nlme data source",' in _en
    assert 'nlmeRecordsAria: "nlme records paste",' in _en
    assert 'nlmeRunButton: "Run estimation",' in _en
    # the labeled 5-cell parser + the route's own minimum, both HERE
    # (the pre-flight messages stayed page-local)
    assert "a records row needs 5 cells" in text
    assert "needs at least 6 rows (3 subjects x 2" in text
    # the verdict renders the recovery columns + the diagnostics line
    assert "eta_shrinkage_pct" in text
    assert "omega_condition_number" in text
    assert "recovery" in text


# ---------------------------------------------------------------------------
# the vitest + the API tests + the roadmap status
# ---------------------------------------------------------------------------

def test_vitest_pins_the_user_flow() -> None:
    text = _vitest()
    assert "Run estimation" in text
    assert "a records row needs 5 cells" in text
    # the vitest's regex escapes the paren; accept either spelling
    assert (
        "needs at least 6 rows (3 subjects x 2" in text
        or "needs at least 6 rows \\(3 subjects x 2" in text
    )


def test_api_tests_pin_the_recovery_acceptance() -> None:
    text = _api_tests()
    # the roadmap's own clause: no estimation lane ships without the
    # recovery test (the demo ground truth, the doctest tolerances)
    assert "test_the_demo_recovery_acceptance" in text
    assert "recovery[\"tcl\"] < 0.30" in text
    # the cancellation clause: cancelled BETWEEN steps
    assert "test_cancellation_lands_between_adam_steps" in text


def test_roadmap_row_marked_implemented() -> None:
    text = ROADMAP.read_text(encoding="utf-8")
    match = re.search(
        r"\| Current status \| \*\*Implemented \(round \d+, v1\.2\.\d+\)\*\* — "
        r"the `POST /api/v1/pkpd/nlme/fit`",
        text,
    )
    assert match is not None, (
        "the PK-5 row's Current status must carry the Implemented stamp "
        "(the round + the version the ship lands)"
    )
