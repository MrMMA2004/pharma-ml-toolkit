"""PK-5 (the roadmap's row 40) — the NLME estimation lane.

The staged plan the row names, served end-to-end:

* **stage 2** — ``POST /api/v1/pkpd/nlme/fit`` over the REAL engine
  (``pharma/nlme.py``'s ``fit_population``: the joint ``-2 log
  likelihood`` with every per-subject eta a free parameter on the
  autograd tape — conditional estimation with the interaction half
  honored), as a managed job with cancellation BETWEEN Adam steps
  (the engine's own ``on_iteration`` hook) or sync;
* **stage 1** — ``POST /api/v1/pkpd/nlme/diagnostics`` over
  user-supplied parameter tables: the poppk diagnostics (eta
  shrinkage, the covariance condition number, the goodness-of-fit
  block, epsilon shrinkage), each block optional, each pair honest
  about its own 422s;
* the pre-registered acceptance is pinned here: **parameter recovery
  within tolerance on the demo ground-truth population** (the
  roadmap's own clause — no estimation lane ships without it),
  eta-shrinkage and the Omega condition number reported with every
  fit.

The raw records lane takes the source project's own observation
layout (``ID/TIME_H/CONC_MG_L/DOSE_MG/WEIGHT_KG`` rows) through
``build_nonmem_records``.
"""

from __future__ import annotations

import math
import time

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"

#: the seeded demo study (8 subjects at the R project's true
#: parameters) — the acceptance fixture; the recovery tolerances are
#: the engine's own doctest pins (|tcl - truth| < 0.30 etc.)
DEMO_BODY = {
    "source": "demo",
    "seed": 42,
    "n_subjects": 8,
    "iterations": 300,
    "lr": 0.08,
    "mode": "sync",
}

#: three subjects x two observations — the paste lane's minimum
RECORDS_ROWS = [
    {"ID": 1, "TIME_H": 0.5, "CONC_MG_L": 2.9, "DOSE_MG": 320, "WEIGHT_KG": 70.0},
    {"ID": 1, "TIME_H": 2.0, "CONC_MG_L": 2.1, "DOSE_MG": 320, "WEIGHT_KG": 70.0},
    {"ID": 1, "TIME_H": 6.0, "CONC_MG_L": 0.8, "DOSE_MG": 320, "WEIGHT_KG": 70.0},
    {"ID": 2, "TIME_H": 0.5, "CONC_MG_L": 2.2, "DOSE_MG": 320, "WEIGHT_KG": 55.0},
    {"ID": 2, "TIME_H": 2.0, "CONC_MG_L": 1.7, "DOSE_MG": 320, "WEIGHT_KG": 55.0},
    {"ID": 2, "TIME_H": 6.0, "CONC_MG_L": 0.6, "DOSE_MG": 320, "WEIGHT_KG": 55.0},
    {"ID": 3, "TIME_H": 0.5, "CONC_MG_L": 3.3, "DOSE_MG": 320, "WEIGHT_KG": 82.0},
    {"ID": 3, "TIME_H": 2.0, "CONC_MG_L": 2.6, "DOSE_MG": 320, "WEIGHT_KG": 82.0},
    {"ID": 3, "TIME_H": 6.0, "CONC_MG_L": 1.1, "DOSE_MG": 320, "WEIGHT_KG": 82.0},
]


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


# ---------------------------------------------------------------------------
# the pre-registered acceptance: parameter recovery on the ground truth
# ---------------------------------------------------------------------------
def test_the_demo_recovery_acceptance(client: TestClient) -> None:
    """The roadmap's own clause: recovery within tolerance + the
    shrinkage/condition-number diagnostics ride every fit."""
    response = client.post(
        "/api/v1/pkpd/nlme/fit", headers=auth_headers(), json=DEMO_BODY
    )
    assert response.status_code == 200, response.text
    body = response.json()
    fit = body["fit"]
    # the fit block: the engine's own parameter surfaces
    for key in ("tka", "tcl", "tv"):
        assert key in fit["theta"]
    for key in ("ka", "cl", "v"):
        assert key in fit["omega"]
    for key in ("add", "prop"):
        assert key in fit["sigma"]
    assert fit["n_subjects"] == 8
    assert fit["n_observations"] == 80
    assert len(fit["history"]) >= 2  # the print=5 analog
    # the diagnostics block: the row's own acceptance clause
    diagnostics = body["diagnostics"]
    for effect in ("eta_ka", "eta_cl", "eta_v"):
        value = diagnostics["eta_shrinkage_pct"][effect]
        assert 0.0 <= value <= 100.0
    cond = diagnostics["omega_condition_number"]
    assert math.isfinite(cond) and cond >= 1.0
    assert set(diagnostics["gof"])  # the gof block is present
    # the ground truth + the recovery verdict (the demo lane's own
    # honesty: the acceptance measured, never asserted a priori)
    truth = body["truth"]
    assert truth is not None
    recovery = body["recovery"]
    assert recovery is not None
    # the engine's own pre-registered tolerances (the doctest pins)
    assert recovery["tcl"] < 0.30, (
        f"CL not recovered: |fit - truth| = {recovery['tcl']:.3f}"
    )
    assert recovery["tka"] < 0.60
    assert recovery["tv"] < 0.60
    # AIC/BIC over the joint objective (ofv + 2k / ofv + k ln n)
    n_params = fit["n_parameters"]
    assert fit["aic"] == pytest.approx(fit["ofv"] + 2.0 * n_params)
    assert fit["bic"] == pytest.approx(
        fit["ofv"] + n_params * math.log(fit["n_observations"])
    )
    # the predictions block: PRED/IPRED/CWRES rows, bounded
    predictions = body["predictions"]
    assert 0 < len(predictions) <= 200
    for row in predictions:
        assert {"ID", "TIME", "DV", "PRED", "IPRED", "CWRES"} <= set(row)
    # the per-subject etas
    assert len(body["etas"]) == 8


def test_the_records_lane_fits_without_a_truth_block(client: TestClient) -> None:
    """The paste lane: the user's own observation rows, honestly
    fitted with no fabricated ground truth."""
    response = client.post(
        "/api/v1/pkpd/nlme/fit",
        headers=auth_headers(),
        json={
            "source": "records",
            "records": RECORDS_ROWS,
            "iterations": 120,
            "mode": "sync",
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["fit"]["n_subjects"] == 3
    assert body["fit"]["n_observations"] == 9
    # no ground truth was simulated -- the blocks stay honest nulls
    assert body["truth"] is None
    assert body["recovery"] is None
    # the diagnostics still ride the fit (the row's clause)
    assert "eta_shrinkage_pct" in body["diagnostics"]


def test_too_few_records_is_a_client_error(client: TestClient) -> None:
    response = client.post(
        "/api/v1/pkpd/nlme/fit",
        headers=auth_headers(),
        json={"source": "records", "records": RECORDS_ROWS[:4], "mode": "sync"},
    )
    assert response.status_code == 422
    assert "records" in response.json()["detail"]


# ---------------------------------------------------------------------------
# the job lane + cancellation between Adam steps
# ---------------------------------------------------------------------------
def test_the_job_lane_completes_with_the_fit_payload(client: TestClient) -> None:
    submission = client.post(
        "/api/v1/pkpd/nlme/fit",
        headers=auth_headers(),
        json={**DEMO_BODY, "mode": "job"},
    )
    assert submission.status_code == 200, submission.text
    job_id = submission.json()["job"]["job_id"]
    state = None
    for _ in range(240):
        state = client.get(
            f"/api/v1/jobs/{job_id}", headers=auth_headers()
        ).json()["state"]
        if state in ("COMPLETED", "FAILED", "CANCELLED"):
            break
        time.sleep(0.25)
    assert state == "COMPLETED", f"the job lane must complete; got {state}"
    result = client.get(
        f"/api/v1/jobs/{job_id}/result", headers=auth_headers()
    )
    assert result.status_code == 200, result.text
    body = result.json()["result"]
    assert "fit" in body
    assert body["fit"]["theta"]["tcl"] == pytest.approx(
        1.6, abs=0.35
    )  # CL ~5 L/h on the log scale


def test_cancellation_lands_between_adam_steps(client: TestClient) -> None:
    # The cancel must arrive while the fit runs; a fit that ended first
    # reports COMPLETED, and that is not a cancellation defect. On a busy
    # runner the 8-subject, 2000-step fit finished before the cancel request
    # arrived, so this case uses the route's own maximum subject count. The
    # assertion stays strict: once the cancel is accepted, the job must end
    # CANCELLED.
    submission = client.post(
        "/api/v1/pkpd/nlme/fit",
        headers=auth_headers(),
        json={
            **DEMO_BODY,
            "mode": "job",
            "iterations": 2000,
            "n_subjects": 40,
        },
    )
    assert submission.status_code == 200, submission.text
    job_id = submission.json()["job"]["job_id"]
    cancel = client.post(
        f"/api/v1/jobs/{job_id}/cancel", headers=auth_headers()
    )
    assert cancel.status_code in (200, 202), cancel.text
    state = None
    for _ in range(240):
        state = client.get(
            f"/api/v1/jobs/{job_id}", headers=auth_headers()
        ).json()["state"]
        if state in ("COMPLETED", "FAILED", "CANCELLED"):
            break
        time.sleep(0.25)
    assert state == "CANCELLED", (
        "cancellation between Adam steps must land CANCELLED (the "
        f"RL/MCTS lanes' own precedent); got {state}"
    )


# ---------------------------------------------------------------------------
# stage 1: the poppk diagnostics over user-supplied tables
# ---------------------------------------------------------------------------
def test_the_diagnostics_blocks_over_user_tables(client: TestClient) -> None:
    response = client.post(
        "/api/v1/pkpd/nlme/diagnostics",
        headers=auth_headers(),
        json={
            "etas": [[0.3, -0.3], [0.15, -0.15], [-0.1, 0.2]],
            "omega_variances": [0.09, 0.16],
            "covariance": [[1.0, 0.2], [0.2, 1.0]],
            "observed": [1.0, 2.0, 3.0],
            "predicted": [1.1, 1.9, 3.2],
            "iwres": [0.5, -0.3, 0.1, -0.2],
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert set(body["computed"]) == {
        "eta_shrinkage",
        "condition_number",
        "gof",
        "epsilon_shrinkage",
    }
    # the poppk engine's own semantics: shrinkage in percent [0, 100]
    for value in body["eta_shrinkage_pct"].values():
        assert 0.0 <= value <= 100.0
    # the condition number of [[1,.2],[.2,1]] is the sqrt eigen ratio
    ratio = math.sqrt(1.2 / 0.8)
    assert body["condition_number"] == pytest.approx(ratio, rel=1e-6)
    assert body["gof"]["n"] == 3
    assert 0.0 <= body["epsilon_shrinkage_pct"] <= 100.0


def test_the_diagnostics_pair_422s(client: TestClient) -> None:
    # etas without omega
    response = client.post(
        "/api/v1/pkpd/nlme/diagnostics",
        headers=auth_headers(),
        json={"etas": [[0.1], [0.2]]},
    )
    assert response.status_code == 422
    assert "together" in response.json()["detail"]
    # observed without predicted
    response = client.post(
        "/api/v1/pkpd/nlme/diagnostics",
        headers=auth_headers(),
        json={"observed": [1.0, 2.0]},
    )
    assert response.status_code == 422
    # misaligned observed/predicted
    response = client.post(
        "/api/v1/pkpd/nlme/diagnostics",
        headers=auth_headers(),
        json={"observed": [1.0, 2.0, 3.0], "predicted": [1.1, 1.9]},
    )
    assert response.status_code == 422
    assert "align" in response.json()["detail"]
    # nothing at all
    response = client.post(
        "/api/v1/pkpd/nlme/diagnostics", headers=auth_headers(), json={}
    )
    assert response.status_code == 422
    assert "at least one" in response.json()["detail"]
    # the eta/omega column mismatch
    response = client.post(
        "/api/v1/pkpd/nlme/diagnostics",
        headers=auth_headers(),
        json={"etas": [[0.1, 0.2], [0.3, 0.4]], "omega_variances": [0.09]},
    )
    assert response.status_code == 422
    assert "one variance per eta column" in response.json()["detail"]
