"""part25 Phase 7 — the PK/PD Stage-4 chart-mapping reproduction probe.

The MASTER_PROMPT's item 40/41 discipline: identify the exact Stage-4
card, reproduce its charts with fixture data, and TRACE the raw API
JSON into the Plotly traces BEFORE touching any style.  This probe
exercises every model family the Stage-4/Stage-5 chart lanes ride
through the REAL app (TestClient, the same routes the UI calls) and
prints the field-level evidence the chart contract is trued against:

* which response fields carry the chart's raw X and Y arrays;
* whether the response carries its OWN time grid (the X the chart must
  plot) or forces the UI to reuse its mutable request-side grid;
* the sensitivity rows' signed elasticities (the tornado's X values);
* the axis/unit/model/series/scale statements each lane needs.

Run:  python tools/pkpd_stage4_probe.py [--json]
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "probe-session-token-0000000000"
HEADERS = {"X-Session-Token": TEST_TOKEN}
GRID = [0.0, 0.5, 1.0, 1.5, 2.0, 4.0, 8.0, 12.0, 24.0]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--json", action="store_true",
        help="emit the raw evidence document (machine-readable)",
    )
    args = parser.parse_args()

    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as client:
        evidence: dict[str, object] = {}

        def post(path: str, body: dict) -> dict:
            response = client.post(path, headers=HEADERS, json=body)
            if response.status_code != 200:
                return {"_status": response.status_code,
                        "_detail": response.json().get("detail")}
            return response.json()

        # -- the Stage-5 concentration-time families ------------------
        evidence["iv-bolus"] = post("/api/v1/pkpd/iv-bolus", {
            "c0": 5.0, "ke": 0.25, "times": GRID,
        })
        evidence["bateman"] = post("/api/v1/pkpd/bateman", {
            "dose_per_volume": 10.0, "ka": 1.5, "ke": 0.25, "times": GRID,
        })
        evidence["superposition"] = post("/api/v1/pkpd/superposition", {
            "dose_per_volume": 10.0, "ka": 1.5, "ke": 0.25,
            "tau": 6.0, "n_doses": 4, "times": GRID,
        })
        evidence["pbpk"] = post("/api/v1/pkpd/pbpk", {
            "times": GRID, "dose_mg": 100.0,
        })
        evidence["pd"] = post("/api/v1/pkpd/pd", {
            "concentrations": [0.1, 1.0, 10.0, 100.0],
            "e0": 0.0, "emax": 80.0, "ec50": 5.0, "hill": 1.5,
        })
        evidence["population(sync)"] = post("/api/v1/pkpd/population", {
            "theta": [100.0, 1.5, 0.25], "omega_diag": [0.09],
            "times": GRID, "n_subjects": 20, "seed": 42, "mode": "sync",
        })
        # part27 Phase 13 (r674) — the ODE family (the contract table's
        # own last lane): one bolus into a one-compartment decay, the
        # engine's own grammar + grid + per-state profile arrays
        evidence["ode"] = post("/api/v1/pkpd/ode", {
            "model": "cmt(centr)\nd/dt(centr) = -ke * centr\nke = 0.25",
            "events": [{"amt": 100.0, "time": 0.0}],
            "times": GRID,
        })

        # -- the Stage-4 PK-4 sensitivity lane (the tornado) ----------
        evidence["sensitivity(iv-bolus,AUC_inf)"] = post(
            "/api/v1/pkpd/sensitivity",
            {
                "model": "iv-bolus", "params": {"CL": 5.0, "V": 20.0},
                "pk_parameter": "AUC_inf", "dose": 100.0,
            },
        )
        evidence["sensitivity(bateman,C_max)"] = post(
            "/api/v1/pkpd/sensitivity",
            {
                "model": "bateman",
                "params": {"CL": 5.0, "V": 20.0, "ka": 1.5},
                "pk_parameter": "C_max", "dose": 100.0,
            },
        )

    if args.json:
        print(json.dumps(evidence, indent=2, default=str))
        return 0

    # -- the human-readable trace report ------------------------------
    print("== part25 Phase 7 / part27 Phase 13 — the Stage-4/5 chart-lane trace report ==")
    for family in (
        "iv-bolus", "bateman", "superposition", "pbpk", "pd",
        "population(sync)", "ode",
    ):
        body = evidence[family]
        assert isinstance(body, dict)
        if "_status" in body:
            print(f"{family}: HTTP {body['_status']} — {body['_detail']}")
            continue
        keys = sorted(body.keys())
        carries_times = "times" in body
        n_points = body.get("n_points", body.get("n_times"))
        print(f"{family}: fields={keys}")
        print(
            f"    n={n_points} · carries own times grid: "
            f"{carries_times}"
        )
        if "summary" in body:
            summary = body["summary"]
            assert isinstance(summary, dict)
            print(
                f"    summary series: {sorted(summary.keys())} "
                f"(lengths {[len(v) for v in summary.values()]})"
            )

    for lane in (
        "sensitivity(iv-bolus,AUC_inf)", "sensitivity(bateman,C_max)",
    ):
        body = evidence[lane]
        assert isinstance(body, dict)
        rows = body["rows"]
        assert isinstance(rows, list)
        print(f"{lane}:")
        for row in rows:
            assert isinstance(row, dict)
            print(
                f"    {row['Parameter']:>4} -> elasticity "
                f"{float(row['Value']):+.4f} (PKParameter "
                f"{row['PKParameter']})"
            )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
