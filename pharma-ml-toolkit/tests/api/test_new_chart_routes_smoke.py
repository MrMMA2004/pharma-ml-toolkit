"""Focused smoke tests for the chart routes wired in this change.

Each test drives one representative family through its HTTP route and
checks that the route answers 200 with a registered figure artifact.
"""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from pharmaml.api import create_app

TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def _headers():
    return {"X-Session-Token": TOKEN}


def test_ml_hpo_figure(client):
    response = client.post(
        "/api/v1/ml/figure",
        headers=_headers(),
        json={
            "family": "hpo-history",
            "trials": [
                {"number": 1, "params": {"lr": 0.1}, "score": 0.8, "duration": 1.2},
                {"number": 2, "params": {"lr": 0.01}, "score": 0.9, "duration": 0.9},
            ],
        },
    )
    assert response.status_code == 200, response.text
    assert response.json()["artifact"]["kind"] == "figure"


def test_ml_decision_curve_figure(client):
    response = client.post(
        "/api/v1/ml/figure",
        headers=_headers(),
        json={
            "family": "decision-curve",
            "y_true": [0, 0, 1, 1],
            "scores": [0.1, 0.4, 0.6, 0.9],
        },
    )
    assert response.status_code == 200, response.text
    assert response.json()["artifact"]["kind"] == "figure"


def test_unsupervised_figure(client):
    csv = "MW,logP,TPSA\n312.4,2.10,68.1\n289.7,1.55,74.9\n341.2,3.02,51.3\n266.3,0.87,92.6\n"
    upload = client.post(
        "/api/v1/datasets",
        headers=_headers(),
        files={"file": ("d.csv", csv, "text/csv")},
        data={"target": "logP", "task": "regression", "mode": "sync"},
    )
    assert upload.status_code == 200, upload.text
    dataset_id = upload.json()["dataset"]["dataset_id"]
    response = client.post(
        "/api/v1/unsupervised/figure",
        headers=_headers(),
        json={"dataset_id": dataset_id, "family": "pca-variance"},
    )
    assert response.status_code == 200, response.text
    assert response.json()["artifact"]["kind"] == "figure"


def test_md_correlation_figure(client):
    xvg = "0.0 1.0\n1.0 2.0\n2.0 3.0\n"
    response = client.post(
        "/api/v1/md/correlation",
        headers=_headers(),
        json={"series": {"first": xvg, "second": xvg}},
    )
    assert response.status_code == 200, response.text
    assert response.json()["artifact"]["kind"] == "figure"


def test_generative_rl_introspection_figure(client):
    response = client.post(
        "/api/v1/generative/figure",
        headers=_headers(),
        json={
            "family": "rl-introspection",
            "optimization": {
                "history": [
                    {
                        "iteration": 0,
                        "score": 0.5,
                        "reward": 0.4,
                        "epsilon": 0.9,
                        "loss": 0.1,
                        "drift": 0.2,
                        "entropy": 1.1,
                        "best_score": 0.5,
                        "mean_score": 0.4,
                        "agent_logprob": -1.0,
                        "prior_logprob": -1.2,
                    }
                ],
                "metadata": {},
                "top": [],
            },
        },
    )
    assert response.status_code == 200, response.text
    assert response.json()["artifact"]["kind"] == "figure"


def test_ml_gp_figure_families(client):
    y_true = [1.0, 2.0, 3.0, 4.0]
    y_pred = [1.1, 1.9, 3.2, 3.8]
    for family, extra in (
        ("gp-uncertainty", {"y_sigma": [0.1, 0.2, 0.15, 0.25]}),
        ("prediction-intervals", {"y_lower": [0.9, 1.7, 2.9, 3.5], "y_upper": [1.3, 2.1, 3.5, 4.1]}),
    ):
        body = {
            "family": family,
            "y_true": y_true,
            "y_pred": y_pred,
            **extra,
        }
        response = client.post("/api/v1/ml/figure", headers=_headers(), json=body)
        assert response.status_code == 200, response.text
        assert response.json()["artifact"]["kind"] == "figure"
