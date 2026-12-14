"""The GEN-4 MCTS-lane drift guard (the roadmap's row 18).

The lane spans three sources that must never drift apart:

* the route -- ``routes/generative.py``'s ``POST /api/v1/generative/
  mcts-optimize`` over the REAL engine (``pharmaml.generative.mcts.
  run_mcts_optimization``): the ChemTSv2-style tree search (UCB1/PUCT
  over SMILES prefixes, the expansion threshold's adaptive branching,
  the dedup cache), the objective spec over the SAME builder the GA
  and RL lanes ride, the session prior injected as the tree POLICY
  (prior_id) or the engine's own on-the-fly prior, the managed job
  with per-cycle telemetry and cancellation BETWEEN cycles (the
  engine's own new ``on_iteration`` hook), ChemTSv2's extension mode
  (``prefix``) pre-flighted up front (the DL-1 rule);
* the client -- ``services/generative/client.ts``'s ``mctsOptimize``
  operation with its strict parser (``parseMctsOptimizeView``: the
  history rows' absent statistics stay null, never implied zeros);
* the page -- ``features/generative/GenerativePage.tsx``'s FOURTH
  method card + the MCTS execution block (the tree-policy select over
  the session registry, the prefix input, the cycles/policy-rule/seed
  controls, the verdict card with the leaderboard + the per-cycle step
  curve through PlotlyFigure);

plus the lane's own vitest pair -- ``MctsLane.test.tsx`` and the client
pair ``mcts-client.test.ts``.
"""

from __future__ import annotations

import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
PAGE = REPO / "frontend" / "src" / "features" / "generative" / "GenerativePage.tsx"
CLIENT = REPO / "frontend" / "src" / "services" / "generative" / "client.ts"
VITEST_PAGE = (
    REPO / "frontend" / "src" / "features" / "generative" / "__tests__"
    / "MctsLane.test.tsx"
)
VITEST_CLIENT = (
    REPO / "frontend" / "src" / "services" / "generative" / "__tests__"
    / "mcts-client.test.ts"
)
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "generative.py"
USE_CASE = REPO / "src" / "pharmaml" / "application" / "generative.py"
ENGINE = REPO / "src" / "pharmaml" / "generative" / "mcts.py"
ROADMAP = REPO / "docs" / "QA" / "WORKFLOW_ENHANCEMENT_ROADMAP.md"


def _route() -> str:
    return ROUTE.read_text(encoding="utf-8")


def _client() -> str:
    return CLIENT.read_text(encoding="utf-8")


def _page() -> str:
    return PAGE.read_text(encoding="utf-8")


def test_the_route_serves_the_real_engine() -> None:
    """The mcts-optimize route over the REAL run_mcts_optimization engine.

    R464 (the part27 Phase-4 generative route-family migration): the
    MCTS body moved verbatim into
    ``pharmaml/application/generative.py`` — the implementation pins
    follow the OWNING module (the r460/r462/r463 collision-truing
    class), with BOTH lane surfaces covered: the route keeps the
    decorators + the honest pre-flight refusals + the policy wiring,
    the use case carries the engine call, the cancellation seam and
    the telemetry event.
    """
    src = _route()
    own = USE_CASE.read_text(encoding="utf-8")
    assert '@router.post("/mcts-optimize")' in src, (
        "the mcts-optimize route was removed from routes/generative.py"
    )
    assert "from pharmaml.generative.mcts import run_mcts_optimization" in (
        own
    ), "the use case stopped importing the REAL MCTS engine"
    # the engine's own cancellation seam rides the use-case body
    assert "on_iteration" in own
    assert "Cancelled between MCTS cycles" in own
    # the per-cycle telemetry publishes through the RL lane's own
    # event pattern (TRAINING_METRICS)
    assert "mcts optimized" in own
    # the objective spec rides the SAME builder the GA/RL lanes serve
    assert "build_objective(objective_spec)" in own
    # the route's facades stay wired to the application layer
    assert "from pharmaml.application.generative import" in src
    assert "mcts_optimize_use_case(" in src
    # the honest refusals: prior_id + corpus both, the feature-prior
    # pointer, the too-small corpus minimum, the no-room-to-grow
    # prefix pre-flight (the DL-1 rule) — the route's pre-flights
    assert "not both" in src
    assert "MOLECULAR prior" in src
    assert "at least 5 SMILES" in src
    assert "no room to grow" in src
    # the session prior rides the lane as the tree POLICY (the
    # engine's own protocol)
    assert "next_token_distribution" in src


def test_the_engine_keeps_the_cancellation_hook() -> None:
    """The engine's own on_iteration seam stays (GEN-4's own addition)."""
    src = ENGINE.read_text(encoding="utf-8")
    assert "on_iteration" in src, (
        "the engine lost its cancellation/telemetry hook"
    )
    assert "def optimize(" in src
    assert "def run_mcts_optimization(" in src


def test_the_client_carries_the_operation_and_parser() -> None:
    """The mctsOptimize operation + the strict parser stay."""
    src = _client()
    assert "async mctsOptimize(" in src, (
        "the mctsOptimize operation was removed"
    )
    assert "export function parseMctsOptimizeView(" in src, (
        "the mcts-optimize answer parser was removed"
    )
    assert '"/api/v1/generative/mcts-optimize"' in src
    # the history rows' absent statistics stay null
    assert "MctsCycleRow" in src


def test_the_page_carries_the_fourth_method_card() -> None:
    """The FOURTH method card + the MCTS execution block stay."""
    src = _page()
    assert '"mcts-optimize" as GenerationMethod' in src, (
        "the fourth method card was removed from the selector"
    )
    assert "MCTS designer (ChemTSv2-style)" in src
    # the tree-policy select over the session registry
    # (r562-591, the aria long-tail class: the literal moved to the branch -- the lookup pin, intent unchanged)
    assert (
        'aria-label={generateStrings.mctsPriorAria}' in src
    ), "the tree-policy select lost its accessible label"
    # the extension mode's input
    assert 'aria-label={generateStrings.mctsPrefixAria}' in src
    # the verdict card + the step curve through PlotlyFigure
    # (the r550-552 lane moved the verdict card's title into the
    # generativeGenerate branch's mctsVerdictTitle — the page consumes
    # the lookup and the frozen anchor lives in en.ts; the r498 truing
    # class, the intent unchanged)
    assert "generateStrings.mctsVerdictTitle" in src
    assert (
        'mctsVerdictTitle: "The tree search\'s verdict",'
        in (REPO / "frontend" / "src" / "services" / "i18n" / "en.ts")
        .read_text(encoding="utf-8")
    )
    assert "mean score" in src and "best score" in src
    assert "unique molecules" in src
    assert "PlotlyFigure" in src


def test_the_vitest_pair_pins_the_acceptance() -> None:
    """The lane's own vitest pair: the page clause + the client clause."""
    page_src = VITEST_PAGE.read_text(encoding="utf-8")
    assert "renders the fourth method card" in page_src
    assert "renders the leaderboard + the step curve" in page_src
    assert "the fourth method card" in page_src
    # the pre-flight clause: a doomed prefix is refused HERE
    assert "never fired" in page_src

    client_src = VITEST_CLIENT.read_text(encoding="utf-8")
    assert "never implied zeros" in client_src
    assert "the prior view rides parsed" in client_src


def test_the_api_test_file_carries_the_acceptance() -> None:
    """The roadmap's fail-first API clauses, verbatim."""
    test_src = (
        REPO / "tests" / "api" / "test_generative_mcts.py"
    ).read_text(encoding="utf-8")
    assert "test_seeded_determinism_and_the_node_budget" in test_src
    assert "test_cancellation_lands_between_cycles" in test_src
    assert "test_the_honest_refusal_lanes" in test_src
    assert "test_a_session_prior_rides_the_lane_as_the_tree_policy" in (
        test_src
    )
    assert "test_the_extension_mode_roots_the_tree_at_the_prefix" in (
        test_src
    )


def test_roadmap_row_eighteen_is_marked_implemented() -> None:
    """The roadmap's own row tracks the lane as Implemented."""
    src = ROADMAP.read_text(encoding="utf-8")
    match = re.search(
        r"\| Current status \| \*\*Implemented \(round 385[^\n]*"
        r"mcts-optimize[^\n]*on_iteration",
        src,
    )
    assert match is not None, (
        "the GEN-4 row's status was not trued to the r385 implementation"
    )
