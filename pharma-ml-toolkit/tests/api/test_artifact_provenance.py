"""part25 Phase 8 — the artifact ownership contract (API level).

The phase's rules pinned here:

* **provenance on every artifact** — the structured block (workflow +
  run/job/dataset/model references) rides the registry view, the
  workflow-tagged registrations, and survives restarts;
* **the ownership filters** — ``?workflow=`` narrows to one workflow's
  result card, ``?unowned=true`` serves the generic Visualization
  surface, the reference filters narrow to one producing calculation;
* **the cross-workflow rollup** — ``/artifacts/workflow-summary``
  groups per family (unowned rolls up under ``null``);
* **the download audit** — every download writes an audit row (the
  digest served + filename + the provenance owner), queryable through
  ``/api/v1/audit``.
"""

from __future__ import annotations

import io

from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"


def _client() -> TestClient:
    app = create_app(token=TEST_TOKEN)
    return TestClient(app, base_url="http://127.0.0.1")


def _auth() -> dict[str, str]:
    return {"X-Session-Token": TEST_TOKEN}


def _figure(client: TestClient, provenance: dict | None = None) -> dict:
    payload: dict = {"kind": "histogram", "x": [1.0, 2.0, 2.0, 3.0]}
    if provenance is not None:
        payload["provenance"] = provenance
    response = client.post(
        "/api/v1/artifacts/figure", headers=_auth(), json=payload
    )
    assert response.status_code == 200, response.text
    return response.json()["artifact"]


def _upload(client: TestClient, name: str = "toy.csv") -> str:
    files = {
        "file": (
            name,
            io.BytesIO(b"smiles,IC50_nM\nCCO,1.5\nCCC,2.5\nCCCO,3.5\n"),
            "text/csv",
        )
    }
    response = client.post(
        "/api/v1/datasets",
        headers=_auth(),
        files=files,
        data={"mode": "sync", "target": "IC50_nM"},
    )
    assert response.status_code == 200, response.text
    return response.json()["dataset"]["dataset_id"]


class TestProvenanceOnView:
    def test_unowned_figure_carries_an_empty_block(self):
        with _client() as client:
            artifact = _figure(client)
            assert artifact["provenance"] == {}
            assert "provenance" in artifact
            assert artifact["download_url"].endswith("/download")

    def test_workflow_tagged_figure_carries_the_structured_block(self):
        with _client() as client:
            artifact = _figure(
                client,
                {"workflow": "ml", "model_id": "mdl-1", "run_id": "run-9"},
            )
            assert artifact["provenance"] == {
                "workflow": "ml",
                "model_id": "mdl-1",
                "run_id": "run-9",
            }

    def test_empty_reference_values_never_become_falsy_strings(self):
        with _client() as client:
            artifact = _figure(
                client,
                {"workflow": "docking", "dataset_id": "", "job_id": None},
            )
            assert artifact["provenance"] == {"workflow": "docking"}


class TestOwnershipFilters:
    def test_workflow_filter_narrows_to_the_family(self):
        with _client() as client:
            _figure(client, {"workflow": "ml"})
            _figure(client, {"workflow": "docking"})
            _figure(client)
            response = client.get(
                "/api/v1/artifacts?workflow=ml", headers=_auth()
            )
            assert response.status_code == 200
            body = response.json()
            assert body["count"] == 1
            assert body["artifacts"][0]["provenance"]["workflow"] == "ml"

    def test_unowned_serves_the_generic_surface(self):
        with _client() as client:
            owned = _figure(client, {"workflow": "ml"})
            unowned = _figure(client)
            response = client.get(
                "/api/v1/artifacts?unowned=true", headers=_auth()
            )
            body = response.json()
            ids = [a["artifact_id"] for a in body["artifacts"]]
            assert ids == [unowned["artifact_id"]]
            assert owned["artifact_id"] not in ids

    def test_reference_filters_narrow_to_one_calculation(self):
        with _client() as client:
            ds_id = _upload(client)
            _figure(client, {"workflow": "ml", "dataset_id": ds_id})
            _figure(client, {"workflow": "ml", "dataset_id": "ds-other"})
            _figure(client, {"workflow": "ml"})
            response = client.get(
                f"/api/v1/artifacts?workflow=ml&dataset_id={ds_id}",
                headers=_auth(),
            )
            body = response.json()
            assert body["count"] == 1
            assert body["artifacts"][0]["provenance"]["dataset_id"] == ds_id

    def test_limit_bounds_are_validated(self):
        with _client() as client:
            assert client.get(
                "/api/v1/artifacts?limit=0", headers=_auth()
            ).status_code == 422
            assert client.get(
                "/api/v1/artifacts?limit=501", headers=_auth()
            ).status_code == 422


class TestWorkflowSummary:
    def test_the_rollup_groups_per_family_and_null_for_unowned(self):
        with _client() as client:
            _figure(client, {"workflow": "ml"})
            _figure(client, {"workflow": "ml"})
            _figure(client, {"workflow": "docking"})
            _figure(client)
            response = client.get(
                "/api/v1/artifacts/workflow-summary", headers=_auth()
            )
            assert response.status_code == 200
            rows = response.json()["workflows"]
            by_family = {row["workflow"]: row for row in rows}
            assert set(by_family) == {"ml", "docking", None}
            assert by_family["ml"]["count"] == 2
            assert by_family["docking"]["count"] == 1
            assert by_family[None]["count"] == 1
            assert by_family["ml"]["kinds"] == {"figure": 2}
            assert by_family["ml"]["total_bytes"] > 0
            assert by_family["ml"]["newest_created_at"] is not None

    def test_no_artifacts_answers_an_empty_rollup(self):
        with _client() as client:
            response = client.get(
                "/api/v1/artifacts/workflow-summary", headers=_auth()
            )
            assert response.json() == {
                "workflows": [],
                "total_artifacts": 0,
            }


class TestDownloadAudit:
    def test_every_download_writes_one_audit_row(self):
        with _client() as client:
            artifact = _figure(client, {"workflow": "docking"})
            response = client.get(artifact["download_url"], headers=_auth())
            assert response.status_code == 200
            audit = client.get(
                "/api/v1/audit?subject_type=artifact", headers=_auth()
            )
            events = audit.json()["events"]
            assert audit.json()["count"] >= 1
            row = events[0]
            assert row["event_type"] == "artifact.download"
            assert row["subject_id"] == artifact["artifact_id"]
            assert row["actor"] == "session"
            assert row["detail"]["sha256"] == artifact["sha256"]
            assert row["detail"]["filename"] == artifact["filename"]
            assert row["detail"]["workflow"] == "docking"

    def test_the_audit_lane_filters_by_subject_id(self):
        with _client() as client:
            first = _figure(client)
            second = _figure(client)
            client.get(first["download_url"], headers=_auth())
            client.get(second["download_url"], headers=_auth())
            audit = client.get(
                f"/api/v1/audit?subject_id={first['artifact_id']}",
                headers=_auth(),
            )
            events = audit.json()["events"]
            assert len(events) == 1
            assert events[0]["subject_id"] == first["artifact_id"]

    def test_the_audit_limit_is_validated(self):
        with _client() as client:
            assert client.get(
                "/api/v1/audit?limit=0", headers=_auth()
            ).status_code == 422


class TestProvenanceDurability:
    def test_provenance_survives_the_restart(self, tmp_path):
        data_dir = str(tmp_path / "data")
        with _client() as client:
            pass
        app = create_app(token=TEST_TOKEN, data_dir=data_dir)
        with TestClient(app, base_url="http://127.0.0.1") as client:
            _figure(client, {"workflow": "md", "job_id": "job-77"})
        app2 = create_app(token=TEST_TOKEN, data_dir=data_dir)
        with TestClient(app2, base_url="http://127.0.0.1") as client:
            response = client.get(
                "/api/v1/artifacts?workflow=md", headers=_auth()
            )
            body = response.json()
            assert body["count"] == 1
            assert body["artifacts"][0]["provenance"] == {
                "workflow": "md",
                "job_id": "job-77",
            }
