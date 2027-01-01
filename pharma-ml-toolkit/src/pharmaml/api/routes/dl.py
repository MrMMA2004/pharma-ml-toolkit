"""``/api/v1/dl`` — the Deep Learning workspace's API surface over the
REAL torch backend (part10's queued row).

* ``GET /api/v1/dl/networks`` — the tabular torch families from
  :mod:`pharmaml.ml.neural` (DeepMLP / ResidualMLP, classifier and
  regressor), each with its live default hyperparameters read off
  the class signature (one source of truth, never re-declared).

part27 Phase 4 (R462): the six train bodies and the lane machinery
they own (the NETWORKS registry, the hyperparameter vocabulary, the
catalog projection, the per-epoch progress hook, the honest
SMILES-row parse accounting) moved verbatim to
``pharmaml.application.deep_learning`` (the Application layer — the
R461 unblocker realized: the use cases NAME the runtime record types
they construct instead of duck-typing the whole store surface).  This
route module keeps the **compatibility facades** (identical job-body
signatures and JobManager wiring), translates the use cases'
``UseCaseCancelled`` into the Job Manager's ``CancelledJob``, and
keeps auth/validation/DTO policy at this boundary (the direction
api → application → runtime → domain is enforced by
``tests/test_architecture_boundaries_r441.py``).
* ``POST /api/v1/dl/train`` — one torch network trained by its REAL
  ``fit(X, y, on_epoch=...)`` on a registered dataset (sync or
  managed job).  The estimator's own per-epoch hook drives the
  **training-progress events**: every epoch publishes
  ``training.progress`` (progress %, stage, epoch counter) and
  ``training.metrics`` (train/val losses, best val, staleness) on
  the session bus — in job mode the job record's progress tracks the
  epoch counter too.  This is the §9.3 training-progress vocabulary
  running on REAL telemetry, not a stub.
* ``POST /api/v1/dl/train`` with ``tune: true`` — DL-1 (the roadmap's
  row 13): the search lane over the SAME route.  A bounded per-key
  search block (``choices``, or ``low``/``high`` — int specs when
  both bounds are ints, float otherwise with optional ``log``
  sampling) over the SAME constructor vocabulary the route validates;
  the trials run through the in-house TPE/Random engine
  (:class:`pharmaml.ml.hpo.HPOStudy` — distinct from the classical
  ML ``train_model`` path, which uses scikit-learn ``GridSearchCV``): each
  candidate is built and fit on
  a seeded train side and scored on the held-out val side (the
  sklearn mixin semantics — accuracy / R², negated inside the study,
  the optuna rule).  Cancellation lands BETWEEN trials (the
  population-route precedent); the winner is refit on the full data
  with the full per-epoch telemetry and registers like any trained
  model — one prediction path for every trainer, never two.  The
  report mirrors the ML lane's TuneReport surface (the trial table +
  the best configuration + the best score) plus the honest extras:
  the refit's comparable score on the SAME carve, and the searched
  block echoed.

Predictions for a DL-trained model flow through
``POST /api/v1/ml/predict`` — the model registers in the same
session model store, so there is exactly one prediction path for
every trainer, never two.

The GNN/MPNN lane (part13 Phase 5's first item — the API leg):

* ``GET /api/v1/dl/networks`` — the tabular families + the GNN
  vocabulary (``CONV_NAMES`` / ``POOL_NAMES`` read off the backend —
  one source of truth).
* ``POST /api/v1/dl/gnn-train`` — :class:`pharmaml.ml.gnn.GraphClassifier`
  (conv stack → pool → linear head) trained on inline graph specs
  (node features + the 2×E endpoint list per graph) or on the
  backend's own ``synthetic_motif_graphs`` fixture (sync or managed
  job).  The torch GNN trainer exposes ``loss_history_`` after the
  fit, not a live per-epoch callback — the job's progress is the
  honest stage-level telemetry (assembling → training), never a
  fabricated epoch stream.  The fitted estimator registers in the
  session model store as a GRAPH model with its own predict path.
* ``POST /api/v1/dl/gnn-predict`` — the graph models' prediction
  path: label sets (and optional class probabilities) for inline
  graph rows from a session-trained GNN.  ``POST /api/v1/ml/predict``
  refuses graph models up front with the pointer here — one path
  per model class, never a tabular predict over graph weights.
* ``POST /api/v1/dl/gnn-explain`` — DL-2 (the roadmap's row 14): the
  graph models' explainability lane over the REAL
  ``pharmaml.ml.gnnxai`` engine: the per-edge importance table for
  inline graph rows through the chosen explainer (the learned mask
  of ``GNNExplainer``, the Shapley-guided ``SubgraphX``, the GAT
  attention coefficients, or the parametric ``PGExplainer`` — the
  one that trains its scorer over the request's own labeled graphs),
  each row carrying the fidelity_plus / fidelity_minus / sparsity
  verdicts and the deterministic circular node layout the backend
  computes for the sized-edge scatter.  A non-graph model is refused
  up front; the attention lane refuses non-GAT models with the
  engine's own message.  Sync by design (masked forward passes,
  seconds per explained graph).
* ``POST /api/v1/dl/efficiency`` — DL-3 (the roadmap's row 15): the
  efficiency lab over the REAL weight engines
  (``pharmaml.ml.quantization`` + ``pharmaml.ml.pruning``): the
  persisted tabular estimator's own 2-D weight matrices read off its
  ``_weights`` dict (the pickle-portable source of truth — exactly
  what a stage-11 checkpoint carries), quantized (int8 absmax or the
  QLoRA NF4 block pack with double-quantized scales) through the
  engine's own ``quantization_report`` (bits per weight, RMSE,
  relative error, the honest memory line over the float32 baseline)
  or magnitude-pruned (the engine's own local/global masks at a
  target sparsity, with the metric delta scored on the model's own
  training dataset through a pruned COPY — the persisted estimator
  is never mutated).  The report registers as a downloadable table
  artifact.  Sync by design (one matrix sweep per mode).
"""

from __future__ import annotations

import copy
import math
import tempfile
from collections.abc import Callable
from functools import partial
from pathlib import Path
from typing import Any, Literal

import numpy as np
import pandas as pd
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from pharmaml import __version__ as _toolkit_version
from pharmaml.application.deep_learning import (
    HYPERPARAM_SPEC,
    MIN_MPNN_ROWS,
    MIN_TUNE_ROWS,
    NETWORKS,
    accepted_keys,
    cross_validate_tabular_network,
    network_catalog,
    parse_smiles_rows,
    resolve_hyperparams,
    train_cnn_network,
    train_dmpnn,
    train_gnn_network,
    train_tabular_autoencoder,
    train_tabular_network,
    training_progress_hook,
    tune_tabular_network,
)
from pharmaml.exceptions import DataValidationError, ModelError
from pharmaml.ml.autoencoder import TabularAutoencoder
from pharmaml.ml.cnn import (
    SequenceCNNClassifier,
    SequenceCNNRegressor,
    synthetic_motif_sequences,
)
from pharmaml.ml.gnn import (
    CONV_NAMES,
    POOL_NAMES,
    Data,
    GnnError,
    GraphClassifier,
    synthetic_motif_graphs,
)
from pharmaml.ml.gnnxai import (
    AttentionExplainer,
    EdgeExplanation,
    GNNExplainer,
    PGExplainer,
    SubgraphX,
    fidelity_minus,
    fidelity_plus,
    sparsity,
)
from pharmaml.ml.hpo import (
    CategoricalParam,
    FloatParam,
    IntParam,
    SearchSpace,
)
from pharmaml.ml.mpnn import DMPNN
from pharmaml.ml.provenance import environment_snapshot
from pharmaml.ml.pruning import count_sparsity, magnitude_mask
from pharmaml.ml.quantization import quantization_report
from pharmaml.viz.report import export_table

from ..jobs import CancelledJob
from ..runs import build_dl_cross_validation_run, build_dl_hpo_run
from ..stores import json_safe

router = APIRouter(prefix="/dl", tags=["dl"])

# ---------------------------------------------------------------------------
# part27 Phase 4 (R462) — the dl route-family migration: the six train
# bodies (the tabular train body, the DL-1 search body, the GNN/CNN/
# autoencoder/D-MPNN train bodies) and the lane machinery they own (the
# NETWORKS registry, the hyperparameter vocabulary, the catalog
# projection, the per-epoch progress hook, the honest SMILES-row parse
# accounting) moved verbatim to ``pharmaml.application.deep_learning``
# (the Application layer; ADR: docs/ARCHITECTURE/ADR_MODULAR_MONOLITH.md).
# The names below are the **compatibility facades**: the job-body
# signatures, the JobManager wiring and the public API contract are
# unchanged.  This adapter layer translates the use cases'
# ``UseCaseCancelled`` into the Job Manager's ``CancelledJob``; auth,
# validation and DTO policy stay at this boundary.
# ---------------------------------------------------------------------------

#: Facades — the implementation moved to the application layer; the
#: aliases keep the historical import surface of this module stable for
#: every existing importer (identity-pinned to the owning module).
_NETWORKS = NETWORKS
_HYPERPARAM_SPEC = HYPERPARAM_SPEC
_MIN_TUNE_ROWS = MIN_TUNE_ROWS
_MIN_MPNN_ROWS = MIN_MPNN_ROWS
_network_catalog = network_catalog
_resolve_hyperparams = resolve_hyperparams
_accepted_keys = accepted_keys
_training_progress_hook = training_progress_hook
_parse_smiles_rows = parse_smiles_rows


class DLTrainRequest(BaseModel):
    dataset_id: str
    network: Literal[
        "deep_mlp_classifier",
        "deep_mlp_regressor",
        "residual_mlp_classifier",
        "residual_mlp_regressor",
        "tabular_transformer_classifier",
        "tabular_transformer_regressor",
    ]
    hyperparams: dict[str, Any] | None = None
    # DL-1 (the roadmap's row 13) — the search lane: tune=true
    # rides the same route with a bounded per-key search space over
    # the SAME constructor vocabulary (choices, or low/high — int
    # specs when both bounds are ints, float otherwise with optional
    # log sampling), through the in-house TPE/Hyperband engine
    tune: bool = False
    search: dict[str, dict[str, Any]] | None = None
    n_trials: int = Field(default=12, ge=1, le=50)
    sampler: Literal["tpe", "random"] = "tpe"
    seed: int = Field(default=0, ge=0, le=2**31 - 1)
    mode: Literal["job", "sync"] = "job"


class HPOProtocolResponse(BaseModel):
    kind: Literal["objective_holdout", "cross_validation"]
    strategy: str
    training_rows: int | None = None
    validation_rows: int | None = None
    fold_count: int | None = None
    split_sha256: str


class HPOTrialCountsResponse(BaseModel):
    requested: int = Field(ge=1)
    completed: int = Field(ge=0)
    failed: int | None
    pruned: int | None


class HPOBestResponse(BaseModel):
    params: dict[str, Any]
    score: float


class HPOResumeResponse(BaseModel):
    exact_checkpoint_resume: bool
    checkpoint_configured: bool
    resumed_trials: int = Field(ge=0)
    checkpoint_identity_sha256: str | None


class HPOProvenanceResponse(BaseModel):
    source_dataset_sha256: str | None
    dataset_content_sha256: str
    feature_order_sha256: str
    split_sha256: str
    configuration_sha256: str
    implementation_sha256: str | None


class HPOReportResponse(BaseModel):
    """Versioned HPO envelope; protocol and score role remain explicit."""

    schema_version: Literal["pharmaml-hpo-report/1"] = Field(alias="schema")
    workflow_family: Literal["tabular_dl", "classical_ml"]
    search_algorithm: Literal["tpe", "random", "grid_search_cv"]
    objective_name: str
    metric_direction: Literal["maximize", "minimize"]
    internal_objective_direction: Literal["maximize", "minimize"]
    trial_value_direction: Literal["maximize", "minimize"]
    score_role: Literal["hyperparameter_selection"]
    protocol: HPOProtocolResponse
    trial_counts: HPOTrialCountsResponse
    best: HPOBestResponse
    search_space: dict[str, Any]
    seed: int = Field(ge=0, le=2**31 - 1)
    resume: HPOResumeResponse
    provenance: HPOProvenanceResponse
    limitations: list[str]


class DLObjectiveSplitResponse(BaseModel):
    """The actual seeded objective split used for HPO candidate ranking."""

    strategy: Literal["seeded_random_holdout"]
    training_rows: int = Field(ge=1)
    validation_rows: int = Field(ge=2)
    fingerprint: str


class DLTuneTrialResponse(BaseModel):
    """One completed HPO trial in the study's smaller-is-better scale."""

    number: int = Field(ge=0)
    params: dict[str, Any]
    value: float
    duration: float | None = None


class DLTuneReportResponse(BaseModel):
    """Typed report for the DL hyperparameter-selection stage.

    best_score is a model-selection score on the repeated objective
    holdout, not an independent estimate of generalization. The final model
    is refit on all source rows, so no post-refit score on that holdout is
    published.
    """

    best_params: dict[str, Any]
    best_score: float
    score_role: Literal["hyperparameter_selection"]
    objective_split: DLObjectiveSplitResponse
    n_trials: int = Field(ge=1, le=50)
    task: Literal["classification", "regression"]
    trials: list[DLTuneTrialResponse]
    sampler: Literal["tpe", "random"]
    seed: int = Field(ge=0, le=2**31 - 1)
    searched: dict[str, dict[str, Any]]
    hpo_report: HPOReportResponse


class DLTrainSyncResponse(BaseModel):
    """Synchronous response; tune is null for fixed-configuration fit."""

    mode: Literal["sync"]
    model: dict[str, Any]
    tune: DLTuneReportResponse | None = None


class DLTrainJobResponse(BaseModel):
    """Managed-job submission response; its eventual result uses the job API."""

    mode: Literal["job"]
    job: dict[str, Any]


DLTrainResponse = DLTrainSyncResponse | DLTrainJobResponse


class DLCrossValidationRequest(BaseModel):
    """Fold-isolated evaluation of one fixed tabular Torch configuration."""

    dataset_id: str = Field(min_length=1)
    network: Literal[
        "deep_mlp_classifier", "deep_mlp_regressor",
        "residual_mlp_classifier", "residual_mlp_regressor",
        "tabular_transformer_classifier", "tabular_transformer_regressor",
    ]
    hyperparams: dict[str, Any] | None = None
    folds: int = Field(default=5, ge=2, le=10)
    strategy: Literal["auto", "stratified", "kfold", "group", "scaffold"] = "auto"
    group_column: str | None = None
    smiles_column: str | None = None
    seed: int = Field(default=42, ge=0, le=2**31 - 1)
    mode: Literal["job", "sync"] = "job"


class DLCrossValidationFoldResponse(BaseModel):
    fold: int = Field(ge=1)
    seed: int = Field(ge=0, le=2**31 - 1)
    train_rows: int = Field(ge=1)
    validation_rows: int = Field(ge=2)
    fit_seconds: float = Field(ge=0.0)
    metrics: dict[str, float]
    training: dict[str, Any]
    group_count_train: int | None = None
    group_count_validation: int | None = None
    groups_disjoint: bool | None = None


class DLCrossValidationSyncResponse(BaseModel):
    mode: Literal["sync"]
    dataset_id: str
    network: str
    task: Literal["classification", "regression"]
    strategy: Literal["stratified", "kfold", "group", "scaffold"]
    folds: int = Field(ge=2, le=10)
    seed: int = Field(ge=0, le=2**31 - 1)
    metric_mean: dict[str, float]
    metric_std: dict[str, float]
    fold_results: list[DLCrossValidationFoldResponse]
    protocol: dict[str, Any]


class DLCrossValidationJobResponse(BaseModel):
    mode: Literal["job"]
    job: dict[str, Any]


DLCrossValidationResponse = DLCrossValidationSyncResponse | DLCrossValidationJobResponse


def _dl_cv_body(
    dataset_id: str, dataset_X, dataset_y, network_name: str,
    hyperparams: dict[str, Any] | None, folds: int, strategy: str, seed: int,
    groups=None, smiles=None, manager=None, job_id: str | None = None,
    cancel_event=None, run_store=None, dataset_view=None, mode: str = "job",
) -> dict:
    """Run fold-isolated CV and record success/failure lineage."""
    from datetime import datetime, timezone

    from pharmaml.application.descriptors import UseCaseCancelled

    started_at = datetime.now(timezone.utc).isoformat()

    def record_run(
        status: str, result: dict[str, Any] | None = None,
        error: str | None = None,
    ) -> None:
        if run_store is None or dataset_view is None:
            return
        run_store.register(
            build_dl_cross_validation_run(
                mode=mode,
                job_id=job_id,
                dataset_view=dataset_view,
                network_name=network_name,
                task=_NETWORKS[network_name][1],
                hyperparams=hyperparams,
                folds=folds,
                strategy=strategy,
                random_seed=seed,
                result=result,
                environment=environment_snapshot(),
                toolkit_version=_toolkit_version,
                started_at=started_at,
                completed_at=datetime.now(timezone.utc).isoformat(),
                status=status,
                error=error,
            )
        )

    try:
        result = cross_validate_tabular_network(
            dataset_id, dataset_X, dataset_y, network_name, hyperparams,
            folds, strategy, seed, groups=groups, smiles=smiles,
            manager=manager, job_id=job_id, cancel_event=cancel_event,
        )
    except UseCaseCancelled as exc:
        record_run("cancelled", error=f"{type(exc).__name__}: {exc}")
        raise CancelledJob(
            str(exc), partial_results=exc.partial_results
        ) from exc
    except Exception as exc:
        record_run("failed", error=f"{type(exc).__name__}: {exc}")
        raise

    record_run("completed", result=result)
    return result


def _build_search_space(
    search: dict[str, dict[str, Any]] | None, network_name: str
) -> SearchSpace:
    """DL-1 — validate the per-key search block and build the space.

    Every key must live in the network's own constructor vocabulary
    (the same rule `_resolve_hyperparams` enforces); each entry is a
    ``choices`` list (categorical — the only lane for list-valued
    keys like ``hidden_layers``) or a ``low``/``high`` pair (ints
    when both bounds are ints, floats otherwise, ``log`` optional on
    the float lane).  Everything else is a 422 — a doomed search is
    a client error, never an asynchronous job failure.
    """
    if not search:
        raise HTTPException(
            status_code=422,
            detail=(
                "the tune lane needs a search block: {key: {choices: [...]} "
                "or {key: {low: ..., high: ..., log: bool}}} over the "
                f"network {network_name!r} constructor vocabulary"
            ),
        )
    accepted = _accepted_keys(network_name)
    space = SearchSpace()
    for key, spec in search.items():
        if key not in accepted:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"unknown search key {key!r}; network {network_name!r} "
                    f"accepts {sorted(accepted)}"
                ),
            )
        if not isinstance(spec, dict) or not spec:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"the search entry for {key!r} must be an object with "
                    "either choices: [...] or low/high bounds"
                ),
            )
        if "choices" in spec:
            choices = spec["choices"]
            if (
                not isinstance(choices, list)
                or len(choices) == 0
            ):
                raise HTTPException(
                    status_code=422,
                    detail=(
                        f"the search entry for {key!r} carries an empty "
                        "or non-list choices block"
                    ),
                )
            space.add(CategoricalParam(name=key, choices=tuple(choices)))
        elif "low" in spec and "high" in spec:
            low, high = spec["low"], spec["high"]
            for bound in (low, high):
                if isinstance(bound, bool) or not isinstance(bound, (int, float)):
                    raise HTTPException(
                        status_code=422,
                        detail=(
                            f"the search bounds for {key!r} must be numbers "
                            f"(got {bound!r})"
                        ),
                    )
            if not float(low) < float(high):
                raise HTTPException(
                    status_code=422,
                    detail=(
                        f"the search bounds for {key!r} must satisfy "
                        f"low < high (got {low!r} .. {high!r})"
                    ),
                )
            log = spec.get("log", False)
            if not isinstance(log, bool):
                raise HTTPException(
                    status_code=422,
                    detail=(f"the search log flag for {key!r} must be a boolean"),
                )
            if isinstance(low, int) and isinstance(high, int):
                space.add(IntParam(name=key, low=low, high=high))
            else:
                if float(low) <= 0.0 and log:
                    raise HTTPException(
                        status_code=422,
                        detail=(
                            f"a log search for {key!r} needs a positive "
                            f"low bound (got {low!r})"
                        ),
                    )
                space.add(
                    FloatParam(
                        name=key, low=float(low), high=float(high), log=log
                    )
                )
        else:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"the search entry for {key!r} carries neither choices "
                    "nor low/high bounds"
                ),
            )
    return space


@router.get("/networks")
def networks(request: Request) -> dict:
    return {
        "networks": _network_catalog(),
        "predict_url": "/api/v1/ml/predict",
        "note": (
            "predictions for a DL-trained model run through the single "
            "session prediction path /api/v1/ml/predict"
        ),
        "gnn": {
            "convs": list(CONV_NAMES),
            "pools": list(POOL_NAMES),
            "defaults": {"hidden": 16, "layers": 2, "lr": 0.05, "epochs": 200},
            "train_url": "/api/v1/dl/gnn-train",
            "predict_url": "/api/v1/dl/gnn-predict",
            "note": (
                "graph models predict through their own path — never the "
                "tabular one"
            ),
        },
    }


def _dl_train_body(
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
    """Compatibility facade →
    :func:`pharmaml.application.deep_learning.train_tabular_network`.

    Job/sync body: the real torch fit + the model registration — the
    orchestration lives in the application layer now.
    """

    # part29 Phase H — the deferred application-layer import (the exception
    # resolves at runtime; importing it eagerly rode the 700 ms stack)
    from pharmaml.application.descriptors import UseCaseCancelled
    try:
        return train_tabular_network(
            dataset_id, dataset_X, dataset_y, target, network_name,
            hyperparams, model_store,
            bus=bus, manager=manager, job_id=job_id,
            cancel_event=cancel_event,
        )
    except UseCaseCancelled as exc:
        raise CancelledJob(str(exc)) from exc




def _dl_matrix_bytes(X) -> int:
    """part27 Phase 8 (r609): the shared parallelism estimator — the
    central lane's RAM-estimate input, one source."""
    from pharmaml.ml.parallelism import _matrix_bytes

    return int(_matrix_bytes(X))


@router.post("/cross-validation", response_model=DLCrossValidationResponse)
def dl_cross_validation(
    req: DLCrossValidationRequest, request: Request
) -> DLCrossValidationJobResponse | DLCrossValidationSyncResponse:
    """Run fixed-configuration, fold-isolated CV for a tabular Torch model."""
    dataset = request.app.state.dataset_store.get(req.dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    _, task = _NETWORKS[req.network]
    if dataset.task != task:
        raise HTTPException(
            status_code=422,
            detail=f"network {req.network!r} is a {task} model but dataset is {dataset.task}",
        )
    hyperparams = _resolve_hyperparams(req.hyperparams, req.network)
    strategy = req.strategy
    if strategy == "auto":
        strategy = "stratified" if task == "classification" else "kfold"
    if strategy == "stratified" and task != "classification":
        raise HTTPException(status_code=422, detail="stratified CV is only valid for classification")
    if strategy == "kfold" and task != "regression":
        raise HTTPException(status_code=422, detail="plain KFold is reserved for regression")
    if len(dataset.X) != len(dataset.y):
        raise HTTPException(status_code=422, detail="dataset features and target are not row-aligned")
    if len(dataset.X) < req.folds * 2:
        raise HTTPException(
            status_code=422,
            detail=f"{req.folds}-fold CV needs at least {req.folds * 2} rows",
        )

    frame = getattr(dataset, "frame", None)
    groups = None
    smiles = None
    if strategy in {"group", "scaffold"} and (
        frame is None or len(frame) != len(dataset.X)
    ):
        raise HTTPException(
            status_code=422,
            detail="group/scaffold CV requires the original row-aligned dataset frame",
        )
    if strategy == "group":
        assert frame is not None  # validated for group/scaffold strategies above
        if not req.group_column:
            raise HTTPException(status_code=422, detail="group CV requires an explicit group_column")
        if req.group_column not in frame.columns:
            raise HTTPException(status_code=422, detail=f"group column {req.group_column!r} is not in the dataset")
        if req.group_column in dataset.X.columns or req.group_column == dataset.target:
            raise HTTPException(status_code=422, detail="group_column must be metadata, not a model feature or target")
        groups = frame[req.group_column].tolist()
    elif req.group_column is not None:
        raise HTTPException(status_code=422, detail="group_column is only accepted for group CV")
    if strategy == "scaffold":
        assert frame is not None  # validated for group/scaffold strategies above
        if not req.smiles_column:
            raise HTTPException(status_code=422, detail="scaffold CV requires an explicit smiles_column")
        if req.smiles_column not in frame.columns:
            raise HTTPException(status_code=422, detail=f"SMILES column {req.smiles_column!r} is not in the dataset")
        values = frame[req.smiles_column]
        if bool(values.isna().any()) or bool(values.astype(str).str.strip().eq("").any()):
            raise HTTPException(status_code=422, detail="scaffold CV refuses missing or blank SMILES values")
        smiles = values.astype(str).tolist()
    elif req.smiles_column is not None:
        raise HTTPException(status_code=422, detail="smiles_column is only accepted for scaffold CV")

    call_args = {
        "dataset_id": req.dataset_id, "dataset_X": dataset.X,
        "dataset_y": dataset.y, "network_name": req.network,
        "hyperparams": hyperparams, "folds": req.folds,
        "strategy": strategy, "seed": req.seed,
        "groups": groups, "smiles": smiles,
        "run_store": request.app.state.run_store,
        "dataset_view": dataset.view(),
        "mode": req.mode,
    }
    if req.mode == "sync":
        try:
            result = _dl_cv_body(**call_args)
        except DataValidationError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        return DLCrossValidationSyncResponse(mode="sync", **result)

    manager = request.app.state.job_manager
    job = manager.submit(
        "dl.cross-validation", "deep-learning", _dl_cv_body,
        configuration={
            "dataset_id": req.dataset_id, "network": req.network,
            "folds": req.folds, "strategy": strategy, "seed": req.seed,
            "hyperparams": hyperparams,
        },
        requested_workers=1, matrix_bytes=_dl_matrix_bytes(dataset.X),
        manager=manager, **call_args,
    )
    return DLCrossValidationJobResponse(mode="job", job=job.public())


@router.post("/train", response_model=DLTrainResponse)
def dl_train(
    req: DLTrainRequest, request: Request
) -> DLTrainJobResponse | DLTrainSyncResponse:
    store = request.app.state.dataset_store
    dataset = store.get(req.dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    _, natural_task = _NETWORKS[req.network]
    if dataset.task != natural_task:
        raise HTTPException(
            status_code=422,
            detail=(
                f"network {req.network!r} is a {natural_task} model but "
                f"dataset {req.dataset_id!r} is a {dataset.task} dataset"
            ),
        )
    # validate hyperparameters up front (both modes): a bad key is a
    # client error, not an asynchronous job failure
    _resolve_hyperparams(req.hyperparams, req.network)
    # DL-1: validate the search block up front too (a doomed search is
    # a client error, never an asynchronous job failure), and gate the
    # lane's own data minimum (the objective's carve needs both sides)
    space = None
    if req.tune:
        space = _build_search_space(req.search, req.network)
        if len(dataset.X) < 12:
            raise HTTPException(
                status_code=422,
                detail=(
                    "the tune lane carves a validation side for the "
                    "objective; the dataset carries "
                    f"{len(dataset.X)} rows and the route's own minimum is 12"
                ),
            )
    manager = request.app.state.job_manager
    model_store = request.app.state.model_store
    bus = request.app.state.bus
    if req.tune:
        if req.mode == "sync":
            assert space is not None  # built in the guard above
            tuned = _dl_tune_body(
                req.dataset_id, dataset.X, dataset.y, dataset.target,
                req.network, req.hyperparams, space,
                req.n_trials, req.sampler, req.seed,
                model_store, search_echo=req.search, bus=bus,
                run_store=request.app.state.run_store,
                dataset_view=dataset.view(), mode=req.mode,
                source_dataset_sha256=dataset.sha256,
            )
            return DLTrainSyncResponse(
                mode="sync",
                model=tuned["model"],
                tune=tuned["tune"],
            )
        record = manager.submit(
            "dl.train",
            "deep-learning",
            _dl_tune_body,
            configuration={
                "dataset_id": req.dataset_id,
                "network": req.network,
                "hyperparams": req.hyperparams or {},
                "tune": True,
                "search": req.search or {},
                "n_trials": req.n_trials,
                "sampler": req.sampler,
                "seed": req.seed,
            },
            dataset_id=req.dataset_id,
            dataset_X=dataset.X,
            dataset_y=dataset.y,
            target=dataset.target,
            network_name=req.network,
            hyperparams=req.hyperparams,
            space=space,
            n_trials=req.n_trials,
            sampler=req.sampler,
            seed=req.seed,
            model_store=model_store,
            search_echo=req.search,
            bus=bus,
            manager=manager,
            run_store=request.app.state.run_store,
            dataset_view=dataset.view(),
            mode=req.mode,
            source_dataset_sha256=dataset.sha256,
        )
        return DLTrainJobResponse(mode="job", job=record.public())
    if req.mode == "sync":
        # r774 (the absorption): the use case's contract is
        # ``{"model": view}`` — unwrap it so the typed response carries
        # the model view directly (the tune lane's own precedent).
        return DLTrainSyncResponse(
            mode="sync",
            model=_dl_train_body(
                req.dataset_id, dataset.X, dataset.y, dataset.target,
                req.network, req.hyperparams, model_store,
                bus=bus,
            )["model"],
            tune=None,
        )
    record = manager.submit(
        "dl.train",
        "deep-learning",
        _dl_train_body,
        configuration={
            "dataset_id": req.dataset_id,
            "network": req.network,
            "hyperparams": req.hyperparams or {},
        },
        # part27 Phase 8 (r609): the heavy DL training job draws the
        # same central budget lane — the matrix-bytes estimate from the
        # shared parallelism estimator, one worker by default (the DL
        # body's own execution is single-process torch; the budget
        # reserves its native-thread cap and RAM estimate)
        requested_workers=1,
        matrix_bytes=_dl_matrix_bytes(dataset.X),
        dataset_id=req.dataset_id,
        dataset_X=dataset.X,
        dataset_y=dataset.y,
        target=dataset.target,
        network_name=req.network,
        hyperparams=req.hyperparams,
        model_store=model_store,
        bus=bus,
        manager=manager,
    )
    return DLTrainJobResponse(mode="job", job=record.public())


# -- DL-1: the search lane body (the roadmap's row 13) ---------------------


def _dl_tune_body(
    dataset_id: str,
    dataset_X,
    dataset_y,
    target: str,
    network_name: str,
    hyperparams: dict[str, Any] | None,
    space: SearchSpace,
    n_trials: int,
    sampler: str,
    seed: int,
    model_store,
    search_echo: dict[str, dict[str, Any]] | None = None,
    bus=None,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
    run_store=None,
    dataset_view=None,
    mode: str = "job",
    source_dataset_sha256: str | None = None,
) -> dict:
    """Compatibility facade →
    :func:`pharmaml.application.deep_learning.tune_tabular_network`.

    Job/sync body: the search through the REAL TPE engine — the
    orchestration lives in the application layer now.
    """

    # part29 Phase H — the deferred application-layer import (the exception
    # resolves at runtime; importing it eagerly rode the 700 ms stack)
    from datetime import datetime, timezone

    from pharmaml.application.descriptors import UseCaseCancelled

    started_at = datetime.now(timezone.utc).isoformat()

    def record_run(
        status: str,
        tune_report: dict[str, Any] | None = None,
        model_view: dict[str, Any] | None = None,
        error: str | None = None,
    ) -> None:
        if run_store is None or dataset_view is None:
            return
        run_store.register(
            build_dl_hpo_run(
                mode=mode,
                job_id=job_id,
                dataset_view=dataset_view,
                network_name=network_name,
                task=_NETWORKS[network_name][1],
                hyperparams=hyperparams,
                tune_report=tune_report,
                model_view=model_view,
                random_seed=seed,
                environment=environment_snapshot(),
                toolkit_version=_toolkit_version,
                started_at=started_at,
                completed_at=datetime.now(timezone.utc).isoformat(),
                status=status,
                error=error,
            )
        )

    try:
        result = tune_tabular_network(
            dataset_id, dataset_X, dataset_y, target, network_name,
            hyperparams, space, n_trials, sampler, seed, model_store,
            search_echo=search_echo, bus=bus, manager=manager,
            job_id=job_id, cancel_event=cancel_event,
            source_dataset_sha256=source_dataset_sha256,
        )
    except UseCaseCancelled as exc:
        partial = exc.partial_results or {}
        record_run(
            "cancelled",
            tune_report=partial.get("tune") if isinstance(partial, dict) else None,
            error=f"{type(exc).__name__}: {exc}",
        )
        raise CancelledJob(
            str(exc), partial_results=exc.partial_results
        ) from exc
    except Exception as exc:
        record_run("failed", error=f"{type(exc).__name__}: {exc}")
        raise

    record_run(
        "completed",
        tune_report=result.get("tune"),
        model_view=result.get("model"),
    )
    return result


# -- the GNN/MPNN lane (part13 Phase 5, the API leg) -----------------------

class GnnGraphSpec(BaseModel):
    """One graph: node features + the 2×E source→destination endpoints."""

    x: list[list[float]] = Field(min_length=1)
    edge_index: list[list[int]] = Field(min_length=0)

    def to_data(self) -> Data:
        try:
            return Data(
                np.asarray(self.x, dtype=float),
                np.asarray(self.edge_index, dtype=int),
            )
        except DataValidationError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc


class GnnTrainRequest(BaseModel):
    # unique OpenAPI component names (the family's anti-collision rule)
    graphs: list[GnnGraphSpec] | None = Field(
        default=None, min_length=2, max_length=500
    )
    labels: list[int] | None = Field(
        default=None, min_length=2, max_length=500
    )
    synthetic_n: int | None = Field(default=None, ge=10, le=500)
    seed: int | None = Field(default=None, ge=0, le=2**31 - 1)
    conv: Literal["gcn", "sage", "gin", "gat", "edge"] = "gcn"
    pool: Literal["mean", "sum", "max", "topk", "sag"] = "mean"
    hidden: int = Field(default=16, ge=1, le=128)
    layers: int = Field(default=2, ge=1, le=6)
    lr: float = Field(default=0.05, gt=0.0, le=1.0)
    epochs: int = Field(default=200, ge=1, le=2000)
    weight_decay: float = Field(default=0.0, ge=0.0, le=1.0)
    heads: int = Field(default=1, ge=1, le=8)
    ratio: float = Field(default=0.5, gt=0.0, lt=1.0)
    mode: Literal["job", "sync"] = "job"


class GnnPredictRequest(BaseModel):
    model_id: str
    graphs: list[GnnGraphSpec] = Field(min_length=1, max_length=500)
    probabilities: bool = False


def _gnn_train_body(
    graphs: list[Data],
    labels: list[int],
    hyperparams: dict[str, Any],
    model_store,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
) -> dict:
    """Compatibility facade →
    :func:`pharmaml.application.deep_learning.train_gnn_network`.

    Job/sync body: the real GraphClassifier fit + the model
    registration — the orchestration lives in the application layer
    now.
    """

    # part29 Phase H — the deferred application-layer import (the exception
    # resolves at runtime; importing it eagerly rode the 700 ms stack)
    from pharmaml.application.descriptors import UseCaseCancelled
    try:
        return train_gnn_network(
            graphs, labels, hyperparams, model_store,
            manager=manager, job_id=job_id, cancel_event=cancel_event,
        )
    except UseCaseCancelled as exc:
        raise CancelledJob(str(exc)) from exc


@router.post("/gnn-train")
def gnn_train(req: GnnTrainRequest, request: Request) -> dict:
    specs = req.graphs
    synthetic_n = req.synthetic_n
    if specs is None:
        if synthetic_n is None:
            raise HTTPException(
                status_code=422,
                detail="the trainer needs inline graphs+labels or synthetic_n",
            )
        fixture, y = synthetic_motif_graphs(synthetic_n, seed=req.seed)
        graphs = list(fixture)
        labels = [int(v) for v in y]
    else:
        if synthetic_n is not None:
            raise HTTPException(
                status_code=422,
                detail="pass either inline graphs or synthetic_n, not both",
            )
        if req.labels is None:
            raise HTTPException(
                status_code=422,
                detail="inline graphs need their labels",
            )
        if len(specs) != len(req.labels):
            raise HTTPException(
                status_code=422,
                detail=(
                    f"graphs has {len(specs)} rows; labels has "
                    f"{len(req.labels)} (one label per graph)"
                ),
            )
        graphs = [spec.to_data() for spec in specs]
        labels = list(req.labels)
    widths = {int(g.x.shape[1]) for g in graphs}
    if len(widths) > 1:
        raise HTTPException(
            status_code=422,
            detail=(
                "all graphs must share one node-feature width; got "
                f"{sorted(widths)}"
            ),
        )
    hyperparams = {
        "hidden": req.hidden,
        "layers": req.layers,
        "conv": req.conv,
        "pool": req.pool,
        "lr": req.lr,
        "epochs": req.epochs,
        "weight_decay": req.weight_decay,
        "heads": req.heads,
        "ratio": req.ratio,
        "seed": req.seed,
    }
    manager = request.app.state.job_manager
    model_store = request.app.state.model_store
    if req.mode == "sync":
        return {
            "mode": "sync",
            **_gnn_train_body(graphs, labels, hyperparams, model_store),
        }
    record = manager.submit(
        "dl.gnn-train",
        "deep-learning",
        _gnn_train_body,
        configuration={
            "n_graphs": len(graphs),
            "conv": req.conv,
            "pool": req.pool,
            "epochs": req.epochs,
            "synthetic": req.synthetic_n is not None,
        },
        graphs=graphs,
        labels=labels,
        hyperparams=hyperparams,
        model_store=model_store,
        manager=manager,
    )
    return {"mode": "job", "job": record.public()}


@router.post("/gnn-predict")
def gnn_predict(req: GnnPredictRequest, request: Request) -> dict:
    model_record = request.app.state.model_store.get(req.model_id)
    if model_record is None:
        raise HTTPException(status_code=404, detail="Unknown model_id.")
    if not isinstance(model_record.model, GraphClassifier):
        raise HTTPException(
            status_code=422,
            detail=(
                f"model {req.model_id} is not a graph model; graph "
                "prediction needs a GNN trained through /api/v1/dl/gnn-train"
            ),
        )
    graphs = [spec.to_data() for spec in req.graphs]
    width = int(getattr(model_record.model, "n_features_in_", -1))
    bad = [
        i for i, g in enumerate(graphs)
        if width >= 0 and int(g.x.shape[1]) != width
    ]
    if bad:
        raise HTTPException(
            status_code=422,
            detail=(
                f"the GNN was trained on {width}-wide node features; graph "
                f"{bad[0]} has {int(graphs[bad[0]].x.shape[1])}"
            ),
        )
    try:
        predictions = model_record.model.predict(graphs)
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    payload: dict[str, Any] = {
        "model_id": req.model_id,
        "n_graphs": len(graphs),
        "predictions": [json_safe(p) for p in predictions],
        "classes": [
            json_safe(c) for c in model_record.model.classes_
        ],
    }
    if req.probabilities:
        probabilities = model_record.model.predict_proba(graphs)
        payload["probabilities"] = json_safe(
            [list(row) for row in probabilities]
        )
    return payload


# -- the sequence-CNN lane (part18 §5.2, the API leg) -----------------------

class CnnSequenceSpec(BaseModel):
    """One sequence: a list of feature-vector time steps."""

    steps: list[list[float]] = Field(min_length=1, max_length=512)


class CnnTrainRequest(BaseModel):
    # unique OpenAPI component names (the family's anti-collision rule)
    sequences: list[CnnSequenceSpec] | None = Field(
        default=None, min_length=2, max_length=500
    )
    labels: list[float] | None = Field(default=None, min_length=2, max_length=500)
    synthetic_n: int | None = Field(default=None, ge=10, le=500)
    seed: int | None = Field(default=None, ge=0, le=2**31 - 1)
    task: Literal["classification", "regression"] = "classification"
    channels: int = Field(default=16, ge=1, le=128)
    kernel: int = Field(default=3, ge=1, le=31)
    n_layers: int = Field(default=2, ge=1, le=6)
    epochs: int = Field(default=120, ge=1, le=2000)
    batch_size: int = Field(default=32, ge=1, le=512)
    learning_rate: float = Field(default=1e-3, gt=0.0, le=1.0)
    weight_decay: float = Field(default=1e-4, ge=0.0, le=1.0)
    patience: int = Field(default=15, ge=1, le=100)
    val_split: float = Field(default=0.15, ge=0.0, lt=1.0)
    random_state: int = Field(default=42, ge=0, le=2**31 - 1)
    mode: Literal["job", "sync"] = "job"


class CnnPredictRequest(BaseModel):
    model_id: str
    sequences: list[CnnSequenceSpec] = Field(min_length=1, max_length=500)
    probabilities: bool = False


def _cnn_train_body(
    x: np.ndarray,
    y: np.ndarray,
    hyperparams: dict[str, Any],
    model_store,
    bus=None,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
) -> dict:
    """Compatibility facade →
    :func:`pharmaml.application.deep_learning.train_cnn_network`.

    Job/sync body: the real SequenceCNN fit + the model registration —
    the orchestration lives in the application layer now.
    """

    # part29 Phase H — the deferred application-layer import (the exception
    # resolves at runtime; importing it eagerly rode the 700 ms stack)
    from pharmaml.application.descriptors import UseCaseCancelled
    try:
        return train_cnn_network(
            x, y, hyperparams, model_store,
            bus=bus, manager=manager, job_id=job_id,
            cancel_event=cancel_event,
        )
    except UseCaseCancelled as exc:
        raise CancelledJob(str(exc)) from exc


@router.post("/cnn-train")
def cnn_train(req: CnnTrainRequest, request: Request) -> dict:
    if req.sequences is None and req.synthetic_n is None:
        raise HTTPException(
            status_code=422,
            detail="the trainer needs inline sequences+labels or synthetic_n",
        )
    if req.sequences is not None and req.synthetic_n is not None:
        raise HTTPException(
            status_code=422,
            detail="pass either inline sequences or synthetic_n, not both",
        )
    if req.synthetic_n is not None:
        # the deterministic motif fixture (classification only)
        if req.task != "classification":
            raise HTTPException(
                status_code=422,
                detail="synthetic_n trains the binary motif fixture (classification)",
            )
        seed = int(req.seed) if req.seed is not None else 42
        x, y = synthetic_motif_sequences(
            int(req.synthetic_n), seed=seed
        )
    else:
        assert req.sequences is not None and req.labels is not None  # narrow types
        if len(req.sequences) != len(req.labels):
            raise HTTPException(
                status_code=422,
                detail=(
                    f"sequences has {len(req.sequences)} rows; labels has "
                    f"{len(req.labels)} (one label per sequence)"
                ),
            )
        try:
            x = np.asarray(
                [s.steps for s in req.sequences], dtype=np.float64
            )
            y = np.asarray(req.labels, dtype=np.float64)
        except (TypeError, ValueError) as exc:
            raise HTTPException(
                status_code=422,
                detail=f"sequences must be rectangular numeric steps: {exc}",
            ) from exc
    hyperparams = {
        "channels": req.channels,
        "kernel": req.kernel,
        "n_layers": req.n_layers,
        "epochs": req.epochs,
        "batch_size": req.batch_size,
        "learning_rate": req.learning_rate,
        "weight_decay": req.weight_decay,
        "patience": req.patience,
        "val_split": req.val_split,
        "random_state": req.seed if req.seed is not None else req.random_state,
    }
    manager = request.app.state.job_manager
    model_store = request.app.state.model_store
    bus = request.app.state.bus
    if req.mode == "sync":
        try:
            sync_params: dict[str, Any] = dict(hyperparams)
            sync_params["_task"] = req.task
            return {
                "mode": "sync",
                **_cnn_train_body(x, y, sync_params, model_store, bus=bus),
            }
        except (DataValidationError, ModelError, ValueError) as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
    params: dict[str, Any] = dict(hyperparams)
    params["_task"] = req.task
    record = manager.submit(
        "dl.cnn-train",
        "deep-learning",
        _cnn_train_body,
        configuration={
            "n_sequences": int(x.shape[0]),
            "task": req.task,
            "epochs": req.epochs,
            "synthetic": req.synthetic_n is not None,
        },
        x=x,
        y=y,
        hyperparams=params,
        model_store=model_store,
        bus=bus,
        manager=manager,
    )
    return {"mode": "job", "job": record.public()}


@router.post("/cnn-predict")
def cnn_predict(req: CnnPredictRequest, request: Request) -> dict:
    model_record = request.app.state.model_store.get(req.model_id)
    if model_record is None:
        raise HTTPException(status_code=404, detail="Unknown model_id.")
    model = model_record.model
    if not isinstance(model, (SequenceCNNClassifier, SequenceCNNRegressor)):
        raise HTTPException(
            status_code=422,
            detail=(
                f"model {req.model_id} is not a sequence model; sequence "
                "prediction needs a CNN trained through /api/v1/dl/cnn-train"
            ),
        )
    try:
        x = np.asarray([s.steps for s in req.sequences], dtype=np.float64)
    except (TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=422,
            detail=f"sequences must be rectangular numeric steps: {exc}",
        ) from exc
    try:
        predictions = model.predict(x)
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    payload: dict[str, Any] = {
        "model_id": req.model_id,
        "n_sequences": len(req.sequences),
        "predictions": [json_safe(p) for p in predictions],
    }
    if req.probabilities and isinstance(model, SequenceCNNClassifier):
        probabilities = model.predict_proba(x)
        payload["probabilities"] = json_safe([list(row) for row in probabilities])
        payload["classes"] = [json_safe(c) for c in model.classes_]
    return payload


# -- the tabular-autoencoder lane (part18 §5.5, the API leg) ------------------

class AutoencoderTrainRequest(BaseModel):
    dataset_id: str
    hidden_layers: list[int] = Field(default=[64], min_length=0, max_length=8)
    latent_dim: int = Field(default=8, ge=1, le=64)
    epochs: int = Field(default=120, ge=1, le=2000)
    batch_size: int = Field(default=32, ge=1, le=512)
    learning_rate: float = Field(default=1e-3, gt=0.0, le=1.0)
    weight_decay: float = Field(default=1e-4, ge=0.0, le=1.0)
    patience: int = Field(default=15, ge=1, le=100)
    val_split: float = Field(default=0.15, ge=0.0, lt=1.0)
    random_state: int = Field(default=42, ge=0, le=2**31 - 1)
    mode: Literal["job", "sync"] = "job"


class AutoencoderEncodeRequest(BaseModel):
    model_id: str
    dataset_id: str | None = None
    rows: list[dict[str, Any]] | None = Field(default=None, min_length=1)
    top_k: int = Field(default=10, ge=1, le=100)


def _autoencoder_train_body(
    dataset_id: str,
    dataset_X,
    hyperparams: dict[str, Any],
    model_store,
    bus=None,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
) -> dict:
    """Compatibility facade →
    :func:`pharmaml.application.deep_learning.train_tabular_autoencoder`.

    Job/sync body: the real TabularAutoencoder fit + the registration —
    the orchestration lives in the application layer now.
    """

    # part29 Phase H — the deferred application-layer import (the exception
    # resolves at runtime; importing it eagerly rode the 700 ms stack)
    from pharmaml.application.descriptors import UseCaseCancelled
    try:
        return train_tabular_autoencoder(
            dataset_id, dataset_X, hyperparams, model_store,
            bus=bus, manager=manager, job_id=job_id,
            cancel_event=cancel_event,
        )
    except UseCaseCancelled as exc:
        raise CancelledJob(str(exc)) from exc


@router.post("/autoencoder-train")
def autoencoder_train(req: AutoencoderTrainRequest, request: Request) -> dict:
    store = request.app.state.dataset_store
    dataset = store.get(req.dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    ae_params = {
        "hidden_layers": tuple(req.hidden_layers),
        "latent_dim": req.latent_dim,
        "epochs": req.epochs,
        "batch_size": req.batch_size,
        "learning_rate": req.learning_rate,
        "weight_decay": req.weight_decay,
        "patience": req.patience,
        "val_split": req.val_split,
        "random_state": req.random_state,
    }
    manager = request.app.state.job_manager
    model_store = request.app.state.model_store
    bus = request.app.state.bus
    if req.mode == "sync":
        try:
            return {
                "mode": "sync",
                **_autoencoder_train_body(
                    req.dataset_id, dataset.X, ae_params, model_store, bus=bus
                ),
            }
        except (DataValidationError, ModelError, ValueError) as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
    record = manager.submit(
        "dl.autoencoder-train",
        "deep-learning",
        _autoencoder_train_body,
        configuration={
            "dataset_id": req.dataset_id,
            "latent_dim": req.latent_dim,
            "epochs": req.epochs,
        },
        dataset_id=req.dataset_id,
        dataset_X=dataset.X,
        hyperparams=ae_params,
        model_store=model_store,
        bus=bus,
        manager=manager,
    )
    return {"mode": "job", "job": record.public()}


@router.post("/autoencoder-encode")
def autoencoder_encode(req: AutoencoderEncodeRequest, request: Request) -> dict:
    model_record = request.app.state.model_store.get(req.model_id)
    if model_record is None:
        raise HTTPException(status_code=404, detail="Unknown model_id.")
    model = model_record.model
    if not isinstance(model, TabularAutoencoder):
        raise HTTPException(
            status_code=422,
            detail=(
                f"model {req.model_id} is not a tabular autoencoder; the "
                "encode lane needs one trained through /api/v1/dl/autoencoder-train"
            ),
        )
    if (req.dataset_id is None) == (req.rows is None):
        raise HTTPException(
            status_code=422,
            detail="pass either dataset_id or inline rows, not both",
        )
    if req.dataset_id is not None:
        dataset = request.app.state.dataset_store.get(req.dataset_id)
        if dataset is None:
            raise HTTPException(status_code=404, detail="Unknown dataset_id.")
        X = dataset.X
        expected_features = [str(column) for column in model_record.features]
        actual_features = (
            [str(column) for column in X.columns]
            if hasattr(X, "columns")
            else []
        )
        if expected_features and actual_features:
            missing = [column for column in expected_features if column not in actual_features]
            extra = [column for column in actual_features if column not in expected_features]
            if missing or extra:
                raise HTTPException(
                    status_code=422,
                    detail=(
                        "the new dataset's autoencoder feature contract does not match "
                        f"the trained model; missing={missing}, extra={extra}"
                    ),
                )
            # Names, not just width, establish feature identity. Align a
            # reordered dataset to the exact training order before inference.
            X = X.loc[:, expected_features]
        elif expected_features and not actual_features:
            raise HTTPException(
                status_code=422,
                detail="the selected dataset does not expose feature column names required by this autoencoder",
            )
        X_arr = X.to_numpy() if hasattr(X, "to_numpy") else np.asarray(X)
    else:
        try:
            X_arr = np.asarray(
                [[float(v) for v in row.values()] for row in (req.rows or [])],
                dtype=np.float64,
            )
        except (TypeError, ValueError) as exc:
            raise HTTPException(
                status_code=422,
                detail=f"rows must be numeric feature vectors: {exc}",
            ) from exc
    try:
        latent = model.encode(X_arr)
        errors = model.reconstruction_errors(X_arr)
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    top = np.argsort(errors)[::-1][: req.top_k].tolist()
    return {
        "model_id": req.model_id,
        "n_rows": int(X_arr.shape[0]),
        "latent_dim": int(latent.shape[1]),
        "latent": json_safe(latent.tolist()),
        "reconstruction_errors": json_safe(errors.tolist()),
        "mean_reconstruction_error": float(np.mean(errors)),
        "top_outliers": [
            {"index": int(i), "error": float(errors[i])} for i in top
        ],
        "note": (
            "reconstruction error is a heuristic outlier ranking — not "
            "ground truth (the dedicated anomaly lane owns Isolation Forest)"
        ),
    }


# -- DL-2: the GNN explainability lane (the roadmap's row 14) -------------


def _circular_layout(n_nodes: int) -> list[list[float]]:
    """The deterministic node positions for the sized-edge scatter.

    One node per angle on the unit circle — dependency-free and stable
    (the same graph always draws the same way; no spring iterations,
    no networkx, nothing random).
    """
    if n_nodes <= 0:
        return []
    if n_nodes == 1:
        return [[0.0, 0.0]]
    return [
        [
            round(math.cos(2.0 * math.pi * i / n_nodes), 6),
            round(math.sin(2.0 * math.pi * i / n_nodes), 6),
        ]
        for i in range(n_nodes)
    ]


class GnnExplainRequest(BaseModel):
    """POST /api/v1/dl/gnn-explain — DL-2's edge-attribution body."""

    model_id: str
    # the honest sync bound: masked forward passes are seconds per
    # explained graph — 20 keeps the worst request in the tens of
    # seconds, never the minutes a job would deserve
    graphs: list[GnnGraphSpec] = Field(min_length=1, max_length=20)
    # one label per graph — the PGExplainer's OWN training signal (its
    # scorer fits over the request's graphs); unused by the other
    # three methods (a label with them is a 422, never a silent skip)
    labels: list[int] | None = Field(default=None, min_length=1, max_length=20)
    method: Literal[
        "gnnexplainer", "pgexplainer", "attention", "subgraphx"
    ] = "gnnexplainer"
    top_k: int = Field(default=8, ge=1, le=100)
    # the class to explain (stamped onto every graph's y so every
    # explainer and both fidelity passes agree on ONE target); null =
    # the model's own argmax prediction per graph
    target: int | None = None
    seed: int = Field(default=0, ge=0, le=2**31 - 1)
    # the optimizer iters knob (gnnexplainer/pgexplainer only — the
    # teaching default 200/150 lands when null; subgraphx/attention
    # carry their own sampling scales)
    iters: int | None = Field(default=None, ge=10, le=2000)


@router.post("/gnn-explain")
def gnn_explain(req: GnnExplainRequest, request: Request) -> dict:
    """DL-2 — the graph models' edge attribution (sync by design).

    The REAL `pharmaml.ml.gnnxai` engine over a session-trained GNN:
    the chosen explainer's per-edge importance (aligned with each
    graph's own `edge_index` columns), the fidelity_plus /
    fidelity_minus drops, the sparsity, and the deterministic
    circular layout the frontend renders the sized-edge scatter
    over.  The explained subgraph never exceeds the full graph —
    `top_edges` is a subset of the edge columns by construction.
    """
    model_record = request.app.state.model_store.get(req.model_id)
    if model_record is None:
        raise HTTPException(status_code=404, detail="Unknown model_id.")
    model = model_record.model
    if not isinstance(model, GraphClassifier):
        raise HTTPException(
            status_code=422,
            detail=(
                f"model {req.model_id} is not a graph model; the "
                "explainability lane needs one trained through "
                "POST /api/v1/dl/gnn-train"
            ),
        )
    if req.labels is not None and req.method != "pgexplainer":
        raise HTTPException(
            status_code=422,
            detail=(
                "labels ride the pgexplainer lane only (its scorer "
                "trains over the request's own labeled graphs); the "
                f"{req.method!r} explainer takes graphs alone"
            ),
        )
    if req.method == "pgexplainer" and req.labels is None:
        raise HTTPException(
            status_code=422,
            detail=(
                "the pgexplainer lane needs labels: one per graph (its "
                "parametric scorer trains over the request's own graphs)"
            ),
        )
    if (
        req.labels is not None
        and len(req.labels) != len(req.graphs)
    ):
        raise HTTPException(
            status_code=422,
            detail=(
                f"labels carries {len(req.labels)} entries for "
                f"{len(req.graphs)} graphs — exactly one per graph"
            ),
        )
    if req.iters is not None and req.method not in (
        "gnnexplainer",
        "pgexplainer",
    ):
        raise HTTPException(
            status_code=422,
            detail=(
                f"the iters knob rides the optimizer explainers only "
                f"(gnnexplainer/pgexplainer); {req.method!r} carries its "
                "own sampling scales"
            ),
        )
    # the graphs (and the target stamp so every explainer + both
    # fidelity passes agree on ONE target class)
    datas: list[Data] = [spec.to_data() for spec in req.graphs]
    if req.target is not None:
        for data in datas:
            data.y = np.asarray(req.target, dtype=int)
    elif req.method == "pgexplainer":
        # the PG scorer's own training targets: the per-graph labels
        for data, label in zip(datas, req.labels or [], strict=False):
            data.y = np.asarray(int(label), dtype=int)

    explainer: GNNExplainer | PGExplainer | AttentionExplainer | SubgraphX
    # the per-method callable: SubgraphX's explain carries no top_k
    # (its own sampling scales) — the other three do
    explain_fn: Callable[[GraphClassifier, Data], EdgeExplanation]
    if req.method == "gnnexplainer":
        explainer = GNNExplainer(
            iters=(req.iters if req.iters is not None else 200),
            seed=req.seed,
        )
        explain_fn = partial(explainer.explain, top_k=req.top_k)
    elif req.method == "subgraphx":
        explainer = SubgraphX(seed=req.seed)
        explain_fn = explainer.explain
    elif req.method == "attention":
        explainer = AttentionExplainer()
        explain_fn = partial(explainer.explain, top_k=req.top_k)
    else:
        explainer = PGExplainer(
            iters=(req.iters if req.iters is not None else 150),
            seed=req.seed,
        )
        try:
            explainer.fit(model, datas, np.asarray(req.labels or [], dtype=int))
        except GnnError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        explain_fn = partial(explainer.explain, top_k=req.top_k)

    rows: list[dict[str, Any]] = []
    for index, data in enumerate(datas):
        try:
            explanation = explain_fn(model, data)
            fid_plus = fidelity_plus(model, data, explanation)
            fid_minus = fidelity_minus(model, data, explanation)
            spar = sparsity(explanation)
        except GnnError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        n_nodes = int(np.asarray(data.x).shape[0])
        rows.append(
            {
                "index": index,
                "n_nodes": n_nodes,
                "n_edges": int(explanation.scores.size),
                "target_class": int(explanation.target_class),
                "method": explanation.method,
                "scores": [float(s) for s in explanation.scores],
                "top_edges": [int(e) for e in explanation.top_edges],
                "fidelity_plus": float(fid_plus),
                "fidelity_minus": float(fid_minus),
                "sparsity": float(spar),
                "extra": json_safe(explanation.extra),
                "edge_index": [
                    [int(data.edge_index[0, c]), int(data.edge_index[1, c])]
                    for c in range(data.edge_index.shape[1])
                ],
                "layout": {
                    "kind": "circular",
                    "nodes": _circular_layout(n_nodes),
                },
            }
        )
    return {
        "mode": "sync",
        "model_id": req.model_id,
        "method": req.method,
        "top_k": req.top_k,
        "seed": req.seed,
        "graphs": rows,
        "note": (
            "the per-edge scores are aligned with each graph's own "
            "edge_index columns; fidelity_plus is the drop when the top "
            "edges are removed, fidelity_minus the drop when only they "
            "remain; the layout is the deterministic circular node "
            "position (the sized-edge scatter's canvas)"
        ),
    }


# -- DL-3: the efficiency lab (the roadmap's row 15) ------------------------

#: the route's mode tokens -> the quantization engine's own method
#: tokens (one vocabulary translation, never a second engine)
_EFFICIENCY_QUANT_METHODS: dict[str, str] = {
    "quantize_int8": "int8",
    "quantize_nf4": "nf4",
}


class DLEfficiencyRequest(BaseModel):
    """POST /api/v1/dl/efficiency — DL-3's weight-efficiency body."""

    model_id: str
    mode: Literal["quantize_int8", "quantize_nf4", "prune"]
    # the prune lane's target sparsity (the magnitude engine's own
    # [0, 1) domain); REQUIRED on prune, refused on the quantize lanes
    # (the level knob rides the prune lane only — a 422, never a
    # silent skip)
    level: float | None = Field(default=None, ge=0.0, lt=1.0)
    # the magnitude engine's own scope vocabulary (prune only)
    scope: Literal["local", "global"] = "local"
    # the report rides as a downloadable table artifact (the
    # roadmap's own "register the report as a table artifact")
    artifact: bool = True


def _weight_matrices(model: Any) -> list[tuple[str, np.ndarray]]:
    """The 2-D weight matrices off the estimator's own NumPy weight dict.

    ``_weights`` is the pickle-portable source of truth the tabular
    families keep (the live torch network is REBUILT from it on
    demand), so the efficiency lane reads exactly what a stage-11
    checkpoint bundle would carry — never a second weight authority.
    The 1-D bias vectors are skipped honestly: both engines' own
    domain is the 2-D weight matrix.
    """
    weights = getattr(model, "_weights", None)
    if not isinstance(weights, dict):
        return []
    out: list[tuple[str, np.ndarray]] = []
    for key in sorted(weights):
        value = weights[key]
        if isinstance(value, np.ndarray) and value.ndim == 2:
            out.append((key, np.asarray(value, dtype=np.float64)))
    return out


@router.post("/efficiency")
def dl_efficiency(req: DLEfficiencyRequest, request: Request) -> dict:
    """DL-3 — the weight-efficiency lab (sync by design).

    The REAL engines over the persisted tabular estimator's own
    weight matrices: ``quantize_int8`` / ``quantize_nf4`` answer with
    the engine's own ``quantization_report`` per layer (bits per
    weight, RMSE, relative error) plus the honest memory line over
    the float32 baseline; ``prune`` answers with the magnitude
    engine's own per-layer masks (local or global scope) and the
    metric delta scored on the model's own training dataset through
    a pruned COPY — the persisted estimator is never mutated (its
    weights stay full-precision; verify by re-scoring).  The report
    registers as a downloadable table artifact.
    """
    model_record = request.app.state.model_store.get(req.model_id)
    if model_record is None:
        raise HTTPException(status_code=404, detail="Unknown model_id.")
    model = model_record.model
    if model_record.name not in _NETWORKS or not hasattr(model, "_weights"):
        raise HTTPException(
            status_code=422,
            detail=(
                f"model {req.model_id} is a {model_record.name!r} model; "
                "the efficiency lab serves the tabular DL families "
                "trained through POST /api/v1/dl/train (the six torch "
                "networks whose weight matrices the lab reads)"
            ),
        )
    if req.mode == "prune":
        if req.level is None:
            raise HTTPException(
                status_code=422,
                detail=(
                    "the prune lane needs a level: the target sparsity "
                    "in [0, 1) (the magnitude engine's own domain)"
                ),
            )
    else:
        if req.level is not None:
            raise HTTPException(
                status_code=422,
                detail=(
                    "the level knob rides the prune lane only; "
                    f"{req.mode!r} quantizes at the format's own fixed "
                    "precision (int8 absmax / the NF4 block pack)"
                ),
            )
        if req.scope != "local":
            raise HTTPException(
                status_code=422,
                detail=(
                    "the scope knob rides the prune lane only "
                    "(the magnitude engine's own local/global masks)"
                ),
            )
    matrices = _weight_matrices(model)
    if not matrices:
        raise HTTPException(
            status_code=422,
            detail=(
                f"model {req.model_id} carries no 2-D weight matrices "
                "in its weight dict; the efficiency lab has nothing to "
                "quantize or prune"
            ),
        )

    rows: list[dict[str, Any]] = []
    if req.mode == "prune":
        # -- the magnitude engine's own masks, applied to a COPY ----------
        assert req.level is not None  # the guard above proved it
        level = req.level
        for layer, w in matrices:
            mask = magnitude_mask(w, level, scope=req.scope)
            n_zeroed = int(w.size - np.count_nonzero(~mask))
            rows.append(
                {
                    "layer": layer,
                    "shape": list(w.shape),
                    "n_weights": int(w.size),
                    "n_zeroed": n_zeroed,
                    "n_kept": int(w.size) - n_zeroed,
                    "sparsity": count_sparsity(w * mask),
                }
            )
        n_weights_total = sum(r["n_weights"] for r in rows)
        n_zeroed_total = sum(r["n_zeroed"] for r in rows)
        achieved = (
            n_zeroed_total / n_weights_total if n_weights_total else 0.0
        )
        # the metric delta over the model's own training dataset,
        # scored through a pruned COPY (the persisted estimator is
        # never mutated)
        metric: dict[str, Any] = {
            "kind": model_record.task,
            "before": None,
            "after": None,
            "delta": None,
            "note": (
                "scored on the model's own training dataset through a "
                "pruned COPY; the persisted estimator is never mutated"
            ),
        }
        dataset = (
            request.app.state.dataset_store.get(model_record.dataset_id)
            if model_record.dataset_id
            else None
        )
        if dataset is not None and hasattr(model, "score"):
            before = float(model.score(dataset.X, dataset.y))
            pruned = copy.deepcopy(model)
            pruned_weights = getattr(pruned, "_weights", None)
            if isinstance(pruned_weights, dict):
                for layer, w in matrices:
                    mask = magnitude_mask(w, level, scope=req.scope)
                    arr = pruned_weights.get(layer)
                    if isinstance(arr, np.ndarray):
                        pruned_weights[layer] = (arr * mask).astype(
                            arr.dtype
                        )
                after = float(pruned.score(dataset.X, dataset.y))
                metric.update(
                    before=before, after=after, delta=after - before
                )
        else:
            metric["note"] = (
                "the model's own training dataset is no longer in the "
                "session store — the sparsity counts stand alone, the "
                "metric lanes stay honestly null"
            )
        answer: dict[str, Any] = {
            "mode": "sync",
            "model_id": req.model_id,
            "network": model_record.name,
            "efficiency_mode": req.mode,
            "n_layers": len(rows),
            "n_weights": n_weights_total,
            "target_sparsity": req.level,
            "scope": req.scope,
            "n_zeroed": n_zeroed_total,
            "achieved_sparsity": achieved,
            "layers": rows,
            "metric": metric,
            "note": (
                "the masks ride the REAL magnitude-pruning engine "
                "(local or global scope, ties broken to the earlier "
                "entry); the metric delta is the COPY's score on the "
                "same carve; the memory story of a pruned net depends "
                "on the sparse storage format the export takes — the "
                "report carries the counts, never a fabricated byte "
                "claim.  The 1-D bias vectors ride untouched (the "
                "engines' own domain is the 2-D weight matrix)."
            ),
        }
    else:
        # -- the quantization engine's own report, per layer ---------------
        method = _EFFICIENCY_QUANT_METHODS[req.mode]
        total_weights = 0
        total_bits = 0.0
        for layer, w in matrices:
            report = quantization_report(w, method=method)
            entry = {"layer": layer, **report.as_dict()}
            rows.append(entry)
            total_weights += report.n_weights
            total_bits += report.bits_per_weight * report.n_weights
        original_bits = 32.0 * total_weights
        mean_bpw = total_bits / total_weights if total_weights else 0.0
        savings = (
            1.0 - total_bits / original_bits if original_bits > 0 else 0.0
        )
        answer = {
            "mode": "sync",
            "model_id": req.model_id,
            "network": model_record.name,
            "efficiency_mode": req.mode,
            "method": method,
            "n_layers": len(rows),
            "n_weights": total_weights,
            "bits_per_weight": round(mean_bpw, 3),
            "original_bits": int(original_bits),
            "quantized_bits": int(round(total_bits)),  # noqa: RUF046 — the float total rounds to a whole-bit count
            "memory_savings": round(savings, 4),
            "layers": rows,
            "note": (
                "the per-layer rows ride the REAL quantization engine's "
                "own report (the NF4 block pack with double-quantized "
                "scales, or the int8 absmax grid); the memory line "
                "covers the 2-D weight matrices stored float32 — the "
                "1-D biases ride untouched at full width (the engines' "
                "own domain).  Nothing is written back: the persisted "
                "estimator keeps its full-precision weights."
            ),
        }

    # the roadmap's own close: the report registers as a table artifact
    artifact_view: dict[str, Any] | None = None
    if req.artifact and rows:
        frame = pd.DataFrame(rows)
        try:
            with tempfile.TemporaryDirectory(prefix="pharmaml-dl-eff-") as tmp:
                target = Path(tmp) / f"dl-efficiency-{req.mode}.csv"
                export_table(frame, target)
                data = target.read_bytes()
            record = request.app.state.artifact_store.register(
                kind="table",
                filename=f"dl-efficiency-{req.mode}.csv",
                content_type="text/csv; charset=utf-8",
                data=data,
                meta={
                    "model_id": req.model_id,
                    "network": model_record.name,
                    "mode": req.mode,
                    "level": req.level,
                    "scope": req.scope,
                },
            )
            artifact_view = record.view()
        except (DataValidationError, ModelError) as exc:
            raise HTTPException(
                status_code=422, detail=str(exc)
            ) from exc
    answer["artifact"] = artifact_view
    return answer


# -- DL-4: the D-MPNN SMILES lane (the roadmap's row 16) --------------------


class MpnnTrainRequest(BaseModel):
    """POST /api/v1/dl/mpnn-train — the D-MPNN's dataset+SMILES body."""

    dataset_id: str
    smiles_column: str
    # optional echo check: when given it must be the dataset's OWN
    # target column (a mismatch is a 422, never a silent re-targeting)
    target_column: str | None = None
    # the engine's own constructor vocabulary (mirrored verbatim)
    hidden_size: int = Field(default=64, ge=1, le=512)
    depth: int = Field(default=3, ge=1, le=8)
    ffn_hidden: int | None = Field(default=None, ge=1, le=1024)
    aggregation: Literal["norm", "sum", "mean"] = "norm"
    aggregation_norm: float = Field(default=100.0, gt=0.0)
    dropout: float = Field(default=0.0, ge=0.0, lt=1.0)
    # the fit's own knobs
    epochs: int = Field(default=200, ge=1, le=2000)
    lr: float = Field(default=1e-3, gt=0.0, le=1.0)
    batch_size: int | None = Field(default=None, ge=1, le=512)
    # the held-out carve (the roadmap's own validation step)
    val_split: float = Field(default=0.2, gt=0.0, lt=1.0)
    standardize: bool = True
    seed: int = Field(default=0, ge=0, le=2**31 - 1)
    mode: Literal["job", "sync"] = "job"


class MpnnPredictRequest(BaseModel):
    """POST /api/v1/dl/mpnn-predict — raw SMILES rows."""

    model_id: str
    smiles: list[str] = Field(min_length=1, max_length=500)


def _mpnn_train_body(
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
    """Compatibility facade →
    :func:`pharmaml.application.deep_learning.train_dmpnn`.

    Job/sync body: the real D-MPNN fit + the held-out validation — the
    orchestration lives in the application layer now.
    """

    # part29 Phase H — the deferred application-layer import (the exception
    # resolves at runtime; importing it eagerly rode the 700 ms stack)
    from pharmaml.application.descriptors import UseCaseCancelled
    try:
        return train_dmpnn(
            dataset_id, smiles_column, target_name, smiles_values,
            target_values, hyperparams, val_split, seed, model_store,
            manager=manager, job_id=job_id, cancel_event=cancel_event,
        )
    except UseCaseCancelled as exc:
        raise CancelledJob(str(exc)) from exc


@router.post("/mpnn-train")
def mpnn_train(req: MpnnTrainRequest, request: Request) -> dict:
    """DL-4 — the D-MPNN training lane over a SMILES column.

    The REAL numpy D-MPNN (chemprop's directed message passing) over a
    registered dataset's own SMILES column: the column re-read
    server-side (the one row-aligned source of truth), the honest
    rejected-rows accounting (a null cell / a non-string / a parse
    failure is a row-labeled rejection, never a dropped row), the
    seeded held-out carve the roadmap's own validation step names, and
    the shipped model as the FULL-corpus refit registered like any
    trained model.
    """
    store = request.app.state.dataset_store
    dataset = store.get(req.dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    if dataset.task != "regression":
        raise HTTPException(
            status_code=422,
            detail=(
                f"the D-MPNN is a regressor but dataset {req.dataset_id!r} "
                f"is a {dataset.task} dataset; the lane needs a regression "
                "target"
            ),
        )
    # the SOURCE frame (the record's own full frame — the one that still
    # carries the string SMILES column the tabular X drops)
    columns = [str(c) for c in dataset.frame.columns]
    if req.smiles_column not in columns:
        raise HTTPException(
            status_code=422,
            detail=(
                f"smiles_column {req.smiles_column!r} is not one of the "
                f"dataset's columns: {columns}"
            ),
        )
    if req.smiles_column == dataset.target:
        raise HTTPException(
            status_code=422,
            detail=(
                f"smiles_column {req.smiles_column!r} is the dataset's own "
                "target column — the lane needs the target as its y, "
                "never as its input"
            ),
        )
    if (
        req.target_column is not None
        and req.target_column != dataset.target
    ):
        raise HTTPException(
            status_code=422,
            detail=(
                f"target_column {req.target_column!r} disagrees with the "
                f"dataset's own target {dataset.target!r} — the lane never "
                "re-targets a registered dataset"
            ),
        )
    smiles_values = [v for v in dataset.frame[req.smiles_column].tolist()]
    target_values = [v for v in np.asarray(dataset.y).tolist()]
    # the carve minimum is a CLIENT error, never an asynchronous job
    # failure (the DL-1 rule): the same parse the body runs, pre-flighted
    _valid, _rejected = _parse_smiles_rows(smiles_values)
    _valid_n = 0
    for entry in _valid:
        target = target_values[entry["index"]]
        if target is not None and not (
            isinstance(target, float) and np.isnan(target)
        ):
            _valid_n += 1
    if _valid_n < _MIN_MPNN_ROWS:
        raise HTTPException(
            status_code=422,
            detail=(
                f"the carve needs >= {_MIN_MPNN_ROWS} parseable rows; the "
                f"column carries {_valid_n} (with {len(_rejected)} "
                "rejected rows — the lane needs both sides of the split)"
            ),
        )
    manager = request.app.state.job_manager
    model_store = request.app.state.model_store
    hyperparams = {
        "hidden_size": req.hidden_size,
        "depth": req.depth,
        "ffn_hidden": req.ffn_hidden,
        "aggregation": req.aggregation,
        "aggregation_norm": req.aggregation_norm,
        "dropout": req.dropout,
        "epochs": req.epochs,
        "lr": req.lr,
        "batch_size": req.batch_size,
        "standardize": req.standardize,
        "seed": req.seed,
    }
    if req.mode == "sync":
        return {
            "mode": "sync",
            **_mpnn_train_body(
                req.dataset_id,
                req.smiles_column,
                str(dataset.target),
                smiles_values,
                target_values,
                hyperparams,
                req.val_split,
                req.seed,
                model_store,
            ),
        }
    record = manager.submit(
        "dl.mpnn-train",
        "deep-learning",
        _mpnn_train_body,
        configuration={
            "dataset_id": req.dataset_id,
            "smiles_column": req.smiles_column,
            "target": str(dataset.target),
            "hidden_size": req.hidden_size,
            "depth": req.depth,
            "epochs": req.epochs,
            "val_split": req.val_split,
            "seed": req.seed,
        },
        dataset_id=req.dataset_id,
        smiles_column=req.smiles_column,
        target_name=str(dataset.target),
        smiles_values=smiles_values,
        target_values=target_values,
        hyperparams=hyperparams,
        val_split=req.val_split,
        seed=req.seed,
        model_store=model_store,
        manager=manager,
    )
    return {"mode": "job", "job": record.public()}


@router.post("/mpnn-predict")
def mpnn_predict(req: MpnnPredictRequest, request: Request) -> dict:
    """DL-4 — the D-MPNN's own prediction path over raw SMILES."""
    model_record = request.app.state.model_store.get(req.model_id)
    if model_record is None:
        raise HTTPException(status_code=404, detail="Unknown model_id.")
    if not isinstance(model_record.model, DMPNN):
        raise HTTPException(
            status_code=422,
            detail=(
                f"model {req.model_id} is not a molecular D-MPNN; "
                "molecular prediction needs a model trained through "
                "POST /api/v1/dl/mpnn-train"
            ),
        )
    valid, rejected = _parse_smiles_rows(req.smiles)
    if not valid:
        raise HTTPException(
            status_code=422,
            detail=(
                "every SMILES row was rejected — the prediction lane "
                "needs at least one parseable molecule"
            ),
        )
    predictions = model_record.model.predict(
        [row["molecule"] for row in valid]
    ).ravel()
    return {
        "model_id": req.model_id,
        "n_valid": len(valid),
        "predictions": [
            {"index": row["index"], "smiles": row["smiles"],
             "prediction": float(value)}
            for row, value in zip(valid, predictions, strict=True)
        ],
        "n_rejected": len(rejected),
        "rejected": rejected[:10],
        "note": (
            "the predictions are in the original target units, one per "
            "VALID row (aligned with the served index); the rejected rows "
            "ride their own accounting, never dropped silently"
        ),
    }
