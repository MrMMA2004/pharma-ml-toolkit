"""scratch/r767_viz422_repro.py — reproduce the owner's ظظظ.txt lane 2:
Visualization over an IMPORTED dataset gives API 422 for the six stat
kinds (box/histogram/ecdf/regression/pairgrid/clustermap).

The owner's flow: import a CSV dataset in the GUI, then run each stat
kind. This script walks the REAL lanes end-to-end through TestClient:
  1. register the dataset through the datasets API (the import lane),
  2. pull the column(s) through the batch/columns bridge,
  3. POST /api/v1/visualization/stat for each of the six kinds with the
     exact shapes the GUI's bridge lanes produce.
Every 422 prints pydantic's verbatim detail so the root cause is named.
"""

from __future__ import annotations

import sys

from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-token"
H = {"X-Session-Token": TEST_TOKEN}

CSV = "\n".join(
    [
        "mw,logp,tpsa,years",
        *[
            f"{300 + i * 1.5:.2f},{2 + (i % 7) * 0.31:.2f},{70 + (i % 11) * 3.5:.2f},{2015 + i % 9}"
            for i in range(40)
        ],
    ]
)


def main() -> int:
    app = create_app(token=TEST_TOKEN)
    failures = 0
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        # 1. the import lane — the GUI's multipart upload (sync mode)
        reg = tc.post(
            "/api/v1/datasets",
            files={"file": ("repro-import.csv", CSV, "text/csv")},
            data={"mode": "sync", "target": "years"},
            headers=H,
        )
        print(f"upload: {reg.status_code}")
        if reg.status_code != 200:
            print(reg.text[:400])
            return 1
        dataset_id = reg.json()["dataset"]["dataset_id"]

        view = tc.get(f"/api/v1/datasets/{dataset_id}/view", headers=H)
        print(f"view: {view.status_code} columns={list(view.json().get('columns', {}))[:6]}")

        col = tc.get(
            f"/api/v1/datasets/{dataset_id}/column/mw", headers=H
        )
        print(f"column mw: {col.status_code} returned={col.json().get('returned')}")
        values = [float(v) for v in col.json()["values"]]

        # 2. the six kinds with the GUI's exact request shapes
        cases: list[tuple[str, dict]] = [
            ("box", {"values": values}),
            ("histogram", {"values": values}),
            ("ecdf", {"values": values}),
            (
                "regression",
                {"x": values[:30], "y": [v * 0.5 + 1 for v in values[:30]]},
            ),
            ("clustermap", {"matrix": [[values[i], values[i + 1], values[i + 2]] for i in range(20)]}),
            ("pairgrid", {"matrix": [[values[i], values[i + 1], values[i + 2]] for i in range(20)]}),
        ]
        for kind, payload in cases:
            body = {
                "kind": kind,
                "bins": "auto",
                "whis": 1.5,
                "n_boot": 200,
                "seed": 0,
                "with_artifact": True,
                "format": "PNG",
                **payload,
            }
            r = tc.post("/api/v1/visualization/stat", json=body, headers=H)
            verdict = "OK " if r.status_code == 200 else "FAIL"
            print(f"stat {kind:11s}: {verdict} {r.status_code}")
            if r.status_code == 422:
                failures += 1
                print(f"    detail: {r.text[:600]}")
        # 3. the integer-typed column (years) — the string/integer edge
        years = tc.get(
            f"/api/v1/datasets/{dataset_id}/column/years", headers=H
        )
        print(f"column years: {years.status_code} values-type={type(years.json()['values'][0]).__name__}")
        if years.status_code == 200:
            yv = [float(v) for v in years.json()["values"]]
            r = tc.post(
                "/api/v1/visualization/stat",
                json={"kind": "histogram", "values": yv, "bins": "auto",
                      "whis": 1.5, "n_boot": 200, "seed": 0,
                      "with_artifact": True, "format": "PNG"},
                headers=H,
            )
            print(f"stat histogram(int-col): {'OK ' if r.status_code == 200 else 'FAIL'} {r.status_code}")
            if r.status_code == 422:
                failures += 1
                print(f"    detail: {r.text[:600]}")
    print(f"REPRO-FAILURES: {failures}")
    return 0 if failures == 0 else 2


if __name__ == "__main__":
    sys.exit(main())
