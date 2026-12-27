"""The INT-1 capability-census drift guard (the roadmap's row 25).

The lane spans four sources that must never drift apart:

* the route -- ``routes/capabilities.py``: BOTH paths (the census
  ``GET /api/v1/capabilities`` + the single-row ``GET
  /api/v1/capabilities/{id}``) stay exported, still projecting the
  REAL ``pharmaml.studio.capability_registry`` (never a copy);
* the client -- ``services/capabilities/client.ts``: the strict
  parser (``parseCapabilityCensus``) narrowing to the registry's own
  four status literals;
* the component -- ``components/system/CapabilityCensusCard.tsx``:
  the by-status/by-card summary + the collapsible honest-exceptions
  table (every row whose status != "integrated", each naming its own
  tests and optional deps) -- read-only, no second registry;
* the page -- ``IntroductionPage.tsx`` mounts the card beside the
  static workspace directory;

plus the lane's own vitest pairs.
"""

from __future__ import annotations

from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "capabilities.py"
ROUTER = REPO / "src" / "pharmaml" / "api" / "routes" / "__init__.py"
CLIENT = (
    REPO / "frontend" / "src" / "services" / "capabilities" / "client.ts"
)
COMPONENT = (
    REPO / "frontend" / "src" / "components" / "system"
    / "CapabilityCensusCard.tsx"
)
PAGE = REPO / "frontend" / "src" / "features" / "introduction" / "IntroductionPage.tsx"
VITEST_CLIENT = (
    REPO / "frontend" / "src" / "services" / "capabilities" / "__tests__"
    / "capabilities-client.test.ts"
)
VITEST_COMPONENT = (
    REPO / "frontend" / "src" / "components" / "system" / "__tests__"
    / "CapabilityCensusCard.test.tsx"
)


def test_the_route_exports_both_paths_over_the_real_registry() -> None:
    """The census route + the single-row route stay; the registry stays
    the single source (the acceptance's own clause)."""
    src = ROUTE.read_text(encoding="utf-8")
    assert 'router = APIRouter(prefix="/capabilities"' in src
    assert '@router.get("")' in src
    assert '@router.get("/{capability_id}")' in src
    assert "from pharmaml.studio import capability_registry as registry" in src, (
        "the route stopped importing the REAL capability registry"
    )
    assert "registry.CAPABILITIES" in src
    assert '"frontend_module": c.frontend_module' in src
    assert '"frontend_module": found.frontend_module' in src
    assert "_public_api_symbols(c.public_api)" in src
    assert "_public_api_symbols(found.public_api)" in src
    router = ROUTER.read_text(encoding="utf-8")
    assert "capabilities" in router, "the capabilities router is not registered"


def test_the_registrys_own_status_vocabulary_is_the_four_literals() -> None:
    """The client narrows to the registry's real vocabulary."""
    import sys

    sys.path.insert(0, str(REPO / "src"))
    from pharmaml.studio.capability_registry import CAPABILITIES, summary

    statuses = {cap.status for cap in CAPABILITIES}
    assert statuses <= {"integrated", "cli", "api", "blocked"}, statuses
    # the registry is the 62-row single source the roadmap names
    assert len(CAPABILITIES) >= 60
    total = summary().total
    assert total == len(CAPABILITIES)
    # the by_status block is a complete partition of the rows (the
    # card's summary renders it verbatim; today's registry is
    # all-integrated -- the card's "every row is integrated" state)
    by_status = summary().by_status
    assert set(by_status) <= {"integrated", "cli", "api", "blocked"}
    assert sum(by_status.values()) == total


def test_the_client_carries_the_strict_parser() -> None:
    """The census client narrows; the four literals are its vocabulary."""
    src = CLIENT.read_text(encoding="utf-8")
    assert '"/api/v1/capabilities"' in src
    assert "export function parseCapabilityCensus(" in src
    for literal in ("integrated", "cli", "api", "blocked"):
        assert f'"{literal}"' in src, f"the client lost the {literal} literal"
    # the uniqueness refusal: a duplicate id is a parse error
    assert "duplicate capability_id" in src


def test_the_component_is_the_census_over_the_shared_service() -> None:
    """The card renders the registry's own rows, never a re-declared one."""
    src = COMPONENT.read_text(encoding="utf-8")
    assert "capabilitiesApi.capabilities()" in src, (
        "the card stopped sourcing the route"
    )
    # the honest exceptions: exactly the rows whose status != integrated
    assert 'row.status !== "integrated"' in src
    # the collapsible census
    assert "showExceptions" in src
    assert "by_status" in src and "by_card" in src
    # read-only: no write lane anywhere
    assert "api.post" not in src and "api.delete" not in src


def test_the_page_mounts_the_card_beside_the_directory() -> None:
    """The Introduction page carries the census card."""
    src = PAGE.read_text(encoding="utf-8")
    assert 'import { CapabilityCensusCard } from' in src
    assert "<CapabilityCensusCard />" in src
    # beside the static directory (the roadmap's own placement;
    # r408: the part24 tenth workspace made it ten)
    assert "The ten workspaces" in src


def test_the_vitest_pair_exists() -> None:
    """The client pair + the component pair stay in the tree."""
    assert VITEST_CLIENT.is_file(), "the census client pair vanished"
    assert VITEST_COMPONENT.is_file(), "the census component pair vanished"
    client_test = VITEST_CLIENT.read_text(encoding="utf-8")
    assert "parseCapabilityCensus" in client_test
    component_test = VITEST_COMPONENT.read_text(encoding="utf-8")
    assert "62-row" in component_test  # the roadmap's mocked-62 pin
    assert "honest exceptions" in component_test
