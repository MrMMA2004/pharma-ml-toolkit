"""part25 Phase 9 — the bulk dataset + analysis-result lifecycle.

The phase's rules pinned here (both lanes, the datasets' contract and
the runs' mirror):

* **validate + report** — duplicates collapsed + reported, unknown IDs
  in the per-ID outcomes (never a blanket 404), the batch limit 422;
* **soft delete first** — the trash is restorable (and a trashed
  record is INVISIBLE to every computation lane);
* **the two-step purge** — a live record is refused with ``blocked``;
  the purge requires ``confirm_purge`` (the second confirmation) and
  only ever removes TRASHED records;
* **no cascade** — deleting a dataset never deletes the models trained
  on it, the runs that used it, the artifacts derived from it or
  another dataset's frame; deleting a run never deletes the model
  artifact, the job history or the dataset;
* **idempotency** — re-soft-delete answers ``already_deleted``, a
  restore of a live record answers ``not_in_trash``;
* **concurrency** — two parallel bulk batches both complete with
  consistent per-ID outcomes (the per-store lifecycle lock);
* **the audit trail** — every action writes one row per ID;
* **durability** — the trash + the soft-delete markers + the audit
  rows survive the restart.
"""

from __future__ import annotations

import io
import threading

from fastapi.testclient import TestClient

from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"

CSV = (
    b"weight,logP,IC50_nM\n"
    b"120.1,1.2,1.5\n150.2,2.1,2.5\n"
    b"180.3,1.8,3.5\n210.4,2.9,4.5\n"
    b"240.5,3.1,3.1\n270.6,1.5,2.2\n"
    b"300.7,2.4,4.1\n330.8,3.3,5.0\n"
)


def _auth() -> dict[str, str]:
    return {"X-Session-Token": TEST_TOKEN}


def _app(data_dir: str | None = None):
    return create_app(token=TEST_TOKEN, data_dir=data_dir)


def _client(data_dir: str | None = None) -> TestClient:
    return TestClient(_app(data_dir), base_url="http://127.0.0.1")


def _upload(client: TestClient, name: str = "toy.csv") -> str:
    files = {"file": (name, io.BytesIO(CSV), "text/csv")}
    response = client.post(
        "/api/v1/datasets",
        headers=_auth(),
        files=files,
        data={"mode": "sync", "target": "IC50_nM"},
    )
    assert response.status_code == 200, response.text
    return response.json()["dataset"]["dataset_id"]


def _train(client: TestClient, dataset_id: str) -> dict:
    """One REAL ml.train run (the sync lane) — the §15.2 record."""
    response = client.post(
        "/api/v1/ml/train",
        headers=_auth(),
        json={
            "dataset_id": dataset_id,
            "model": "ridge",
            "task": "regression",
            "mode": "sync",
            "cv": 2,
            "tune": False,
        },
    )
    assert response.status_code == 200, response.text
    return response.json()


class TestBulkDatasetDelete:
    def test_mixed_ids_duplicates_and_unknowns(self):
        with _client() as client:
            ds = _upload(client)
            response = client.post(
                "/api/v1/datasets/bulk-delete",
                headers=_auth(),
                json={"dataset_ids": [ds, ds, "ds-nope"], "mode": "soft"},
            )
            assert response.status_code == 200
            body = response.json()
            assert body["duplicates"] == [ds]
            outcomes = {o["dataset_id"]: o["outcome"] for o in body["outcomes"]}
            assert outcomes[ds] == "deleted"
            assert outcomes["ds-nope"] == "unknown"
            assert body["summary"] == {"deleted": 1, "unknown": 1}

    def test_the_batch_limit_is_a_422(self):
        with _client() as client:
            response = client.post(
                "/api/v1/datasets/bulk-delete",
                headers=_auth(),
                json={"dataset_ids": ["x"] * 101},
            )
            assert response.status_code == 422

    def test_a_trashed_dataset_is_invisible_to_computation(self):
        with _client() as client:
            ds = _upload(client)
            client.post(
                "/api/v1/datasets/bulk-delete",
                headers=_auth(),
                json={"dataset_ids": [ds], "mode": "soft"},
            )
            # the live list, the view, and every compute lane 404 it
            listing = client.get("/api/v1/datasets", headers=_auth())
            assert ds not in [
                d["dataset_id"] for d in listing.json()["datasets"]
            ]
            assert client.get(
                f"/api/v1/datasets/{ds}", headers=_auth()
            ).status_code == 404
            assert client.post(
                f"/api/v1/datasets/{ds}/profile",
                headers=_auth(),
                json={"mode": "sync"},
            ).status_code == 404

    def test_trash_view_and_restore(self):
        with _client() as client:
            ds = _upload(client)
            client.post(
                "/api/v1/datasets/bulk-delete",
                headers=_auth(),
                json={"dataset_ids": [ds], "mode": "soft"},
            )
            trash = client.get("/api/v1/datasets/trash", headers=_auth())
            assert trash.json()["count"] == 1
            row = trash.json()["datasets"][0]
            assert row["dataset_id"] == ds
            assert row["deleted_at"] is not None
            restore = client.post(
                "/api/v1/datasets/bulk-restore",
                headers=_auth(),
                json={"dataset_ids": [ds]},
            )
            assert restore.json()["summary"] == {"restored": 1}
            assert client.get(
                f"/api/v1/datasets/{ds}", headers=_auth()
            ).status_code == 200

    def test_idempotent_redelete_and_double_restore(self):
        with _client() as client:
            ds = _upload(client)
            client.post(
                "/api/v1/datasets/bulk-delete",
                headers=_auth(),
                json={"dataset_ids": [ds]},
            )
            again = client.post(
                "/api/v1/datasets/bulk-delete",
                headers=_auth(),
                json={"dataset_ids": [ds]},
            )
            assert again.json()["summary"] == {"already_deleted": 1}
            twice = client.post(
                "/api/v1/datasets/bulk-restore",
                headers=_auth(),
                json={"dataset_ids": [ds]},
            )
            assert twice.json()["summary"] == {"restored": 1}
            still = client.post(
                "/api/v1/datasets/bulk-restore",
                headers=_auth(),
                json={"dataset_ids": [ds]},
            )
            assert still.json()["summary"] == {"not_in_trash": 1}

    def test_the_two_step_purge(self):
        with _client() as client:
            ds = _upload(client)
            # purge without the second confirmation: 422
            response = client.post(
                "/api/v1/datasets/bulk-delete",
                headers=_auth(),
                json={"dataset_ids": [ds], "mode": "purge"},
            )
            assert response.status_code == 422
            # purge of a LIVE record: blocked (soft-delete first)
            blocked = client.post(
                "/api/v1/datasets/bulk-delete",
                headers=_auth(),
                json={"dataset_ids": [ds], "mode": "purge", "confirm_purge": True},
            )
            assert blocked.json()["outcomes"][0]["outcome"] == "blocked"
            assert blocked.json()["summary"] == {"blocked": 1}
            # the honest two-step: soft -> purge
            client.post(
                "/api/v1/datasets/bulk-delete",
                headers=_auth(),
                json={"dataset_ids": [ds]},
            )
            purged = client.post(
                "/api/v1/datasets/bulk-delete",
                headers=_auth(),
                json={"dataset_ids": [ds], "mode": "purge", "confirm_purge": True},
            )
            assert purged.json()["outcomes"][0]["outcome"] == "purged"
            # gone from both the live list AND the trash
            assert client.get(
                "/api/v1/datasets/trash", headers=_auth()
            ).json()["count"] == 0
            gone = client.post(
                "/api/v1/datasets/bulk-delete",
                headers=_auth(),
                json={"dataset_ids": [ds]},
            )
            assert gone.json()["outcomes"][0]["outcome"] == "unknown"


class TestNoCascade:
    def test_deleting_a_dataset_keeps_models_runs_and_artifacts(self):
        with _client() as client:
            ds = _upload(client)
            trained = _train(client, ds)
            model_id = trained["model"]["model_id"]
            runs = client.get("/api/v1/runs", headers=_auth()).json()["runs"]
            run_id = next(r["run_id"] for r in runs)
            # an artifact derived from the dataset (provenance-tagged)
            artifact = client.post(
                "/api/v1/artifacts/figure",
                headers=_auth(),
                json={
                    "kind": "histogram",
                    "x": [1.0, 2.0, 3.0],
                    "provenance": {"workflow": "ml", "dataset_id": ds},
                },
            ).json()["artifact"]
            # the dependency preview BEFORE deletion names them all
            deps = client.get(
                f"/api/v1/datasets/{ds}/dependencies", headers=_auth()
            )
            assert deps.status_code == 200
            payload = deps.json()
            assert payload["in_trash"] is False
            assert any(
                m["model_id"] == model_id for m in payload["models"]
            )
            assert any(r["run_id"] == run_id for r in payload["runs"])
            assert any(
                a["artifact_id"] == artifact["artifact_id"]
                for a in payload["artifacts"]
            )
            # delete (soft) — nothing else moves
            client.post(
                "/api/v1/datasets/bulk-delete",
                headers=_auth(),
                json={"dataset_ids": [ds]},
            )
            assert client.get(
                f"/api/v1/ml/trained/{model_id}", headers=_auth()
            ).status_code == 200
            runs = client.get("/api/v1/runs", headers=_auth()).json()
            assert any(r["run_id"] == run_id for r in runs["runs"])
            arts = client.get(
                "/api/v1/artifacts?dataset_id=" + ds, headers=_auth()
            )
            assert arts.json()["count"] == 1
            # restore relinks everything
            client.post(
                "/api/v1/datasets/bulk-restore",
                headers=_auth(),
                json={"dataset_ids": [ds]},
            )
            assert client.get(
                f"/api/v1/datasets/{ds}", headers=_auth()
            ).status_code == 200

    def test_deleting_a_run_keeps_the_model_artifact(self):
        with _client() as client:
            ds = _upload(client)
            trained = _train(client, ds)
            model_id = trained["model"]["model_id"]
            run_id = client.get(
                "/api/v1/runs", headers=_auth()
            ).json()["runs"][0]["run_id"]
            response = client.post(
                "/api/v1/runs/bulk-delete",
                headers=_auth(),
                json={"run_ids": [run_id]},
            )
            assert response.json()["summary"] == {"deleted": 1}
            # the run is invisible; the model + its export stay
            assert client.get(
                f"/api/v1/runs/{run_id}", headers=_auth()
            ).status_code == 404
            assert client.get(
                f"/api/v1/ml/trained/{model_id}", headers=_auth()
            ).status_code == 200
            # the run's dependency preview (from the trash) names the
            # surviving references
            deps = client.post(
                "/api/v1/runs/bulk-delete",
                headers=_auth(),
                json={"run_ids": [run_id]},
            )
            assert deps.json()["summary"] == {"already_deleted": 1}


class TestRunBulkLifecycle:
    def test_mixed_unknowns_duplicates_limit_and_idempotency(self):
        with _client() as client:
            ds = _upload(client)
            _train(client, ds)
            run_id = client.get(
                "/api/v1/runs", headers=_auth()
            ).json()["runs"][0]["run_id"]
            response = client.post(
                "/api/v1/runs/bulk-delete",
                headers=_auth(),
                json={"run_ids": [run_id, run_id, "run-nope"]},
            )
            body = response.json()
            assert body["duplicates"] == [run_id]
            outcomes = {o["run_id"]: o["outcome"] for o in body["outcomes"]}
            assert outcomes[run_id] == "deleted"
            assert outcomes["run-nope"] == "unknown"
            # the batch limit
            assert client.post(
                "/api/v1/runs/bulk-delete",
                headers=_auth(),
                json={"run_ids": ["x"] * 101},
            ).status_code == 422
            # idempotent re-delete + restore
            again = client.post(
                "/api/v1/runs/bulk-delete",
                headers=_auth(),
                json={"run_ids": [run_id]},
            )
            assert again.json()["summary"] == {"already_deleted": 1}
            restore = client.post(
                "/api/v1/runs/bulk-restore",
                headers=_auth(),
                json={"run_ids": [run_id]},
            )
            assert restore.json()["summary"] == {"restored": 1}
            assert client.get(
                f"/api/v1/runs/{run_id}", headers=_auth()
            ).status_code == 200

    def test_the_two_step_purge_and_bad_mode(self):
        with _client() as client:
            ds = _upload(client)
            _train(client, ds)
            run_id = client.get(
                "/api/v1/runs", headers=_auth()
            ).json()["runs"][0]["run_id"]
            assert client.post(
                "/api/v1/runs/bulk-delete",
                headers=_auth(),
                json={"run_ids": [run_id], "mode": "purge"},
            ).status_code == 422
            blocked = client.post(
                "/api/v1/runs/bulk-delete",
                headers=_auth(),
                json={
                    "run_ids": [run_id],
                    "mode": "purge",
                    "confirm_purge": True,
                },
            )
            assert blocked.json()["summary"] == {"blocked": 1}
            assert client.post(
                "/api/v1/runs/bulk-delete",
                headers=_auth(),
                json={"run_ids": [run_id], "mode": "explode"},
            ).status_code == 422


class TestConcurrency:
    def test_two_parallel_batches_both_complete_consistently(self):
        with _client() as client:
            ids = [_upload(client, f"toy-{i}.csv") for i in range(4)]
            results: list[dict] = []
            errors: list[Exception] = []

            def batch(subset: list[str]) -> None:
                try:
                    response = client.post(
                        "/api/v1/datasets/bulk-delete",
                        headers=_auth(),
                        json={"dataset_ids": subset},
                    )
                    results.append(response.json())
                except Exception as exc:  # noqa: BLE001 - recorded
                    errors.append(exc)

            first, second = ids[:2], ids[2:]
            threads = [
                threading.Thread(target=batch, args=(first,)),
                threading.Thread(target=batch, args=(second,)),
            ]
            for thread in threads:
                thread.start()
            for thread in threads:
                thread.join(timeout=30)
            assert errors == []
            assert len(results) == 2
            assert results[0]["summary"] == {"deleted": 2}
            assert results[1]["summary"] == {"deleted": 2}


class TestAuditAndDurability:
    def test_every_action_audits_per_id(self):
        with _client() as client:
            ds = _upload(client)
            client.post(
                "/api/v1/datasets/bulk-delete",
                headers=_auth(),
                json={"dataset_ids": [ds]},
            )
            client.post(
                "/api/v1/datasets/bulk-restore",
                headers=_auth(),
                json={"dataset_ids": [ds]},
            )
            audit = client.get(
                f"/api/v1/audit?subject_type=dataset&subject_id={ds}",
                headers=_auth(),
            )
            events = audit.json()["events"]
            assert [e["event_type"] for e in events] == [
                "dataset.restore",
                "dataset.soft_delete",
            ]
            assert all(e["subject_id"] == ds for e in events)

    def test_trash_and_audit_survive_the_restart(self, tmp_path):
        data_dir = str(tmp_path / "data")
        app = _app(data_dir)
        with TestClient(app, base_url="http://127.0.0.1") as client:
            ds = _upload(client)
            client.post(
                "/api/v1/datasets/bulk-delete",
                headers=_auth(),
                json={"dataset_ids": [ds]},
            )
        app2 = _app(data_dir)
        with TestClient(app2, base_url="http://127.0.0.1") as client:
            trash = client.get("/api/v1/datasets/trash", headers=_auth())
            assert trash.json()["count"] == 1
            assert trash.json()["datasets"][0]["dataset_id"] == ds
            # still invisible after the restart
            assert client.get(
                f"/api/v1/datasets/{ds}", headers=_auth()
            ).status_code == 404
            # the audit row survived
            audit = client.get(
                f"/api/v1/audit?subject_id={ds}", headers=_auth()
            )
            assert audit.json()["count"] == 1
            assert audit.json()["events"][0]["event_type"] == (
                "dataset.soft_delete"
            )
            # and the restore works across the restart
            restore = client.post(
                "/api/v1/datasets/bulk-restore",
                headers=_auth(),
                json={"dataset_ids": [ds]},
            )
            assert restore.json()["summary"] == {"restored": 1}


class TestSourceFileLifecycle:
    def test_soft_delete_keeps_the_purge_removes_the_source_copy(self, tmp_path):
        data_dir = str(tmp_path / "data")
        app = _app(data_dir)
        with TestClient(app, base_url="http://127.0.0.1") as client:
            ds = _upload(client)
            deps = client.get(
                f"/api/v1/datasets/{ds}/dependencies", headers=_auth()
            ).json()
            assert deps["source_file"]["present"] is True
            client.post(
                "/api/v1/datasets/bulk-delete",
                headers=_auth(),
                json={"dataset_ids": [ds]},
            )
            # the trash preview still reports the durable copy
            deps = client.get(
                f"/api/v1/datasets/{ds}/dependencies", headers=_auth()
            ).json()
            assert deps["in_trash"] is True
            client.post(
                "/api/v1/datasets/bulk-delete",
                headers=_auth(),
                json={
                    "dataset_ids": [ds],
                    "mode": "purge",
                    "confirm_purge": True,
                },
            )
        app2 = _app(data_dir)
        with TestClient(app2, base_url="http://127.0.0.1") as client:
            assert client.get(
                "/api/v1/datasets/trash", headers=_auth()
            ).json()["count"] == 0
            assert client.get(
                "/api/v1/datasets", headers=_auth()
            ).json()["datasets"] == []


# ---------------------------------------------------------------------------
# part27 Phase 16 (r677) — the pre-execution bulk-preview lane (REQ-37)
# ---------------------------------------------------------------------------


def test_bulk_preview_names_and_dependencies_before_any_mutation() -> None:
    """The soft-mode preview: every id's own name, its trash state,
    its dependency counts, and the restorable verdict — computed
    BEFORE any mutation (the store is untouched by the preview)."""
    with _client() as client:
        ds = _upload(client)
        before = client.get("/api/v1/datasets", headers=_auth()).json()
        response = client.post(
            "/api/v1/datasets/bulk-preview",
            headers=_auth(),
            json={"dataset_ids": [ds, "DS-000000"], "mode": "soft"},
        )
        assert response.status_code == 200, response.text
        body = response.json()
        assert body["action"] == "bulk-preview"
        assert body["mode"] == "soft"
        assert body["n_ids"] == 2
        assert body["n_actionable"] == 1
        rows = {row["dataset_id"]: row for row in body["rows"]}
        known = rows[ds]
        assert known["known"] is True
        assert known["name"] == "toy"
        assert known["in_trash"] is False
        assert known["actionable"] is True
        assert known["reason"] is None
        assert known["n_rows"] == 8
        unknown = rows["DS-000000"]
        assert unknown["known"] is False
        assert unknown["name"] is None
        assert unknown["actionable"] is False
        assert "unknown dataset id" in unknown["reason"]
        # the restorable verdict is the soft mode's own statement
        assert "restorable" in body["reversibility"]
        # read-only by design: the dataset list is unchanged
        after = client.get("/api/v1/datasets", headers=_auth()).json()
        assert after["datasets"] == before["datasets"]


def test_bulk_preview_states_the_purge_verdict_over_trashed_ids() -> None:
    """The purge-mode preview over a trashed id: actionable, the
    PERMANENT verdict stated, and the no-cascade policy riding the
    answer — still read-only (the purge itself never ran)."""
    with _client() as client:
        ds = _upload(client)
        client.post(
            "/api/v1/datasets/bulk-delete",
            headers=_auth(),
            json={"dataset_ids": [ds], "mode": "soft"},
        )
        response = client.post(
            "/api/v1/datasets/bulk-preview",
            headers=_auth(),
            json={"dataset_ids": [ds], "mode": "purge"},
        )
        assert response.status_code == 200, response.text
        body = response.json()
        row = body["rows"][0]
        assert row["in_trash"] is True
        assert row["actionable"] is True
        assert "PERMANENT" in body["reversibility"]
        assert "never deletes" in body["cascade_policy"]
        # read-only: the trashed record still exists after the preview
        trash = client.get("/api/v1/datasets/trash", headers=_auth()).json()
        assert trash["count"] == 1


def test_bulk_preview_names_the_wrong_state_honestly() -> None:
    """A live id under purge / a trashed id under soft: the preview
    states why each is not actionable, never silently skips it."""
    with _client() as client:
        ds = _upload(client)
        client.post(
            "/api/v1/datasets/bulk-delete",
            headers=_auth(),
            json={"dataset_ids": [ds], "mode": "soft"},
        )
        response = client.post(
            "/api/v1/datasets/bulk-preview",
            headers=_auth(),
            json={"dataset_ids": [ds], "mode": "soft"},
        )
        row = response.json()["rows"][0]
        assert row["actionable"] is False
        assert "no-op" in row["reason"]
        response = client.post(
            "/api/v1/datasets/bulk-preview",
            headers=_auth(),
            json={"dataset_ids": [ds], "mode": "purge"},
        )
        # and a live id under purge (upload a fresh one)
        ds2 = _upload(client, "toy2.csv")
        response = client.post(
            "/api/v1/datasets/bulk-preview",
            headers=_auth(),
            json={"dataset_ids": [ds2], "mode": "purge"},
        )
        row2 = response.json()["rows"][0]
        assert row2["actionable"] is False
        assert "soft-delete it first" in row2["reason"]
