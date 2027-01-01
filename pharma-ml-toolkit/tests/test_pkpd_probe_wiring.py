"""part27 Phase 13 (r674) — the Stage-4 probe IS wired into the guard
set.

``tools/pkpd_stage4_probe.py`` is the real-engine integration probe
the phase's own exit gate names ("a real-engine integration probe"):
it drives every chart family through the REAL app (TestClient, the
same routes the UI calls) — iv-bolus, bateman, superposition, pbpk,
pd, population, the two sensitivity lanes, and since this round the
ODE family too (the contract table's own last lane).  Standing
unwired (a doc mention alone) let regressions in the traced wire
shape land un-noticed; this guard RUNS the probe and checks its
verdict, so the chart-contract trace rides every gate from here.
"""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

TOOLKIT = Path(__file__).resolve().parents[1]
PROBE = TOOLKIT / "tools" / "pkpd_stage4_probe.py"

#: the families the probe traces — the contract table's own list
EXPECTED_FAMILIES = (
    "iv-bolus",
    "bateman",
    "superposition",
    "pbpk",
    "pd",
    "population(sync)",
    "ode",
    "sensitivity(iv-bolus,AUC_inf)",
    "sensitivity(bateman,C_max)",
)


def test_the_stage4_probe_runs_green_and_traces_every_family() -> None:
    proc = subprocess.run(
        [sys.executable, str(PROBE), "--json"],
        capture_output=True,
        text=True,
        timeout=300,
        cwd=TOOLKIT,
        check=False,
    )
    assert proc.returncode == 0, proc.stderr[-2000:]
    evidence = json.loads(proc.stdout)
    for family in EXPECTED_FAMILIES:
        assert family in evidence, f"the probe lost the {family} lane"
        body = evidence[family]
        assert isinstance(body, dict), family
        assert "_status" not in body, (
            f"{family} answered HTTP {body.get('_status')} "
            f"— {body.get('_detail')}"
        )
    # the own-grid rule: the traced families carry their own time grid
    # (the X the chart must plot — never the UI's request-side grid)
    for family in ("iv-bolus", "bateman", "superposition", "ode"):
        body = evidence[family]
        assert "times" in body, f"{family} lost its own times grid"
    # the ODE family (r674): the engine's own grammar + the grid + the
    # per-state profile arrays (the states list names them, the
    # profiles dict carries each one over the full grid)
    ode = evidence["ode"]
    assert ode["times"] == [
        0.0, 0.5, 1.0, 1.5, 2.0, 4.0, 8.0, 12.0, 24.0,
    ]
    assert ode["states"] == ["centr"]
    assert len(ode["profiles"]["centr"]) == 9
    assert ode["profiles"]["centr"][0] == 100.0  # the bolus amount
    # the sensitivity lanes carry the signed elasticities (the
    # tornado's own X values — signed, never absolute)
    for lane in (
        "sensitivity(iv-bolus,AUC_inf)",
        "sensitivity(bateman,C_max)",
    ):
        rows = evidence[lane]["rows"]
        assert rows, f"{lane} lost its rows"
        for row in rows:
            assert isinstance(row["Value"], float), lane
