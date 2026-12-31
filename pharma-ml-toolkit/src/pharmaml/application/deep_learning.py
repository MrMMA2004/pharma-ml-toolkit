"""The Deep Learning workspace's training use cases (part27 Phase 4,
the dl route-family migration; R462, the R441/R460 facade pattern).

The orchestration below moved verbatim from
``pharmaml/api/routes/dl.py``: the six train bodies that used to live
inside the route module are now Application-layer use cases —
``train_tabular_network`` (the route's ``_train_body``),
``tune_tabular_network`` (``_dl_tune_body``), ``train_gnn_network``
(``_gnn_train_body``), ``train_cnn_network`` (``_cnn_train_body``),
``train_tabular_autoencoder`` (``_autoencoder_train_body``) and
``train_dmpnn`` (``_mpnn_train_body``) — plus the lane machinery the
bodies own: the ``NETWORKS`` registry, the hyperparameter vocabulary
(``HYPERPARAM_SPEC`` / ``resolve_hyperparams`` / ``accepted_keys``),
the live catalog projection (``network_catalog``), the per-epoch
progress hook (``training_progress_hook``) and the honest SMILES-row
parse accounting (``parse_smiles_rows``).

The R461 unblocker, realized: the use cases NAME the runtime record
types they construct — ``TrainedModelRecord`` and ``json_safe`` from
:mod:`pharmaml.runtime.stores`, the typed events from
:mod:`pharmaml.runtime.events` — instead of duck-typing the whole
store surface through the old API path (the runtime layer sits below
this one and carries no FastAPI imports of its own).

**Ports** (the adapter supplies the live objects; this module performs
no ``pharmaml.api`` import — the direction api → application →
runtime → domain is enforced by
``tests/test_architecture_boundaries_r441.py``):

``model_store``
    A duck-typed ModelStore port (``.register(record)``) supplied by
    the adapter — every use case ends in a trained-model registration.
``bus`` / ``manager`` / ``job_id``
    The duck-typed event-bus and Job-Manager ports; the per-epoch hook
    and the stage-level progress reports ride them.

**Cancellation** raises :class:`UseCaseCancelled` at exactly the
sites the pre-migration bodies raised ``CancelledJob`` (the same
stage wording); the API facades translate it back into the Job
Manager's ``CancelledJob`` so the managed-job contract is unchanged.

**The honest 422s** the bodies carried as ``HTTPException(422)``
translate to :class:`DataValidationError` with the identical message
(the app-level handler answers the same ``422 {"detail": ...}`` wire
shape every route served; every reachable site is pre-flighted by the
route anyway — the in-body copies are the defensive duplicates).  The
two unreachable defensive 500 invariants in the tune body translate
to :class:`RuntimeError` with the same messages — a broken invariant
is a server fault, not a client error, and both sites are
``pragma: no cover`` by construction.

The science is 100% the existing domain engines
(:mod:`pharmaml.ml.neural`, :mod:`pharmaml.ml.transformer`,
:mod:`pharmaml.ml.gnn`, :mod:`pharmaml.ml.cnn`,
:mod:`pharmaml.ml.autoencoder`, :mod:`pharmaml.ml.mpnn`,
:mod:`pharmaml.ml.hpo`, :mod:`pharmaml.chem.molgraph`);
nothing here reimplements an algorithm.
"""

from __future__ import annotations

import hashlib
import inspect
import json
import os
import time
import uuid
from typing import Any

import numpy as np

from pharmaml.application.descriptors import UseCaseCancelled
from pharmaml.exceptions import DataValidationError, PersistenceError
from pharmaml.logger import get_logger
from pharmaml.ml.autoencoder import TabularAutoencoder
from pharmaml.ml.cnn import (
    SequenceCNNClassifier,
    SequenceCNNRegressor,
)
from pharmaml.ml.cv_provenance import build_cv_provenance
from pharmaml.ml.gnn import GraphClassifier
from pharmaml.ml.hpo import HPOStudy
from pharmaml.ml.mpnn import DMPNN
from pharmaml.ml.neural import (
    DeepMLPClassifier,
    DeepMLPRegressor,
    ResidualMLPClassifier,
    ResidualMLPRegressor,
)
from pharmaml.ml.transformer import (
    TabularTransformerClassifier,
    TabularTransformerRegressor,
)
from pharmaml.runtime.events import EventType
from pharmaml.runtime.stores import TrainedModelRecord, json_safe

_LOG = get_logger(__name__)

__all__ = [
    "HYPERPARAM_SPEC",
    "MIN_MPNN_ROWS",
    "MIN_TUNE_ROWS",
    "NETWORKS",
    "accepted_keys",
    "network_catalog",
    "parse_smiles_rows",
    "resolve_hyperparams",
    "train_cnn_network",
    "train_dmpnn",
    "train_gnn_network",
    "train_tabular_autoencoder",
    "train_tabular_network",
    "training_progress_hook",
    "tune_tabular_network",
]


#: the tabular families' registry: network name -> (class, natural task)
NETWORKS: dict[str, tuple[type, str]] = {
    "deep_mlp_classifier": (DeepMLPClassifier, "classification"),
    "deep_mlp_regressor": (DeepMLPRegressor, "regression"),
    "residual_mlp_classifier": (ResidualMLPClassifier, "classification"),
    "residual_mlp_regressor": (ResidualMLPRegressor, "regression"),
    # part18 §5.4 — the tabular Transformer lane (from scratch; no
    # pretrained molecular transformer is claimed anywhere)
    "tabular_transformer_classifier": (
        TabularTransformerClassifier, "classification",
    ),
    "tabular_transformer_regressor": (
        TabularTransformerRegressor, "regression",
    ),
}


def network_catalog() -> list[dict[str, Any]]:
    """The live catalog: defaults read off the class signatures."""
    out: list[dict[str, Any]] = []
    for name, (cls, task) in NETWORKS.items():
        defaults: dict[str, Any] = {}
        try:
            sig = inspect.signature(cls)
            for pname, param in sig.parameters.items():
                if pname == "self" or param.default is inspect.Parameter.empty:
                    continue
                defaults[pname] = json_safe(param.default)
        except (TypeError, ValueError):  # pragma: no cover - signature drift
            pass
        out.append(
            {
                "network": name,
                "class": cls.__name__,
                "module": cls.__module__,
                "task": task,
                "engine": "torch",
                # part23 §2.2 — the honest per-network GPU classification:
                # these tabular lanes accept the device token and run on
                # CUDA when a CUDA build of torch sees a device; `auto`
                # falls back to CPU. Never a claim of universal support.
                "gpu_support": {
                    "classification": "cuda-capable",
                    "device_param": "device (auto|cpu|cuda)",
                    "note": (
                        "runs on a CUDA device only when torch reports "
                        "one (auto = cuda if visible, else cpu); an "
                        "explicit cuda request on a CUDA-less host fails "
                        "honestly — never a silent CPU fallback"
                    ),
                },
                "defaults": defaults,
                "train_url": "/api/v1/dl/train",
            }
        )
    return out


#: the tabular families' constructor-key vocabulary, one source: the
#: union of the live class signatures (validated per-network below)
HYPERPARAM_SPEC = {
    "hidden_layers": list[int],
    "dropout": float,
    "activation": str,
    "batchnorm": bool,
    "epochs": int,
    "batch_size": int,
    "learning_rate": float,
    "weight_decay": float,
    "patience": int,
    "val_split": float,
    "random_state": int,
    "device": str,
    # the tabular Transformer family (part18 §5.4)
    "d_model": int,
    "heads": int,
    "n_blocks": int,
    "dim_feedforward": int,
}


def resolve_hyperparams(
    raw: dict[str, Any] | None, network_name: str | None = None
) -> dict[str, Any]:
    """Validate the client hyperparameters against the network signature.

    With ``network_name`` the accepted keys are the live constructor
    parameters of THAT network (unknown key -> 422, never an
    asynchronous TypeError); without it the union vocabulary above
    gates the up-front check only.

    (R462 translation: the unknown-key refusal is the application
    layer's ``DataValidationError`` — the app-level handler answers
    the same ``422 {"detail": ...}`` the route served.)
    """
    accepted = set(HYPERPARAM_SPEC)
    if network_name is not None:
        cls, _task = NETWORKS[network_name]
        accepted = {
            name for name, param in inspect.signature(cls).parameters.items()
            if name != "self"
        }
    params: dict[str, Any] = {}
    for key, value in (raw or {}).items():
        if key not in accepted:
            raise DataValidationError(
                f"unknown hyperparameter {key!r}; network {network_name!r} "
                f"accepts {sorted(accepted)}"
            )
        params[key] = value
    return params


def accepted_keys(network_name: str) -> set[str]:
    """The live constructor vocabulary of one network."""
    cls, _task = NETWORKS[network_name]
    return {
        name for name in inspect.signature(cls).parameters
        if name != "self"
    }


def training_progress_hook(
    bus,
    manager=None,
    job_id: str | None = None,
) -> Any:
    """The per-epoch adapter: REAL ``on_epoch`` dicts become typed events."""

    def on_epoch(info: dict[str, Any]) -> None:
        epoch = int(info.get("epoch", 0))
        epochs = max(1, int(info.get("epochs", 1)))
        metrics = {
            "epoch": epoch,
            "epochs": epochs,
            "train_loss": json_safe(info.get("train_loss")),
            "val_loss": json_safe(info.get("val_loss")),
            "best_val": json_safe(info.get("best_val")),
            "stale": int(info.get("stale", 0)),
        }
        progress = min(100, int(100.0 * epoch / epochs))
        stage = f"epoch {epoch}/{epochs}"
        if manager is not None and job_id is not None:
            manager.report_progress(
                job_id, progress, stage, event=EventType.TRAINING_PROGRESS
            )
        else:
            bus.publish(
                EventType.TRAINING_PROGRESS,
                {"progress": progress, "stage": stage},
                job_id=job_id,
            )
        bus.publish(EventType.TRAINING_METRICS, metrics, job_id=job_id)

    return on_epoch


def _attach_training_summary(view: dict[str, Any], estimator: Any) -> None:
    """Attach the fitted torch estimator's authoritative training record.

    Fixed-configuration fits and tuned final refits both use this helper,
    so the model registry response exposes the same optimizer/loss/device,
    early-stopping and per-epoch history contract in either lane.
    """
    summary = getattr(estimator, "training_summary_", None)
    if summary is None:
        return
    history = getattr(estimator, "history_", None) or []
    view["training"] = {
        **summary,
        "history": [
            {
                "epoch": int(row["epoch"]),
                "train_loss": json_safe(row["train_loss"]),
                "val_loss": json_safe(row["val_loss"]),
            }
            for row in history
        ],
    }


def train_tabular_network(
    dataset_id: str,
    dataset_X,
    dataset_y,
    target: str,
    network_name: str,
    hyperparams: dict[str, Any] | None,
    model_store,
    bus=None,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
) -> dict:
    """Job/sync body: the REAL torch fit + store registration (moved
    verbatim from the route's ``_train_body``; behavior-identical)."""
    if cancel_event is not None and cancel_event.is_set():
        raise UseCaseCancelled("Cancelled before the network build stage.")
    cls, task = NETWORKS[network_name]
    params = resolve_hyperparams(hyperparams, network_name)
    if manager is not None and job_id is not None:
        manager.report_progress(
            job_id, 5, "building the torch network"
        )
    estimator = cls(**params)
    on_epoch = training_progress_hook(bus, manager, job_id)
    started = time.monotonic()
    estimator.fit(dataset_X, dataset_y, on_epoch=on_epoch)
    fit_seconds = time.perf_counter() - started
    record = TrainedModelRecord(
        model_id=f"mdl-{uuid.uuid4().hex[:12]}",
        model=estimator,
        name=network_name,
        task=task,
        dataset_id=dataset_id,
        target=target,
        features=[str(c) for c in dataset_X.columns],
        n_train_rows=len(dataset_X),
        best_params={"network": network_name, **params},
        cv_scores=None,  # no CV in this path — honest, not faked
        cv_mean=None,
        cv_std=None,
        fit_seconds=fit_seconds,
    )
    model_store.register(record)
    view = record.view()
    view["engine"] = "torch"
    view["predict_url"] = "/api/v1/ml/predict"
    # part23 §2.3 — one authoritative training record for fixed and tuned fits.
    _attach_training_summary(view, estimator)
    return {"model": view}


# -- DL-1: the search lane body (the roadmap's row 13) ---------------------

MIN_TUNE_ROWS = 12


def tune_tabular_network(
    dataset_id: str,
    dataset_X,
    dataset_y,
    target: str,
    network_name: str,
    hyperparams: dict[str, Any] | None,
    space,
    n_trials: int,
    sampler: str,
    seed: int,
    model_store,
    search_echo: dict[str, dict[str, Any]] | None = None,
    bus=None,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
    checkpoint_dir: str | os.PathLike[str] | None = None,
    checkpoint_every: int = 1,
    checkpoint_resume: bool = True,
    source_dataset_sha256: str | None = None,
) -> dict:
    """Run tabular DL HPO with exact, checkpoint-backed trial recovery.

    The seeded 80/20 objective holdout is deliberately unchanged.  Its
    repeatedly queried score is a hyperparameter-selection score, not an
    unbiased generalization estimate.  The selected estimator is refit on
    all source rows only after the search finishes.

    Checkpoints persist the complete HPOStudy state (trial history and
    sampler RNG state) at completed-trial boundaries.  The deterministic
    checkpoint identity covers the dataset content, source dataset ID,
    seeded split, network/base parameters, search space, sampler, seed,
    objective direction and trial budget.  The operation envelope also
    fingerprints this application module, so changed implementation code
    is never silently resumed.
    """
    if cancel_event is not None and cancel_event.is_set():
        raise UseCaseCancelled("Cancelled before the search stage.")
    if (
        not isinstance(checkpoint_every, int)
        or isinstance(checkpoint_every, bool)
        or checkpoint_every < 1
    ):
        raise ValueError(
            f"checkpoint_every must be a positive int, got {checkpoint_every!r}"
        )

    cls, task = NETWORKS[network_name]
    base = resolve_hyperparams(hyperparams, network_name)

    # The seeded objective carve remains a single, fixed 80/20 partition.
    rng = np.random.default_rng(seed)
    n = len(dataset_X)
    if n < MIN_TUNE_ROWS:
        raise DataValidationError(
            f"the tune lane needs >= {MIN_TUNE_ROWS} rows for its "
            f"objective carve; the dataset carries {n}"
        )
    perm = rng.permutation(n)
    val_n = max(2, round(0.2 * n))
    val_idx = perm[:val_n]
    train_idx = perm[val_n:]
    X_train = dataset_X.iloc[train_idx]
    y_train = dataset_y.iloc[train_idx]
    X_val = dataset_X.iloc[val_idx]
    y_val = dataset_y.iloc[val_idx]

    def objective(params) -> float:
        estimator = cls(**{**base, **dict(params)})
        estimator.fit(X_train, y_train)
        # HPOStudy minimizes. Keep the public metric direction explicit:
        # estimator.score is larger-is-better, so negate only internally.
        return -float(estimator.score(X_val, y_val))

    def _table_fingerprint(table: Any) -> str:
        """Hash pandas values/index without lossy float-to-JSON rounding."""
        if hasattr(table, "columns") or hasattr(table, "index") and hasattr(table, "dtype"):
            import pandas as pd

            hashes = pd.util.hash_pandas_object(
                table, index=True, categorize=True
            ).to_numpy(dtype=np.uint64, copy=False)
            metadata = {
                "kind": type(table).__name__,
                "columns": [str(value) for value in getattr(table, "columns", [])],
                "dtypes": (
                    [str(value) for value in table.dtypes]
                    if hasattr(table, "dtypes")
                    else str(getattr(table, "dtype", ""))
                ),
                "name": str(getattr(table, "name", "")),
                "shape": list(getattr(table, "shape", (len(table),))),
            }
            payload = hashes.tobytes()
        else:
            array = np.asarray(table)
            metadata = {"dtype": str(array.dtype), "shape": list(array.shape)}
            if array.dtype.hasobject:
                payload = json.dumps(
                    array.tolist(), sort_keys=True, separators=(",", ":"),
                    default=str, allow_nan=True,
                ).encode("utf-8")
            else:
                payload = np.ascontiguousarray(array).tobytes()
        digest = hashlib.sha256()
        digest.update(
            json.dumps(metadata, sort_keys=True, separators=(",", ":")).encode("utf-8")
        )
        digest.update(b"\\0")
        digest.update(payload)
        return digest.hexdigest()

    dataset_fp = hashlib.sha256(
        (
            _table_fingerprint(dataset_X)
            + ":"
            + _table_fingerprint(dataset_y)
        ).encode("ascii")
    ).hexdigest()
    split_blob = json.dumps(
        {"train": train_idx.tolist(), "validation": val_idx.tolist()},
        sort_keys=True, separators=(",", ":"),
    )
    split_fp = hashlib.sha256(split_blob.encode("utf-8")).hexdigest()

    space_definition: list[dict[str, Any]] = []
    for name, spec in space.specs.items():
        item: dict[str, Any] = {"name": name, "kind": type(spec).__name__}
        for attribute in ("low", "high", "log", "choices"):
            if hasattr(spec, attribute):
                value = getattr(spec, attribute)
                item[attribute] = list(value) if attribute == "choices" else value
        space_definition.append(item)
    config = {
        "dataset_id": dataset_id,
        "dataset_fp": dataset_fp,
        "network": network_name,
        "task": task,
        "base_hyperparams": base,
        "search_space": space_definition,
        "n_trials": int(n_trials),
        "sampler": sampler,
        "seed": int(seed),
        "objective": "estimator.score",
        "metric_direction": "maximize",
        "study_direction": "minimize",
        "objective_split": {
            "strategy": "seeded_random_holdout",
            "fingerprint": split_fp,
            "training_rows": len(train_idx),
            "validation_rows": len(val_idx),
        },
    }
    config_fp = hashlib.sha256(
        json.dumps(
            config, sort_keys=True, separators=(",", ":"), default=str,
            allow_nan=True,
        ).encode("utf-8")
    ).hexdigest()

    study = HPOStudy(
        objective=objective, space=space, sampler=sampler, seed=seed
    )

    def _partial_tune_result() -> dict[str, Any] | None:
        """Expose completed selection trials without claiming a trained model."""
        if not study.trials:
            return None
        best_trial = study.best()
        if best_trial.value is None:
            return None
        return {
            "partial": True,
            "tune": {
                "best_params": dict(best_trial.params),
                "best_score": -float(best_trial.value),
                "n_trials": len(study.trials),
                "task": task,
                "trials": [
                    {
                        "number": trial.number,
                        "params": dict(trial.params),
                        "value": trial.value,
                        "duration": trial_durations.get(trial.number),
                    }
                    for trial in study.trials
                ],
                "score_role": "hyperparameter_selection",
                "objective_split": {
                    "strategy": "seeded_random_holdout",
                    "training_rows": len(train_idx),
                    "validation_rows": len(val_idx),
                    "fingerprint": split_fp,
                },
                "hpo_report": _build_hpo_report(
                    best_params=dict(best_trial.params),
                    best_score=-float(best_trial.value),
                    completed_trials=len(study.trials),
                ),
                "sampler": sampler,
                "seed": seed,
                "searched": {
                    name: dict(spec)
                    for name, spec in (search_echo or {}).items()
                },
            },
        }

    trial_durations: dict[int, float] = {}
    completed = 0
    checkpoint_store = None
    operation_spec = None
    current_implementation_fp = None
    checkpoint_identity = None
    resumed_trials = 0

    def _build_hpo_report(
        *,
        best_params: dict[str, Any],
        best_score: float,
        completed_trials: int,
    ) -> dict[str, Any]:
        """Build the versioned HPO envelope without exposing row indices."""
        feature_names = [str(name) for name in dataset_X.columns]
        feature_order_fp = hashlib.sha256(
            json.dumps(
                feature_names, ensure_ascii=False, separators=(",", ":")
            ).encode("utf-8")
        ).hexdigest()
        return {
            "schema": "pharmaml-hpo-report/1",
            "workflow_family": "tabular_dl",
            "search_algorithm": sampler,
            "objective_name": "estimator.score",
            "metric_direction": "maximize",
            "internal_objective_direction": "minimize",
            "trial_value_direction": "minimize",
            "score_role": "hyperparameter_selection",
            "protocol": {
                "kind": "objective_holdout",
                "strategy": "seeded_random_holdout",
                "training_rows": len(train_idx),
                "validation_rows": len(val_idx),
                "split_sha256": split_fp,
            },
            "trial_counts": {
                "requested": int(n_trials),
                "completed": int(completed_trials),
                "failed": None,
                "pruned": None,
            },
            "best": {
                "params": dict(best_params),
                "score": float(best_score),
            },
            "search_space": {
                name: dict(spec) for name, spec in (search_echo or {}).items()
            },
            "seed": int(seed),
            "resume": {
                "exact_checkpoint_resume": checkpoint_store is not None,
                "checkpoint_configured": checkpoint_store is not None,
                "resumed_trials": int(resumed_trials),
                "checkpoint_identity_sha256": checkpoint_identity,
            },
            "provenance": {
                "source_dataset_sha256": source_dataset_sha256,
                "dataset_content_sha256": dataset_fp,
                "feature_order_sha256": feature_order_fp,
                "split_sha256": split_fp,
                "configuration_sha256": config_fp,
                "implementation_sha256": current_implementation_fp,
            },
            "limitations": [
                "The objective holdout is repeatedly queried during hyperparameter selection.",
                "This selection score is not an unbiased generalization estimate and is not directly comparable to cross-validation scores.",
                "The winning estimator is refit on all source rows; no post-refit score on this holdout is reported.",
            ],
        }

    try:
        from pharmaml.utils.checkpoint_schema import (
            OperationSpec,
            implementation_fingerprint,
            validate_checkpoint,
        )
        from pharmaml.utils.checkpoints import (
            CheckpointManager,
            default_directory,
        )

        implementation_module = inspect.getmodule(tune_tabular_network)
        current_implementation_fp = implementation_fingerprint(
            implementation_module
        )
        checkpoint_identity = hashlib.sha256(
            f"{config_fp}:{current_implementation_fp}".encode("ascii")
        ).hexdigest()
        checkpoint_home = (
            os.path.join(os.fspath(checkpoint_dir), checkpoint_identity[:24])
            if checkpoint_dir is not None
            else default_directory(f"dl-hpo-{checkpoint_identity[:24]}")
        )
        checkpoint_store = CheckpointManager(
            checkpoint_home, name="dl-hpo-study"
        )
        operation_spec = OperationSpec(
            operation_type="deep_learning_hpo",
            operation_id=checkpoint_identity,
        )
    except (ImportError, OSError, ValueError, TypeError, PersistenceError) as exc:
        _LOG.warning(
            "DL HPO checkpointing is unavailable; running without resume: %s",
            exc,
        )
        checkpoint_store = None
        operation_spec = None

    if checkpoint_store is not None and not checkpoint_resume:
        # An explicit fresh-run request must not leave an older, higher-step
        # checkpoint ahead of the newly written trial prefix.
        checkpoint_store.clear()

    if checkpoint_store is not None and checkpoint_resume:
        try:
            latest = checkpoint_store.latest()
        except OSError as exc:
            latest = None
            _LOG.warning("DL HPO checkpoint scan failed; starting fresh: %s", exc)
        if latest is not None:
            validation = validate_checkpoint(
                latest.path, manager_name=checkpoint_store.name
            )
            state = latest.state
            envelope_operation = (
                validation.envelope.get("operation", {})
                if validation.envelope is not None
                else {}
            )
            identity_matches = (
                validation.ok
                and envelope_operation.get("type") == "deep_learning_hpo"
                and envelope_operation.get("id") == checkpoint_identity
                and validation.envelope.get("implementation_fingerprint")
                == current_implementation_fp
                and state.get("config_fp") == config_fp
                and state.get("implementation_fp") == current_implementation_fp
                and state.get("dataset_fp") == dataset_fp
                and state.get("split_fp") == split_fp
                and state.get("n_trials") == int(n_trials)
                and latest.total == int(n_trials)
            )
            if identity_matches:
                try:
                    study.restore_state(state["study_state"])
                    restored = len(study.trials)
                    if (
                        restored != latest.step
                        or restored > n_trials
                        or [trial.number for trial in study.trials]
                        != list(range(restored))
                        or any(trial.state != "COMPLETE" for trial in study.trials)
                    ):
                        raise ValueError(
                            "checkpoint step/history/state is not a completed "
                            "contiguous trial prefix"
                        )
                    durations = state.get("trial_durations", {})
                    trial_durations = {
                        int(number): float(duration)
                        for number, duration in durations.items()
                    }
                    completed = restored
                    resumed_trials = restored
                except (AttributeError, KeyError, TypeError, ValueError, OverflowError) as exc:
                    _LOG.warning(
                        "DL HPO checkpoint state is malformed; starting fresh: %s",
                        exc,
                    )
                    study = HPOStudy(
                        objective=objective, space=space,
                        sampler=sampler, seed=seed,
                    )
                    trial_durations = {}
                    completed = 0
                    checkpoint_store.clear()
            else:
                _LOG.warning(
                    "DL HPO checkpoint at %s does not match this dataset, "
                    "configuration, operation or implementation; starting fresh",
                    latest.path,
                )
                checkpoint_store.clear()

    if manager is not None and job_id is not None and completed:
        manager.report_progress(
            job_id,
            min(90, int(100.0 * completed / n_trials)),
            f"resumed {completed}/{n_trials} completed HPO trials",
            event=EventType.TRAINING_PROGRESS,
        )

    for _ in range(completed, n_trials):
        if cancel_event is not None and cancel_event.is_set():
            raise UseCaseCancelled(
                f"Cancelled between trials (after {completed} of {n_trials})",
                partial_results=_partial_tune_result(),
            )
        trial_started = time.perf_counter()
        study.run(1)
        completed += 1
        if study.trials:
            trial_durations[study.trials[-1].number] = (
                time.perf_counter() - trial_started
            )
        if (
            checkpoint_store is not None
            and operation_spec is not None
            and (
                completed % checkpoint_every == 0
                or completed == n_trials
            )
        ):
            try:
                checkpoint_store.save(
                    step=completed,
                    total=n_trials,
                    state={
                        "config_fp": config_fp,
                        "implementation_fp": current_implementation_fp,
                        "dataset_fp": dataset_fp,
                        "split_fp": split_fp,
                        "n_trials": int(n_trials),
                        "study_state": study.capture_state(),
                        "trial_durations": {
                            str(number): duration
                            for number, duration in trial_durations.items()
                        },
                    },
                    note=f"DL HPO {completed}/{n_trials} trials",
                    operation=operation_spec,
                )
            except (OSError, TypeError, ValueError, PersistenceError) as exc:
                _LOG.warning(
                    "DL HPO checkpoint save failed at %d/%d; continuing: %s",
                    completed, n_trials, exc,
                )
        if manager is not None and job_id is not None:
            manager.report_progress(
                job_id,
                min(90, int(100.0 * completed / n_trials)),
                f"trial {completed}/{n_trials}",
                event=EventType.TRAINING_PROGRESS,
            )

    # A stop requested after the final trial still prevents the expensive
    # winner refit.  The complete study remains checkpointed for the retry.
    if cancel_event is not None and cancel_event.is_set():
        raise UseCaseCancelled(
            f"Cancelled after {completed} of {n_trials} trials, before refit.",
            partial_results=_partial_tune_result(),
        )
    if not study.trials:
        raise RuntimeError("the search produced no trials")
    best = study.best()
    if best.value is None:
        raise RuntimeError("the search produced no completed trial")
    best_params = {**base, **dict(best.params)}
    if manager is not None and job_id is not None:
        manager.report_progress(
            job_id, 95, "refitting the best configuration on the full data"
        )

    # The winning estimator is refit on the complete dataset only once the
    # selection study has finished; do not re-score the reused holdout.
    estimator = cls(**best_params)
    on_epoch = training_progress_hook(bus, manager, job_id)
    started = time.monotonic()
    estimator.fit(dataset_X, dataset_y, on_epoch=on_epoch)
    fit_seconds = time.perf_counter() - started
    record = TrainedModelRecord(
        model_id=f"mdl-{uuid.uuid4().hex[:12]}",
        model=estimator,
        name=network_name,
        task=task,
        dataset_id=dataset_id,
        target=target,
        features=[str(c) for c in dataset_X.columns],
        n_train_rows=len(dataset_X),
        best_params={"network": network_name, **best_params},
        cv_scores=None,
        cv_mean=None,
        cv_std=None,
        fit_seconds=fit_seconds,
    )
    model_store.register(record)
    view = record.view()
    view["engine"] = "torch"
    view["predict_url"] = "/api/v1/ml/predict"
    _attach_training_summary(view, estimator)

    return {
        "model": view,
        "tune": {
            "best_params": dict(best.params),
            "best_score": -float(best.value),
            "hpo_report": _build_hpo_report(
                best_params=dict(best.params),
                best_score=-float(best.value),
                completed_trials=completed,
            ),
            "n_trials": completed,
            "task": task,
            "trials": [
                {
                    "number": trial.number,
                    "params": dict(trial.params),
                    "value": trial.value,
                    "duration": trial_durations.get(trial.number),
                }
                for trial in study.trials
            ],
            "score_role": "hyperparameter_selection",
            "objective_split": {
                "strategy": "seeded_random_holdout",
                "training_rows": len(train_idx),
                "validation_rows": len(val_idx),
                "fingerprint": split_fp,
            },
            "hpo_report": _build_hpo_report(
                best_params=dict(best_trial.params),
                best_score=-float(best_trial.value),
                completed_trials=len(study.trials),
            ),
            "sampler": sampler,
            "seed": seed,
            "searched": {
                name: dict(spec)
                for name, spec in (search_echo or {}).items()
            },
        },
    }


# -- fold-isolated tabular Torch cross-validation ------------------------------


def cross_validate_tabular_network(
    dataset_id: str, dataset_X, dataset_y, network_name: str,
    hyperparams: dict[str, Any] | None, folds: int, strategy: str, seed: int,
    groups=None, smiles=None, manager=None, job_id: str | None = None,
    cancel_event=None,
) -> dict[str, Any]:
    """Evaluate one fixed tabular Torch configuration using outer CV folds.

    Every fold creates a fresh estimator. Feature/target scaling and the
    optional early-stopping validation carve are fitted only from that
    outer fold's training rows. The outer validation fold is reserved for
    scoring. Hyperparameters are fixed; selection requires nested CV.
    Fold estimators are temporary and are never registered.
    """
    import pandas as pd
    from sklearn.metrics import (
        accuracy_score,
        balanced_accuracy_score,
        f1_score,
        get_scorer,
        mean_absolute_error,
        mean_squared_error,
        precision_score,
        r2_score,
        recall_score,
    )
    from sklearn.model_selection import GroupKFold, KFold, StratifiedKFold

    cls, task = NETWORKS[network_name]
    if isinstance(folds, bool) or not isinstance(folds, int) or not 2 <= folds <= 10:
        raise DataValidationError("folds must be an integer between 2 and 10")
    n_rows = len(dataset_X)
    if n_rows != len(dataset_y):
        raise DataValidationError("feature matrix and target row counts do not match")
    if n_rows < folds * 2:
        raise DataValidationError(
            f"{folds}-fold CV needs at least {folds * 2} rows; received {n_rows}"
        )
    try:
        X_values = np.asarray(dataset_X.to_numpy(), dtype=float)
        y_values = np.asarray(dataset_y).reshape(-1)
    except (AttributeError, TypeError, ValueError) as exc:
        raise DataValidationError(f"CV needs numeric tabular features and a 1-D target: {exc}") from exc
    if X_values.ndim != 2 or X_values.shape[1] == 0 or not np.isfinite(X_values).all():
        raise DataValidationError("CV requires at least one feature and all feature values finite")
    if y_values.size != n_rows or bool(pd.isna(y_values).any()):
        raise DataValidationError("CV requires one non-missing target value per row")
    if task == "regression":
        try:
            y_values = np.asarray(y_values, dtype=float)
        except (TypeError, ValueError) as exc:
            raise DataValidationError(f"regression target must be numeric: {exc}") from exc
        if not np.isfinite(y_values).all():
            raise DataValidationError("regression target contains non-finite values")

    base_params = resolve_hyperparams(hyperparams, network_name)
    primary_scorer_name = (
        "roc_auc_ovo"
        if task == "classification"
        else "neg_root_mean_squared_error"
    )
    primary_scorer = get_scorer(primary_scorer_name)
    group_values = None
    grouping_unit = None
    if strategy == "stratified":
        if task != "classification":
            raise DataValidationError("stratified CV is only valid for classification")
        counts = pd.Series(y_values).value_counts(dropna=True).to_numpy()
        if counts.size < 2 or int(counts.min()) < folds:
            raise DataValidationError(
                f"stratified {folds}-fold CV needs at least {folds} rows in every class"
            )
        splitter = StratifiedKFold(n_splits=folds, shuffle=True, random_state=seed)
        split_iter = splitter.split(dataset_X, y_values)
    elif strategy == "kfold":
        splitter = KFold(n_splits=folds, shuffle=True, random_state=seed)
        split_iter = splitter.split(dataset_X, y_values)
    elif strategy in {"group", "scaffold"}:
        if strategy == "group":
            if groups is None or len(groups) != n_rows:
                raise DataValidationError("group CV needs exactly one group label per row")
            group_values = np.asarray(groups, dtype=object).reshape(-1)
            missing = np.asarray(pd.isna(group_values), dtype=bool)
            if missing.shape != (n_rows,) or bool(missing.any()):
                raise DataValidationError("group CV refuses missing group labels")
            group_values = np.asarray([str(value).strip() for value in group_values], dtype=object)
            if any(not value for value in group_values):
                raise DataValidationError("group CV refuses blank group labels")
            grouping_unit = "group"
        else:
            if smiles is None or len(smiles) != n_rows:
                raise DataValidationError("scaffold CV needs one SMILES string per row")
            from pharmaml.ml.splits import scaffold_groups
            group_values = np.asarray(scaffold_groups(smiles), dtype=object)
            grouping_unit = "bemis_murcko_scaffold"
        n_groups = int(np.unique(group_values).size)
        if n_groups < folds:
            raise DataValidationError(
                f"{strategy} CV has {n_groups} distinct groups; at least {folds} are required"
            )
        splitter = GroupKFold(n_splits=folds)
        split_iter = splitter.split(dataset_X, y_values, group_values)
    else:
        raise DataValidationError("CV strategy must be stratified, kfold, group, or scaffold")

    splits = list(split_iter)
    if len(splits) != folds:
        raise DataValidationError(f"split engine returned {len(splits)} folds, expected {folds}")
    n_classes = (
        int(pd.Series(y_values).nunique(dropna=True))
        if task == "classification"
        else None
    )
    for fold_number, (train_idx, validation_idx) in enumerate(splits, start=1):
        if train_idx.size < 3 or validation_idx.size < 2:
            raise DataValidationError(f"fold {fold_number} is degenerate")
        if task == "classification":
            train_classes = int(pd.Series(y_values[train_idx]).nunique(dropna=True))
            validation_classes = int(
                pd.Series(y_values[validation_idx]).nunique(dropna=True)
            )
            if train_classes != n_classes:
                raise DataValidationError(
                    f"fold {fold_number} training partition contains "
                    f"{train_classes} of {n_classes} classes; every fold "
                    "must retain the complete target class set"
                )
            if validation_classes != n_classes:
                raise DataValidationError(
                    f"fold {fold_number} validation partition contains "
                    f"{validation_classes} of {n_classes} classes; group/scaffold "
                    "splits cannot support comparable classification metrics "
                    "without every target class"
                )

    cv_provenance = build_cv_provenance(
        splits,
        row_indices=np.arange(n_rows, dtype=np.int64),
        source_rows=n_rows,
        feature_names=[str(column) for column in dataset_X.columns],
        target=y_values,
    )
    fold_results: list[dict[str, Any]] = []
    metric_rows: list[dict[str, float]] = []
    for fold_number, (train_idx, validation_idx) in enumerate(splits, start=1):
        if cancel_event is not None and cancel_event.is_set():
            raise UseCaseCancelled(f"CV cancelled before fold {fold_number}/{folds}")
        fold_seed = (int(seed) + fold_number - 1) % (2**31 - 1)
        estimator = cls(**{**base_params, "random_state": fold_seed})
        X_train = dataset_X.iloc[train_idx]
        y_train = dataset_y.iloc[train_idx] if hasattr(dataset_y, "iloc") else np.asarray(dataset_y)[train_idx]
        X_validation = dataset_X.iloc[validation_idx]
        y_validation = y_values[validation_idx]
        started = time.perf_counter()
        estimator.fit(X_train, y_train)
        fit_seconds = time.perf_counter() - started
        if cancel_event is not None and cancel_event.is_set():
            raise UseCaseCancelled(
                f"CV cancelled during fold {fold_number}/{folds}; "
                "the in-progress fit has finished and its fold result was discarded"
            )
        predicted = np.asarray(estimator.predict(X_validation)).reshape(-1)
        if predicted.size != validation_idx.size:
            raise DataValidationError(f"fold {fold_number} returned an invalid prediction count")
        try:
            primary_score = float(
                primary_scorer(estimator, X_validation, y_validation)
            )
        except (TypeError, ValueError, AttributeError) as exc:
            raise DataValidationError(
                f"fold {fold_number} could not calculate {primary_scorer_name}: {exc}"
            ) from exc
        if task == "classification":
            metrics = {
                "roc_auc_ovo": primary_score,
                "accuracy": float(accuracy_score(y_validation, predicted)),
                "balanced_accuracy": float(balanced_accuracy_score(y_validation, predicted)),
                "precision_macro": float(precision_score(y_validation, predicted, average="macro", zero_division=0)),
                "recall_macro": float(recall_score(y_validation, predicted, average="macro", zero_division=0)),
                "f1_macro": float(f1_score(y_validation, predicted, average="macro", zero_division=0)),
            }
        else:
            predicted = np.asarray(predicted, dtype=float)
            metrics = {
                "neg_root_mean_squared_error": primary_score,
                "r2": float(r2_score(y_validation, predicted)),
                "mae": float(mean_absolute_error(y_validation, predicted)),
                "rmse": float(np.sqrt(mean_squared_error(y_validation, predicted))),
            }
        if not all(np.isfinite(value) for value in metrics.values()):
            raise DataValidationError(f"fold {fold_number} produced non-finite metrics")
        metric_rows.append(metrics)
        summary = getattr(estimator, "training_summary_", {}) or {}
        early = summary.get("early_stopping", {}) or {}
        fold_result: dict[str, Any] = {
            "fold": fold_number, "seed": fold_seed,
            "train_rows": int(train_idx.size),
            "validation_rows": int(validation_idx.size),
            "fit_seconds": float(fit_seconds),
            "metrics": metrics,
            "training": {
                "device_used": summary.get("device_used"),
                "epochs_requested": summary.get("epochs_requested"),
                "epochs_run": summary.get("epochs_run"),
                "best_internal_validation_loss": early.get("best_val_loss"),
                "stopped_early": early.get("stopped_early"),
                "stopped_at_epoch": early.get("stopped_at_epoch"),
            },
        }
        if group_values is not None:
            train_groups = set(group_values[train_idx].tolist())
            validation_groups = set(group_values[validation_idx].tolist())
            disjoint = not bool(train_groups & validation_groups)
            if not disjoint:
                raise DataValidationError(f"fold {fold_number} split a {grouping_unit}")
            fold_result.update({
                "group_count_train": len(train_groups),
                "group_count_validation": len(validation_groups),
                "groups_disjoint": True,
            })
        fold_results.append(fold_result)
        del estimator
        if manager is not None and job_id is not None:
            manager.report_progress(
                job_id, min(99, int(100 * fold_number / folds)),
                f"cross-validation fold {fold_number}/{folds}",
                event=EventType.TRAINING_PROGRESS,
            )

    if cancel_event is not None and cancel_event.is_set():
        raise UseCaseCancelled(
            "CV cancelled before aggregate metrics were finalized"
        )
    names = list(metric_rows[0])
    metric_mean = {name: float(np.mean([row[name] for row in metric_rows])) for name in names}
    metric_std = {name: float(np.std([row[name] for row in metric_rows], ddof=1)) for name in names}
    return {
        "dataset_id": dataset_id, "network": network_name, "task": task,
        "strategy": strategy, "folds": folds, "seed": int(seed),
        "metric_mean": metric_mean, "metric_std": metric_std,
        "fold_results": fold_results,
        "protocol": {
            "estimator_per_fold": "fresh_instance",
            "preprocessing_fit_scope": "outer_training_fold_only",
            "early_stopping_scope": "internal_validation_subset_of_outer_training_fold",
            "outer_validation_used_for_fitting_or_early_stopping": False,
            "hyperparameter_policy": "fixed_across_folds_no_tuning",
            "selection_warning": "Use nested CV when selecting hyperparameters; these outer fold scores are not an unbiased post-selection estimate.",
            "grouping_unit": grouping_unit,
            "group_splits_disjoint": strategy in {"group", "scaffold"},
            "fold_execution": "sequential_single_estimator",
            "cancellation_granularity": "after_in_progress_fit_at_fold_boundary",
            "metric_contract": "pharmaml-ml-grid-cv/1",
            "metric_name": primary_scorer_name,
            "metric_implementation": (
                f"sklearn.metrics.get_scorer({primary_scorer_name!r})"
            ),
            "metric_direction": "maximize",
            "hyperparameter_selection": False,
            **cv_provenance,
        },
    }


# -- the GNN/MPNN lane (part13 Phase 5, the API leg) -----------------------


def train_gnn_network(
    graphs: list,
    labels: list[int],
    hyperparams: dict[str, Any],
    model_store,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
) -> dict:
    """Job/sync body: the REAL GraphClassifier fit + store registration
    (moved verbatim from the route's ``_gnn_train_body``;
    behavior-identical)."""
    if cancel_event is not None and cancel_event.is_set():
        raise UseCaseCancelled("Cancelled before the graph assembly stage.")
    if manager is not None and job_id is not None:
        # stage-level telemetry only — the torch GNN trainer has no
        # live per-epoch callback (loss_history_ lands AFTER the fit);
        # this lane never fabricates an epoch stream
        manager.report_progress(job_id, 5, "assembling the graph batch")
    estimator = GraphClassifier(**hyperparams)
    if manager is not None and job_id is not None:
        manager.report_progress(
            job_id, 50, "training the conv stack (history lands in loss_history_)"
        )
    started = time.monotonic()
    estimator.fit(graphs, labels)
    fit_seconds = time.perf_counter() - started
    train_accuracy = float(estimator.score(graphs, labels))
    record = TrainedModelRecord(
        model_id=f"mdl-{uuid.uuid4().hex[:12]}",
        model=estimator,
        name="gnn_graph_classifier",
        task="classification",
        dataset_id=None,  # no tabular dataset behind a graph model — honest
        target=None,
        features=[],  # node features are per-graph matrices, not columns
        n_train_rows=len(graphs),
        best_params={"network": "gnn", **hyperparams},
        cv_scores=None,  # no CV in this path — honest, not faked
        cv_mean=None,
        cv_std=None,
        fit_seconds=fit_seconds,
    )
    model_store.register(record)
    view = record.view()
    view["engine"] = "torch"
    view["graph_model"] = True
    view["predict_url"] = "/api/v1/dl/gnn-predict"
    return {
        "model": view,
        "train_accuracy": train_accuracy,
        "loss_history_tail": estimator.loss_history_[-5:],
        "n_graphs": len(graphs),
        "classes": [json_safe(c) for c in estimator.classes_],
        "conv": hyperparams.get("conv"),
        "pool": hyperparams.get("pool"),
    }


# -- the sequence-CNN lane (part18 §5.2, the API leg) -----------------------


def train_cnn_network(
    x: np.ndarray,
    y: np.ndarray,
    hyperparams: dict[str, Any],
    model_store,
    bus=None,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
) -> dict:
    """Job/sync body: the REAL SequenceCNN fit + store registration
    (moved verbatim from the route's ``_cnn_train_body``;
    behavior-identical)."""
    if cancel_event is not None and cancel_event.is_set():
        raise UseCaseCancelled("Cancelled before the sequence assembly stage.")
    task = hyperparams.pop("_task", "classification")
    cls = SequenceCNNClassifier if task == "classification" else SequenceCNNRegressor
    estimator = cls(**hyperparams)
    on_epoch = training_progress_hook(bus, manager, job_id)
    started = time.monotonic()
    estimator.fit(x, y, on_epoch=on_epoch)
    fit_seconds = time.perf_counter() - started
    record = TrainedModelRecord(
        model_id=f"mdl-{uuid.uuid4().hex[:12]}",
        model=estimator,
        name=f"sequence_cnn_{task}",
        task=task,
        dataset_id=None,  # no tabular dataset behind a sequence model — honest
        target=None,
        features=[],  # time-step channels are per-sequence matrices, not columns
        n_train_rows=len(x),
        best_params={"network": "sequence_cnn", **hyperparams},
        cv_scores=None,  # no CV in this path — honest, not faked
        cv_mean=None,
        cv_std=None,
        fit_seconds=fit_seconds,
    )
    model_store.register(record)
    view = record.view()
    view["engine"] = "torch"
    view["sequence_model"] = True
    view["predict_url"] = "/api/v1/dl/cnn-predict"
    out = {
        "model": view,
        "seq_len": int(x.shape[1]),
        "n_channels": int(x.shape[2]),
        "n_iter": int(estimator.n_iter_),
    }
    if task == "classification":
        out["classes"] = [json_safe(c) for c in estimator.classes_]
        out["train_accuracy"] = float(
            np.mean(estimator.predict(x) == y)
        )
    else:
        out["train_mae"] = float(np.mean(np.abs(estimator.predict(x) - y)))
    return out


# -- the tabular-autoencoder lane (part18 §5.5, the API leg) ---------------


def train_tabular_autoencoder(
    dataset_id: str,
    dataset_X,
    hyperparams: dict[str, Any],
    model_store,
    bus=None,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
) -> dict:
    """Job/sync body: the REAL TabularAutoencoder fit + registration
    (moved verbatim from the route's ``_autoencoder_train_body``;
    behavior-identical)."""
    if cancel_event is not None and cancel_event.is_set():
        raise UseCaseCancelled("Cancelled before the autoencoder build stage.")
    estimator = TabularAutoencoder(**hyperparams)
    on_epoch = training_progress_hook(bus, manager, job_id)
    started = time.monotonic()
    estimator.fit(dataset_X, on_epoch=on_epoch)
    fit_seconds = time.perf_counter() - started
    record = TrainedModelRecord(
        model_id=f"mdl-{uuid.uuid4().hex[:12]}",
        model=estimator,
        name="tabular_autoencoder",
        task="unsupervised",  # honest: representation/reconstruction lane
        dataset_id=dataset_id,
        target=None,
        features=[str(c) for c in dataset_X.columns],
        n_train_rows=len(dataset_X),
        best_params={"network": "autoencoder", **hyperparams},
        cv_scores=None,  # unsupervised — no CV metric exists, not faked
        cv_mean=None,
        cv_std=None,
        fit_seconds=fit_seconds,
    )
    model_store.register(record)
    view = record.view()
    view["engine"] = "torch"
    view["encode_url"] = "/api/v1/dl/autoencoder-encode"
    return {
        "model": view,
        "latent_dim": int(estimator.latent_dim),
        "n_iter": int(estimator.n_iter_),
        "mean_reconstruction_error": float(
            estimator.reconstruction_errors(dataset_X.to_numpy()).mean()
        ),
    }


# -- DL-4: the D-MPNN SMILES lane (the roadmap's row 16) --------------------

#: the lane's own carve minimum — the held-out validation needs both
#: sides (the tune lane's own rule, one vocabulary)
MIN_MPNN_ROWS = 12


def parse_smiles_rows(
    smiles_values: list[Any],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Parse the SMILES column row by row — the honest accounting.

    Returns the valid rows (index + molecule) and the rejected rows
    (index + the row's own error message): a null cell, a non-string,
    or a syntax/valence problem is a row-labeled rejection, never a
    silently dropped row and never a fake molecule.
    """
    from pharmaml.chem.molgraph import parse_smiles as _parse_smiles

    valid: list[dict[str, Any]] = []
    rejected: list[dict[str, Any]] = []
    for index, value in enumerate(smiles_values):
        if value is None or (isinstance(value, float) and np.isnan(value)):
            rejected.append(
                {"index": index, "smiles": None, "error": "a null cell"}
            )
            continue
        if not isinstance(value, str):
            rejected.append(
                {
                    "index": index,
                    "smiles": str(value),
                    "error": f"a {type(value).__name__} cell, not a string",
                }
            )
            continue
        try:
            molecule = _parse_smiles(value)
        except DataValidationError as exc:
            rejected.append(
                {"index": index, "smiles": value, "error": str(exc)}
            )
            continue
        valid.append({"index": index, "smiles": value, "molecule": molecule})
    return valid, rejected


def _validation_correlation(
    predictions: np.ndarray,
    targets: np.ndarray,
    *,
    n_rows: int,
) -> float | None:
    """Held-out Pearson r, or ``None`` when the correlation is undefined.

    A constant prediction or target side has zero variance, so Pearson r
    is undefined (never a fabricated 0).  Guarding before ``np.corrcoef``
    keeps that mathematical null from leaking a divide-by-zero warning.
    """
    if n_rows <= 2:
        return None
    pred = np.asarray(predictions, dtype=float)
    truth = np.asarray(targets, dtype=float)
    if (
        pred.size < 2
        or truth.size < 2
        or pred.size != truth.size
        or not np.isfinite(pred).all()
        or not np.isfinite(truth).all()
    ):
        return None
    if float(pred.std()) == 0.0 or float(truth.std()) == 0.0:
        return None
    corr = float(np.corrcoef(pred, truth)[0, 1])
    return corr if np.isfinite(corr) else None


def train_dmpnn(
    dataset_id: str,
    smiles_column: str,
    target_name: str,
    smiles_values: list[Any],
    target_values: list[Any],
    hyperparams: dict[str, Any],
    val_split: float,
    seed: int,
    model_store,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
) -> dict:
    """Job/sync body: the REAL DMPNN fit + the held-out validation
    (moved verbatim from the route's ``_mpnn_train_body``;
    behavior-identical)."""
    if cancel_event is not None and cancel_event.is_set():
        raise UseCaseCancelled("Cancelled before the SMILES assembly stage.")
    if manager is not None and job_id is not None:
        manager.report_progress(job_id, 5, "assembling the molecule batch")

    valid, rejected = parse_smiles_rows(smiles_values)
    # the honest null-target accounting rides the same lane
    rows: list[dict[str, Any]] = []
    for entry in valid:
        target = target_values[entry["index"]]
        if target is None or (
            isinstance(target, float) and np.isnan(target)
        ):
            rejected.append(
                {
                    "index": entry["index"],
                    "smiles": entry["smiles"],
                    "error": "a null target cell",
                }
            )
            continue
        rows.append(
            {
                "index": entry["index"],
                "smiles": entry["smiles"],
                "molecule": entry["molecule"],
                "target": float(target),
            }
        )
    if len(rows) < MIN_MPNN_ROWS:
        raise DataValidationError(
            f"the carve needs >= {MIN_MPNN_ROWS} parseable rows; the "
            f"column carries {len(rows)} (with {len(rejected)} "
            "rejected rows — the lane needs both sides of the split)"
        )

    # the seeded held-out carve (the roadmap's own validation step)
    rng = np.random.default_rng(seed)
    order = rng.permutation(len(rows))
    val_n = max(2, round(val_split * len(rows)))
    val_idx = sorted(int(i) for i in order[:val_n])
    train_idx = sorted(int(i) for i in order[val_n:])
    train_rows = [rows[i] for i in train_idx]
    val_rows = [rows[i] for i in val_idx]

    if manager is not None and job_id is not None:
        manager.report_progress(
            job_id, 45, "fitting the train side (the held-out carve)"
        )
    constructor = {
        key: hyperparams[key]
        for key in (
            "hidden_size",
            "depth",
            "ffn_hidden",
            "aggregation",
            "aggregation_norm",
            "dropout",
            "seed",
        )
    }
    fit_knobs = {
        "epochs": hyperparams["epochs"],
        "lr": hyperparams["lr"],
        "batch_size": hyperparams["batch_size"],
        "standardize": hyperparams["standardize"],
        "seed": seed,
    }
    started = time.monotonic()
    carve_model = DMPNN(**constructor)
    history = carve_model.fit(
        [row["molecule"] for row in train_rows],
        [row["target"] for row in train_rows],
        **fit_knobs,
    )
    val_predictions = carve_model.predict(
        [row["molecule"] for row in val_rows]
    ).ravel()
    val_targets = np.asarray([row["target"] for row in val_rows])
    val_rmse = float(
        np.sqrt(np.mean((val_predictions - val_targets) ** 2))
    )
    # a degenerate (constant) prediction or target side is honestly
    # null, never a serialized NaN and never a divide-by-zero warning
    val_corr = _validation_correlation(
        val_predictions, val_targets, n_rows=len(val_rows)
    )

    if manager is not None and job_id is not None:
        manager.report_progress(
            job_id, 85, "refitting on the full corpus (the shipped model)"
        )
    # the shipped model: the refit over the FULL parseable corpus
    # (the tune lane's own rule — the carve measures, the full fit
    # ships), registered like any trained model
    estimator = DMPNN(**constructor)
    refit_history = estimator.fit(
        [row["molecule"] for row in rows],
        [row["target"] for row in rows],
        **fit_knobs,
    )
    fit_seconds = time.perf_counter() - started
    record = TrainedModelRecord(
        model_id=f"mdl-{uuid.uuid4().hex[:12]}",
        model=estimator,
        name="dmpnn_molecular_regressor",
        task="regression",
        dataset_id=dataset_id,
        target=target_name,
        features=[smiles_column],
        n_train_rows=len(rows),
        best_params={"network": "dmpnn", **constructor},
        cv_scores=None,  # the held-out carve rides the response, not CV
        cv_mean=None,
        cv_std=None,
        fit_seconds=fit_seconds,
    )
    model_store.register(record)
    view = record.view()
    view["engine"] = "numpy"
    view["molecular_model"] = True
    view["predict_url"] = "/api/v1/dl/mpnn-predict"
    return {
        "model": view,
        "val_rmse": val_rmse,
        "val_n": len(val_rows),
        "val_correlation": val_corr,
        "train_history_tail": [float(v) for v in history[-5:]],
        "refit_history_tail": [float(v) for v in refit_history[-5:]],
        "n_rows": len(rows),
        "n_rejected": len(rejected),
        "rejected": rejected[:10],
        "n_parameters": estimator.n_parameters(),
        "held_out_note": (
            "the carve is seeded and held out: the val_rmse rides the "
            "train-side model's predictions on rows it never saw; the "
            "shipped model is the FULL-corpus refit (the tune lane's own "
            "rule — the carve measures, the full fit ships)"
        ),
    }
