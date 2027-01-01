"""The INT-3 glossary-lane drift guard (the roadmap's row 21).

The lane spans four sources that must never drift apart:

* the route -- ``routes/glossary.py``'s ``GET /api/v1/glossary``: the
  studio glossary ENGINE projected as ``{term, short, long}`` rows,
  registered in the router aggregation;
* the engine -- ``pharmaml.studio.glossary``'s ``GLOSSARY`` dict: the
  45 entries whose keys must stay UNIQUE (a duplicate slug would make
  the Qt ``apply_help`` and the web lookup disagree about which entry
  wins);
* the client -- ``services/glossary/client.ts``: the strict parser
  (``parseGlossaryView``) + the one-session-one-fetch cache;
* the component -- ``components/help/HelpTerm.tsx``: the popover that
  renders the engine's own short/long, wired onto the PK/PD and ML
  pages' jargon-dense labels;

plus the lane's own vitest pairs -- ``HelpTerm.test.tsx`` and the
client pair ``glossary-client.test.ts``.
"""

from __future__ import annotations

from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "glossary.py"
ROUTER = REPO / "src" / "pharmaml" / "api" / "routes" / "__init__.py"
ENGINE = REPO / "src" / "pharmaml" / "studio" / "glossary.py"
CLIENT = (
    REPO / "frontend" / "src" / "services" / "glossary" / "client.ts"
)
COMPONENT = REPO / "frontend" / "src" / "components" / "help" / "HelpTerm.tsx"
VITEST_COMPONENT = (
    REPO / "frontend" / "src" / "components" / "help" / "__tests__"
    / "HelpTerm.test.tsx"
)
VITEST_CLIENT = (
    REPO / "frontend" / "src" / "services" / "glossary" / "__tests__"
    / "glossary-client.test.ts"
)
PKPD_PAGE = REPO / "frontend" / "src" / "features" / "pkpd" / "PKPDPage.tsx"
ML_PAGE = REPO / "frontend" / "src" / "features" / "ml" / "MLPage.tsx"
# r767: the explainability/multiresponse stages moved out of MLPage.tsx
# into ExplainabilityMultiresponseLane.tsx — the HelpTerm popovers ride
# the lane now, so the wiring pin follows the code.
XAI_LANE = (
    REPO / "frontend" / "src" / "features" / "ml"
    / "ExplainabilityMultiresponseLane.tsx"
)


def test_the_route_serves_the_engine_verbatim() -> None:
    """The GET /api/v1/glossary route projects GLOSSARY, never copies."""
    src = ROUTE.read_text(encoding="utf-8")
    assert 'router = APIRouter(prefix="/glossary"' in src
    assert '@router.get("")' in src
    assert "from pharmaml.studio.glossary import GLOSSARY" in src, (
        "the route stopped importing the REAL glossary engine"
    )
    # the three-field row contract
    assert '"term": slug, "short": short, "long": explanation' in src.replace(
        " ", ""
    ) or '{"term": slug' in src
    # the router aggregation includes the lane
    router = ROUTER.read_text(encoding="utf-8")
    assert "glossary" in router, "the glossary router is not registered"
    assert "api_router.include_router(glossary.router)" in router


def test_the_engine_keys_stay_unique() -> None:
    """The acceptance's own pin: GLOSSARY keys are unique (>= 40 rows)."""
    import sys

    sys.path.insert(0, str(REPO / "src"))
    from pharmaml.studio.glossary import GLOSSARY

    keys = list(GLOSSARY)
    assert len(keys) >= 40, "the glossary engine lost entries"
    assert len(keys) == len(set(keys)), "duplicate GLOSSARY slugs"
    for slug, (short, explanation) in GLOSSARY.items():
        assert short.strip() and explanation.strip(), f"blank entry: {slug}"


def test_the_client_carries_the_parser_and_the_session_cache() -> None:
    """The strict parser + the one-fetch cache stay."""
    src = CLIENT.read_text(encoding="utf-8")
    assert '"/api/v1/glossary"' in src
    assert "export function parseGlossaryView(" in src
    # the roadmap's own "one static GET cached per session" rule
    assert "let cached" in src and "clearGlossaryCache" in src
    # the uniqueness refusal: a duplicate slug is a parse error
    assert "duplicate term" in src


def test_the_component_is_the_popover_over_the_shared_service() -> None:
    """HelpTerm renders the engine's own rows, never a re-declared term."""
    src = COMPONENT.read_text(encoding="utf-8")
    assert 'role="tooltip"' in src
    assert "glossary()" in src, "the popover stopped sourcing the route"
    # the honest failure modes: loading, fetch-failure + retry, and
    # the no-entry state that says so instead of inventing a definition
    assert "loading the glossary" in src
    assert "retry" in src
    assert "nothing is invented client-side" in src


def test_the_pages_wire_the_jargon_dense_labels() -> None:
    """The PK/PD and ML pages carry the popover on their jargon labels."""
    pkpd = PKPD_PAGE.read_text(encoding="utf-8")
    assert 'import { HelpTerm } from "@/components/help/HelpTerm"' in pkpd
    assert '<HelpTerm term="auc_pk"' in pkpd, (
        "the PK/PD AUC labels lost their glossary popover"
    )
    assert '<HelpTerm term="half_life"' in pkpd
    ml = XAI_LANE.read_text(encoding="utf-8")
    assert 'import { HelpTerm } from "@/components/help/HelpTerm"' in ml
    assert '<HelpTerm term="metric_r2"' in ml, (
        "the ML metric labels lost their glossary popover"
    )
    assert '<HelpTerm term="metric_rmse"' in ml


def test_the_vitest_pair_exists() -> None:
    """The popover pair + the client pair stay in the tree."""
    assert VITEST_COMPONENT.is_file(), "the HelpTerm vitest pair vanished"
    assert VITEST_CLIENT.is_file(), "the glossary client pair vanished"
    component_test = VITEST_COMPONENT.read_text(encoding="utf-8")
    assert "getByRole(\"tooltip\")" in component_test.replace("'", '"')
    client_test = VITEST_CLIENT.read_text(encoding="utf-8")
    assert "parseGlossaryView" in client_test
