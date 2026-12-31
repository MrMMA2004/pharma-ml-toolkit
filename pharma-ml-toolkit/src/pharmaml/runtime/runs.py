"""part16 §15.2 — experiment tracking / run lineage (the Phase-12 lane).

One first-class, queryable record per scientific computation, joining
the §15.2 reproducibility checklist in a single view: the dataset
identifier (the DatasetRecord's identifying fields), the feature
configuration, the preprocessing pipeline, the algorithm + toolkit
version, the hyperparameters (requested AND tuned), the random seed,
the cross-validation configuration, the evaluation metrics, the
environment snapshot, the model-artifact reference, the execution
timestamps, and the job reference whose JobManager history carries the
full stage/error log (``GET /api/v1/jobs/{job_id}``).

Integration rule (§8 — no parallel architecture): ML records are built
at the two points the ml.train route already holds every ingredient;
DL-CV records are built at the fold-CV adapter boundary from its
registered dataset view, fixed configuration, exact fold-index hashes
and evaluation output. Both use the same RunStore and ExperimentRunRecord
contract — no parallel registry and no re-derived dataset source.  The store follows the sibling-store
shape: a bounded in-memory registry (oldest-first evict) plus one
SQLite row per run in durable mode (MIGRATIONS v3), recovered on
startup.

Failed runs are recorded too: a doomed configuration is scientific
information ("do not re-run this"), and the record carries the typed
error the job surfaced.  Cancelled runs record their own status for
the same reason.
"""
from __future__ import annotations

import builtins
import hashlib
import json
import math
import threading
from datetime import datetime, timezone
from typing import Any

from pharmaml.exceptions import DataValidationError

from .stores import json_safe

__all__ = [
    "MAX_COMPARE_RUNS",
    "MAX_RUNS",
    "ExperimentRunRecord",
    "RunStore",
    "build_dl_cross_validation_run",
    "build_dl_hpo_run",
    "build_ml_train_failed_run",
    "build_ml_train_run",
    "compare_run_records",
]

#: Bounded in-memory registry (the sibling-store convention).
MAX_RUNS = 64

#: The comparison lane's per-request bound (part24 G-7) — a readable
#: table, not a dump.
MAX_COMPARE_RUNS = 8

#: The §15.2 preprocessing description — the fitted estimator embeds
#: the toolkit's ``build_preprocessor`` when ``preprocess`` is on.
_PREPROCESS_PIPELINE = (
    "median imputation -> StandardScaler (non-numeric columns: "
    "most_frequent imputation + one-hot encoding, handle_unknown=ignore)"
)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class ExperimentRunRecord:
    """One experiment run: the §15.2 checklist as a single lineage view."""

    def __init__(
        self,
        run_id: str,
        family: str,
        mode: str,
        status: str,
        job_id: str | None,
        dataset: dict[str, Any],
        feature_configuration: dict[str, Any],
        preprocessing: dict[str, Any],
        algorithm: dict[str, Any],
        hyperparameters: dict[str, Any],
        random_seed: int,
        cross_validation: dict[str, Any],
        evaluation: dict[str, Any],
        model_artifact: dict[str, Any] | None,
        environment: dict[str, Any],
        logs: dict[str, Any],
        started_at: str,
        completed_at: str,
        error: str | None = None,
        created_at: str | None = None,
        deleted_at: str | None = None,
    ) -> None:
        self.run_id = run_id
        self.family = family
        self.mode = mode
        self.status = status
        self.job_id = job_id
        self.dataset = dataset
        self.feature_configuration = feature_configuration
        self.preprocessing = preprocessing
        self.algorithm = algorithm
        self.hyperparameters = hyperparameters
        self.random_seed = random_seed
        self.cross_validation = cross_validation
        self.evaluation = evaluation
        self.model_artifact = model_artifact
        self.environment = environment
        self.logs = logs
        self.started_at = started_at
        self.completed_at = completed_at
        self.error = error
        self.created_at = created_at or _now_iso()
        # part25 Phase 9 — the soft-delete marker (``None`` = live,
        # an ISO timestamp = in the trash; the analysis-result
        # lifecycle mirrors the dataset lane).
        self.deleted_at = deleted_at

    def summary(self) -> dict[str, Any]:
        """The list-view projection (the lineage table's row)."""
        payload: dict[str, Any] = {
            "run_id": self.run_id,
            "family": self.family,
            "mode": self.mode,
            "status": self.status,
            "job_id": self.job_id,
            "dataset_id": self.dataset.get("dataset_id"),
            "dataset_name": self.dataset.get("name"),
            "model_name": self.algorithm.get("name"),
            "task": self.algorithm.get("task"),
            "metric": self.evaluation.get("cv_mean"),
            "cv_folds": self.cross_validation.get("cv_folds"),
            "selection_score": self.evaluation.get("selection_score"),
            "score_role": self.evaluation.get("score_role"),
            "random_seed": self.random_seed,
            "created_at": self.created_at,
            "started_at": self.started_at,
            "completed_at": self.completed_at,
            "deleted_at": self.deleted_at,
        }
        if self.error is not None:
            payload["error"] = self.error
        return payload

    def view(self) -> dict[str, Any]:
        """The full §15.2 record (the detail endpoint's payload)."""
        payload = self.summary()
        payload.update(
            {
                "dataset": self.dataset,
                "feature_configuration": self.feature_configuration,
                "preprocessing": self.preprocessing,
                "algorithm": self.algorithm,
                "hyperparameters": self.hyperparameters,
                "cross_validation": self.cross_validation,
                "evaluation": self.evaluation,
                "model_artifact": self.model_artifact,
                "environment": self.environment,
                "logs": self.logs,
                "schema": "pharmaml-experiment-run/1",
            }
        )
        return json_safe(payload)

    @classmethod
    def from_payload(cls, payload: dict[str, Any]) -> ExperimentRunRecord:
        """Rehydrate from the persisted full view (the durable lane's
        startup recovery — JSON only, nothing to unpickle)."""
        return cls(
            run_id=payload["run_id"],
            family=payload["family"],
            mode=payload["mode"],
            status=payload["status"],
            job_id=payload.get("job_id"),
            dataset=payload.get("dataset") or {},
            feature_configuration=payload.get("feature_configuration") or {},
            preprocessing=payload.get("preprocessing") or {},
            algorithm=payload.get("algorithm") or {},
            hyperparameters=payload.get("hyperparameters") or {},
            random_seed=int(payload.get("random_seed") or 0),
            cross_validation=payload.get("cross_validation") or {},
            evaluation=payload.get("evaluation") or {},
            model_artifact=payload.get("model_artifact"),
            environment=payload.get("environment") or {},
            logs=payload.get("logs") or {},
            started_at=payload.get("started_at") or payload["created_at"],
            completed_at=payload.get("completed_at") or payload["created_at"],
            error=payload.get("error"),
            created_at=payload.get("created_at"),
            deleted_at=payload.get("deleted_at"),
        )


def _dataset_lineage(dataset_view: dict[str, Any]) -> dict[str, Any]:
    """The dataset identifier block (§15.2 'dataset identifiers and
    versions') — the DatasetRecord's own identifying fields, no
    re-derivation."""
    return {
        "dataset_id": dataset_view.get("dataset_id"),
        "name": dataset_view.get("name"),
        "source_filename": dataset_view.get("source_filename"),
        "size_bytes": dataset_view.get("size_bytes"),
        "sha256": dataset_view.get("sha256"),
        "shape": dataset_view.get("shape"),
        "target": dataset_view.get("target"),
        "task": dataset_view.get("task"),
        "n_features": dataset_view.get("n_features"),
        "created_at": dataset_view.get("created_at"),
    }


def _feature_configuration(dataset_view: dict[str, Any]) -> dict[str, Any]:
    """The exact ordered model-input contract, with a stable digest."""
    feature_names = [
        str(name) for name in (dataset_view.get("feature_names") or [])
    ]
    digest = (
        hashlib.sha256(
            json.dumps(
                feature_names,
                ensure_ascii=False,
                separators=(",", ":"),
            ).encode("utf-8")
        ).hexdigest()
        if feature_names
        else None
    )
    return {
        "feature_names": feature_names or None,
        "n_features": dataset_view.get("n_features"),
        "target": dataset_view.get("target"),
        "feature_order_sha256": digest,
    }

def build_ml_train_run(
    *,
    mode: str,
    job_id: str | None,
    dataset_view: dict[str, Any],
    model_name: str,
    task: str,
    tune: bool,
    cv: int,
    n_jobs_requested: int,
    n_jobs_effective: int,
    parallelism_advisory: dict[str, Any] | None,
    preprocess: bool,
    random_state: int,
    model_params: dict[str, Any] | None,
    split: dict[str, Any] | None = None,
    training_result: Any,
    model_view: dict[str, Any],
    environment: dict[str, Any],
    toolkit_version: str,
    started_at: str,
    completed_at: str,
    class_distribution: list[dict[str, Any]] | None = None,
    search_space: dict[str, Any] | None = None,
    convergence: dict[str, Any] | None = None,
) -> ExperimentRunRecord:
    """The completed-run record, from the objects the route already built.

    ``split`` (ML-3) is the strategy-aware held-out carve block the
    train route computed before the fit — strategy, the two sides'
    row counts, the group census and the ``shared_groups`` verdict —
    riding the checklist's own cross-validation slot so the lineage
    states WHICH frame the cv scores were computed over.
    """
    cv_protocol = getattr(training_result, "cv_protocol", None)
    if cv_protocol is not None:
        cv_protocol = json_safe(cv_protocol)

    hpo_report: dict[str, Any] | None = None
    cv_mean = model_view.get("cv_mean")
    if (
        tune
        and cv_protocol
        and cv_protocol.get("hyperparameter_selection") is True
        and search_space
        and isinstance(cv_mean, (int, float))
        and math.isfinite(float(cv_mean))
    ):
        candidate_count = int(
            cv_protocol.get("hpo_candidate_count")
            or math.prod(
                len(values)
                for values in search_space.values()
                if isinstance(values, list) and values
            )
        )
        completed_candidates = int(
            cv_protocol.get("hpo_completed_candidates", candidate_count)
        )
        failed_candidates = cv_protocol.get("hpo_failed_candidates")
        if candidate_count > 0:
            config_payload = {
                "model_name": model_name,
                "task": task,
                "cv": cv,
                "random_state": random_state,
                "model_params": json_safe(dict(model_params or {})),
                "search_space": json_safe(search_space),
                "preprocess": bool(preprocess),
                "metric_contract": cv_protocol.get("metric_contract"),
                "metric_name": cv_protocol.get("metric_name"),
                "metric_direction": cv_protocol.get("metric_direction"),
            }
            config_sha = hashlib.sha256(json.dumps(
                config_payload,
                sort_keys=True,
                separators=(",", ":"),
                default=str,
            ).encode("utf-8")).hexdigest()
            fold_count = len(cv_protocol.get("fold_index_fingerprints", []))
            hpo_report = {
                "schema": "pharmaml-hpo-report/1",
                "workflow_family": "classical_ml",
                "search_algorithm": "grid_search_cv",
                "objective_name": str(cv_protocol.get("metric_name") or "scorer"),
                "metric_direction": str(cv_protocol.get("metric_direction") or "maximize"),
                "internal_objective_direction": "maximize",
                "trial_value_direction": "maximize",
                "score_role": "hyperparameter_selection",
                "protocol": {
                    "kind": "cross_validation",
                    "strategy": str(cv_protocol.get("cv_strategy") or "sklearn_cv"),
                    "training_rows": int(cv_protocol.get("training_rows") or 0),
                    "validation_rows": None,
                    "fold_count": fold_count,
                    "split_sha256": cv_protocol.get("split_fingerprint"),
                },
                "trial_counts": {
                    "requested": candidate_count,
                    "completed": completed_candidates,
                    "failed": failed_candidates,
                    "pruned": None,
                },
                "best": {
                    "params": json_safe(model_view.get("best_params") or {}),
                    "score": float(cv_mean),
                },
                "search_space": json_safe(search_space),
                "seed": int(random_state),
                "resume": {
                    "exact_checkpoint_resume": False,
                    "checkpoint_configured": False,
                    "resumed_trials": 0,
                    "checkpoint_identity_sha256": None,
                },
                "provenance": {
                    "source_dataset_sha256": dataset_view.get("sha256"),
                    "dataset_content_sha256": cv_protocol.get("dataset_content_sha256"),
                    "feature_order_sha256": cv_protocol.get("feature_order_sha256"),
                    "split_sha256": cv_protocol.get("split_fingerprint"),
                    "configuration_sha256": config_sha,
                    "implementation_sha256": cv_protocol.get("implementation_sha256"),
                },
                "limitations": [
                    "GridSearchCV selects the best parameter combination using the reported cross-validation score.",
                    "The selected CV score is subject to hyperparameter-selection bias and is not an independent holdout estimate.",
                    "The integer-cv sklearn splitter is unshuffled; random_state applies to the estimator, not to fold assignment.",
                ],
            }
    return ExperimentRunRecord(
        run_id=f"run-{uuid_hex12()}",
        family="ml.train",
        mode=mode,
        status="completed",
        job_id=job_id,
        dataset=_dataset_lineage(dataset_view),
        feature_configuration=_feature_configuration(dataset_view),
        preprocessing={
            "enabled": bool(preprocess),
            "pipeline": _PREPROCESS_PIPELINE if preprocess else "none (raw features)",
        },
        algorithm={
            "name": model_name,
            "task": task,
            "toolkit_version": toolkit_version,
            "convergence": convergence,
        },
        hyperparameters={
            "requested": dict(model_params or {}),
            "tuned": bool(tune),
            "best_params": model_view.get("best_params"),
            # part23 §2.3 — the searched space echoed explicitly (the
            # registry default grid minus the user-pinned slots), or
            # the honest null when no search ran
            "search_space": search_space,
            "hpo_report": hpo_report,
        },
        random_seed=random_state,
        cross_validation={
            "cv_folds": (
                len(cv_protocol.get("fold_index_fingerprints", []))
                if cv_protocol else cv
            ),
            "tuning": bool(tune),
            "cv_executed": cv_protocol is not None,
            "protocol": cv_protocol,
            "split_fingerprint": (
                cv_protocol.get("split_fingerprint") if cv_protocol else None
            ),
            "fold_index_fingerprints": (
                cv_protocol.get("fold_index_fingerprints")
                if cv_protocol else None
            ),
            "training_row_indices_sha256": (
                cv_protocol.get("training_row_indices_sha256")
                if cv_protocol else None
            ),
            # part23 §2.3 — the strategy NAMED: sklearn's integer-cv
            # default for the task (StratifiedKFold over the class
            # labels for classifiers, plain KFold otherwise),
            # unshuffled, seeded by random_state above
            "cv_strategy": (
                "StratifiedKFold" if task == "classification" else "KFold"
            ),
            "cv_strategy_note": (
                "sklearn's integer-cv default for this task "
                "(unshuffled; the seed above applies to the estimator)"
            ),
            "n_jobs_requested": n_jobs_requested,
            "n_jobs_effective": n_jobs_effective,
            "parallelism_advisory": parallelism_advisory,
            "split": split,
        },
        evaluation={
            "cv_scores": model_view.get("cv_scores"),
            "cv_mean": model_view.get("cv_mean"),
            "cv_std": model_view.get("cv_std"),
            "primary_metric": training_result_primary_metric(task),
            "cv_executed": cv_protocol is not None,
            "cv_metric": (
                cv_protocol.get("metric_name") if cv_protocol else None
            ),
            "cv_metric_contract": (
                cv_protocol.get("metric_contract") if cv_protocol else None
            ),
            "cv_metric_implementation": (
                cv_protocol.get("metric_implementation")
                if cv_protocol else None
            ),
            "cv_metric_direction": (
                cv_protocol.get("metric_direction") if cv_protocol else None
            ),
            "selection_score": (
                float(cv_mean)
                if hpo_report is not None and isinstance(cv_mean, (int, float))
                else None
            ),
            "score_role": (
                "hyperparameter_selection" if hpo_report is not None else None
            ),
            "metric_name": (
                cv_protocol.get("metric_name")
                if cv_protocol is not None and hpo_report is not None
                else None
            ),
            "metric_direction": (
                cv_protocol.get("metric_direction")
                if cv_protocol is not None and hpo_report is not None
                else None
            ),
            # part23 §2.3 — the FULL target's class distribution (the
            # frame the fit actually saw, computed by the route from
            # the very y it passed to train_model), classification
            # only — the honest null for regression
            "class_distribution": class_distribution,
        },
        model_artifact={
            "model_id": model_view.get("model_id"),
            "name": model_view.get("name"),
            "task": model_view.get("task"),
            "n_train_rows": model_view.get("n_train_rows"),
            "fit_seconds": model_view.get("fit_seconds"),
            "created_at": model_view.get("created_at"),
            "fetch": f"GET /api/v1/ml/trained/{model_view.get('model_id')}",
        },
        environment=environment,
        logs={
            "job_id": job_id,
            "stage": "completed",
            "history": (
                f"GET /api/v1/jobs/{job_id}"
                if job_id
                else "sync mode (no job history)"
            ),
        },
        started_at=started_at,
        completed_at=completed_at,
    )


def build_ml_train_failed_run(
    *,
    mode: str,
    job_id: str | None,
    dataset_view: dict[str, Any],
    model_name: str,
    task: str,
    tune: bool,
    cv: int,
    n_jobs_requested: int,
    preprocess: bool,
    random_state: int,
    model_params: dict[str, Any] | None,
    split: dict[str, Any] | None = None,
    environment: dict[str, Any],
    toolkit_version: str,
    started_at: str,
    completed_at: str,
    error: str,
    status: str = "failed",
) -> ExperimentRunRecord:
    """The failed/cancelled-run record — the config that did not land.

    Everything the §15.2 checklist can state pre-fit is recorded so a
    doomed configuration is traceable and avoidable; the fields only
    knowable after a successful fit stay absent (never invented).
    ``split`` (ML-3) carries the carve as it stood: the computed block
    when the carve ran and the fit failed, or the requested echo plus
    its ``error`` when the carve itself was refused.
    """
    return ExperimentRunRecord(
        run_id=f"run-{uuid_hex12()}",
        family="ml.train",
        mode=mode,
        status=status,
        job_id=job_id,
        dataset=_dataset_lineage(dataset_view),
        feature_configuration=_feature_configuration(dataset_view),
        preprocessing={
            "enabled": bool(preprocess),
            "pipeline": _PREPROCESS_PIPELINE if preprocess else "none (raw features)",
        },
        algorithm={
            "name": model_name,
            "task": task,
            "toolkit_version": toolkit_version,
            "convergence": None,
        },
        hyperparameters={
            "requested": dict(model_params or {}),
            "tuned": bool(tune),
            "best_params": None,
        },
        random_seed=random_state,
        cross_validation={
            "cv_folds": cv,
            "tuning": bool(tune),
            "n_jobs_requested": n_jobs_requested,
            "n_jobs_effective": None,
            "parallelism_advisory": None,
            "split": split,
        },
        evaluation={
            "cv_scores": None,
            "cv_mean": None,
            "cv_std": None,
            "primary_metric": None,
        },
        model_artifact=None,
        environment=environment,
        logs={
            "job_id": job_id,
            "stage": status,
            "history": (
                f"GET /api/v1/jobs/{job_id}"
                if job_id
                else "sync mode (no job history)"
            ),
        },
        started_at=started_at,
        completed_at=completed_at,
        error=error,
    )


def build_ml_cross_validation_run(
    *,
    mode: str,
    job_id: str | None,
    dataset_view: dict[str, Any],
    model_name: str,
    task: str,
    model_params: dict[str, Any] | None,
    preprocess: bool,
    folds: int,
    strategy: str,
    random_seed: int,
    result: dict[str, Any] | None,
    environment: dict[str, Any],
    toolkit_version: str,
    started_at: str,
    completed_at: str,
    status: str = "completed",
    error: str | None = None,
) -> ExperimentRunRecord:
    """Record fixed-configuration ML-CV alongside DL-CV in RunStore."""
    payload = result or {}
    protocol = payload.get("protocol") or {}
    metric_mean = payload.get("metric_mean") or {}
    metric_std = payload.get("metric_std") or {}
    fold_results = payload.get("fold_results") or []
    primary_metric = protocol.get("metric_name")
    legacy_primary_metric = (
        "roc_auc_ovo (balanced_accuracy without predict_proba)"
        if task == "classification"
        else "neg_root_mean_squared_error"
    )

    if status == "completed" and primary_metric:
        cv_scores = [
            float(row["metrics"][primary_metric])
            for row in fold_results
        ]
        cv_mean = (
            float(metric_mean[primary_metric])
            if primary_metric in metric_mean
            else None
        )
        cv_std = (
            float(metric_std[primary_metric])
            if primary_metric in metric_std
            else None
        )
    else:
        cv_scores = None
        cv_mean = None
        cv_std = None

    return ExperimentRunRecord(
        run_id=f"run-{uuid_hex12()}",
        family="ml.cross_validation",
        mode=mode,
        status=status,
        job_id=job_id,
        dataset=_dataset_lineage(dataset_view),
        feature_configuration=_feature_configuration(dataset_view),
        preprocessing={
            "enabled": bool(preprocess),
            "pipeline": (
                _PREPROCESS_PIPELINE
                if preprocess
                else "none (raw features)"
            ),
        },
        algorithm={
            "name": model_name,
            "task": task,
            "engine": "sklearn",
            "toolkit_version": toolkit_version,
            "convergence": None,
        },
        hyperparameters={
            "requested": json_safe(dict(model_params or {})),
            "tuned": False,
            "best_params": None,
        },
        random_seed=int(random_seed),
        cross_validation={
            "cv_folds": int(folds),
            "cv_strategy": strategy,
            "tuning": False,
            "protocol": json_safe(protocol),
            "cv_executed": status == "completed",
            "split_fingerprint": protocol.get("split_fingerprint"),
            "fold_index_fingerprints": protocol.get("fold_index_fingerprints"),
            "training_row_indices_sha256": protocol.get(
                "training_row_indices_sha256"
            ),
        },
        evaluation={
            "cv_scores": cv_scores,
            "cv_mean": cv_mean,
            "cv_std": cv_std,
            "primary_metric": legacy_primary_metric,
            "cv_executed": status == "completed",
            "cv_metric": primary_metric,
            "cv_metric_direction": protocol.get("metric_direction"),
            "cv_metric_implementation": protocol.get("metric_implementation"),
            "cv_metric_contract": protocol.get("metric_contract"),
            "metric_direction": protocol.get("metric_direction"),
            "metric_implementation": protocol.get("metric_implementation"),
            "metric_contract": protocol.get("metric_contract"),
            "metrics_mean": json_safe(metric_mean) if status == "completed" else None,
            "metrics_std": json_safe(metric_std) if status == "completed" else None,
        },
        model_artifact=None,
        environment=environment,
        logs={
            "job_id": job_id,
            "stage": status,
            "history": (
                f"GET /api/v1/jobs/{job_id}"
                if job_id
                else "sync mode (no job history)"
            ),
        },
        started_at=started_at,
        completed_at=completed_at,
        error=error,
    )


def build_dl_cross_validation_run(
    *,
    mode: str,
    job_id: str | None,
    dataset_view: dict[str, Any],
    network_name: str,
    task: str,
    hyperparams: dict[str, Any] | None,
    folds: int,
    strategy: str,
    random_seed: int,
    result: dict[str, Any] | None,
    environment: dict[str, Any],
    toolkit_version: str,
    started_at: str,
    completed_at: str,
    status: str = "completed",
    error: str | None = None,
) -> ExperimentRunRecord:
    """Record DL-CV in the same lineage store as ML training runs.

    Fold membership uses positional-index hashes tied to the dataset
    identity instead of storing potentially huge index arrays in SQLite.
    The metric contract stays family-specific until ML persists matching
    split fingerprints and metric semantics.
    """
    payload = result or {}
    protocol = payload.get("protocol") or {}
    metric_mean = payload.get("metric_mean") or {}
    metric_std = payload.get("metric_std") or {}
    fold_results = payload.get("fold_results") or []

    primary_metric = (
        "roc_auc_ovo"
        if task == "classification"
        else "neg_root_mean_squared_error"
    )
    legacy_primary_metric = (
        "roc_auc_ovo (balanced_accuracy without predict_proba)"
        if task == "classification"
        else "neg_root_mean_squared_error"
    )
    metric_direction = protocol.get("metric_direction", "maximize")
    metric_implementation = protocol.get("metric_implementation")
    metric_contract = protocol.get("metric_contract", "pharmaml-ml-grid-cv/1")

    if status == "completed":
        cv_scores = [float(row["metrics"][primary_metric]) for row in fold_results]
        cv_mean = (
            float(metric_mean[primary_metric])
            if primary_metric in metric_mean
            else None
        )
        cv_std = (
            float(metric_std[primary_metric])
            if primary_metric in metric_std
            else None
        )
    else:
        cv_scores = None
        cv_mean = None
        cv_std = None

    return ExperimentRunRecord(
        run_id=f"run-{uuid_hex12()}",
        family="dl.cross_validation",
        mode=mode,
        status=status,
        job_id=job_id,
        dataset=_dataset_lineage(dataset_view),
        feature_configuration=_feature_configuration(dataset_view),
        preprocessing={
            "enabled": True,
            "pipeline": (
                "estimator-owned feature/target standardization fitted "
                "inside each outer training fold"
            ),
        },
        algorithm={
            "name": network_name,
            "task": task,
            "engine": "torch",
            "toolkit_version": toolkit_version,
            "convergence": None,
        },
        hyperparameters={
            "requested": json_safe(dict(hyperparams or {})),
            "tuned": False,
        },
        random_seed=int(random_seed),
        cross_validation={
            "cv_folds": int(folds),
            "cv_strategy": strategy,
            "tuning": False,
            "protocol": json_safe(protocol),
            "cv_executed": status == "completed",
            "split_fingerprint": protocol.get("split_fingerprint"),
            "fold_index_fingerprints": protocol.get("fold_index_fingerprints"),
            "training_row_indices_sha256": protocol.get(
                "training_row_indices_sha256"
            ),
        },
        evaluation={
            "cv_scores": cv_scores,
            "cv_mean": cv_mean,
            "cv_std": cv_std,
            "primary_metric": legacy_primary_metric,
            "cv_executed": status == "completed",
            "cv_metric": primary_metric,
            "cv_metric_direction": metric_direction,
            "cv_metric_implementation": metric_implementation,
            "cv_metric_contract": metric_contract,
            "metric_direction": metric_direction,
            "metric_implementation": metric_implementation,
            "metric_contract": metric_contract,
            "metrics_mean": json_safe(metric_mean) if status == "completed" else None,
            "metrics_std": json_safe(metric_std) if status == "completed" else None,
        },
        model_artifact=None,
        environment=environment,
        logs={
            "job_id": job_id,
            "stage": status,
            "history": (
                f"GET /api/v1/jobs/{job_id}"
                if job_id
                else "sync mode (no job history)"
            ),
        },
        started_at=started_at,
        completed_at=completed_at,
        error=error,
    )


def build_dl_hpo_run(
    *,
    mode: str,
    job_id: str | None,
    dataset_view: dict[str, Any],
    network_name: str,
    task: str,
    hyperparams: dict[str, Any] | None,
    tune_report: dict[str, Any] | None,
    model_view: dict[str, Any] | None,
    random_seed: int,
    environment: dict[str, Any],
    toolkit_version: str,
    started_at: str,
    completed_at: str,
    status: str = "completed",
    error: str | None = None,
) -> ExperimentRunRecord:
    """Record tabular-DL HPO without disguising its objective holdout as CV."""
    report = (tune_report or {}).get("hpo_report")
    report = json_safe(report) if isinstance(report, dict) else None
    best_params = (tune_report or {}).get("best_params")
    best_score = (tune_report or {}).get("best_score")
    score_role = (tune_report or {}).get("score_role")

    artifact = None
    if model_view is not None:
        model_id = model_view.get("model_id")
        if model_id:
            artifact = {
                "model_id": model_id,
                "name": model_view.get("name", network_name),
                "task": model_view.get("task", task),
                "n_train_rows": model_view.get("n_train_rows"),
                "fit_seconds": model_view.get("fit_seconds"),
                "created_at": model_view.get("created_at"),
                "fetch": f"GET /api/v1/ml/trained/{model_id}",
            }

    protocol = (report or {}).get("protocol") or {}
    return ExperimentRunRecord(
        run_id=f"run-{uuid_hex12()}",
        family="dl.train",
        mode=mode,
        status=status,
        job_id=job_id,
        dataset=_dataset_lineage(dataset_view),
        feature_configuration=_feature_configuration(dataset_view),
        preprocessing={
            "enabled": True,
            "pipeline": (
                "tabular neural estimator-managed feature/target standardization; "
                "final refit uses all source rows"
            ),
        },
        algorithm={
            "name": network_name,
            "task": task,
            "engine": "torch",
            "toolkit_version": toolkit_version,
            "convergence": None,
        },
        hyperparameters={
            "requested": json_safe(dict(hyperparams or {})),
            "tuned": True,
            "best_params": (
                json_safe(best_params) if isinstance(best_params, dict) else None
            ),
            "hpo_report": report,
        },
        random_seed=int(random_seed),
        cross_validation={
            "cv_folds": None,
            "tuning": True,
            "n_jobs_requested": None,
            "n_jobs_effective": None,
            "parallelism_advisory": None,
            "cv_executed": False,
            "protocol": {
                "kind": "objective_holdout",
                "strategy": protocol.get("strategy", "seeded_random_holdout"),
                "split_sha256": protocol.get("split_sha256"),
            },
        },
        evaluation={
            "cv_scores": None,
            "cv_mean": None,
            "cv_std": None,
            "primary_metric": None,
            "cv_executed": False,
            "selection_score": (
                float(best_score)
                if isinstance(best_score, (int, float))
                else None
            ),
            "score_role": score_role,
            "metric_name": "estimator.score" if report is not None else None,
            "metric_direction": "maximize" if report is not None else None,
        },
        model_artifact=artifact,
        environment=environment,
        logs={
            "job_id": job_id,
            "stage": status,
            "history": (
                f"GET /api/v1/jobs/{job_id}"
                if job_id
                else "sync mode (no job history)"
            ),
        },
        started_at=started_at,
        completed_at=completed_at,
        error=error,
    )


def training_result_primary_metric(task: str) -> str:
    """The CV scorer the trainer used for this task (training.py pins it)."""
    if task == "classification":
        return "roc_auc_ovo (balanced_accuracy without predict_proba)"
    return "neg_root_mean_squared_error"


def compare_run_records(records: list[dict[str, Any]]) -> dict[str, Any]:
    """Compare only completed runs with identical dataset, features, scorer and CV folds.

    Dataset identity alone is insufficient: this gate also requires
    the exact source-data hash, ordered feature and target hashes, the
    same immutable outer-fold membership, and the same metric scorer.
    Legacy records and fixed fits without CV are refused rather than
    treated as comparable.
    """
    if len(records) < 2:
        raise DataValidationError(
            "cross-workflow comparison needs at least 2 runs "
            f"(got {len(records)})"
        )

    def require_signature(record: dict[str, Any]) -> dict[str, Any]:
        run_id = record.get("run_id")
        if record.get("status") != "completed":
            raise DataValidationError(
                f"cannot compare run {run_id}: status is "
                f"{record.get('status')!r}, only completed runs carry CV metrics"
            )
        family = record.get("family")
        if family not in {
            "ml.train",
            "ml.cross_validation",
            "dl.cross_validation",
        }:
            raise DataValidationError(
                f"cannot compare run {run_id}: family is {family!r}; "
                "only ML/DL cross-validation and ML train runs are supported"
            )
        evaluation = record.get("evaluation") or {}
        cross_validation = record.get("cross_validation") or {}
        protocol = cross_validation.get("protocol") or {}
        feature_configuration = record.get("feature_configuration") or {}
        dataset = record.get("dataset") or {}

        if evaluation.get("cv_executed") is not True:
            raise DataValidationError(
                f"cannot compare run {run_id}: no cross-validation was executed"
            )
        hyperparameter_selection = protocol.get(
            "hyperparameter_selection",
            family == "ml.train",
        )
        if family == "ml.train" and hyperparameter_selection is not True:
            raise DataValidationError(
                f"cannot compare run {run_id}: ML train CV lacks an explicit "
                "hyperparameter-selection protocol"
            )
        if family in {"ml.cross_validation", "dl.cross_validation"} and (
            hyperparameter_selection is not False
        ):
            raise DataValidationError(
                f"cannot compare run {run_id}: fixed-configuration CV must "
                "explicitly disable hyperparameter selection"
            )
        required = {
            "dataset SHA-256": dataset.get("sha256"),
            "feature-order SHA-256": feature_configuration.get(
                "feature_order_sha256"
            ),
            "target-order SHA-256": protocol.get("target_order_sha256"),
            "split fingerprint": cross_validation.get("split_fingerprint"),
            "training-row SHA-256": cross_validation.get(
                "training_row_indices_sha256"
            ),
            "metric contract": evaluation.get("cv_metric_contract"),
            "metric name": evaluation.get("cv_metric"),
            "metric implementation": evaluation.get(
                "cv_metric_implementation"
            ),
        }
        missing = [name for name, value in required.items() if not value]
        if missing:
            raise DataValidationError(
                f"cannot compare run {run_id}: incomplete CV provenance "
                f"({', '.join(missing)})"
            )
        hashes = [
            dataset.get("sha256"),
            feature_configuration.get("feature_order_sha256"),
            protocol.get("target_order_sha256"),
            cross_validation.get("split_fingerprint"),
            cross_validation.get("training_row_indices_sha256"),
        ]
        if any(
            not isinstance(value, str)
            or len(value) != 64
            or any(char not in "0123456789abcdef" for char in value.lower())
            for value in hashes
        ):
            raise DataValidationError(
                f"cannot compare run {run_id}: CV provenance contains an "
                "invalid SHA-256 digest"
            )
        cv_scores = evaluation.get("cv_scores")
        cv_mean = evaluation.get("cv_mean")
        cv_std = evaluation.get("cv_std")
        fold_count = cross_validation.get("cv_folds")
        fold_fingerprints = cross_validation.get("fold_index_fingerprints")
        if (
            not isinstance(fold_count, int)
            or fold_count < 2
            or not isinstance(fold_fingerprints, list)
            or len(fold_fingerprints) != fold_count
            or not isinstance(cv_scores, list)
            or len(cv_scores) != fold_count
            or not isinstance(cv_mean, (int, float))
            or not math.isfinite(float(cv_mean))
            or not isinstance(cv_std, (int, float))
            or not math.isfinite(float(cv_std))
            or any(
                not isinstance(score, (int, float))
                or not math.isfinite(float(score))
                for score in cv_scores
            )
        ):
            raise DataValidationError(
                f"cannot compare run {run_id}: CV metrics or fold provenance "
                "are missing, non-finite, or inconsistent"
            )
        return {
            "run_id": run_id,
            "family": family,
            "hyperparameter_selection": hyperparameter_selection,
            "task": record.get("task"),
            "primary_metric": evaluation.get("primary_metric"),
            "cv_metric": evaluation.get("cv_metric"),
            "metric_contract": evaluation.get("cv_metric_contract"),
            "metric_implementation": evaluation.get(
                "cv_metric_implementation"
            ),
            "metric_direction": evaluation.get("cv_metric_direction"),
            "dataset_id": record.get("dataset_id"),
            "dataset_sha256": dataset.get("sha256"),
            "shape": dataset.get("shape"),
            "target": dataset.get("target"),
            "feature_order_sha256": feature_configuration.get(
                "feature_order_sha256"
            ),
            "target_order_sha256": protocol.get("target_order_sha256"),
            "split_fingerprint": cross_validation.get("split_fingerprint"),
            "training_row_indices_sha256": cross_validation.get(
                "training_row_indices_sha256"
            ),
            "cv_folds": fold_count,
        }

    signatures = [require_signature(record) for record in records]
    first = signatures[0]
    for signature in signatures[1:]:
        run_id = signature["run_id"]
        if (
            signature["hyperparameter_selection"]
            != first["hyperparameter_selection"]
        ):
            raise DataValidationError(
                f"incomparable hyperparameter-selection policies for run {run_id}"
            )
        if signature["task"] != first["task"]:
            raise DataValidationError(
                f"incomparable task types: {first['task']!r} vs "
                f"{signature['task']!r} (run {run_id})"
            )
        if signature["primary_metric"] != first["primary_metric"]:
            raise DataValidationError(
                f"incomparable metric definitions: "
                f"{first['primary_metric']!r} vs "
                f"{signature['primary_metric']!r} (run {run_id})"
            )
        if (
            signature["cv_metric"] != first["cv_metric"]
            or signature["metric_contract"] != first["metric_contract"]
            or signature["metric_implementation"]
            != first["metric_implementation"]
            or signature["metric_direction"] != first["metric_direction"]
        ):
            raise DataValidationError(
                f"incomparable metric implementations: "
                f"{first['cv_metric']!r} vs {signature['cv_metric']!r} "
                f"(run {run_id})"
            )
        if signature["dataset_id"] != first["dataset_id"]:
            raise DataValidationError(
                f"incomparable datasets: {first['dataset_id']!r} vs "
                f"{signature['dataset_id']!r} (run {run_id})"
            )
        if (
            signature["shape"] != first["shape"]
            or signature["target"] != first["target"]
            or signature["dataset_sha256"] != first["dataset_sha256"]
        ):
            raise DataValidationError(
                f"incomparable datasets (content fingerprint mismatch) for "
                f"run {run_id}: dataset SHA-256, shape, or target differs"
            )
        if signature["feature_order_sha256"] != first["feature_order_sha256"]:
            raise DataValidationError(
                f"incomparable feature order for run {run_id}"
            )
        if signature["target_order_sha256"] != first["target_order_sha256"]:
            raise DataValidationError(
                f"incomparable target vector for run {run_id}"
            )
        if (
            signature["split_fingerprint"] != first["split_fingerprint"]
            or signature["training_row_indices_sha256"]
            != first["training_row_indices_sha256"]
            or signature["cv_folds"] != first["cv_folds"]
        ):
            raise DataValidationError(
                f"incomparable CV split fingerprints for run {run_id}"
            )

    rows = []
    for record in records:
        evaluation = record.get("evaluation") or {}
        rows.append({
            "run_id": record.get("run_id"),
            "family": record.get("family"),
            "model_name": record.get("model_name") or (
                record.get("algorithm") or {}
            ).get("name"),
            "hyperparameter_selection": (
                (record.get("cross_validation") or {})
                .get("protocol", {})
                .get("hyperparameter_selection")
            ),
            "mode": record.get("mode"),
            "random_seed": record.get("random_seed"),
            "cv_mean": evaluation.get("cv_mean"),
            "cv_std": evaluation.get("cv_std"),
            "cv_scores": evaluation.get("cv_scores"),
            "cv_metric": evaluation.get("cv_metric"),
            "tuned": (record.get("hyperparameters") or {}).get("tuned"),
            "best_params": (record.get("hyperparameters") or {}).get(
                "best_params"
            ),
            "preprocessing": (record.get("preprocessing") or {}).get(
                "pipeline"
            ),
            "created_at": record.get("created_at"),
        })
    best = max(
        rows,
        key=lambda row: (row["cv_mean"], row["created_at"] or ""),
    )
    return {
        "schema": "pharmaml-run-comparison/1",
        "task": first["task"],
        "primary_metric": first["primary_metric"],
        "cv_metric": first["cv_metric"],
        "metric_contract": first["metric_contract"],
        "metric_semantics": (
            "higher is better; all compared runs used the same scorer "
            "implementation and exact held-out fold membership"
        ),
        "dataset_id": first["dataset_id"],
        "dataset_sha256": first["dataset_sha256"],
        "dataset_shape": first["shape"],
        "dataset_target": first["target"],
        "feature_order_sha256": first["feature_order_sha256"],
        "target_order_sha256": first["target_order_sha256"],
        "split_fingerprint": first["split_fingerprint"],
        "cv_folds": first["cv_folds"],
        "runs": rows,
        "best_run_id": best["run_id"],
        "notice": (
            "descriptive comparison only — these are cross-validation "
            "scores, not an untouched-test estimate; "
            "identical fold membership and metric semantics do not prove "
            "scientific superiority"
        ),
    }


def training_result_config(record: dict[str, Any]) -> dict[str, Any]:
    """The run's effective configuration echo (the G-9 card's hashed block)."""
    return {
        "family": record.get("family"),
        "mode": record.get("mode"),
        "task": record.get("task"),
        "model_name": record.get("model_name"),
        "preprocessing": record.get("preprocessing"),
        "hyperparameters": record.get("hyperparameters"),
        "random_seed": record.get("random_seed"),
        "cross_validation": {
            k: v
            for k, v in (record.get("cross_validation") or {}).items()
            if k != "split"  # the carve is data, not config
        },
        "feature_configuration": record.get("feature_configuration"),
    }


def uuid_hex12() -> str:
    import uuid

    return uuid.uuid4().hex[:12]


class RunStore:
    """Bounded registry of the session's experiment runs (the sibling shape).

    part25 Phase 9 adds the analysis-result lifecycle: ``soft_delete``
    (the lineage table + detail lane hide a trashed run — it is
    scientific history being retired, not retracted silently),
    ``restore`` and the two-step ``purge`` (a live run is never
    purged in one hop).  A purged run NEVER cascades: the model
    artifact it references stays in the artifact registry (the
    §15.2 lineage outlives the run — the ml route's own rule).
    """

    def __init__(
        self,
        persistence: Any | None = None,
        max_items: int = MAX_RUNS,
    ) -> None:
        self._max_items = max_items
        self._items: dict[str, ExperimentRunRecord] = {}
        self._persistence = persistence
        # the Phase-9 lifecycle lock (the dataset store's convention)
        self._lifecycle_lock = threading.RLock()

    def register(self, record: ExperimentRunRecord) -> None:
        with self._lifecycle_lock:
            self._items[record.run_id] = record
            if self._persistence is not None:
                self._persistence.record_run(record.view())
            self._evict_overflow()

    def _evict_overflow(self) -> None:
        """Live records evict oldest-first; the trash is bounded by
        the same cap (the dataset store's rule, mirrored)."""
        while len(self._items) > self._max_items:
            oldest_live = next(
                (
                    key
                    for key, rec in self._items.items()
                    if rec.deleted_at is None
                ),
                None,
            )
            if oldest_live is not None:
                victim = self._items.pop(oldest_live, None)
                if victim is not None and self._persistence is not None:
                    self._persistence.purge_run(oldest_live)
                continue
            oldest_trashed = next(
                (
                    key
                    for key, rec in self._items.items()
                    if rec.deleted_at is not None
                ),
                None,
            )
            if oldest_trashed is None:  # pragma: no cover - guard
                break
            self._purge_one(oldest_trashed)

    def _purge_one(self, run_id: str) -> None:
        """Permanent removal of the run row ONLY — never the model
        artifact, never the job history, never the dataset."""
        self._items.pop(run_id, None)
        if self._persistence is not None:
            self._persistence.purge_run(run_id)

    def get(self, run_id: str) -> dict[str, Any] | None:
        """The LIVE record only (a trashed run is invisible)."""
        record = self._items.get(run_id)
        if record is None or record.deleted_at is not None:
            return None
        return record.view()

    def get_any(self, run_id: str) -> dict[str, Any] | None:
        """Live OR trashed (the trash/restore/dependency lanes)."""
        record = self._items.get(run_id)
        return None if record is None else record.view()

    def list(
        self,
        family: str | None = None,
        dataset_id: str | None = None,
        model_name: str | None = None,
        status: str | None = None,
        limit: int = 100,
    ) -> list[dict[str, Any]]:
        views = [
            r.summary()
            for r in self._items.values()
            if r.deleted_at is None
        ]
        if family is not None:
            views = [v for v in views if v["family"] == family]
        if dataset_id is not None:
            views = [v for v in views if v["dataset_id"] == dataset_id]
        if model_name is not None:
            views = [v for v in views if v["model_name"] == model_name]
        if status is not None:
            views = [v for v in views if v["status"] == status]
        views = sorted(views, key=lambda v: (v["created_at"], v["run_id"]))
        return list(reversed(views))[: int(limit)]

    def list_trash(self) -> builtins.list[dict[str, Any]]:
        """The trashed analysis results (newest-deleted first)."""
        views = [
            r.summary()
            for r in self._items.values()
            if r.deleted_at is not None
        ]
        return sorted(
            views, key=lambda v: v["deleted_at"], reverse=True
        )

    # -- the Phase-9 lifecycle lanes (the dataset convention) --------

    def soft_delete(self, run_id: str) -> str:
        with self._lifecycle_lock:
            record = self._items.get(run_id)
            if record is None:
                return "unknown"
            if record.deleted_at is not None:
                return "already_deleted"
            record.deleted_at = _now_iso()
            if self._persistence is not None:
                self._persistence.set_run_deleted(
                    run_id, record.deleted_at
                )
            self._evict_overflow()
            return "deleted"

    def restore(self, run_id: str) -> str:
        with self._lifecycle_lock:
            record = self._items.get(run_id)
            if record is None:
                return "unknown"
            if record.deleted_at is None:
                return "not_in_trash"
            record.deleted_at = None
            if self._persistence is not None:
                self._persistence.set_run_deleted(run_id, None)
            return "restored"

    def purge(self, run_id: str) -> str:
        """Permanently remove one TRASHED run (the two-step rule).
        Never cascades: the referenced model artifact stays."""
        with self._lifecycle_lock:
            record = self._items.get(run_id)
            if record is None:
                return "unknown"
            if record.deleted_at is None:
                return "blocked"
            self._purge_one(run_id)
            return "purged"

    def bulk_lifecycle(
        self, run_ids: builtins.list[str], action: str
    ) -> builtins.list[dict[str, Any]]:
        """One batch under one lock — the per-ID outcome list."""
        outcomes: list[dict[str, Any]] = []
        with self._lifecycle_lock:
            for run_id in run_ids:
                outcome = getattr(self, action)(run_id)
                outcomes.append({"run_id": run_id, "outcome": outcome})
        return outcomes
