"""The INT-4 execution-presets drift guard (the roadmap's row 22).

The lane spans four sources that must never drift apart:

* the route -- ``routes/system.py``'s ``GET /api/v1/system/presets``:
  the engine's OWN ``PRESETS`` table projected verbatim + the live
  ``snapshot()`` + the ``preset_for_low_memory`` recommendation +
  the session echo (read-only);
* the engine -- ``pharmaml.utils.resources``: ``preset_for_low_memory``'s
  threshold default must stay ``2 << 30`` bytes AND the route must
  report exactly that constant (the acceptance's own pin);
* the client -- ``services/system/presets.ts``'s strict parser +
  ``services/system/client.ts``'s ``systemApi.presets()`` operation;
* the panel -- ``components/settings/SettingsPanel.tsx``'s preset
  picker mapping the engine's ``n_jobs`` policy onto the EXISTING
  ``execution.defaultParallelism`` field (the ML form's n_jobs prefill
  reads exactly this value);

plus the lane's own vitest pairs -- ``ExecutionPresets.test.tsx`` and
the client pair ``presets.test.ts``.
"""

from __future__ import annotations

import inspect
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "system.py"
ENGINE = REPO / "src" / "pharmaml" / "utils" / "resources.py"
PARSER = REPO / "frontend" / "src" / "services" / "system" / "presets.ts"
CLIENT = REPO / "frontend" / "src" / "services" / "system" / "client.ts"
PANEL = (
    REPO / "frontend" / "src" / "components" / "settings" / "SettingsPanel.tsx"
)
VITEST_PANEL = (
    REPO / "frontend" / "src" / "components" / "settings" / "__tests__"
    / "ExecutionPresets.test.tsx"
)
VITEST_CLIENT = (
    REPO / "frontend" / "src" / "services" / "system" / "__tests__"
    / "presets.test.ts"
)


def test_the_route_serves_the_engine_verbatim() -> None:
    """The GET /presets route projects PRESETS + the live snapshot."""
    src = ROUTE.read_text(encoding="utf-8")
    assert '@router.get("/presets")' in src, (
        "the presets route was removed from routes/system.py"
    )
    assert "from pharmaml.utils import resources as res" in src
    assert "for preset in res.PRESETS" in src, (
        "the route stopped projecting the engine's OWN PRESETS table"
    )
    assert "res.preset_for_low_memory()" in src
    assert "res.snapshot()" in src
    assert "res.stored_preset()" in src
    # the threshold is reported as the engine's own constant, verbatim
    assert '"threshold_bytes": 2 << 30' in src


def test_the_engine_threshold_constant_stays_pinned() -> None:
    """The acceptance's own pin: preset_for_low_memory's default."""
    import sys

    sys.path.insert(0, str(REPO / "src"))
    from pharmaml.utils import resources as res

    signature = inspect.signature(res.preset_for_low_memory)
    default = signature.parameters["threshold_bytes"].default
    assert default == 2 << 30, (
        f"the engine's threshold drifted: {default}"
    )
    # the two policies the engine ships today
    keys = [preset.key for preset in res.PRESETS]
    assert keys == ["balanced", "eco"], keys
    balanced = res.find_preset("balanced")
    eco = res.find_preset("eco")
    assert balanced.n_jobs == -1 and balanced.chunk_rows == 50_000
    assert eco.n_jobs == 1 and eco.chunk_rows == 10_000
    # an unknown key falls back to balanced (the engine's own rule)
    assert res.find_preset("nope").key == "balanced"


def test_the_client_carries_the_operation_and_the_parser() -> None:
    """systemApi.presets() + parsePresetsView stay."""
    client = CLIENT.read_text(encoding="utf-8")
    assert '"/api/v1/system/presets"' in client
    assert "async presets(): Promise<PresetsView>" in client
    parser = PARSER.read_text(encoding="utf-8")
    assert "export function parsePresetsView(" in parser
    # the honest refusal: a recommendation naming a preset outside the
    # table is a parse error, and unknown memory stays null
    assert "not one of the table's keys" in parser
    assert "memory_bytes" in parser


def test_the_panel_maps_the_preset_onto_the_existing_field() -> None:
    """The picker maps preset.n_jobs onto execution.defaultParallelism."""
    src = PANEL.read_text(encoding="utf-8")
    assert "systemApi" in src and "presets()" in src
    assert "applyPreset" in src
    assert (
        "store.update({ execution: { defaultParallelism: preset.n_jobs } })"
        in src.replace(" ", "")
        or "defaultParallelism: preset.n_jobs" in src
    ), "the preset stopped mapping onto the existing execution field"
    # the picker renders the engine's labels + the live recommendation
    assert 'data-testid="execution-presets"' in src
    # the honest unreachable state: the n_jobs field stands alone —
    # part27 Phase 6: the sentence renders through the live locale now
    # (the English literal lives in the i18n dictionary; the flag is
    # boolean so the locale switch can never freeze the message)
    assert "presetsFailed" in src
    assert "t.settings.execution.presetsUnreachable" in src


def test_the_vitest_pair_exists() -> None:
    """The panel pair + the client pair stay in the tree."""
    assert VITEST_PANEL.is_file(), "the ExecutionPresets pair vanished"
    assert VITEST_CLIENT.is_file(), "the presets client pair vanished"
    panel_test = VITEST_PANEL.read_text(encoding="utf-8")
    assert "prefills the ML form's n_jobs via the store" in panel_test
    assert "defaultParallelism" in panel_test
    client_test = VITEST_CLIENT.read_text(encoding="utf-8")
    assert "parsePresetsView" in client_test
