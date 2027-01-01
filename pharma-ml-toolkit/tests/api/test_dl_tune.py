"""DL-1 (the roadmap's row 13) — ``POST /api/v1/dl/train`` with ``tune``.

The search lane over the SAME route, through the REAL in-house
TPE/Random engine (``pharmaml.ml.hpo.HPOStudy`` — the same engine the
classical ML lane's ``tune`` flag rides): a bounded per-key search
space over the network's own constructor vocabulary; each candidate
is built and fit on a seeded train side and scored on the held-out
val side; the winner refits on the full data and registers like any
trained model.

The API acceptance drives the file:

* tune=true returns a trial table whose best config is among the
  candidates (the argmax row of the table is the reported best);
* the score is explicitly labelled as a hyperparameter-selection
  score on the seeded objective holdout, not an independent test
  estimate;
* the final estimator is refit on all source rows, and the API does
  not publish a post-refit score on rows it has now seen;
* the categorical lane rides list-valued keys (``hidden_layers``
  choices);
* a doomed search is a 422 up front (no search block, an unknown
  key, inverted bounds, a non-list choices, the 12-row carve
  minimum) — never an asynchronous job failure;
* cancellation between trials lands CANCELLED (the population-route
  precedent).
"""

from __future__ import annotations

import time

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app
from pharmaml.api.routes import dl as dl_routes
from pharmaml.application.descriptors import UseCaseCancelled

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _upload(client, csv: bytes, name: str, target: str = "y") -> dict:
    r = client.post(
        "/api/v1/datasets",
        headers=auth_headers(),
        files={"file": (name, csv, "text/csv")},
        data={"target": target, "mode": "sync"},
    )
    assert r.status_code == 200, r.text
    return r.json()["dataset"]


def _fixture_csv(n: int = 60) -> bytes:
    """A seeded, learnable binary classification fixture."""
    rng = np.random.default_rng(41)
    X = rng.normal(size=(n, 6))
    y = (X[:, 0] + X[:, 1] + 0.75 * X[:, 2] > 0).astype(int)
    frame = pd.DataFrame(X, columns=[f"f{i}" for i in range(6)])
    frame["y"] = y
    return frame.to_csv(index=False).encode("utf-8")


BASE = {"epochs": 15, "batch_size": 16}


def _tune(client, dataset_id: str, **overrides) -> dict:
    body: dict = {
        "dataset_id": dataset_id,
        "network": "deep_mlp_classifier",
        "hyperparams": BASE,
        "tune": True,
        "search": {"learning_rate": {"low": 0.05, "high": 0.5}},
        "n_trials": 6,
        "sampler": "random",
        "seed": 0,
        "mode": "sync",
    }
    body.update(overrides)
    r = client.post("/api/v1/dl/train", headers=auth_headers(), json=body)
    assert r.status_code == 200, r.text
    return r.json()


def test_the_search_returns_a_trial_table_with_the_best_among_the_candidates(client):
    dataset = _upload(client, _fixture_csv(), "tune-fixture.csv")
    payload = _tune(client, dataset["dataset_id"])

    model = payload["model"]
    assert model["engine"] == "torch"
    assert model["name"] == "deep_mlp_classifier"
    # the refit's best_params carries the tuned key over the base
    assert "learning_rate" in model["best_params"]
    assert model["best_params"]["epochs"] == 15
    # The final full-data refit publishes the same training record as the
    # fixed-configuration lane, including the actual run history.
    training = model["training"]
    assert training["optimizer"] == "Adam"
    assert training["loss_function"] == "CrossEntropyLoss"
    assert training["device_used"] in ("cpu", "cuda")
    assert training["epochs_requested"] == 15
    assert 1 <= training["epochs_run"] <= 15
    assert len(training["history"]) == training["epochs_run"]
    assert [row["epoch"] for row in training["history"]] == list(
        range(1, training["epochs_run"] + 1)
    )
    assert all(row["train_loss"] is not None for row in training["history"])

    tune = payload["tune"]
    assert tune["n_trials"] == 6
    trials = tune["trials"]
    assert len(trials) == 6
    # every trial carries the searched key and a value (negated
    # smaller-is-better, the optuna rule the engine documents)
    for trial in trials:
        assert "learning_rate" in trial["params"]
        assert isinstance(trial["value"], float)
    # the best config is among the candidates: the argmax trial row
    best_row = max(trials, key=lambda t: -t["value"])
    assert tune["best_params"] == best_row["params"]
    assert tune["best_score"] == pytest.approx(-best_row["value"])
    assert tune["best_score"] > 0.0
    assert tune["score_role"] == "hyperparameter_selection"
    assert tune["objective_split"]["strategy"] == "seeded_random_holdout"
    assert tune["objective_split"]["training_rows"] == 48
    assert tune["objective_split"]["validation_rows"] == 12
    assert len(tune["objective_split"]["fingerprint"]) == 64
    report = tune["hpo_report"]
    assert report["schema"] == "pharmaml-hpo-report/1"
    assert report["workflow_family"] == "tabular_dl"
    assert report["search_algorithm"] == "random"
    assert report["objective_name"] == "estimator.score"
    assert report["metric_direction"] == "maximize"
    assert report["internal_objective_direction"] == "minimize"
    assert report["trial_value_direction"] == "minimize"
    assert report["score_role"] == "hyperparameter_selection"
    assert report["protocol"]["kind"] == "objective_holdout"
    assert report["trial_counts"] == {
        "requested": 6, "completed": 6, "failed": None, "pruned": None
    }
    assert report["best"]["score"] == tune["best_score"]
    assert report["resume"]["exact_checkpoint_resume"] is True
    assert report["resume"]["checkpoint_configured"] is True
    assert report["resume"]["resumed_trials"] == 0
    assert len(report["provenance"]["dataset_content_sha256"]) == 64
    assert report["provenance"]["source_dataset_sha256"] == dataset["sha256"]
    assert model["n_train_rows"] == 60
    assert "refit_score" not in tune
    # Run lineage stores this as a selection score, never as a CV mean.
    listing = client.get(
        f"/api/v1/runs?family=dl.train&dataset_id={dataset['dataset_id']}",
        headers=auth_headers(),
    )
    assert listing.status_code == 200, listing.text
    assert listing.json()["count"] == 1
    summary = listing.json()["runs"][0]
    assert summary["metric"] is None
    assert summary["cv_folds"] is None
    assert summary["selection_score"] == pytest.approx(tune["best_score"])
    assert summary["score_role"] == "hyperparameter_selection"
    detail = client.get(
        f"/api/v1/runs/{summary['run_id']}", headers=auth_headers()
    )
    assert detail.status_code == 200, detail.text
    run = detail.json()
    assert run["family"] == "dl.train"
    assert run["cross_validation"]["cv_executed"] is False
    assert run["cross_validation"]["protocol"]["kind"] == "objective_holdout"
    assert run["hyperparameters"]["hpo_report"] == report
    assert run["evaluation"]["cv_mean"] is None
    assert run["evaluation"]["selection_score"] == pytest.approx(tune["best_score"])
    assert run["model_artifact"]["model_id"] == model["model_id"]
    # the searched block echoes the request's own bounds
    assert tune["searched"]["learning_rate"] == {"low": 0.05, "high": 0.5}


def test_the_final_refit_does_not_report_the_tuning_holdout_as_a_test_score(client):
    """The final model sees all source rows; no leaked post-refit metric is returned."""
    dataset = _upload(client, _fixture_csv(), "tune-refit-boundary.csv")
    payload = _tune(client, dataset["dataset_id"])

    tune = payload["tune"]
    split = tune["objective_split"]
    assert tune["score_role"] == "hyperparameter_selection"
    assert split["strategy"] == "seeded_random_holdout"
    assert split["training_rows"] + split["validation_rows"] == 60
    assert split["training_rows"] > split["validation_rows"] > 1

    # The final estimator is refit using the full dataset, including the
    # objective holdout. That holdout therefore cannot be scored again as
    # an independent evaluation set.
    assert payload["model"]["n_train_rows"] == 60
    assert "refit_score" not in tune


def test_the_categorical_lane_rides_list_valued_keys(client):
    dataset = _upload(client, _fixture_csv(), "tune-hidden.csv")
    payload = _tune(
        client,
        dataset["dataset_id"],
        search={
            "hidden_layers": {"choices": [[32], [64, 32], [128, 64, 32]]},
            "learning_rate": {"low": 0.05, "high": 0.5, "log": True},
        },
        n_trials=4,
    )
    tune = payload["tune"]
    assert len(tune["trials"]) == 4
    shapes = [tuple(t["params"]["hidden_layers"]) for t in tune["trials"]]
    assert set(shapes) <= {(32,), (64, 32), (128, 64, 32)}
    # the categorical values ride the refit's constructor kwargs verbatim
    assert isinstance(tune["best_params"]["hidden_layers"], list)


def test_a_doomed_search_is_a_422_up_front(client):
    dataset = _upload(client, _fixture_csv(), "tune-bad.csv")

    # no search block at all
    r = client.post(
        "/api/v1/dl/train",
        headers=auth_headers(),
        json={
            "dataset_id": dataset["dataset_id"],
            "network": "deep_mlp_classifier",
            "tune": True,
            "mode": "sync",
        },
    )
    assert r.status_code == 422
    assert "needs a search block" in r.json()["detail"]

    # an unknown key (not in the network's constructor vocabulary)
    r = client.post(
        "/api/v1/dl/train",
        headers=auth_headers(),
        json={
            "dataset_id": dataset["dataset_id"],
            "network": "deep_mlp_classifier",
            "tune": True,
            "search": {"nonsense_key": {"low": 1, "high": 5}},
            "mode": "sync",
        },
    )
    assert r.status_code == 422
    assert "unknown search key" in r.json()["detail"]

    # inverted bounds
    r = client.post(
        "/api/v1/dl/train",
        headers=auth_headers(),
        json={
            "dataset_id": dataset["dataset_id"],
            "network": "deep_mlp_classifier",
            "tune": True,
            "search": {"learning_rate": {"low": 0.5, "high": 0.05}},
            "mode": "sync",
        },
    )
    assert r.status_code == 422
    assert "low < high" in r.json()["detail"]

    # a non-list choices block
    r = client.post(
        "/api/v1/dl/train",
        headers=auth_headers(),
        json={
            "dataset_id": dataset["dataset_id"],
            "network": "deep_mlp_classifier",
            "tune": True,
            "search": {"activation": {"choices": "relu"}},
            "mode": "sync",
        },
    )
    assert r.status_code == 422
    assert "choices" in r.json()["detail"]

    # the objective carve's own row minimum (the route's own bound,
    # the same 422-before-submit honesty the fixed lane keeps)
    tiny = _upload(client, _fixture_csv(6), "tiny.csv")
    r = client.post(
        "/api/v1/dl/train",
        headers=auth_headers(),
        json={
            "dataset_id": tiny["dataset_id"],
            "network": "deep_mlp_classifier",
            "hyperparams": BASE,
            "tune": True,
            "search": {"learning_rate": {"low": 0.05, "high": 0.5}},
            "mode": "sync",
        },
    )
    assert r.status_code == 422
    assert "minimum is 12" in r.json()["detail"]


def test_job_mode_delivers_the_same_report(client):
    dataset = _upload(client, _fixture_csv(), "tune-job.csv")
    r = client.post(
        "/api/v1/dl/train",
        headers=auth_headers(),
        json={
            "dataset_id": dataset["dataset_id"],
            "network": "deep_mlp_classifier",
            "hyperparams": BASE,
            "tune": True,
            "search": {"learning_rate": {"low": 0.05, "high": 0.5}},
            "n_trials": 3,
            "sampler": "random",
            "seed": 0,
            "mode": "job",
        },
    )
    assert r.status_code == 200, r.text
    job = r.json()["job"]
    job_id = job["job_id"]
    state = None
    for _ in range(240):
        state = client.get(
            f"/api/v1/jobs/{job_id}", headers=auth_headers()
        ).json()["state"]
        if state in ("COMPLETED", "FAILED", "CANCELLED"):
            break
        time.sleep(0.25)
    assert state == "COMPLETED"
    result = client.get(
        f"/api/v1/jobs/{job_id}/result", headers=auth_headers()
    ).json()["result"]
    assert result["model"]["engine"] == "torch"
    assert result["tune"]["n_trials"] == 3
    assert len(result["tune"]["trials"]) == 3


def test_cancellation_between_trials_lands_cancelled(client):
    dataset = _upload(client, _fixture_csv(), "tune-cancel.csv")
    r = client.post(
        "/api/v1/dl/train",
        headers=auth_headers(),
        json={
            "dataset_id": dataset["dataset_id"],
            "network": "deep_mlp_classifier",
            "hyperparams": {"epochs": 40, "batch_size": 16},
            "tune": True,
            "search": {"learning_rate": {"low": 0.05, "high": 0.5}},
            "n_trials": 40,
            "sampler": "random",
            "seed": 0,
            "mode": "job",
        },
    )
    assert r.status_code == 200, r.text
    job_id = r.json()["job"]["job_id"]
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
        "cancellation between trials must land CANCELLED (the "
        f"population-route precedent); got {state}"
    )


def test_openapi_publishes_typed_tune_report_and_no_post_refit_metric(client):
    """The runtime OpenAPI schema must match the DL tune response contract."""
    # r774: the app's own contract route (§9.4 — docs disabled, the
    # schema lives at /api/openapi.json)
    document = client.get("/api/openapi.json").json()
    response_schema = (
        document["paths"]["/api/v1/dl/train"]["post"]["responses"]["200"]
        ["content"]["application/json"]["schema"]
    )
    response_refs = {
        item["$ref"]
        for item in response_schema["anyOf"]
        if "$ref" in item
    }
    assert "#/components/schemas/DLTrainSyncResponse" in response_refs
    assert "#/components/schemas/DLTrainJobResponse" in response_refs

    schemas = document["components"]["schemas"]
    report = schemas["DLTuneReportResponse"]["properties"]
    assert report["score_role"]["const"] == "hyperparameter_selection"
    assert report["objective_split"]["$ref"] == (
        "#/components/schemas/DLObjectiveSplitResponse"
    )
    assert report["hpo_report"]["$ref"] == "#/components/schemas/HPOReportResponse"
    hpo_report = schemas["HPOReportResponse"]["properties"]
    assert hpo_report["schema"]["const"] == "pharmaml-hpo-report/1"
    assert hpo_report["protocol"]["$ref"] == "#/components/schemas/HPOProtocolResponse"
    assert hpo_report["resume"]["$ref"] == "#/components/schemas/HPOResumeResponse"
    assert hpo_report["provenance"]["$ref"] == "#/components/schemas/HPOProvenanceResponse"
    assert report["trials"]["items"]["$ref"] == (
        "#/components/schemas/DLTuneTrialResponse"
    )
    assert "refit_score" not in report
    duration = schemas["DLTuneTrialResponse"]["properties"]["duration"]
    tune = schemas["DLTrainSyncResponse"]["properties"]["tune"]
    assert duration["anyOf"][1] == {"type": "null"}
    assert tune["anyOf"][1] == {"type": "null"}
    assert "default" not in duration and "default" not in tune


def test_cancelled_tune_job_exposes_its_partial_trial_report(
    client, monkeypatch
):
    """A cooperative stop exposes completed selection trials, not a model."""
    dataset = _upload(client, _fixture_csv(), "tune-partial-cancel.csv")
    partial_tune = {
        "best_params": {"learning_rate": 0.2},
        "best_score": 0.8,
        "n_trials": 2,
        "task": "classification",
        "trials": [
            {"number": 0, "params": {"learning_rate": 0.2}, "value": -0.8, "duration": 0.1},
            {"number": 1, "params": {"learning_rate": 0.3}, "value": -0.7, "duration": 0.1},
        ],
        "score_role": "hyperparameter_selection",
        "objective_split": {
            "strategy": "seeded_random_holdout",
            "training_rows": 48,
            "validation_rows": 12,
        },
        "sampler": "random",
        "seed": 0,
        "searched": {"learning_rate": {"low": 0.05, "high": 0.5}},
    }

    def cancel_with_partial_report(*args, **kwargs):
        raise UseCaseCancelled(
            "Cancelled between trials (after 2 of 6)",
            partial_results={"partial": True, "tune": partial_tune},
        )

    monkeypatch.setattr(
        dl_routes, "tune_tabular_network", cancel_with_partial_report
    )
    response = client.post(
        "/api/v1/dl/train",
        headers=auth_headers(),
        json={
            "dataset_id": dataset["dataset_id"],
            "network": "deep_mlp_classifier",
            "hyperparams": BASE,
            "tune": True,
            "search": {"learning_rate": {"low": 0.05, "high": 0.5}},
            "n_trials": 6,
            "sampler": "random",
            "seed": 0,
            "mode": "job",
        },
    )
    assert response.status_code == 200, response.text
    job_id = response.json()["job"]["job_id"]

    state = None
    for _ in range(80):
        state_response = client.get(
            f"/api/v1/jobs/{job_id}", headers=auth_headers()
        )
        assert state_response.status_code == 200
        state = state_response.json()
        if state["state"] in ("COMPLETED", "FAILED", "CANCELLED"):
            break
        time.sleep(0.05)

    assert state is not None and state["state"] == "CANCELLED"
    assert state["partial_result_ready"] is True
    assert state["result_ready"] is True

    result_response = client.get(
        f"/api/v1/jobs/{job_id}/result", headers=auth_headers()
    )
    assert result_response.status_code == 200, result_response.text
    payload = result_response.json()
    assert payload["partial"] is True
    assert payload["result"]["partial"] is True
    assert payload["result"]["tune"]["n_trials"] == 2
    assert "model" not in payload["result"]
