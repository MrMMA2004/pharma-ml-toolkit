"""The part16 §15.2 (Phase 12) experiment-tracking lane — the API proof.

The directive's §15.2 checklist, made mechanical.  Every run the
training lane produces must be traceable back to the exact input and
configuration:

* **the completed run** — one first-class record joining: dataset
  identifiers, feature configuration, preprocessing pipeline,
  algorithm + toolkit version, hyperparameters (requested AND tuned),
  random seed, cross-validation configuration, evaluation metrics,
  environment information, model artifact reference, execution
  timestamps, and the job reference (:class:`TestCompletedRun`);
* **the failed run** — a doomed configuration is recorded with the
  typed error, the fit-only fields honestly absent
  (:class:`TestFailedRun`);
* **traceability** — the record's dataset block == the dataset's own
  view identity, the model artifact == the trained store's view, the
  job reference == the JobManager history row
  (:class:`TestLineageJoins`);
* **the query surface** — the lineage table (filters, newest first,
  validated status, bounded limit) and the 404
  (:class:`TestQuerySurface`);
* **durable mode** — the full §15.2 record survives a restart
  (MIGRATIONS v3, JSON-only rehydration — no pickles)
  (:class:`TestDurability`);
* **job mode** — the async lane records with its job id at both exits
  (:class:`TestJobMode`).
"""

from __future__ import annotations

import json
import math
import platform
import time

import pytest
from fastapi.testclient import TestClient

from pharmaml import __version__ as TOOLKIT_VERSION
from pharmaml.api import create_app

TEST_TOKEN = "test-session-token-0123456789"


@pytest.fixture()
def client():
    app = create_app(token=TEST_TOKEN)
    with TestClient(app, base_url="http://127.0.0.1") as tc:
        yield tc


def auth_headers():
    return {"X-Session-Token": TEST_TOKEN}


def _load_demo(client, sample_id: str = "walkthrough-classification") -> dict:
    r = client.post(
        f"/api/v1/samples/{sample_id}/load", headers=auth_headers()
    )
    assert r.status_code == 200, r.text
    return r.json()["dataset"]


def _train_sync(client, dataset_id, **overrides):
    payload = {
        "dataset_id": dataset_id,
        "model": "logistic_regression",
        "task": "classification",
        "tune": False,
        "cv": 2,
        "n_jobs": 1,
        "mode": "sync",
    }
    payload.update(overrides)
    r = client.post(
        "/api/v1/ml/train", headers=auth_headers(), json=payload
    )
    assert r.status_code == 200, r.text
    return r.json()


def _runs(client, **params):
    r = client.get("/api/v1/runs", headers=auth_headers(), params=params)
    assert r.status_code == 200, r.text
    return r.json()


def _run(client, run_id):
    return client.get(f"/api/v1/runs/{run_id}", headers=auth_headers())


class TestCompletedRun:
    """The §15.2 checklist — one record, every field, honestly sourced."""

    def test_training_records_a_completed_run(self, client):
        dataset = _load_demo(client)
        # the tuned lane: the evaluation block carries real CV metrics
        # (tune=False fits once and reports None — the honest absent)
        _train_sync(client, dataset["dataset_id"], tune=True)
        listing = _runs(client)
        assert listing["count"] >= 1, "no run recorded for a sync train"
        summary = listing["runs"][0]
        assert summary["family"] == "ml.train"
        assert summary["status"] == "completed"
        assert summary["mode"] == "sync"
        assert summary["model_name"] == "logistic_regression"
        assert summary["dataset_id"] == dataset["dataset_id"]
        assert summary["metric"] is not None

    def test_the_full_record_carries_the_1512_checklist(self, client):
        dataset = _load_demo(client)
        model = _train_sync(client, dataset["dataset_id"])["model"]
        record = _run(client, _runs(client)["runs"][0]["run_id"]).json()
        # dataset identifiers and versions
        assert record["dataset"]["dataset_id"] == dataset["dataset_id"]
        assert record["dataset"]["name"] == dataset["name"]
        assert record["dataset"]["source_filename"] == (
            dataset["source_filename"]
        )
        assert record["dataset"]["shape"] == dataset["shape"]
        assert record["dataset"]["target"] == dataset["target"]
        # feature configuration
        assert record["feature_configuration"]["feature_names"] == (
            dataset["feature_names"]
        )
        assert record["feature_configuration"]["n_features"] == (
            dataset["n_features"]
        )
        # preprocessing pipeline
        assert record["preprocessing"]["enabled"] is True
        assert "imputation" in record["preprocessing"]["pipeline"]
        # algorithm and version
        assert record["algorithm"]["name"] == "logistic_regression"
        assert record["algorithm"]["toolkit_version"] == TOOLKIT_VERSION
        # hyperparameters (requested + tuned + best)
        assert record["hyperparameters"]["tuned"] is False
        assert record["hyperparameters"]["best_params"] == (
            model["best_params"]
        )
        # random seed
        assert record["random_seed"] == 42
        # cross-validation configuration
        cv = record["cross_validation"]
        assert cv["cv_folds"] == 2
        assert cv["n_jobs_requested"] == 1
        assert cv["n_jobs_effective"] >= 1
        assert cv["parallelism_advisory"] is not None
        # evaluation metrics
        assert record["evaluation"]["cv_mean"] == model["cv_mean"]
        assert record["evaluation"]["cv_scores"] == model["cv_scores"]
        assert record["evaluation"]["primary_metric"] is not None
        # environment information
        env = record["environment"]
        assert env["toolkit"] == TOOLKIT_VERSION
        assert env["python"]
        assert "numpy" in env["packages"]
        # model artifact reference
        assert record["model_artifact"]["model_id"] == model["model_id"]
        assert record["model_artifact"]["fetch"] == (
            f"GET /api/v1/ml/trained/{model['model_id']}"
        )
        # execution timestamps
        assert record["started_at"] <= record["completed_at"]
        # the schema pin
        assert record["schema"] == "pharmaml-experiment-run/1"

    def test_requested_hyperparameters_and_seed_are_recorded(self, client):
        dataset = _load_demo(client)
        _train_sync(
            client,
            dataset["dataset_id"],
            random_state=7,
            model_params={"C": 0.5},
        )
        record = _run(client, _runs(client)["runs"][0]["run_id"]).json()
        assert record["random_seed"] == 7
        assert record["hyperparameters"]["requested"] == {"C": 0.5}


class TestFailedRun:
    """A doomed configuration is scientific information — record it."""

    def test_a_failed_fit_records_the_run_with_the_error(self, client):
        dataset = _load_demo(client)
        # sync mode: the raw estimator error propagates to the caller
        # (the route maps only typed client-input errors to 422); the
        # run record is the durable trace of what the caller saw.
        with pytest.raises(ValueError):
            client.post(
                "/api/v1/ml/train",
                headers=auth_headers(),
                json={
                    "dataset_id": dataset["dataset_id"],
                    "model": "random_forest",
                    "task": "classification",
                    "tune": False,
                    "cv": 2,
                    "n_jobs": 1,
                    "mode": "sync",
                    # sklearn refuses n_estimators <= 0 mid-fit
                    "model_params": {"n_estimators": 0},
                },
            )
        failed = _runs(client, status="failed")["runs"]
        assert failed, "the failed fit recorded no run"
        record = _run(client, failed[0]["run_id"]).json()
        assert record["status"] == "failed"
        assert record["error"]
        assert record["algorithm"]["name"] == "random_forest"
        assert record["model_artifact"] is None  # never invented
        assert record["evaluation"]["cv_mean"] is None
        assert record["hyperparameters"]["requested"] == {
            "n_estimators": 0
        }

    def test_the_pre_submit_client_errors_record_nothing(self, client):
        # an unknown model is refused BEFORE the run (a client error,
        # not a scientific computation)
        r = client.post(
            "/api/v1/ml/train",
            headers=auth_headers(),
            json={"dataset_id": "ds-none", "model": "not_a_model",
                  "mode": "sync"},
        )
        assert r.status_code == 404, r.text
        assert _runs(client)["count"] == 0


class TestLineageJoins:
    """Traceability: the record's blocks == the stores' own views."""

    def test_dataset_block_matches_the_dataset_view(self, client):
        dataset = _load_demo(client)
        _train_sync(client, dataset["dataset_id"])
        record = _run(client, _runs(client)["runs"][0]["run_id"]).json()
        r = client.get(
            f"/api/v1/datasets/{dataset['dataset_id']}",
            headers=auth_headers(),
        )
        assert r.status_code == 200
        live = r.json()
        assert record["dataset"]["dataset_id"] == live["dataset_id"]
        assert record["dataset"]["shape"] == live["shape"]
        assert record["dataset"]["target"] == live["target"]

    def test_model_artifact_reference_resolves(self, client):
        dataset = _load_demo(client)
        model = _train_sync(client, dataset["dataset_id"])["model"]
        record = _run(client, _runs(client)["runs"][0]["run_id"]).json()
        r = client.get(
            f"/api/v1/ml/trained/{record['model_artifact']['model_id']}",
            headers=auth_headers(),
        )
        assert r.status_code == 200, r.text
        assert r.json()["model_id"] == model["model_id"]


class TestQuerySurface:
    """The lineage table: filters, ordering, validation, 404."""

    def test_filters_by_dataset_model_and_status(self, client):
        first = _load_demo(client)  # walkthrough-classification
        _train_sync(client, first["dataset_id"])
        second = _load_demo(client, "qsar-regression")
        _train_sync(
            client, second["dataset_id"], model="ridge", task="regression"
        )
        by_dataset = _runs(client, dataset_id=second["dataset_id"])
        assert by_dataset["count"] == 1
        assert by_dataset["runs"][0]["model_name"] == "ridge"
        by_model = _runs(client, model="ridge")
        assert by_model["count"] == 1
        by_status = _runs(client, status="completed")
        assert by_status["count"] == 2
        by_family = _runs(client, family="ml.train")
        assert by_family["count"] == 2

    def test_the_listing_is_newest_first_and_bounded(self, client):
        dataset = _load_demo(client)
        _train_sync(client, dataset["dataset_id"])
        _train_sync(client, dataset["dataset_id"])
        listing = _runs(client)
        stamps = [r["created_at"] for r in listing["runs"]]
        assert stamps == sorted(stamps, reverse=True)
        bounded = _runs(client, limit=1)
        assert bounded["count"] == 1 and len(bounded["runs"]) == 1

    def test_the_status_filter_is_validated(self, client):
        r = client.get(
            "/api/v1/runs", headers=auth_headers(), params={"status": "bogus"}
        )
        assert r.status_code == 422, r.text

    def test_unknown_run_is_a_404(self, client):
        r = _run(client, "run-none")
        assert r.status_code == 404, r.text


class TestJobMode:
    """The async lane records with its job id at both exits."""

    def test_job_mode_records_the_job_reference(self, client):
        dataset = _load_demo(client)
        r = client.post(
            "/api/v1/ml/train",
            headers=auth_headers(),
            json={
                "dataset_id": dataset["dataset_id"],
                "model": "logistic_regression",
                "task": "classification",
                "tune": False,
                "cv": 2,
                "n_jobs": 1,
                "mode": "job",
            },
        )
        assert r.status_code == 200, r.text
        job_id = r.json()["job"]["job_id"]
        for _ in range(120):
            jr = client.get(
                f"/api/v1/jobs/{job_id}", headers=auth_headers()
            )
            if jr.status_code == 200 and jr.json()["state"] == "COMPLETED":
                break
            time.sleep(0.25)
        else:
            pytest.fail("the training job never completed")
        record = _run(client, _runs(client)["runs"][0]["run_id"]).json()
        assert record["job_id"] == job_id
        assert record["logs"]["history"] == f"GET /api/v1/jobs/{job_id}"
        assert record["mode"] == "job"

    def test_job_mode_failure_records_the_failed_run(self, client):
        dataset = _load_demo(client)
        r = client.post(
            "/api/v1/ml/train",
            headers=auth_headers(),
            json={
                "dataset_id": dataset["dataset_id"],
                "model": "random_forest",
                "task": "classification",
                "tune": False,
                "cv": 2,
                "n_jobs": 1,
                "mode": "job",
                "model_params": {"n_estimators": 0},
            },
        )
        assert r.status_code == 200, r.text
        job_id = r.json()["job"]["job_id"]
        for _ in range(120):
            jr = client.get(
                f"/api/v1/jobs/{job_id}", headers=auth_headers()
            )
            if jr.status_code == 200 and jr.json()["state"] == "FAILED":
                break
            time.sleep(0.25)
        else:
            pytest.fail("the doomed job never failed")
        failed = _runs(client, status="failed")["runs"]
        assert failed, "the failed job mode run recorded no run"
        assert failed[0]["job_id"] == job_id
        assert failed[0]["error"]


class TestDurability:
    """The §15.2 record survives a restart (MIGRATIONS v3)."""

    def test_the_full_record_rehydrates_after_restart(self, tmp_path):
        app = create_app(token=TEST_TOKEN, data_dir=tmp_path)
        with TestClient(app, base_url="http://127.0.0.1") as first:
            dataset = _load_demo(first)
            _train_sync(first, dataset["dataset_id"])
            run_id = _runs(first)["runs"][0]["run_id"]
        app2 = create_app(token=TEST_TOKEN, data_dir=tmp_path)
        with TestClient(app2, base_url="http://127.0.0.1") as second:
            listing = _runs(second)
            assert listing["count"] == 1
            record = _run(second, run_id).json()
            assert record["dataset"]["dataset_id"] == dataset["dataset_id"]
            assert record["algorithm"]["toolkit_version"] == TOOLKIT_VERSION
            assert record["model_artifact"]["model_id"]
            assert record["schema"] == "pharmaml-experiment-run/1"

    def test_failed_runs_survive_the_restart_too(self, tmp_path):
        app = create_app(token=TEST_TOKEN, data_dir=tmp_path)
        with TestClient(app, base_url="http://127.0.0.1") as first:
            dataset = _load_demo(first)
            with pytest.raises(ValueError):
                first.post(
                    "/api/v1/ml/train",
                    headers=auth_headers(),
                    json={
                        "dataset_id": dataset["dataset_id"],
                        "model": "random_forest",
                        "task": "classification",
                        "tune": False,
                        "cv": 2,
                        "n_jobs": 1,
                        "mode": "sync",
                        "model_params": {"n_estimators": 0},
                    },
                )
        app2 = create_app(token=TEST_TOKEN, data_dir=tmp_path)
        with TestClient(app2, base_url="http://127.0.0.1") as second:
            failed = _runs(second, status="failed")["runs"]
            assert failed
            assert failed[0]["status"] == "failed"
            assert failed[0]["error"]


class TestMLCrossValidationProvenance:
    """The ML GridSearchCV path records the exact folds and scorer used."""

    def test_tuned_run_records_exact_fold_and_input_fingerprints(self, client):
        dataset = _load_demo(client)
        _train_sync(client, dataset["dataset_id"], tune=True)
        run_id = _runs(client)["runs"][0]["run_id"]
        record = _run(client, run_id).json()
        cv = record["cross_validation"]
        protocol = cv["protocol"]
        assert record["evaluation"]["cv_executed"] is True
        assert record["evaluation"]["cv_metric"] == "roc_auc_ovo"
        assert record["evaluation"]["cv_metric_contract"] == (
            "pharmaml-ml-grid-cv/1"
        )
        assert len(cv["split_fingerprint"]) == 64
        assert len(cv["fold_index_fingerprints"]) == cv["cv_folds"]
        assert protocol["feature_order_sha256"] == (
            record["feature_configuration"]["feature_order_sha256"]
        )
        assert len(protocol["target_order_sha256"]) == 64
        assert len(cv["training_row_indices_sha256"]) == 64
        assert protocol["source_rows"] == dataset["shape"][0]
        assert protocol["training_rows"] == dataset["shape"][0]
        assert all(
            len(fold["train_indices_sha256"]) == 64
            and len(fold["validation_indices_sha256"]) == 64
            for fold in cv["fold_index_fingerprints"]
        )
        report = record["hyperparameters"]["hpo_report"]
        assert report["schema"] == "pharmaml-hpo-report/1"
        assert report["workflow_family"] == "classical_ml"
        assert report["search_algorithm"] == "grid_search_cv"
        assert report["objective_name"] == "roc_auc_ovo"
        assert report["metric_direction"] == "maximize"
        assert report["internal_objective_direction"] == "maximize"
        assert report["trial_value_direction"] == "maximize"
        assert report["score_role"] == "hyperparameter_selection"
        assert report["protocol"]["kind"] == "cross_validation"
        assert report["protocol"]["fold_count"] == cv["cv_folds"]
        assert report["protocol"]["validation_rows"] is None
        assert report["protocol"]["split_sha256"] == cv["split_fingerprint"]
        expected_candidates = math.prod(
            len(values) for values in record["hyperparameters"]["search_space"].values()
        )
        assert report["trial_counts"]["requested"] == expected_candidates
        assert (
            report["trial_counts"]["completed"] + report["trial_counts"]["failed"]
            == expected_candidates
        )
        assert report["best"]["score"] == pytest.approx(record["evaluation"]["cv_mean"])
        assert report["best"]["params"] == record["hyperparameters"]["best_params"]
        assert report["search_space"] == record["hyperparameters"]["search_space"]
        assert report["resume"]["exact_checkpoint_resume"] is False
        assert report["resume"]["resumed_trials"] == 0
        assert len(report["provenance"]["dataset_content_sha256"]) == 64
        assert report["provenance"]["source_dataset_sha256"] == dataset["sha256"]
        assert len(report["provenance"]["configuration_sha256"]) == 64
        assert len(report["provenance"]["implementation_sha256"]) == 64
        assert record["evaluation"]["selection_score"] == pytest.approx(report["best"]["score"])
        assert record["evaluation"]["score_role"] == "hyperparameter_selection"

    def test_fixed_fit_is_explicitly_not_a_cv_comparison_candidate(self, client):
        dataset = _load_demo(client)
        _train_sync(client, dataset["dataset_id"], tune=False)
        run_id = _runs(client)[ "runs" ][0]["run_id"]
        record = _run(client, run_id).json()
        assert record["evaluation"]["cv_executed"] is False
        assert record["cross_validation"]["split_fingerprint"] is None
        assert record["hyperparameters"]["hpo_report"] is None


class TestPart23ProvenanceCompleteness:
    """part23 §2.3 — the named CV strategy, the class distribution,
    and the echoed search space ride the §15.2 lineage record."""

    def test_cv_strategy_is_named(self, client):
        dataset = _load_demo(client)  # the classification walkthrough
        _train_sync(client, dataset["dataset_id"])
        record = _run(client, _runs(client)["runs"][0]["run_id"]).json()
        cv = record["cross_validation"]
        assert cv["cv_strategy"] == "StratifiedKFold"
        assert "unshuffled" in cv["cv_strategy_note"]

    def test_class_distribution_of_the_full_target(self, client):
        dataset = _load_demo(client)
        _train_sync(client, dataset["dataset_id"])
        record = _run(client, _runs(client)["runs"][0]["run_id"]).json()
        dist = record["evaluation"]["class_distribution"]
        assert dist, "classification must carry the class distribution"
        total = sum(entry["count"] for entry in dist)
        assert total == dataset["shape"][0]
        labels = [entry["label"] for entry in dist]
        assert labels == sorted(labels)

    def test_search_space_echoed_when_tuning(self, client):
        dataset = _load_demo(client)
        _train_sync(client, dataset["dataset_id"], tune=True)
        record = _run(client, _runs(client)["runs"][0]["run_id"]).json()
        space = record["hyperparameters"]["search_space"]
        assert space, "the tuned lane echoes the registry grid"
        assert all(isinstance(v, list) for v in space.values())

    def test_no_search_no_space(self, client):
        dataset = _load_demo(client)
        _train_sync(client, dataset["dataset_id"])
        record = _run(client, _runs(client)["runs"][0]["run_id"]).json()
        assert record["hyperparameters"]["search_space"] is None


# ---------------------------------------------------------------------------
# the part24 Batch-1 lanes: the G-9 environment card + the G-7 comparison


class TestEnvironmentCard:
    """G-9 — the environment card rebuilt FROM the stored record."""

    def test_card_is_derived_from_the_stored_record(self, client):
        dataset = _load_demo(client)
        _train_sync(client, dataset["dataset_id"])
        run_id = _runs(client)["runs"][0]["run_id"]
        record = _run(client, run_id).json()
        r = client.get(
            f"/api/v1/runs/{run_id}/environment-card",
            headers=auth_headers(),
        )
        assert r.status_code == 200, r.text
        card = r.json()["card"]
        # the schema tag and the provenance direction
        assert card["schema"] == "pharmaml-environment-card/1"
        assert card["source"] == "stored run record (not re-sampled)"
        # the card describes the RUN's environment, not the reader's
        assert card["app_version"] == record["environment"]["toolkit"]
        assert card["python"]["version"] == record["environment"]["python"]
        assert card["packages"] == record["environment"]["packages"]
        assert card["numeric_environment"] == (
            record["environment"]["numeric_environment"]
        )
        # the seed and the hashed config echo ride the record
        assert card["seed"] == record["random_seed"]
        assert card["config_hash"]
        # the blocks the stored snapshot predates stay honestly null
        assert card["gpu"] is None
        assert card["cpu"] is None
        assert "null" in card["derived_nulls"]

    def test_card_config_hash_is_deterministic(self, client):
        dataset = _load_demo(client)
        _train_sync(client, dataset["dataset_id"])
        run_id = _runs(client)["runs"][0]["run_id"]
        first = client.get(
            f"/api/v1/runs/{run_id}/environment-card",
            headers=auth_headers(),
        ).json()["card"]["config_hash"]
        second = client.get(
            f"/api/v1/runs/{run_id}/environment-card",
            headers=auth_headers(),
        ).json()["card"]["config_hash"]
        assert first == second

    def test_unknown_run_card_404(self, client):
        r = client.get(
            "/api/v1/runs/run-nonexistent/environment-card",
            headers=auth_headers(),
        )
        assert r.status_code == 404


class TestRunComparison:
    """G-7 — the compatibility-gated cross-workflow comparison."""

    def test_two_runs_compare(self, client):
        dataset = _load_demo(client)
        _train_sync(client, dataset["dataset_id"], tune=True)
        _train_sync(client, dataset["dataset_id"], model="random_forest",
                    tune=True)
        runs = _runs(client, status="completed")["runs"]
        assert len(runs) >= 2
        ids = [runs[0]["run_id"], runs[1]["run_id"]]
        r = client.post(
            "/api/v1/runs/compare", headers=auth_headers(),
            json={"run_ids": ids},
        )
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["schema"] == "pharmaml-run-comparison/1"
        assert body["task"] == "classification"
        assert body["dataset_id"] == dataset["dataset_id"]
        assert body["dataset_shape"] == dataset["shape"]
        assert body["dataset_target"] == dataset["target"]
        assert body["primary_metric"] == (
            "roc_auc_ovo (balanced_accuracy without predict_proba)"
        )
        assert len(body["runs"]) == 2
        for row in body["runs"]:
            assert row["cv_mean"] is not None
            assert "random_seed" in row
            assert "model_name" in row
        assert body["best_run_id"] in ids
        assert "not prove" in body["notice"]

    def test_unknown_run_404(self, client):
        r = client.post(
            "/api/v1/runs/compare", headers=auth_headers(),
            json={"run_ids": ["run-nope", "run-nope2"]},
        )
        assert r.status_code == 404
        assert "run-nope" in r.json()["detail"]

    def test_single_run_is_422(self, client):
        r = client.post(
            "/api/v1/runs/compare", headers=auth_headers(),
            json={"run_ids": ["run-only-one"]},
        )
        assert r.status_code == 422

    def test_over_bound_is_422(self, client):
        r = client.post(
            "/api/v1/runs/compare", headers=auth_headers(),
            json={"run_ids": [f"run-{i}" for i in range(9)]},
        )
        assert r.status_code == 422

    def test_different_datasets_are_refused(self, client):
        first = _load_demo(client)  # walkthrough-classification
        second = _load_demo(client, "walkthrough-multiclass")
        _train_sync(client, first["dataset_id"], tune=True)
        _train_sync(client, second["dataset_id"], tune=True)
        runs = _runs(client, status="completed")["runs"]
        ids = [runs[0]["run_id"], runs[-1]["run_id"]]
        r = client.post(
            "/api/v1/runs/compare", headers=auth_headers(),
            json={"run_ids": ids},
        )
        # the typed rejection rides the honest-422 client-error handler
        assert r.status_code == 422
        assert "incomparable datasets" in r.json()["detail"]


class TestCompareRunRecordsUnit:
    """The comparison gate itself — every rejection dimension named."""

    @staticmethod
    def _record(**overrides):
        base = {
            "run_id": "run-a",
            "family": "ml.train",
            "status": "completed",
            "task": "classification",
            "dataset_id": "ds-1",
            "model_name": "logistic_regression",
            "mode": "sync",
            "random_seed": 42,
            "created_at": "2026-12-03T00:00:00+00:00",
            "dataset": {
                "sha256": "a" * 64,
                "shape": [100, 5],
                "target": "y",
            },
            "feature_configuration": {
                "feature_order_sha256": "b" * 64,
            },
            "cross_validation": {
                "cv_folds": 2,
                "cv_executed": True,
                "split_fingerprint": "c" * 64,
                "training_row_indices_sha256": "d" * 64,
                "fold_index_fingerprints": [{}, {}],
                "protocol": {"target_order_sha256": "e" * 64},
            },
            "evaluation": {
                "primary_metric": "roc_auc_ovo (balanced_accuracy"
                " without predict_proba)",
                "cv_executed": True,
                "cv_metric": "roc_auc_ovo",
                "cv_metric_contract": "pharmaml-ml-grid-cv/1",
                "cv_metric_implementation": "roc_auc_ovo",
                "cv_metric_direction": "maximize",
                "cv_mean": 0.9,
                "cv_std": 0.02,
                "cv_scores": [0.9, 0.9],
            },
            "hyperparameters": {"tuned": False, "best_params": None},
            "preprocessing": {"pipeline": "none (raw features)"},
        }
        base.update(overrides)
        return base

    def test_two_compatible_records_compare(self):
        from pharmaml.api.runs import compare_run_records

        out = compare_run_records(
            [self._record(), self._record(run_id="run-b", cv_mean=0.95,
                                          created_at=(
                                              "2026-12-03T01:00:00+00:00"))]
        )
        assert out["best_run_id"] == "run-b"
        assert out["task"] == "classification"
        assert len(out["runs"]) == 2

    def test_failed_run_refused(self):
        from pharmaml.api.runs import compare_run_records
        from pharmaml.exceptions import DataValidationError

        with pytest.raises(DataValidationError, match="status"):
            compare_run_records([
                self._record(),
                self._record(run_id="run-f", status="failed"),
            ])

    def test_task_mismatch_refused(self):
        from pharmaml.api.runs import compare_run_records
        from pharmaml.exceptions import DataValidationError

        with pytest.raises(DataValidationError, match="task types"):
            compare_run_records([
                self._record(),
                self._record(run_id="run-r", task="regression"),
            ])

    def test_metric_mismatch_refused(self):
        from pharmaml.api.runs import compare_run_records
        from pharmaml.exceptions import DataValidationError

        with pytest.raises(DataValidationError, match="metric definitions"):
            compare_run_records([
                self._record(),
                self._record(run_id="run-m",
                             evaluation={
                                 **self._record()["evaluation"],
                                 "primary_metric": "neg_mse",
                             }),
            ])

    def test_dataset_mismatch_refused(self):
        from pharmaml.api.runs import compare_run_records
        from pharmaml.exceptions import DataValidationError

        with pytest.raises(DataValidationError, match="datasets"):
            compare_run_records([
                self._record(),
                self._record(run_id="run-d", dataset_id="ds-2"),
            ])

    def test_fingerprint_mismatch_refused(self):
        from pharmaml.api.runs import compare_run_records
        from pharmaml.exceptions import DataValidationError

        with pytest.raises(DataValidationError, match="fingerprint"):
            compare_run_records([
                self._record(),
                self._record(
                    run_id="run-f2",
                    dataset={
                        **self._record()["dataset"],
                        "shape": [100, 7],
                    },
                ),
            ])

    def test_family_mismatch_refused(self):
        from pharmaml.api.runs import compare_run_records
        from pharmaml.exceptions import DataValidationError

        with pytest.raises(DataValidationError, match="family"):
            compare_run_records([
                self._record(),
                self._record(run_id="run-x", family="amr.train"),
            ])

    def test_cv_split_mismatch_refused(self):
        from pharmaml.api.runs import compare_run_records
        from pharmaml.exceptions import DataValidationError

        with pytest.raises(DataValidationError, match="split fingerprints"):
            compare_run_records([
                self._record(),
                self._record(
                    run_id="run-s",
                    cross_validation={
                        **self._record()["cross_validation"],
                        "split_fingerprint": "f" * 64,
                    },
                ),
            ])

    def test_feature_order_mismatch_refused(self):
        from pharmaml.api.runs import compare_run_records
        from pharmaml.exceptions import DataValidationError

        with pytest.raises(DataValidationError, match="feature order"):
            compare_run_records([
                self._record(),
                self._record(
                    run_id="run-features",
                    feature_configuration={
                        "feature_order_sha256": "f" * 64,
                    },
                ),
            ])

    def test_fixed_fit_without_cv_is_refused(self):
        from pharmaml.api.runs import compare_run_records
        from pharmaml.exceptions import DataValidationError

        no_cv = self._record()
        no_cv["evaluation"]["cv_executed"] = False
        with pytest.raises(DataValidationError, match="no cross-validation"):
            compare_run_records([self._record(), no_cv])

    def test_single_record_refused(self):
        from pharmaml.api.runs import compare_run_records
        from pharmaml.exceptions import DataValidationError

        with pytest.raises(DataValidationError, match="at least 2"):
            compare_run_records([self._record()])


class TestEnvironmentCardBuilder:
    """The live G-9 builder — honest capability, zero secrets."""

    def test_card_schema_and_privacy(self):
        from pharmaml.ml.provenance import build_environment_card

        card = build_environment_card(seed=7, config={"model": "rf"})
        assert card["schema"] == "pharmaml-environment-card/1"
        assert card["app_version"] == TOOLKIT_VERSION
        assert card["seed"] == 7
        assert card["config_hash"]
        # the privacy rule: no hostname, no user paths, no env dump
        flat = json.dumps(card)
        assert "hostname" not in card["platform"]
        assert platform.node() not in flat
        for key in card["numeric_environment"]:
            assert "TOKEN" not in key.upper()
            assert "SECRET" not in key.upper()
            assert "KEY" not in key.upper()

    def test_config_hash_deterministic_and_canonical(self):
        from pharmaml.ml.provenance import config_hash

        assert config_hash({"a": 1, "b": [2, 3]}) == config_hash(
            {"b": [2, 3], "a": 1}
        )
        assert config_hash(None) == config_hash({})

    def test_gpu_block_is_observed_only(self):
        from pharmaml.ml.provenance import _gpu_capability

        gpu = _gpu_capability()
        # the venv ships CPU torch: available must be a real bool,
        # never a fabricated true
        assert gpu["available"] in (True, False, None)
        if gpu["available"] is False:
            assert gpu["device_name"] is None

    def test_card_from_environment_names_its_nulls(self):
        from pharmaml.ml.provenance import card_from_environment

        card = card_from_environment(
            {"toolkit": "1.2.278", "python": "3.12.0",
             "packages": {"numpy": "1.26.4"}, "numeric_environment": {}},
            seed=3,
            config={"a": 1},
            collected_at="2026-12-03T00:00:00+00:00",
        )
        assert card["app_version"] == "1.2.278"
        assert card["packages"] == {"numpy": "1.26.4"}
        assert card["gpu"] is None and card["cpu"] is None
        assert card["collected_at"] == "2026-12-03T00:00:00+00:00"
        assert "not re-sampled" in card["source"]
