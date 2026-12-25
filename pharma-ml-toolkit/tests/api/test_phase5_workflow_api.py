"""part34 Phase 5 — the workflow Result Inspector + comparison API lane.

The real app over the real engine: sync runs execute the real backends
over the route's seeded synthetic stand-in; the inspector reads the
run record; the comparison is compatibility-gated (same workflow +
spec digest) and refuses heterogeneous inputs with a 422 naming the
dimension.
"""

from __future__ import annotations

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


RUN_URL = "/api/v1/workflow/run"
COMPARE_URL = "/api/v1/workflow/compare"


def _run(client, template: str, seed: int, n_synthetic: int = 14) -> dict:
    response = client.post(
        RUN_URL,
        headers=auth_headers(),
        json={
            "template": template,
            "seed": seed,
            "n_synthetic": n_synthetic,
            "mode": "sync",
        },
    )
    assert response.status_code == 200, response.text
    return response.json()["run"]


class TestWorkflowInspector:
    def test_inspect_reads_the_run_record(self, client):
        run = _run(client, "admet-triage", seed=42, n_synthetic=14)
        assert run["state"] == "COMPLETED"
        response = client.get(
            f"/api/v1/workflow/runs/{run['run_id']}/inspect",
            headers=auth_headers(),
        )
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["schema"] == "pharmaml-workflow-inspect/1"
        assert body["producer"]["run_id"] == run["run_id"]
        assert body["producer"]["workflow_name"] == "admet-triage"
        assert body["inputs"]["records"]["rows"] == 14
        assert body["tables"]["admet"]["admet_report"]["n_molecules"] == 14
        assert any(
            "chemprop ensembles are NOT shipped" in line
            for line in body["limitations"]
        )

    def test_inspect_unknown_run_is_404(self, client):
        response = client.get(
            "/api/v1/workflow/runs/no-such-run/inspect",
            headers=auth_headers(),
        )
        assert response.status_code == 404


class TestWorkflowCompare:
    def test_compare_two_same_template_runs(self, client):
        first = _run(client, "minimal-regression", seed=1)
        second = _run(client, "minimal-regression", seed=2)
        response = client.post(
            COMPARE_URL,
            headers=auth_headers(),
            json={"run_ids": [first["run_id"], second["run_id"]]},
        )
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["schema"] == "pharmaml-workflow-compare/1"
        assert body["compatible"] is True
        assert body["workflow_name"] == "minimal-regression"
        assert [r["seed"] for r in body["runs"]] == [1, 2]
        assert any(m["metric"] == "r2" for m in body["metrics"])

    def test_compare_heterogeneous_runs_is_422(self, client):
        first = _run(client, "minimal-regression", seed=1)
        second = _run(client, "guided-qsar", seed=1)
        response = client.post(
            COMPARE_URL,
            headers=auth_headers(),
            json={"run_ids": [first["run_id"], second["run_id"]]},
        )
        assert response.status_code == 422
        detail = response.json()["detail"]
        assert "different workflows" in detail or "spec digest" in detail

    def test_compare_unknown_run_is_404(self, client):
        first = _run(client, "minimal-regression", seed=1)
        response = client.post(
            COMPARE_URL,
            headers=auth_headers(),
            json={"run_ids": [first["run_id"], "missing-run"]},
        )
        assert response.status_code == 404

    def test_compare_needs_two_run_ids(self, client):
        response = client.post(
            COMPARE_URL,
            headers=auth_headers(),
            json={"run_ids": ["only-one"]},
        )
        assert response.status_code == 422
