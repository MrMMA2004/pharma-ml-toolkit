"""part29 Phase B (r717) — the two ML-execution contracts this round.

(a) the cooperative cancel honoured at the FIT-END stage boundary: a
    cancel requested while the (uninterruptible) sklearn fit runs takes
    effect before the model is registered — the job ends CANCELLED, the
    registry is unchanged, and the run record says so. Pre-fix behavior:
    the flag was only observed at body entry, so a mid-fit request was
    silently discarded and the record flipped back to COMPLETED with the
    model registered anyway.

(b) the predict rows column contract: rows must carry exactly the
    trained feature columns — extra/missing columns are refused with a
    typed 422 that names BOTH sides (the expected list and the
    extra/missing lists) instead of sklearn's raw feature-name mismatch,
    and dict KEY ORDER stops being part of the contract (the frame is
    reindexed onto the trained column order before predict).
"""

from __future__ import annotations

import io
import threading
import time

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _upload(client, csv: bytes, name: str, target: str) -> dict:
    r = client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={"file": (name, csv, "text/csv")},
        data={"target": target, "mode": "sync"},
    )
    assert r.status_code == 200, r.text
    return r.json()["dataset"]


def _binary_csv(rows: int = 600) -> bytes:
    """Enough rows to keep the random-forest grid busy for seconds."""
    buf = io.StringIO()
    buf.write("x1,x2,x3,x4,x5,x6,x7,x8,y\n")
    for i in range(rows):
        label = 1 if (i * 7) % 11 < 5 else 0
        vals = ", ".join(
            f"{round(((i * (k + 3)) % 17) * 0.37 + 0.05 * k, 4)}"
            for k in range(8)
        )
        buf.write(f"{vals}, {label}\n")
    return buf.getvalue().encode()


def _small_csv() -> bytes:
    buf = io.StringIO()
    buf.write("x1,x2,y\n")
    for i in range(40):
        buf.write(
            f"{round(0.25 * i + 0.5, 3)},{(i * 3) % 7 * 0.5},"
            f"{round(2.0 * (0.25 * i + 0.5) + (i * 3) % 7 * 0.25 + 0.01 * i, 3)}\n"
        )
    return buf.getvalue().encode()


def _wait_terminal(client: TestClient, job_id: str, timeout: float = 420.0) -> dict:
    # 420 s (was 120): the CI runners execute the whole API suite
    # in-process on shared hardware -- the mid-fit grid search of the
    # cooperative-cancel contract stretched past the 120 s window on
    # two hosted runs (r720/r722 CI, the fetched job receipt: progress
    # 10, CANCELLATION_REQUESTED, never terminal in 120 s while the
    # runner contended). The cancel-by-design wins at the fit-end
    # checkpoint; the patience window is infrastructure, not contract
    # -- widened, the assertion strength unchanged.
    deadline = time.monotonic() + timeout
    last: dict = {}
    while time.monotonic() < deadline:
        r = client.get(f"/api/v1/jobs/{job_id}", headers=auth_headers())
        assert r.status_code == 200, r.text
        last = r.json()
        if last["state"] in ("COMPLETED", "FAILED", "CANCELLED"):
            return last
        time.sleep(0.25)
    pytest.fail(f"job {job_id} never reached a terminal state: {last}")


class TestMidFitCancelIsHonoured:
    def test_cancel_during_the_fit_ends_cancelled_and_registers_nothing(
        self, client: TestClient
    ) -> None:
        ds = _upload(client, _binary_csv(), "cancel-fit.csv", "y")
        before = client.get("/api/v1/ml/trained", headers=auth_headers())
        assert before.status_code == 200
        known_before = {m["model_id"] for m in before.json()["models"]}

        r = client.post(
            "/api/v1/ml/train",
            headers=auth_headers(),
            json={
                "dataset_id": ds["dataset_id"],
                "model": "random_forest",
                "task": "classification",
                "tune": True,
                "cv": 10,
                "n_jobs": 1,
                "mode": "job",
            },
        )
        assert r.status_code == 200, r.text
        job_id = r.json()["job"]["job_id"]

        # wait until the job is actually RUNNING (the fit has begun),
        # then request the cancel while the fit is still going
        deadline = time.monotonic() + 30.0
        while time.monotonic() < deadline:
            rec = client.get(
                f"/api/v1/jobs/{job_id}", headers=auth_headers()
            ).json()
            if rec["state"] == "RUNNING":
                break
            time.sleep(0.1)
        else:
            pytest.fail(f"job never started running: {rec}")

        def _cancel_later() -> None:
            time.sleep(0.6)  # inside the multi-second grid fit
            client.post(f"/api/v1/jobs/{job_id}/cancel", headers=auth_headers())

        threading.Thread(target=_cancel_later, daemon=True).start()

        final = _wait_terminal(client, job_id)
        assert final["state"] == "CANCELLED", (
            f"a mid-fit cancel must win at the fit-end boundary; got "
            f"{final['state']} — the model registration stage must honour "
            f"the cooperative flag"
        )

        # the registry is unchanged: no model from the cancelled run
        after = client.get("/api/v1/ml/trained", headers=auth_headers())
        assert after.status_code == 200
        known_after = {m["model_id"] for m in after.json()["models"]}
        assert not (known_after - known_before), (
            "a cancelled training run must not register a model"
        )

        # the result lane refuses honestly
        r = client.get(f"/api/v1/jobs/{job_id}/result", headers=auth_headers())
        assert r.status_code == 409


class TestPredictRowsColumnContract:
    def test_extra_columns_refused_with_the_typed_contract(self, client):
        ds = _upload(client, _small_csv(), "cols.csv", "y")
        r = client.post(
            "/api/v1/ml/train",
            headers=auth_headers(),
            json={
                "dataset_id": ds["dataset_id"],
                "model": "ridge",
                "task": "regression",
                "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        model_id = r.json()["model"]["model_id"]

        r = client.post(
            "/api/v1/ml/predict",
            headers=auth_headers(),
            json={
                "model_id": model_id,
                "rows": [{"x1": 1.0, "x2": 2.0, "x3": 9.0}],
                "mode": "sync",
            },
        )
        assert r.status_code == 422, r.text
        detail = str(r.json()["detail"])
        # BOTH sides named: the expected list AND the extra column
        assert "x3" in detail, detail
        assert "x1" in detail and "x2" in detail, detail

    def test_missing_columns_refused_with_the_typed_contract(self, client):
        ds = _upload(client, _small_csv(), "cols2.csv", "y")
        r = client.post(
            "/api/v1/ml/train",
            headers=auth_headers(),
            json={
                "dataset_id": ds["dataset_id"],
                "model": "ridge",
                "task": "regression",
                "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        model_id = r.json()["model"]["model_id"]

        r = client.post(
            "/api/v1/ml/predict",
            headers=auth_headers(),
            json={
                "model_id": model_id,
                "rows": [{"x1": 1.0}],
                "mode": "sync",
            },
        )
        assert r.status_code == 422, r.text
        detail = str(r.json()["detail"])
        assert "x2" in detail, detail  # the missing one is named

    def test_dict_key_order_is_not_part_of_the_contract(self, client):
        ds = _upload(client, _small_csv(), "cols3.csv", "y")
        r = client.post(
            "/api/v1/ml/train",
            headers=auth_headers(),
            json={
                "dataset_id": ds["dataset_id"],
                "model": "ridge",
                "task": "regression",
                "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        model_id = r.json()["model"]["model_id"]

        # same columns, deliberately swapped serialization order
        r = client.post(
            "/api/v1/ml/predict",
            headers=auth_headers(),
            json={
                "model_id": model_id,
                "rows": [{"x2": 2.0, "x1": 1.0}],
                "mode": "sync",
            },
        )
        assert r.status_code == 200, r.text
        assert len(r.json()["predictions"]) == 1
