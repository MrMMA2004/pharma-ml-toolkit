"""The INT-2 startup-recovery drift guard (the roadmap's row 26).

The lane spans four sources that must never drift apart:

* the route -- ``routes/database.py``'s status payload composes the
  ``startup_recovery`` field verbatim from
  ``app.state.recovery_report`` (``recover_registry``'s own audit);
* the client -- ``services/database/client.ts`` keeps typing the
  optional field on ``DatabaseStatus`` (it always did; the guard
  pins the name so a rename cannot silently drop the lane again);
* the component -- ``components/system/StartupRecoveryNotice.tsx``:
  the compact per-table counts + the honest dropped rows + the full
  report behind the bounded-JSON reveal (4,000-character cap);
* the page -- ``IntroductionPage.tsx`` renders the notice inside the
  studio-database Status card (presence renders, absence is silent);

plus the lane's own vitest pair.
"""

from __future__ import annotations

from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "database.py"
PERSISTENCE = REPO / "src" / "pharmaml" / "runtime" / "persistence.py"
CLIENT = (
    REPO / "frontend" / "src" / "services" / "database" / "client.ts"
)
COMPONENT = (
    REPO / "frontend" / "src" / "components" / "system"
    / "StartupRecoveryNotice.tsx"
)
PAGE = REPO / "frontend" / "src" / "features" / "introduction" / "IntroductionPage.tsx"
I18N = REPO / "frontend" / "src" / "services" / "i18n"
VITEST = (
    REPO / "frontend" / "src" / "components" / "system" / "__tests__"
    / "StartupRecoveryNotice.test.tsx"
)


def test_the_route_composes_the_field_verbatim() -> None:
    """The status payload carries recover_registry's own report."""
    src = ROUTE.read_text(encoding="utf-8")
    assert 'status["startup_recovery"] = recovery' in src, (
        "the route stopped composing the startup_recovery field"
    )
    assert "app.state.recovery_report" in src


def test_the_report_is_the_recover_registry_audit() -> None:
    """The report's own shape: the per-table counts + the dropped rows."""
    src = PERSISTENCE.read_text(encoding="utf-8")
    assert "def recover_registry(" in src
    for table in ("datasets", "models", "priors", "artifacts", "runs"):
        assert f'"{table}": 0' in src, (
            f"the recovery report lost its {table} count"
        )
    assert '"dropped": []' in src


def test_the_client_types_the_optional_field() -> None:
    """The DatabaseStatus type keeps the field name (the acceptance's pin)."""
    src = CLIENT.read_text(encoding="utf-8")
    assert "startup_recovery" in src, (
        "the client stopped typing the startup_recovery field"
    )
    assert "startup_recovery?: Readonly<Record<string, unknown>>" in src


def test_the_component_is_the_notice_over_the_bounded_json() -> None:
    """The notice renders the counts + the bounded report."""
    src = COMPONENT.read_text(encoding="utf-8")
    # part27 flight 8 trued to the LOOKUP pin (the r480 lesson): the
    # recovered line and the dropped-rows prose ride the dictionary's
    # positional templates — the literals live in en.ts/fa.ts
    assert "strings.recoveredTemplate" in src
    assert "strings.droppedSingular" in src and "strings.droppedPlural" in src
    # absence renders nothing
    assert "report === undefined" in src and "return null" in src
    # the bounded-JSON pattern: the Job Center's own 4,000-character cap
    assert "4000" in src
    assert "JSON.stringify" in src
    # the honest degradation: dropped rows are reported
    assert "last session recovered: {0}" in (I18N / "en.ts").read_text(encoding="utf-8")


def test_the_page_renders_it_in_the_database_card() -> None:
    """The Introduction page wires the notice into the Status card."""
    src = PAGE.read_text(encoding="utf-8")
    assert 'import { StartupRecoveryNotice } from' in src
    assert "<StartupRecoveryNotice report={status?.startup_recovery} />" in src


def test_the_vitest_pair_exists() -> None:
    """The presence/absence pair stays in the tree."""
    assert VITEST.is_file(), "the startup-recovery pair vanished"
    test = VITEST.read_text(encoding="utf-8")
    assert "presence renders the notice line" in test
    assert "absence renders nothing" in test
