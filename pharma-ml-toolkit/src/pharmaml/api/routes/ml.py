"""``/api/v1/ml`` — the ML workspace's API surface over the REAL
training backend (part10's queued row).

* ``GET /api/v1/ml/models`` — the registry catalog projection
  (:func:`pharmaml.ml.models.list_models`, one source of truth).
* ``POST /api/v1/ml/train`` — one registry model trained by the real
  :func:`pharmaml.ml.training.train_model` on a registered dataset
  (sync or managed job), the fitted estimator kept in the session
  model store for prediction and artifact export.
* ``DELETE /api/v1/ml/trained/{model_id}`` — the registry's deletion
  lane (part16 §15.3): one session-trained model evicted from the
  bounded store (the in-memory record, the persisted row and its
  vault payload when the durability lane is on).  The eviction is
  honest about scope: experiment-run records keep their
  model-artifact references (the lineage outlives the model — the
  record's fetch pointer degrades to the honest 404), exported
  artifacts are independent copies and survive, datasets are never
  touched, and an unknown id is a 404, never a silent no-op.
* ``POST /api/v1/ml/predict`` — predictions (and optional
  probabilities) from a session-trained model on inline rows or on a
  registered dataset's feature matrix. Dataset mode additionally
  carries the aligned ``evaluation`` block (part11 §22.5's point
  metadata lane): the bounded sample rows with the stable frame-index
  name, the actual target value, the prediction, the regression
  residual, and the SMILES string whenever the frame carries a
  detectable SMILES column — the raw the parity plot and the sample
  inspector in the GUI plot and click through.
* ``POST /api/v1/ml/explain`` — the SHAP summary of a session-trained
  model over (a bounded sample of) its dataset's feature matrix
  (:func:`pharmaml.ml.explain.shap_summary` — part11 §11.2's
  Explainability/Uncertainty stage, the r289 queue row closed here):
  the per-feature mean |SHAP| ranking, the bounded values preview for
  the beeswarm, and the optional importance + beeswarm figure
  artifacts (``plot_shap_importance`` / ``plot_shap_beeswarm``).
  Non-tree estimators are refused honestly with the typed error that
  names the permutation-importance sibling — never a silent fallback.
* ``POST /api/v1/ml/drift`` — ML-5 (the roadmap's row 12): the batch-
  level distribution-shift verdict
  (:func:`pharmaml.ml.drift.detect_drift` — the same engine the
  batch-training CLI treats as mandatory): a reference frame (a
  session-trained model's own training dataset, or a registered
  dataset) compared against a registered current dataset, per-feature
  PSI + KS with the credit-risk verdicts (``< 0.1`` stable, ``0.1 -
  0.2`` moderate, ``>= 0.2`` shifted — the engine's own exported
  constants). Sync by design (histogram sketches, sub-second at
  session sizes); a current frame sharing no numeric reference
  features is the honest ``n_features: 0`` answer, never an error;
  an empty comparison never fabricates a verdict.

``n_jobs`` passes through verbatim, including ``-1`` (all cores) —
the Phase-Eight passthrough clause, previewed here — but the DEFAULT
is the conservative ``1`` (part16 §5.2: a default all-cores spawn is
exactly the TerminatedWorkerError mechanism on constrained machines;
all-cores stays an explicit user choice). The resource-aware lane
(§5.3) estimates the working set before the fit and reduces
CONCURRENCY -- never the scientific workflow -- when the estimate
does not fit available memory, reporting the decision in the
``parallelism`` payload block (never silent).
"""

from __future__ import annotations

import json
import tempfile
import uuid
from pathlib import Path
from typing import Any, Literal

import numpy as np
import pandas as pd
from fastapi import APIRouter, File, HTTPException, Request, UploadFile
from pydantic import BaseModel, Field, StrictInt

from pharmaml import __version__ as _toolkit_version
from pharmaml.application.ml_cv import cross_validate_classical_model
from pharmaml.chem import detect_smiles_column
from pharmaml.exceptions import (
    DataValidationError,
    DependencyError,
    JobCancelled,
    ModelError,
    PersistenceError,
)
from pharmaml.ml._estimator_compat import predict_capabilities
from pharmaml.ml.autoencoder import TabularAutoencoder
from pharmaml.ml.cnn import SequenceCNNClassifier, SequenceCNNRegressor
from pharmaml.ml.drift import detect_drift
from pharmaml.ml.explain import shap_summary
from pharmaml.ml.feature_selection import top_k_report
from pharmaml.ml.gnn import GraphClassifier
from pharmaml.ml.models import (
    MODEL_REGISTRY,
    build_model,
    list_models,
    resolve_model_name,
)
from pharmaml.ml.mpnn import DMPNN
from pharmaml.ml.provenance import (
    compare_manifests,
    environment_snapshot,
    experiment_manifest_from_fingerprint,
)
from pharmaml.ml.splits import scaffold_groups, split_indices
from pharmaml.ml.training import train_model
from pharmaml.ml.training_provenance import compare_training_records
from pharmaml.ml.xai import (
    XaiError,
    feature_permutation,
    supports_torch_tabular_attribution,
    torch_integrated_gradients,
)
from pharmaml.viz._compat import close_figure
from pharmaml.viz.export import export_figure
from pharmaml.viz.ml_plots import plot_shap_beeswarm, plot_shap_importance

from ..evaluation_curves import enrich_evaluation_block
from ..jobs import CancelledJob
from ..runs import (
    build_ml_cross_validation_run,
    build_ml_train_failed_run,
    build_ml_train_run,
)
from ..stores import TrainedModelRecord, json_safe

router = APIRouter(prefix="/ml", tags=["ml"])

# the SHAP preview bounds (§17.3: explicit, never silent): the rows
# sampled for the explanation, and the preview matrices' feature
# columns (the top-ranked ones; the ranking itself carries all)
_MAX_EXPLAIN_ROWS = 500
_MAX_PREVIEW_FEATURES = 50

# the evaluation block's own wire bound (§17.3 again: the parity
# plot's sample is bounded, the bound is reported, never silent)
_MAX_EVALUATION_ROWS = 500


class DeclaredExperimentManifestRequest(BaseModel):
    """Fingerprint a registered upload and record user-declared ML setup."""

    dataset_id: str = Field(min_length=1, max_length=128)
    split_strategy: str = Field(min_length=1, max_length=256)
    parameters: dict[str, str] = Field(default_factory=dict)


class CompareManifestRecordsRequest(BaseModel):
    """Compare two imported JSON-only declared manifests."""

    first: dict[str, Any]
    second: dict[str, Any]


class CompareTrainingRecordsRequest(BaseModel):
    """Compare two unsigned JSON-only observed CLI training records."""

    first: dict[str, Any]
    second: dict[str, Any]


class TrainSplitSpec(BaseModel):
    """ML-3 -- the Train lane's split section (the roadmap's row 2).

    The same engine vocabulary DS-1 exposed at the Datasets stage
    (``pharmaml.ml.splits``), now riding ``POST /ml/train``: with
    ``split`` set, the route carves a held-out side through
    :func:`pharmaml.ml.splits.split_indices` BEFORE the fit -- the
    training frame the estimator sees is the carved train side, and the
    carve itself (the two sides, the per-side group census and the
    ``shared_groups`` leakage verdict) is reported in the train
    response and in the §15.2 run record's ``cross_validation.split``
    block at both exits.  ``smiles_column`` left null = the honest
    auto-detection (scaffold); ``group_column`` is the group lane's
    required input, never guessed (the DS-1 prerequisites verbatim).
    """

    strategy: Literal[
        "random", "stratified", "scaffold", "group", "kennard_stone", "temporal"
    ]
    smiles_column: str | None = None
    group_column: str | None = None
    test_size: float = Field(default=0.2, gt=0.0, lt=1.0)


class TrainRequest(BaseModel):
    dataset_id: str
    model: str = Field(min_length=1)
    task: Literal["classification", "regression"] | None = None
    tune: bool = True
    cv: int = Field(default=5, ge=2, le=10)
    # part16 §5.2 -- the conservative default: -1 (all cores) stays
    # explicitly requestable (ge=-1, le=64 passthrough preserved), but
    # the default parallelism is sequential -- the all-cores default
    # is the TerminatedWorkerError mechanism on constrained machines.
    n_jobs: int = Field(default=1, ge=-1, le=64)
    preprocess: bool = True
    random_state: int = 42
    model_params: dict[str, Any] | None = None
    # ML-3 -- the optional strategy-aware held-out carve before the fit
    # (null = the legacy full-frame lane, byte-identical behavior).
    split: TrainSplitSpec | None = None
    mode: Literal["job", "sync"] = "job"


class MLCrossValidationRequest(BaseModel):
    """Fixed-configuration classical ML cross-validation."""

    dataset_id: str = Field(min_length=1)
    model: str = Field(min_length=1)
    model_params: dict[str, Any] | None = None
    preprocess: bool = True
    folds: int = Field(default=5, ge=2, le=10)
    strategy: Literal["auto", "stratified", "kfold", "group", "scaffold"] = "auto"
    group_column: str | None = None
    smiles_column: str | None = None
    seed: int = Field(default=42, ge=0, le=2**31 - 1)
    mode: Literal["job", "sync"] = "job"


class MLFeatureFamilyBenchmarkRequest(BaseModel):
    """One fixed estimator scored across independently computed feature families."""

    dataset_id: str = Field(min_length=1)
    smiles_column: str | None = None
    model: str | None = Field(default=None, min_length=1)
    families: list[str] | None = Field(default=None, min_length=1, max_length=21)
    three_d_families: list[str] = Field(default_factory=list, max_length=3)
    cv: int = Field(default=3, ge=2, le=10)
    n_jobs: int = Field(default=1, ge=-1, le=32)
    scoring: str | None = Field(default=None, min_length=1)
    mode: Literal["job", "sync"] = "job"


class MLNestedValidationRequest(BaseModel):
    """Nested validation of the fixed ridge/logistic tuning procedures."""

    dataset_id: str = Field(min_length=1)
    features: list[str] | None = Field(default=None, min_length=1, max_length=200)
    group_column: str | None = None
    outer_folds: int = Field(default=3, ge=2, le=10)
    inner_folds: int = Field(default=3, ge=2, le=10)
    seed: int = Field(default=42, ge=0, le=2**31 - 1)
    mode: Literal["job", "sync"] = "job"


class PredictRequest(BaseModel):
    model_id: str
    rows: list[dict[str, Any]] | None = Field(default=None, max_length=500)
    dataset_id: str | None = None
    predict_proba: bool = False
    mode: Literal["job", "sync"] = "sync"

    def _exactly_one_source(self) -> None:
        if (self.rows is None) == (self.dataset_id is None):
            raise ValueError(
                "give either rows=[...] or dataset_id=..., not both/neither"
            )


class FeatureSelectionRequest(BaseModel):
    """part25 Phase 3 items 21-23 — POST /api/v1/ml/feature-selection.

    Supervised methods (``f_classif`` / ``mutual_info``) select INSIDE
    each CV fold (never on the full dataset); unsupervised methods
    (``variance`` / ``redundancy``) are legal without a target and
    never claim predictive relevance.  ``k`` is validated, never
    clamped.
    """

    dataset_id: str
    k: StrictInt = Field(ge=1, le=5000)
    method: Literal["f_classif", "mutual_info", "variance", "redundancy"]
    cv: StrictInt | None = Field(default=5, ge=2, le=10)
    random_state: StrictInt | None = Field(default=42, ge=0, le=2**32 - 1)
    mode: Literal["job", "sync"] = "job"


class MLReportRequest(BaseModel):
    """POST /api/v1/ml/report — the part23 §2.4 PDF report body.

    Serves every trained model in the session store (classic ML and
    torch DL alike — both predict through this router's single
    session path). ``dataset_id`` (optional) enables the real
    evaluation pass; without it the report ships honestly without
    the evaluation pages.
    """

    model_id: str | None = None
    dataset_id: str | None = None
    mode: Literal["job", "sync"] = "sync"


class FeaturePermutationRequest(BaseModel):
    """Bounded, label-free output sensitivity for supervised tabular models."""

    model_id: str
    dataset_id: str | None = None
    feature_columns: list[str] | None = Field(default=None, min_length=1, max_length=64)
    max_rows: int = Field(default=128, ge=2, le=256)
    n_repeats: int = Field(default=5, ge=1, le=10)
    seed: int = Field(default=42, ge=0, le=2**31 - 1)
    output_index: int = Field(default=0, ge=0, le=255)


class IntegratedGradientsRequest(BaseModel):
    """One local Integrated Gradients explanation for a tabular Torch model."""

    model_id: str
    dataset_id: str | None = None
    row_index: int = Field(ge=0)
    steps: int = Field(default=64, ge=2, le=256)
    baseline: Literal["dataset_median", "zero"] = "dataset_median"
    max_baseline_rows: int = Field(default=256, ge=2, le=512)
    seed: int = Field(default=42, ge=0, le=2**31 - 1)
    output_index: int = Field(default=0, ge=0, le=255)


class ExplainRequest(BaseModel):
    """POST /api/v1/ml/explain — the §11.2 Explainability stage body."""

    model_id: str
    dataset_id: str | None = None
    max_rows: int = Field(default=200, ge=1, le=_MAX_EXPLAIN_ROWS)
    figure: bool = False
    mode: Literal["job", "sync"] = "sync"


class DriftRequest(BaseModel):
    """POST /api/v1/ml/drift — ML-5's distribution-shift body.

    Exactly one reference source: the training dataset of a
    session-trained model (``model_id`` — the re-scoring lane the
    roadmap names) or a registered dataset (``dataset_id``).  The
    current batch is always a registered dataset (``new_dataset_id``).
    """

    model_id: str | None = None
    dataset_id: str | None = None
    new_dataset_id: str
    features: list[str] | None = Field(default=None, max_length=200)

    def _exactly_one_reference(self) -> None:
        if (self.model_id is None) == (self.dataset_id is None):
            raise ValueError(
                "give either model_id=... or dataset_id=... as the drift "
                "reference, not both/neither"
            )


@router.get("/provenance/environment")
def ml_provenance_environment() -> dict[str, Any]:
    """Return read-only package/platform facts for the reproducibility panel."""
    from pharmaml.ml.provenance import build_environment_card

    return build_environment_card()


@router.post("/provenance/declared-manifest")
def create_declared_experiment_manifest(
    req: DeclaredExperimentManifestRequest,
    request: Request,
) -> dict[str, Any]:
    """Create an unsigned declared manifest from a registered dataset's exact bytes.

    The desktop never sends an arbitrary local path. DatasetStore supplies
    the filename, original byte length and SHA-256 observed at registration.
    This endpoint does not execute training and does not claim that the
    declared split/parameters were used by any saved run.
    """
    dataset_store = request.app.state.dataset_store
    source = dataset_store.get(req.dataset_id)
    if source is None:
        raise HTTPException(status_code=404, detail="Unknown or unavailable dataset_id.")
    if source.sha256 is None:
        raise HTTPException(
            status_code=409,
            detail="This registered dataset has no source-byte SHA-256; a declared manifest cannot be created.",
        )
    if len(req.parameters) > 100:
        raise HTTPException(status_code=422, detail="At most 100 declared parameters are accepted.")
    if any(
        not key.strip() or len(key) > 128 or len(value) > 1024
        for key, value in req.parameters.items()
    ):
        raise HTTPException(
            status_code=422,
            detail="Parameter names must contain 1–128 characters and values are limited to 1024 characters.",
        )
    try:
        manifest = experiment_manifest_from_fingerprint(
            {
                "name": source.source_filename,
                "sha256": source.sha256,
                "size_bytes": source.source_bytes,
            },
            parameters=req.parameters,
            split_strategy=req.split_strategy,
        )
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    payload = json.dumps(
        manifest,
        ensure_ascii=False,
        indent=2,
        allow_nan=False,
    ).encode("utf-8") + b"\n"
    artifact = request.app.state.artifact_store.register(
        kind="manifest",
        filename="declared-experiment-manifest.json",
        content_type="application/json; charset=utf-8",
        data=payload,
        meta={
            "format": "json",
            "manifest_schema": manifest["schema"],
            "dataset_id": req.dataset_id,
            "dataset_sha256": source.sha256,
        },
        provenance={
            "workflow": "ml",
            "dataset_id": req.dataset_id,
            "source": "user-declared-experiment-manifest",
        },
    )
    return {
        "manifest": manifest,
        "artifact": artifact.view(),
        "scientific_note": (
            "This is an unsigned user declaration based on the registered source-file hash. "
            "It does not prove that the declared parameters or split strategy were used in training."
        ),
    }


@router.post("/provenance/compare-manifests")
def compare_declared_experiment_manifests(
    req: CompareManifestRecordsRequest,
) -> dict[str, Any]:
    """Compare two unsigned JSON manifests; never execute or deserialize code."""
    try:
        return compare_manifests(req.first, req.second)
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.post("/provenance/compare-training-records")
def compare_observed_training_records(
    req: CompareTrainingRecordsRequest,
) -> dict[str, Any]:
    """Compare two unsigned observed training records without loading model binaries."""
    try:
        return compare_training_records(req.first, req.second)
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@router.get("/models")
def model_catalog(
    request: Request,
    task: Literal["classification", "regression", "both"] | None = None,
    only_available: bool = True,
) -> dict:
    return {
        "models": list_models(task=task, only_available=only_available)
    }


def _model_family(model: Any) -> str:
    """Return the fitted estimator's inference family, never a name guess.

    These identifiers select the matching prediction contract in the
    registry UI. Graph, sequence, molecular and autoencoder models must
    never be routed through the tabular ``/ml/predict`` endpoint.
    """
    if isinstance(model, GraphClassifier):
        return "graph"
    if isinstance(model, (SequenceCNNClassifier, SequenceCNNRegressor)):
        return "sequence_cnn"
    if isinstance(model, TabularAutoencoder):
        return "tabular_autoencoder"
    if isinstance(model, DMPNN):
        return "dmpnn"
    try:
        from pharmaml.ml.multiresponse import MultiResponseBundle

        if isinstance(model, MultiResponseBundle):
            return "multiresponse"
    except ImportError:
        pass
    return "tabular"


def _view_with_capabilities(record: Any) -> dict:
    """The trained-model DTO with fitted capabilities and inference family.

    The capability block is derived from the FITTED estimator (never
    the family name): an SVC fit without ``probability=True`` has no
    attribute, the deep MLP regressor has none while its classifier
    sibling does, and a pipeline proxies its final step. The family
    token separately routes models to their owning inference contract.
    """
    view = record.view()
    view["capabilities"] = predict_capabilities(record.model)
    view["model_family"] = _model_family(record.model)
    return view


@router.get("/trained")
def trained_models(request: Request) -> dict:
    store = request.app.state.model_store
    return {
        "models": [_view_with_capabilities(r) for r in store.records()]
    }


@router.get("/trained/{model_id}")
def trained_model_view(model_id: str, request: Request) -> dict:
    record = request.app.state.model_store.get(model_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Unknown model_id.")
    return _view_with_capabilities(record)


@router.delete("/trained/{model_id}")
def evict_trained_model(model_id: str, request: Request) -> dict:
    """part16 §15.3 (Phase 12) — the model registry's deletion lane.

    Evicts one session-trained model from the bounded registry (the
    in-memory record plus, through ``ModelStore._forget``, the
    persisted ``trained_models`` row and its vault payload when the
    durability lane is on — the same channel the artifacts' evict
    lane rides, never a bespoke second deletion path).  The response
    carries the evicted id and the remaining count so the GUI can
    refresh honestly without a second listing call.

    Scope, per the directive's own rails: the experiment-run records
    keep their ``model_artifact`` references (the §15.2 lineage
    outlives the model — the record's ``fetch`` pointer degrades to
    the honest 404, never rewritten), exported joblib artifacts are
    independent copies that survive, and the dataset the model was
    trained on is untouched.  An unknown id is a 404, never a silent
    no-op.
    """
    if not request.app.state.model_store.evict(model_id):
        raise HTTPException(status_code=404, detail="Unknown model_id.")
    return {
        "evicted": model_id,
        "remaining": len(request.app.state.model_store.list()),
    }


@router.post("/import")
def import_model_bundle(
    request: Request, file: UploadFile = File(...)
) -> dict:
    """Import a trusted PharmaML bundle and register its fitted estimator.

    Imports a trusted PharmaML model bundle (a ``.joblib`` written by
    :func:`pharmaml.ml.persistence.save_model` — the artifacts' export
    lane, ``pharmaml ml save``, or another PharmaML session), loads it
    through the SAME ``load_model`` engine, and registers the fitted
    estimator into the session's trained-model registry. Scalar
    classification/regression models use ``POST /api/v1/ml/predict``;
    dedicated DL families (GNN, sequence-CNN, D-MPNN, tabular
    autoencoder) register with their own ``model_family`` and continue
    through their native inference endpoint; typed
    ``MultiResponseBundle`` models retain their target order and use
    ``POST /api/v1/multiresponse/predict`` for dataset-backed inference.
    The training dataset is never bundled; the user chooses a new
    dataset or supplies the family-specific structured input after
    import.

    Security: joblib/pickle can execute code during deserialization.
    Only import files created locally or received from a fully trusted
    source.
    """
    from pharmaml.ml.persistence import load_model

    store = request.app.state.model_store
    filename = file.filename or "model.joblib"
    if Path(filename).suffix.lower() not in {".joblib", ".pkl"}:
        raise HTTPException(
            status_code=422,
            detail=(
                "the import lane accepts a .joblib/.pkl PharmaML model "
                f"bundle; got {filename!r}"
            ),
        )
    chunks: list[bytes] = []
    size = 0
    cap = 64 * 1024 * 1024
    while True:
        chunk = file.file.read(1024 * 1024)
        if not chunk:
            break
        size += len(chunk)
        if size > cap:
            raise HTTPException(
                status_code=422,
                detail=f"the model bundle exceeds the {cap}-byte import cap",
            )
        chunks.append(chunk)
    if size == 0:
        raise HTTPException(
            status_code=422,
            detail="the uploaded model bundle is empty",
        )
    data = b"".join(chunks)
    with tempfile.TemporaryDirectory(prefix="pharmaml-import-") as tmp:
        staged = Path(tmp) / "model.joblib"
        staged.write_bytes(data)
        try:
            model, meta = load_model(staged)
        except PersistenceError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    family = _model_family(model)
    features_raw = meta.get("features")
    features = (
        [str(column) for column in features_raw]
        if isinstance(features_raw, list)
        else []
    )
    # each dispatch branch validates its own task contract (the
    # multiresponse lane here, the tabular and DL families below) --
    # no global gate: the family-specific expected tasks (e.g. the
    # autoencoder's 'unsupervised') are legitimate
    task = str(meta.get("task") or "")
    if task == "multiresponse-regression":
        # The multi-response bundle has its own inverse-scaled predictor;
        # accepting a generic estimator under this task would register a
        # model the dedicated lane cannot safely interpret.
        from pharmaml.ml.multiresponse import MultiResponseBundle

        if not isinstance(model, MultiResponseBundle):
            raise HTTPException(
                status_code=422,
                detail=(
                    "the bundle declares multiresponse-regression but does "
                    "not contain a MultiResponseBundle"
                ),
            )
        model_features = list(model.feature_names)
        if [str(column) for column in features] != model_features:
            raise HTTPException(
                status_code=422,
                detail=(
                    "the bundle feature contract does not match the "
                    "MultiResponseBundle's ordered feature names"
                ),
            )
        if not model.target_names or len(set(model.target_names)) != len(model.target_names):
            raise HTTPException(
                status_code=422,
                detail=(
                    "the MultiResponseBundle has no valid ordered target "
                    "contract; re-export the fitted PharmaML model"
                ),
            )
    elif family == "multiresponse":
        raise HTTPException(
            status_code=422,
            detail=(
                "a MultiResponseBundle must declare task "
                "'multiresponse-regression'; re-export it from the "
                "multiresponse lane"
            ),
        )
    elif family == "tabular":
        if task not in {"classification", "regression"}:
            raise HTTPException(
                status_code=422,
                detail=(
                    "the bundle's task must be 'classification' or "
                    f"'regression' for the tabular predict lane; got {task!r} — "
                    "use a supported PharmaML model bundle"
                ),
            )
        if not features:
            raise HTTPException(
                status_code=422,
                detail=(
                    "the bundle records no feature contract (features=...) — "
                    "tabular predict-on-dataset needs ordered feature names; "
                    "re-save the model with save_model(features=[...])"
                ),
            )
    else:
        expected_tasks = {
            "graph": "classification",
            "sequence_cnn": (
                "classification"
                if isinstance(model, SequenceCNNClassifier)
                else "regression"
            ),
            "tabular_autoencoder": "unsupervised",
            "dmpnn": "regression",
        }
        task = expected_tasks[family]
        declared_task = meta.get("task")
        if declared_task not in {None, "", task}:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"the {family} estimator requires task {task!r}; "
                    f"the bundle declares {declared_task!r}"
                ),
            )
        if family in {"tabular_autoencoder", "dmpnn"} and not features:
            required = (
                "the ordered tabular feature columns"
                if family == "tabular_autoencoder"
                else "the one trained SMILES column"
            )
            raise HTTPException(
                status_code=422,
                detail=(
                    f"the {family} bundle records no input contract "
                    f"({required}); re-export it from a trained PharmaML session"
                ),
            )
        if family == "dmpnn" and len(features) != 1:
            raise HTTPException(
                status_code=422,
                detail=(
                    "a D-MPNN bundle must record exactly one trained SMILES "
                    f"column; got {len(features)}"
                ),
            )
        # GNN node features and sequence channels are per-record tensors,
        # not tabular column names; empty features are correct for them.
        if family in {"graph", "sequence_cnn"}:
            features = []
    name = str(meta.get("name") or Path(filename).stem)
    record = TrainedModelRecord(
        model_id=f"mdl-{uuid.uuid4().hex[:12]}",
        model=model,
        name=name,
        task=task,
        dataset_id=None,
        target=meta.get("target"),
        features=features,
        n_train_rows=0,
        best_params=dict(meta.get("best_params") or {}),
        cv_scores=None,
        cv_mean=None,
        cv_std=None,
        fit_seconds=0.0,
    )
    store.register(record)
    version_warning = None
    meta_sklearn = meta.get("sklearn_version")
    if meta_sklearn is not None:
        import sklearn

        if meta_sklearn != sklearn.__version__:
            version_warning = (
                f"trained with sklearn {meta_sklearn}, runtime is "
                f"{sklearn.__version__} — re-validate predictions before "
                "drawing conclusions"
            )
    return {
        "imported": True,
        "model": _view_with_capabilities(record),
        "model_family": family,
        "bundle": {
            "name": name,
            "task": task,
            "model_family": family,
            "features": record.features,
            "target": meta.get("target"),
            "best_params": meta.get("best_params") or {},
            "metrics": meta.get("metrics") or {},
            "pharmaml_version": meta.get("pharmaml_version"),
            "sklearn_version": meta_sklearn,
            "trained_at": meta.get("trained_at"),
            "feature_ranges": meta.get("feature_ranges") is not None,
            "feature_distributions": meta.get("feature_distributions")
            is not None,
            "size_bytes": size,
        },
        "version_warning": version_warning,
        "remaining": len(store.list()),
    }




def _resolve_parallelism(
    n_jobs: int, X: pd.DataFrame
) -> tuple[int, dict]:
    """part16 §5.3 -- the resource-aware parallelism lane.

    part23 §1.2: the lane now delegates to the ONE shared policy
    (``pharmaml.ml.parallelism.resolve_training_parallelism``) so the
    API route and the library's ``train_model`` can never drift apart
    -- the same memory-aware estimate, the same clamp discipline
    (concurrency reduced, never rows/folds/search space), and the same
    advisory shape (``requested``/``executed``/``reason``/
    ``estimated_bytes``/``available_bytes``) the existing suite pins.
    The estimator-internal worker parameter rides the SAME resolved
    count inside ``train_model`` (the factories are safe-sequential
    since the same fix).
    """
    from pharmaml.ml.parallelism import resolve_training_parallelism

    return resolve_training_parallelism(n_jobs, X)


def _matrix_bytes_estimate(X: pd.DataFrame) -> int:
    """The central lane's RAM-estimate input (Phase 8, r608): the same
    matrix-bytes estimator ``pharmaml.ml.parallelism`` itself uses —
    one source, never a route-local re-derivation."""
    from pharmaml.ml.parallelism import _matrix_bytes

    return int(_matrix_bytes(X))


def _ml_cv_matrix_bytes(X: pd.DataFrame) -> int:
    """The cross-validation job family's RAM-estimate input — the
    ``_matrix_bytes_estimate`` lane under its call-site name (the
    audit seat's nested/stratified CV submissions and the train job's
    own start both ride the one estimator; added r778 — the helper the
    audit seat referenced but never defined)."""
    return _matrix_bytes_estimate(X)


def _train_split_slice(
    spec: TrainSplitSpec,
    frame: pd.DataFrame,
    y_full: pd.Series,
    target: str | None,
    random_state: int,
) -> tuple[np.ndarray, np.ndarray, dict]:
    """ML-3: one strategy carve of the registered frame before the fit.

    The carve runs over the FULL registered frame (the strategy inputs
    -- SMILES, group labels -- are columns the loader's own feature
    matrix legitimately excludes), through the same
    :func:`pharmaml.ml.splits.split_indices` engine the CLI, the
    in-backend templates and the Datasets split route ride -- never a
    second splitter.  The prerequisites are the DS-1 lane's own honest
    ``DataValidationError`` 422s (the scaffold smiles auto-pick, the
    never-guessed group column, kennard_stone's numeric matrix with
    the target column excluded).  Returns the positional train/heldout
    index arrays plus the response/record block: the two sides' row
    counts and, for the group-carrying strategies, the per-side group
    census + the ``shared_groups`` leakage verdict (which the engine's
    whole-group assignment guarantees is empty -- the census states
    it, never assumes it).
    """
    strategy = spec.strategy
    smiles_col: str | None = None
    if strategy == "scaffold":
        smiles_col = spec.smiles_column
        if smiles_col is None:
            # the same auto-pick the §15.4 quality card and DS-1 use;
            # raises DataValidationError naming every column it tried
            smiles_col = detect_smiles_column(frame)
        elif smiles_col not in frame.columns:
            raise DataValidationError(
                f"smiles column {smiles_col!r} not found; available: "
                f"{[str(c) for c in frame.columns][:20]}"
            )
    group_col: str | None = None
    if strategy == "group":
        group_col = spec.group_column
        if group_col is None:
            raise DataValidationError(
                "the 'group' strategy needs an explicit group_column "
                "(group labels are never guessed)"
            )
        if group_col not in frame.columns:
            raise DataValidationError(
                f"group column {group_col!r} not found; available: "
                f"{[str(c) for c in frame.columns][:20]}"
            )
    feature_cols: list[str] = []
    if strategy == "kennard_stone":
        feature_cols = [
            str(c) for c in frame.columns
            if str(c) != target and pd.api.types.is_numeric_dtype(frame[c])
        ]
        if not feature_cols:
            raise DataValidationError(
                "kennard_stone needs at least one numeric feature column "
                "(distances are computed on the numeric matrix)"
            )
    X_arg: object = (
        frame[feature_cols].to_numpy(dtype=float)
        if strategy == "kennard_stone"
        else frame
    )
    y_arg: object = y_full if strategy == "stratified" else None
    smiles = (
        [str(v) for v in frame[smiles_col].tolist()]
        if strategy == "scaffold"
        else None
    )
    groups = frame[group_col].tolist() if strategy == "group" else None
    train_idx, heldout_idx = split_indices(
        X=X_arg,
        y=y_arg,
        strategy=strategy,
        test_size=spec.test_size,
        random_state=random_state,
        smiles=smiles,
        groups=groups,
    )
    n = len(frame)
    block: dict[str, Any] = {
        "strategy": strategy,
        "smiles_column": smiles_col if strategy == "scaffold" else None,
        "group_column": group_col if strategy == "group" else None,
        "test_size": spec.test_size,
        "random_state": random_state,
        "n_rows": n,
        "sides": {
            "train": {"rows": len(train_idx)},
            "heldout": {"rows": len(heldout_idx)},
        },
        "group_census": None,
    }
    if strategy in ("scaffold", "group"):
        if strategy == "scaffold":
            keys = scaffold_groups([str(v) for v in frame[smiles_col].tolist()])
        else:
            keys = [str(v) for v in frame[group_col].tolist()]
        train_keys = [keys[int(i)] for i in train_idx]
        heldout_keys = [keys[int(i)] for i in heldout_idx]

        def _counts(side_keys: list[str]) -> dict[str, int]:
            side_counts: dict[str, int] = {}
            for key in side_keys:
                side_counts[key] = side_counts.get(key, 0) + 1
            return side_counts

        train_counts = _counts(train_keys)
        heldout_counts = _counts(heldout_keys)

        def _top(counts: dict[str, int]) -> list[list[object]]:
            return [
                [key, count]
                for key, count in sorted(
                    counts.items(), key=lambda kv: (-kv[1], kv[0])
                )[:8]
            ]

        block["group_census"] = {
            "train": {
                "n_groups": len(train_counts),
                "top_groups": _top(train_counts),
            },
            "heldout": {
                "n_groups": len(heldout_counts),
                "top_groups": _top(heldout_counts),
            },
            "shared_groups": sorted(
                set(train_counts) & set(heldout_counts)
            ),
        }
    return train_idx, heldout_idx, block


def _ml_now_iso() -> str:
    from datetime import datetime, timezone

    return datetime.now(timezone.utc).isoformat()


def _record_run(
    run_store,
    status: str,
    error: str,
    mode: str,
    job_id,
    dataset_view,
    model_name: str,
    task: str,
    tune: bool,
    cv: int,
    n_jobs: int,
    preprocess: bool,
    random_state: int,
    model_params,
    started_at: str,
    split: dict | None = None,
) -> None:
    """The failure/cancellation exit's run record (§15.2's honest lane).

    ``split`` is the ML-3 carve block as it stood at the failure: the
    computed block when the carve had already run (the fit itself
    failed), or the requested echo plus its ``error`` when the carve
    was refused (a doomed split configuration is traceable "do not
    re-run this" information, exactly like a doomed model_params).
    """
    if run_store is None:
        return
    run_store.register(build_ml_train_failed_run(
        mode=mode,
        job_id=job_id,
        dataset_view=dataset_view or {},
        model_name=model_name,
        task=task,
        tune=tune,
        cv=cv,
        n_jobs_requested=n_jobs,
        preprocess=preprocess,
        random_state=random_state,
        model_params=model_params,
        split=split,
        environment=environment_snapshot(),
        toolkit_version=_toolkit_version,
        started_at=started_at,
        completed_at=_ml_now_iso(),
        error=error,
        status=status,
    ))


def _ml_train_body(
    dataset_id: str,
    dataset_X: pd.DataFrame,
    dataset_y: pd.Series,
    target: str,
    model_name: str,
    task: str,
    tune: bool,
    cv: int,
    n_jobs: int,
    preprocess: bool,
    random_state: int,
    model_params: dict | None,
    model_store,
    dataset_view: dict | None = None,
    run_store=None,
    mode: str = "job",
    cancel_event=None,
    manager=None,
    job_id: str | None = None,
    split: TrainSplitSpec | None = None,
    dataset_frame: pd.DataFrame | None = None,
    compute_budget=None,
) -> dict:
    """Job/sync body: the REAL train_model call + store registration.

    part16 §15.2: the body records the experiment run at both exits —
    the completed run (the full §15.2 lineage view) and the
    failed/cancelled run (the config that did not land, traceable so
    it is not re-run blind).  The records are built from the very
    objects this body already holds — no second source, no
    re-derivation.

    ML-3: with a ``split`` section the body carves the held-out side
    through the shared ``ml/splits`` engine BEFORE the fit (the carve
    itself can fail honestly — its 422 exits record the refused echo,
    the same lane every other doomed configuration rides), and the
    carve block rides the response and the §15.2 record's
    ``cross_validation.split`` at both exits.
    """
    started_at = _ml_now_iso()
    source_rows = len(dataset_X)
    training_row_indices = np.arange(source_rows, dtype=np.int64)
    split_echo: dict[str, Any] | None = None
    if split is not None:
        split_echo = {
            "strategy": split.strategy,
            "smiles_column": (
                split.smiles_column if split.strategy == "scaffold" else None
            ),
            "group_column": (
                split.group_column if split.strategy == "group" else None
            ),
            "test_size": split.test_size,
            "random_state": random_state,
            "n_rows": len(dataset_X),
            "sides": None,
            "group_census": None,
            "error": None,
        }
    if cancel_event is not None and cancel_event.is_set():
        _record_run(
            run_store, "cancelled", "Cancelled before the fit stage.",
            mode, job_id, dataset_view, model_name, task, tune, cv,
            n_jobs, preprocess, random_state, model_params,
            started_at, split=split_echo,
        )
        raise CancelledJob("Cancelled before the fit stage.")
    split_block: dict[str, Any] | None = split_echo
    if split is not None:
        # the strategy inputs (SMILES / group labels) live in the FULL
        # registered frame, not the loader's numeric feature matrix; the
        # positional indices the engine returns slice both the same.
        frame = dataset_frame if dataset_frame is not None else dataset_X
        try:
            train_idx, _heldout_idx, split_block = _train_split_slice(
                split, frame, dataset_y, target, random_state
            )
            training_row_indices = training_row_indices[train_idx]
            dataset_X = dataset_X.iloc[train_idx]
            dataset_y = dataset_y.iloc[train_idx]
        except DataValidationError as exc:
            refused = dict(split_echo or {})
            refused["error"] = str(exc)
            _record_run(
                run_store, "failed", f"{type(exc).__name__}: {exc}",
                mode, job_id, dataset_view, model_name, task, tune, cv,
                n_jobs, preprocess, random_state, model_params,
                started_at, split=refused,
            )
            raise
    if manager is not None and job_id is not None:
        manager.report_progress(job_id, 10, "preparing features")
    # part16 §5.3 -- resolve the effective parallelism BEFORE the fit
    # (the memory-aware clamp; concurrency may reduce, the science
    # never does, the decision is always reported).  The estimate runs
    # over the carved train side -- the frame the fit actually sees.
    effective_n_jobs, parallelism_advisory = _resolve_parallelism(
        n_jobs, dataset_X
    )
    # part27 Phase 8 (r608) — the central lane's global cap: when the
    # job drew a compute budget through the scheduler, the ADMITTED
    # worker count is the honest ceiling over the per-job resolution
    # (two heavy jobs sharing the machine, each resolved in isolation,
    # is exactly the overcommit the scheduler exists to prevent).  The
    # clamp lands in the advisory verbatim — the response always states
    # the workers actually used, never a silent reduction.
    if compute_budget is not None and compute_budget.workers < effective_n_jobs:
        parallelism_advisory["compute_scheduler"] = {
            "requested_workers": compute_budget.requested_workers,
            "admitted_workers": compute_budget.workers,
            "advisory": compute_budget.advisory,
        }
        effective_n_jobs = compute_budget.workers
    try:
        result = train_model(
            model_name,
            task=task,
            X_train=dataset_X,
            y_train=dataset_y,
            tune=tune,
            cv=cv,
            n_jobs=effective_n_jobs,
            preprocess=preprocess,
            random_state=random_state,
            model_params=model_params,
            row_indices=training_row_indices,
            source_rows=source_rows,
        )
    except CancelledJob:
        _record_run(
            run_store, "cancelled", "Cancelled during the fit stage.",
            mode, job_id, dataset_view, model_name, task, tune, cv,
            n_jobs, preprocess, random_state, model_params,
            started_at, split=split_block,
        )
        raise
    except Exception as exc:
        _record_run(
            run_store, "failed", f"{type(exc).__name__}: {exc}",
            mode, job_id, dataset_view, model_name, task, tune, cv,
            n_jobs, preprocess, random_state, model_params,
            started_at, split=split_block,
        )
        raise
    # part29 Phase B (r717) — the fit-end stage boundary: the sklearn fit
    # itself is uninterruptible (the honest, documented limit), but the
    # cooperative flag MUST be honoured the moment the fit releases — a
    # cancel requested mid-fit ends the run CANCELLED here, BEFORE the
    # model is registered, instead of silently completing and registering
    # (pre-fix: the flag was only observed at body entry, so a mid-fit
    # request was discarded and the record flipped back to COMPLETED).
    if cancel_event is not None and cancel_event.is_set():
        _record_run(
            run_store, "cancelled",
            "Cancelled after the fit stage; the trained model was not "
            "registered.",
            mode, job_id, dataset_view, model_name, task, tune, cv,
            n_jobs, preprocess, random_state, model_params,
            started_at, split=split_block,
        )
        raise CancelledJob(
            "Cancelled after the fit stage; the trained model was not "
            "registered."
        )
    record = TrainedModelRecord(
        model_id=f"mdl-{uuid.uuid4().hex[:12]}",
        model=result.model,
        name=result.name,
        task=result.task,
        dataset_id=dataset_id,
        target=target,
        features=[str(c) for c in dataset_X.columns],
        n_train_rows=len(dataset_X),
        best_params=result.best_params,
        cv_scores=(
            [float(s) for s in result.cv_scores.tolist()]
            if result.cv_scores is not None else None
        ),
        cv_mean=None if result.cv_mean is None else float(result.cv_mean),
        cv_std=None if result.cv_std is None else float(result.cv_std),
        fit_seconds=float(result.fit_seconds),
    )
    model_store.register(record)
    # part23 §2.3 — the class distribution of the FULL target the fit
    # saw (classification only; the honest None rides regression), and
    # the effective search space (the registry grid minus the pinned
    # slots) echoed so the lineage states exactly what was searched.
    class_distribution: list[dict[str, Any]] | None = None
    if result.task == "classification":
        counts = dataset_y.value_counts()
        class_distribution = [
            {"label": str(k), "count": int(v)}
            for k, v in sorted(counts.items(), key=lambda kv: str(kv[0]))
        ]
    search_space: dict[str, Any] | None = None
    if tune:
        spec = MODEL_REGISTRY[resolve_model_name(model_name)]
        pinned = set(model_params or {})
        search_space = {
            k: list(v) for k, v in spec.param_grid.items() if k not in pinned
        } or None
    if run_store is not None:
        run_store.register(build_ml_train_run(
            mode=mode,
            job_id=job_id,
            dataset_view=dataset_view or {},
            model_name=model_name,
            task=task,
            tune=tune,
            cv=cv,
            n_jobs_requested=n_jobs,
            n_jobs_effective=effective_n_jobs,
            parallelism_advisory=parallelism_advisory,
            preprocess=preprocess,
            random_state=random_state,
            model_params=model_params,
            split=split_block,
            training_result=result,
            convergence=getattr(result, "convergence", None),
            model_view=record.view(),
            environment=environment_snapshot(),
            toolkit_version=_toolkit_version,
            started_at=started_at,
            completed_at=_ml_now_iso(),
            class_distribution=class_distribution,
            search_space=search_space,
        ))
    payload: dict[str, Any] = {
        "model": record.view(),
        "parallelism": parallelism_advisory,
    }
    if split_block is not None:
        payload["split"] = split_block
    return payload

@router.post("/train")
def train_model_route(req: TrainRequest, request: Request) -> dict:
    store = request.app.state.dataset_store
    dataset = store.get(req.dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    task = req.task or dataset.task
    # pre-validate the registry key up front (both modes): an unknown
    # model name is a client error, not an asynchronous job failure
    resolve_model_name(req.model)
    manager = request.app.state.job_manager
    model_store = request.app.state.model_store
    if req.mode == "sync":
        return {
            "mode": "sync",
            **_ml_train_body(
                req.dataset_id, dataset.X, dataset.y, dataset.target,
                req.model, task, req.tune, req.cv, req.n_jobs,
                req.preprocess, req.random_state, req.model_params,
                model_store,
                dataset_view=dataset.view(),
                run_store=request.app.state.run_store,
                mode="sync",
                split=req.split,
                dataset_frame=dataset.frame,
            ),
        }
    record = manager.submit(
        "ml.train",
        "ml",
        _ml_train_body,
        configuration={
            "dataset_id": req.dataset_id,
            "model": req.model,
            "task": task,
            "tune": req.tune,
            "cv": req.cv,
            "n_jobs": req.n_jobs,
            "preprocess": req.preprocess,
            "random_state": req.random_state,
            "split": (
                req.split.model_dump() if req.split is not None else None
            ),
        },
        # part27 Phase 8 (r608): the heavy training job draws its worker
        # budget through the central lane at job START — the overcommit
        # prevention (the admitted count caps the per-job resolution
        # inside the body, the clamp surfaces in the response advisory)
        requested_workers=req.n_jobs,
        matrix_bytes=_ml_cv_matrix_bytes(dataset.X),
        dataset_id=req.dataset_id,
        dataset_X=dataset.X,
        dataset_y=dataset.y,
        target=dataset.target,
        model_name=req.model,
        task=task,
        tune=req.tune,
        cv=req.cv,
        n_jobs=req.n_jobs,
        preprocess=req.preprocess,
        random_state=req.random_state,
        model_params=req.model_params,
        model_store=model_store,
        dataset_view=dataset.view(),
        run_store=request.app.state.run_store,
        mode="job",
        manager=manager,
        split=req.split,
        dataset_frame=dataset.frame,
    )
    return {"mode": "job", "job": record.public()}


def _ml_feature_family_benchmark_body(
    dataset_id: str,
    smiles: list[str],
    targets: list[Any],
    task: str,
    families: list[str],
    model: str,
    cv: int,
    n_jobs: int,
    scoring: str | None,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
) -> dict:
    """Run one fixed estimator against a controlled set of feature families."""
    from pharmaml.ml.training import benchmark_feature_families

    def on_family(progress: dict[str, Any]) -> bool:
        if cancel_event is not None and cancel_event.is_set():
            return False
        if manager is not None and job_id is not None:
            index = int(progress.get("index", 0))
            total = max(1, int(progress.get("total", 1)))
            manager.report_progress(
                job_id,
                round(100 * index / total),
                f"Feature family {progress.get('family', '')} ({index}/{total})",
            )
        return cancel_event is None or not cancel_event.is_set()

    try:
        board = benchmark_feature_families(
            smiles,
            targets,
            task=task,
            families=families,
            model=model,
            cv=cv,
            n_jobs=n_jobs,
            scoring=scoring,
            on_family=on_family,
        )
    except JobCancelled as exc:
        raise CancelledJob(str(exc)) from exc

    score_columns = [column for column in board.columns if column.endswith("_mean")]
    if not score_columns:
        raise ModelError("feature-family benchmark returned no primary metric column")
    score_column = str(score_columns[0])
    metric = score_column[:-5]
    std_column = f"{metric}_std"

    def finite_number(value: Any) -> float | None:
        try:
            number = float(value)
        except (TypeError, ValueError):
            return None
        return number if np.isfinite(number) else None

    rows: list[dict[str, Any]] = []
    for record in board.to_dict(orient="records"):
        mean = finite_number(record.get(score_column))
        std = finite_number(record.get(std_column))
        n_features = finite_number(record.get("n_features"))
        n_samples = finite_number(record.get("n_samples"))
        fit_time = finite_number(record.get("fit_time_s"))
        rows.append(
            {
                "family": str(record.get("family", "")),
                "n_features": int(n_features) if n_features is not None else None,
                "n_samples": int(n_samples) if n_samples is not None else None,
                "metric_mean": mean,
                "metric_std": std,
                "fit_time_s": fit_time,
                "folds": int(record.get("folds", cv)),
                "status": "completed" if mean is not None else "failed",
            }
        )
    best = next((row["family"] for row in rows if row["metric_mean"] is not None), None)
    return {
        "dataset_id": dataset_id,
        "task": task,
        "model": model,
        "cv": cv,
        "metric": metric,
        "metric_direction": "higher_is_better",
        "families": list(families),
        "best_family": best,
        "rows": rows,
    }


def _ml_cv_body(
    dataset_id: str,
    dataset_X: pd.DataFrame,
    dataset_y,
    model_name: str,
    task: str,
    model_params: dict[str, Any] | None,
    preprocess: bool,
    folds: int,
    strategy: str,
    seed: int,
    groups=None,
    smiles=None,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
    run_store=None,
    dataset_view: dict[str, Any] | None = None,
    mode: str = "job",
) -> dict:
    """Execute fixed ML-CV and write success/failure lineage."""
    from datetime import datetime, timezone

    from pharmaml.application.descriptors import UseCaseCancelled

    started_at = datetime.now(timezone.utc).isoformat()

    def record_run(
        status: str,
        result: dict[str, Any] | None = None,
        error: str | None = None,
    ) -> None:
        if run_store is None or dataset_view is None:
            return
        run_store.register(
            build_ml_cross_validation_run(
                mode=mode,
                job_id=job_id,
                dataset_view=dataset_view,
                model_name=model_name,
                task=task,
                model_params=model_params,
                preprocess=preprocess,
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
        result = cross_validate_classical_model(
            dataset_id,
            dataset_X,
            dataset_y,
            model_name,
            task,
            model_params,
            preprocess,
            folds,
            strategy,
            seed,
            groups=groups,
            smiles=smiles,
            manager=manager,
            job_id=job_id,
            cancel_event=cancel_event,
        )
    except UseCaseCancelled as exc:
        record_run("cancelled", error=f"{type(exc).__name__}: {exc}")
        raise CancelledJob(str(exc)) from exc
    except Exception as exc:
        record_run("failed", error=f"{type(exc).__name__}: {exc}")
        raise

    record_run("completed", result=result)
    return result


def _ml_nested_validation_body(
    dataset_id: str,
    dataset_frame: pd.DataFrame,
    dataset_X: pd.DataFrame,
    dataset_y: pd.Series,
    task: str,
    features: list[str],
    target: str,
    group_column: str | None,
    outer_folds: int,
    inner_folds: int,
    seed: int,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
) -> dict:
    """Run the existing nested engines under the managed-job lifecycle."""
    from pharmaml.exceptions import JobCancelled

    frame = dataset_X.loc[:, features].reset_index(drop=True).copy()
    frame[target] = pd.Series(dataset_y).reset_index(drop=True)
    if group_column is not None:
        frame[group_column] = dataset_frame[group_column].reset_index(drop=True)

    def on_fold(completed: int, total: int) -> bool:
        if cancel_event is not None and cancel_event.is_set():
            return False
        if manager is not None and job_id is not None:
            manager.report_progress(
                job_id,
                round(100 * completed / max(1, total)),
                f"Outer fold {completed}/{total}",
            )
        return True

    try:
        if task == "regression":
            from pharmaml.ml.validation_workbench import nested_ridge_validation

            result = nested_ridge_validation(
                frame,
                features=features,
                target=target,
                group=group_column,
                outer_folds=outer_folds,
                inner_folds=inner_folds,
                seed=seed,
                on_fold=on_fold,
            )
        elif task == "classification":
            from pharmaml.ml.nested_classification import nested_logistic_validation

            if frame[target].isna().any():
                raise DataValidationError("classification target contains missing labels")
            frame[target] = frame[target].astype(str)
            result = nested_logistic_validation(
                frame,
                features=features,
                target=target,
                group=group_column,
                outer_folds=outer_folds,
                inner_folds=inner_folds,
                seed=seed,
                on_fold=on_fold,
            )
        else:
            raise DataValidationError(
                "nested validation supports regression (Ridge) and classification (logistic regression) only"
            )
    except JobCancelled as exc:
        raise CancelledJob(str(exc)) from exc

    return {
        "dataset_id": dataset_id,
        "task": task,
        "features": features,
        "target": target,
        "group_column": group_column,
        "outer_folds": outer_folds,
        "inner_folds": inner_folds,
        "seed": seed,
        **result,
    }


@router.post("/nested-validation")
def ml_nested_validation(
    req: MLNestedValidationRequest, request: Request
) -> dict:
    """Expose the existing nested Ridge/logistic engines to the desktop workflow."""
    dataset = request.app.state.dataset_store.get(req.dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    if dataset.task not in {"regression", "classification"}:
        raise HTTPException(
            status_code=422,
            detail="nested validation supports regression and classification datasets only",
        )
    frame = getattr(dataset, "frame", None)
    if frame is None or len(frame) != len(dataset.X) or len(dataset.y) != len(dataset.X):
        raise HTTPException(
            status_code=422,
            detail="nested validation requires the original row-aligned dataset frame",
        )
    features = list(req.features or dataset.X.columns)
    if not features or len(features) > 200 or len(set(features)) != len(features):
        raise HTTPException(
            status_code=422,
            detail="select between 1 and 200 unique numeric feature columns",
        )
    missing = [column for column in features if column not in dataset.X.columns]
    if missing:
        raise HTTPException(
            status_code=422,
            detail="unknown feature column(s): " + ", ".join(missing),
        )
    if dataset.target in features:
        raise HTTPException(status_code=422, detail="the target cannot be a model feature")
    if len(dataset.X) > 10_000:
        raise HTTPException(
            status_code=422,
            detail="nested validation is limited to 10,000 rows; select a smaller dataset",
        )
    if req.group_column is not None:
        if req.group_column not in frame.columns:
            raise HTTPException(
                status_code=422,
                detail=f"group column {req.group_column!r} is not in the original dataset",
            )
        if req.group_column in features or req.group_column == dataset.target:
            raise HTTPException(
                status_code=422,
                detail="group_column must be metadata, not a feature or target",
            )
    call_args = {
        "dataset_id": req.dataset_id,
        "dataset_frame": frame,
        "dataset_X": dataset.X,
        "dataset_y": dataset.y,
        "task": dataset.task,
        "features": features,
        "target": dataset.target,
        "group_column": req.group_column,
        "outer_folds": req.outer_folds,
        "inner_folds": req.inner_folds,
        "seed": req.seed,
    }
    if req.mode == "sync":
        try:
            return {
                "mode": "sync",
                "result": _ml_nested_validation_body(**call_args),
            }
        except DataValidationError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    manager = request.app.state.job_manager
    job = manager.submit(
        "ml.nested-validation",
        "ml",
        _ml_nested_validation_body,
        configuration={
            "dataset_id": req.dataset_id,
            "task": dataset.task,
            "features": features,
            "target": dataset.target,
            "group_column": req.group_column,
            "outer_folds": req.outer_folds,
            "inner_folds": req.inner_folds,
            "seed": req.seed,
        },
        requested_workers=1,
        matrix_bytes=_ml_cv_matrix_bytes(dataset.X.loc[:, features]),
        manager=manager,
        **call_args,
    )
    return {"mode": "job", "job": job.public()}


@router.post("/feature-family-benchmark")
def ml_feature_family_benchmark(
    req: MLFeatureFamilyBenchmarkRequest, request: Request
) -> dict:
    """Compare feature families with one fixed model on a registered SMILES dataset."""
    dataset = request.app.state.dataset_store.get(req.dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    if dataset.task not in {"classification", "regression"}:
        raise HTTPException(
            status_code=422,
            detail="feature-family benchmarking supports classification and regression datasets only",
        )
    frame = getattr(dataset, "frame", None)
    if frame is None or len(frame) != len(dataset.y) or len(frame) != len(dataset.X):
        raise HTTPException(
            status_code=422,
            detail="feature-family benchmarking requires the original row-aligned dataset frame",
        )
    if len(frame) > 10_000:
        raise HTTPException(
            status_code=422,
            detail="feature-family benchmarking is limited to 10,000 rows; select a smaller dataset",
        )
    if req.n_jobs == 0:
        raise HTTPException(status_code=422, detail="n_jobs must be -1 or a positive integer")

    try:
        smiles_column = req.smiles_column or detect_smiles_column(frame)
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if smiles_column not in frame.columns:
        raise HTTPException(
            status_code=422,
            detail=f"SMILES column {smiles_column!r} is not in the original dataset",
        )
    if smiles_column == dataset.target:
        raise HTTPException(status_code=422, detail="the SMILES column cannot be the target")
    smiles_values = frame[smiles_column]
    if bool(smiles_values.isna().any()) or bool(
        smiles_values.astype(str).str.strip().eq("").any()
    ):
        raise HTTPException(
            status_code=422,
            detail="feature-family benchmarking refuses missing or blank SMILES values",
        )

    from pharmaml.chem.features import (
        DEFAULT_FEATURE_FAMILIES,
        FEATURE_FAMILIES,
    )

    three_d = {"shape_3d", "mordred_3d", "rism"}
    if req.families is not None and req.three_d_families:
        raise HTTPException(
            status_code=422,
            detail="pass either an explicit families list or three_d_families, not both",
        )
    if req.families is not None:
        families = list(req.families)
    else:
        unknown_3d = sorted(set(req.three_d_families) - three_d)
        if unknown_3d:
            raise HTTPException(
                status_code=422,
                detail="unknown three_d_families: " + ", ".join(unknown_3d),
            )
        if len(set(req.three_d_families)) != len(req.three_d_families):
            raise HTTPException(status_code=422, detail="three_d_families contains duplicates")
        families = [
            family for family in DEFAULT_FEATURE_FAMILIES if family not in three_d
        ] + list(req.three_d_families)
    if not families or len(families) > len(FEATURE_FAMILIES):
        raise HTTPException(status_code=422, detail="select between 1 and 21 feature families")
    if len(set(families)) != len(families):
        raise HTTPException(status_code=422, detail="families contains duplicate entries")
    unknown = sorted(set(families) - set(FEATURE_FAMILIES))
    if unknown:
        raise HTTPException(
            status_code=422,
            detail="unknown feature family/families: " + ", ".join(unknown),
        )

    if "mordred_3d" in families:
        try:
            from pharmaml.chem.features import mordred_3d_descriptor_names

            mordred_3d_descriptor_names()
        except DependencyError as exc:
            raise HTTPException(status_code=424, detail=str(exc)) from exc

    if dataset.task == "classification":
        counts = pd.Series(dataset.y).value_counts(dropna=True)
        if counts.empty or int(counts.min()) < req.cv:
            raise HTTPException(
                status_code=422,
                detail=f"each classification target class must contain at least cv={req.cv} rows",
            )
    elif len(dataset.y) < req.cv:
        raise HTTPException(
            status_code=422,
            detail=f"cv={req.cv} exceeds the dataset row count ({len(dataset.y)})",
        )

    requested_model = req.model
    if requested_model is None:
        requested_model = (
            "lightgbm"
            if MODEL_REGISTRY["lightgbm"].available
            else ("ridge" if dataset.task == "regression" else "logistic_regression")
        )
    try:
        model_key = resolve_model_name(requested_model)
        model_spec = MODEL_REGISTRY[model_key]
        if not model_spec.available:
            raise HTTPException(
                status_code=422,
                detail=f"model {requested_model!r} is unavailable; install {model_spec.requires}",
            )
        if model_spec.task not in {"both", dataset.task}:
            raise HTTPException(
                status_code=422,
                detail=f"model {requested_model!r} does not support task {dataset.task!r}",
            )
        model_name = model_spec.name
        build_model(model_name, dataset.task)
    except (DependencyError, ModelError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    if req.scoring is not None:
        from sklearn.metrics import get_scorer_names

        if req.scoring not in get_scorer_names():
            raise HTTPException(
                status_code=422,
                detail=f"unknown scoring metric {req.scoring!r}",
            )

    call_args = {
        "dataset_id": req.dataset_id,
        "smiles": smiles_values.astype(str).tolist(),
        "targets": pd.Series(dataset.y).tolist(),
        "task": dataset.task,
        "families": families,
        "model": model_name,
        "cv": req.cv,
        "n_jobs": req.n_jobs,
        "scoring": req.scoring,
    }
    if req.mode == "sync":
        try:
            return {
                "mode": "sync",
                "result": _ml_feature_family_benchmark_body(**call_args),
            }
        except (DataValidationError, ModelError, DependencyError) as exc:
            status = 424 if isinstance(exc, DependencyError) else 422
            raise HTTPException(status_code=status, detail=str(exc)) from exc

    manager = request.app.state.job_manager
    job = manager.submit(
        "ml.feature-family-benchmark",
        "ml",
        _ml_feature_family_benchmark_body,
        configuration={
            "dataset_id": req.dataset_id,
            "task": dataset.task,
            "model": model_name,
            "cv": req.cv,
            "n_jobs": req.n_jobs,
            "scoring": req.scoring,
            "families": families,
            "smiles_column": smiles_column,
        },
        requested_workers=1,
        matrix_bytes=_ml_cv_matrix_bytes(dataset.X),
        manager=manager,
        **call_args,
    )
    return {"mode": "job", "job": job.public()}


@router.post("/cross-validation")
def ml_cross_validation(
    req: MLCrossValidationRequest, request: Request
) -> dict:
    """Run fixed-configuration, fold-isolated classical ML CV."""
    dataset = request.app.state.dataset_store.get(req.dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")

    try:
        key = resolve_model_name(req.model)
    except ModelError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    spec = MODEL_REGISTRY[key]
    if not spec.available:
        raise HTTPException(
            status_code=422,
            detail=f"model {req.model!r} is unavailable; install {spec.requires}",
        )
    if spec.task not in {"both", dataset.task}:
        raise HTTPException(
            status_code=422,
            detail=f"model {req.model!r} does not support task {dataset.task!r}",
        )
    try:
        probe = build_model(req.model, dataset.task)
        unknown = sorted(set(req.model_params or {}) - set(probe.get_params()))
        if unknown:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"model_params for {req.model!r} contain unknown parameter(s): "
                    + ", ".join(unknown)
                ),
            )
        if req.model_params:
            probe.set_params(**req.model_params)
    except (DependencyError, ModelError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    strategy = req.strategy
    if strategy == "auto":
        strategy = "stratified" if dataset.task == "classification" else "kfold"
    if strategy == "stratified" and dataset.task != "classification":
        raise HTTPException(
            status_code=422,
            detail="stratified CV is only valid for classification",
        )
    if strategy == "kfold" and dataset.task != "regression":
        raise HTTPException(
            status_code=422,
            detail="plain KFold is reserved for regression",
        )

    frame = getattr(dataset, "frame", None)
    if strategy in {"group", "scaffold"} and (
        frame is None or len(frame) != len(dataset.X)
    ):
        raise HTTPException(
            status_code=422,
            detail="group/scaffold CV requires the original row-aligned dataset frame",
        )
    groups = None
    smiles = None
    if strategy == "group":
        assert frame is not None  # validated for group/scaffold strategies above
        if not req.group_column:
            raise HTTPException(
                status_code=422, detail="group CV requires an explicit group_column"
            )
        if req.group_column not in frame.columns:
            raise HTTPException(
                status_code=422,
                detail=f"group column {req.group_column!r} is not in the dataset",
            )
        if req.group_column in dataset.X.columns or req.group_column == dataset.target:
            raise HTTPException(
                status_code=422,
                detail="group_column must be metadata, not a model feature or target",
            )
        groups = frame[req.group_column].tolist()
    elif req.group_column is not None:
        raise HTTPException(
            status_code=422, detail="group_column is only accepted for group CV"
        )
    if strategy == "scaffold":
        assert frame is not None  # validated for group/scaffold strategies above
        if not req.smiles_column:
            raise HTTPException(
                status_code=422,
                detail="scaffold CV requires an explicit smiles_column",
            )
        if req.smiles_column not in frame.columns:
            raise HTTPException(
                status_code=422,
                detail=f"SMILES column {req.smiles_column!r} is not in the dataset",
            )
        values = frame[req.smiles_column]
        if bool(values.isna().any()) or bool(
            values.astype(str).str.strip().eq("").any()
        ):
            raise HTTPException(
                status_code=422,
                detail="scaffold CV refuses missing or blank SMILES values",
            )
        smiles = values.astype(str).tolist()
    elif req.smiles_column is not None:
        raise HTTPException(
            status_code=422,
            detail="smiles_column is only accepted for scaffold CV",
        )

    call_args = {
        "dataset_id": req.dataset_id,
        "dataset_X": dataset.X,
        "dataset_y": dataset.y,
        "model_name": req.model,
        "task": dataset.task,
        "model_params": req.model_params,
        "preprocess": req.preprocess,
        "folds": req.folds,
        "strategy": strategy,
        "seed": req.seed,
        "groups": groups,
        "smiles": smiles,
        "run_store": request.app.state.run_store,
        "dataset_view": dataset.view(),
        "mode": req.mode,
    }
    if req.mode == "sync":
        try:
            result = _ml_cv_body(**call_args)
        except (DataValidationError, ModelError) as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        return {"mode": "sync", **result}

    manager = request.app.state.job_manager
    job = manager.submit(
        "ml.cross-validation",
        "ml",
        _ml_cv_body,
        configuration={
            "dataset_id": req.dataset_id,
            "model": req.model,
            "folds": req.folds,
            "strategy": strategy,
            "seed": req.seed,
            "preprocess": req.preprocess,
            "model_params": req.model_params,
        },
        requested_workers=1,
        matrix_bytes=_matrix_bytes_estimate(dataset.X),
        manager=manager,
        **call_args,
    )
    return {"mode": "job", "job": job.public()}


def _evaluation_block(dataset: Any, predictions: Any) -> dict:
    """§22.5 — the aligned actual/predicted rows for the parity lane.

    Dataset mode only: the frame's own index is the stable row
    identity, ``y`` carries the actuals, the SMILES column (when the
    frame has one, by ``detect_smiles_column``'s two-pass probe)
    carries the structures, and the regression residual is
    ``actual - predicted`` over the numeric pairs. The block is
    bounded to the first ``_MAX_EVALUATION_ROWS`` rows with both
    counts reported — a display bound never a truncation of the
    model's authoritative prediction set (the Export stage registers
    the full table).
    """
    frame = dataset.frame
    y = dataset.y
    smiles_col: str | None = None
    try:
        smiles_col = detect_smiles_column(frame)
    except DataValidationError:
        smiles_col = None  # a numeric-only frame simply has no structures
    regression = dataset.task == "regression"
    n_available = len(predictions)
    bounded = min(n_available, _MAX_EVALUATION_ROWS)
    rows: list[dict[str, Any]] = []
    for i in range(bounded):
        actual = y.iloc[i]
        predicted = predictions[i]
        residual = None
        if regression and isinstance(
            actual, (int, float, np.number)
        ) and isinstance(predicted, (int, float, np.number)):
            residual = json_safe(float(actual) - float(predicted))
        smiles = None
        if smiles_col is not None:
            value = frame.iloc[i][smiles_col]
            if value is not None and not (
                isinstance(value, float) and np.isnan(value)
            ):
                smiles = str(value)
        rows.append(
            {
                "name": json_safe(frame.index[i]),
                "actual": json_safe(actual),
                "predicted": json_safe(predicted),
                "residual": residual,
                "smiles": smiles,
            }
        )
    return {
        "target": dataset.target,
        "task": dataset.task,
        # part23 §2.3 — target units WHEN PROVIDED: no upload lane in
        # this stack carries unit metadata, so the honest null rides
        # the contract (the field exists; the value is never invented)
        "target_units": None,
        "smiles_col": smiles_col,
        "n_rows_available": n_available,
        "n_rows_evaluated": bounded,
        "rows": rows,
    }


def _predict_body(
    model_record: TrainedModelRecord,
    X: pd.DataFrame,
    want_proba: bool,
    dataset: Any | None = None,
    cancel_event=None,
) -> dict:
    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled before the predict stage.")
    estimator = model_record.model
    predictions = estimator.predict(X)
    payload: dict[str, Any] = {
        "model_id": model_record.model_id,
        "n_rows": len(X),
        "predictions": [json_safe(p) for p in predictions],
    }
    if dataset is not None and len(dataset.y) == len(X):
        payload["evaluation"] = _evaluation_block(dataset, predictions)
    if want_proba:
        if not hasattr(estimator, "predict_proba"):
            raise ModelError(
                f"model {model_record.name!r} does not expose "
                "predict_proba; ask for predictions only"
            )
        # sklearn's Pipeline proxies predict_proba; the class order
        # lives on the final step (or the estimator itself).
        final_step = getattr(estimator, "steps", None)
        classes = None
        if final_step is not None:
            classes = getattr(final_step[-1][1], "classes_", None)
        if classes is None:
            classes = getattr(estimator, "classes_", None)
        proba = estimator.predict_proba(X)
        # part30 Phase 3 §3.5 — the shipped probability matrix is
        # validated before it rides the response: class order mapped
        # (a missing classes_ means the columns cannot be labelled),
        # finite values only, shape (n_rows, n_classes), and rows
        # summing to 1 within the softmax float tolerance. A corrupt
        # matrix is refused with the typed error — never fabricated
        # through, never shipped half-labelled.
        matrix = np.asarray(proba, dtype=float)
        if matrix.ndim != 2 or matrix.shape[0] != len(X):
            raise ModelError(
                "predict_proba returned a malformed matrix: expected "
                f"shape ({len(X)}, n_classes), got {matrix.shape}"
            )
        if classes is None:
            raise ModelError(
                "the fitted model exposes predict_proba but no "
                "classes_; the probability columns cannot be labelled "
                "— refusing instead of shipping unlabelled rows"
            )
        if matrix.shape[1] != len(classes):
            raise ModelError(
                "predict_proba column count does not match the "
                f"class order: {matrix.shape[1]} columns vs "
                f"{len(classes)} classes"
            )
        if not np.isfinite(matrix).all():
            raise ModelError(
                "predict_proba returned non-finite values (NaN or "
                "Inf); refusing to ship them as probabilities"
            )
        row_sums = matrix.sum(axis=1)
        if not np.allclose(row_sums, 1.0, atol=1e-3):
            raise ModelError(
                "predict_proba rows must sum to 1 (a probability "
                "distribution); the fitted model produced rows "
                "summing to "
                f"{row_sums.min():.6g}..{row_sums.max():.6g}"
            )
        payload["probabilities"] = {
            "classes": json_safe(list(classes)),
            "rows": [[json_safe(v) for v in row] for row in proba],
        }
    # part21 §3 — the evaluation-sample diagnostics ride the same
    # pass: regression rows gain the residual histogram/stats/Q–Q,
    # classification rows gain per-class metrics and (when the pass
    # carried probabilities) the ROC/PR curves + the binary
    # reliability diagram. Every attachment is conditional on its
    # real data being present (never fabricated, never a second
    # evaluation of the model's authoritative set).
    if "evaluation" in payload:
        enrich_evaluation_block(
            payload["evaluation"], payload.get("probabilities")
        )
    return payload


@router.post("/predict")
def ml_predict(req: PredictRequest, request: Request) -> dict:
    try:
        req._exactly_one_source()
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    model_store = request.app.state.model_store
    model_record = model_store.get(req.model_id)
    if model_record is None:
        raise HTTPException(status_code=404, detail="Unknown model_id.")
    if isinstance(model_record.model, GraphClassifier):
        # graph models predict through their own lane — never a tabular
        # predict over node-feature matrices (one path per model class)
        raise HTTPException(
            status_code=422,
            detail=(
                f"model {req.model_id} is a graph model; predict it "
                "through POST /api/v1/dl/gnn-predict with graph rows"
            ),
        )
    if isinstance(model_record.model, (SequenceCNNClassifier, SequenceCNNRegressor)):
        # sequence CNN models predict through their own lane — never a
        # tabular predict over time-step matrices (one path per class)
        raise HTTPException(
            status_code=422,
            detail=(
                f"model {req.model_id} is a sequence model; predict it "
                "through POST /api/v1/dl/cnn-predict with sequence rows"
            ),
        )
    if isinstance(model_record.model, TabularAutoencoder):
        # the autoencoder is unsupervised — its encode lane, never a
        # supervised predict (one path per model class)
        raise HTTPException(
            status_code=422,
            detail=(
                f"model {req.model_id} is an unsupervised autoencoder; its "
                "lane is POST /api/v1/dl/autoencoder-encode (latent + "
                "reconstruction errors)"
            ),
        )
    if isinstance(model_record.model, DMPNN):
        # molecular message passing consumes SMILES/Molecule inputs, not
        # a tabular DataFrame. Keep it on the D-MPNN's own prediction lane.
        raise HTTPException(
            status_code=422,
            detail=(
                f"model {req.model_id} is a molecular D-MPNN; predict it "
                "through POST /api/v1/dl/mpnn-predict with SMILES rows"
            ),
        )
    if req.rows is not None:
        X = pd.DataFrame(req.rows)
        evaluation_dataset = None  # inline rows carry no aligned actuals
    else:
        dataset = request.app.state.dataset_store.get(
            req.dataset_id or ""
        )
        if dataset is None:
            raise HTTPException(
                status_code=404, detail="Unknown dataset_id."
            )
        X = dataset.X
        evaluation_dataset = dataset
    # part29 Phase B (r717) — the rows-column contract, typed at the
    # boundary: predict rows must carry exactly the trained feature
    # columns; both sides of any mismatch are named (sklearn's raw
    # feature-name mismatch message never states the expected set),
    # and dict key order stops being part of the contract (the frame
    # is reindexed onto the trained column order before predict).
    expected = list(model_record.features)
    provided = [str(c) for c in X.columns]
    extra = [c for c in provided if c not in expected]
    missing = [c for c in expected if c not in provided]
    if extra or missing:
        raise HTTPException(
            status_code=422,
            detail=(
                f"predict rows must carry exactly the trained feature "
                f"columns {expected}; extra: {extra}; missing: {missing} "
                "— drop the extra columns or supply the missing ones"
            ),
        )
    X = X[expected]
    if req.mode == "sync":
        try:
            return {"mode": "sync", **_predict_body(
                model_record, X, req.predict_proba,
                dataset=evaluation_dataset,
            )}
        except (DataValidationError, ModelError, ValueError) as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
    manager = request.app.state.job_manager
    record = manager.submit(
        "ml.predict",
        "ml",
        _predict_body,
        configuration={
            "model_id": req.model_id,
            "n_rows": len(X),
            "predict_proba": req.predict_proba,
        },
        model_record=model_record,
        X=X,
        want_proba=req.predict_proba,
        dataset=evaluation_dataset,
    )
    return {"mode": "job", "job": record.public()}


# ------------------------------------------------------------------ report


def _ml_report_body(
    model_record: TrainedModelRecord,
    dataset: Any | None,
    artifact_store,
    cancel_event=None,
) -> dict:
    """Job/sync body: the part23 §2.4 PDF report build + registration."""
    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled before the report stage.")
    from ..ml_reports import build_model_pdf_report

    artifact = build_model_pdf_report(
        model_record, dataset, artifact_store
    )
    return {"artifact": artifact, "model_id": model_record.model_id}


@router.post("/report")
def ml_report(req: MLReportRequest, request: Request) -> dict:
    """The first-class PDF report (part23 §2.4) for a trained model.

    Backend-generated through the shared report engine, registered as
    an ``application/pdf`` artifact, downloadable through the common
    artifact service with the same SHA-256 digest contract as every
    other artifact. Serves classic ML and torch DL models alike.
    """
    model_store = request.app.state.model_store
    model_record = model_store.get(req.model_id)
    if model_record is None:
        raise HTTPException(status_code=404, detail="Unknown model_id.")
    dataset = None
    if req.dataset_id is not None:
        dataset = request.app.state.dataset_store.get(req.dataset_id)
        if dataset is None:
            raise HTTPException(
                status_code=404, detail="Unknown dataset_id."
            )
    if req.mode == "sync":
        try:
            return {"mode": "sync", **_ml_report_body(
                model_record, dataset,
                request.app.state.artifact_store,
            )}
        except DependencyError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
    manager = request.app.state.job_manager
    record = manager.submit(
        "ml.report",
        "ml",
        _ml_report_body,
        configuration={
            "model_id": req.model_id,
            "dataset_id": req.dataset_id,
        },
        model_record=model_record,
        dataset=dataset,
        artifact_store=request.app.state.artifact_store,
    )
    return {"mode": "job", "job": record.public()}


# ------------------------------------------------------------------ explain


def _explain_body(
    model_record: TrainedModelRecord,
    X: pd.DataFrame,
    max_rows: int,
    figure: bool,
    artifact_store=None,
    manager=None,
    job_id: str | None = None,
    cancel_event=None,
) -> dict:
    """Job/sync body: the REAL ``shap_summary`` engine, bounded preview.

    The explanation runs over the first ``max_rows`` rows of the
    feature matrix (a deterministic, explicitly-bounded sample — the
    payload reports both ``n_rows_available`` and the explained
    ``n_samples`` so the bound is never silent). Non-tree estimators
    surface the engine's own typed refusal (which names the
    permutation-importance sibling) as a 422 — no silent fallback.
    """
    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled before the SHAP stage.")
    if manager is not None and job_id is not None:
        manager.report_progress(
            job_id, 10, "sampling the explanation frame"
        )
    X_sample = X.head(max_rows)
    try:
        summary = shap_summary(model_record.model, X_sample)
    except (
        DataValidationError, DependencyError, ModelError, ValueError
    ) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if manager is not None and job_id is not None:
        manager.report_progress(job_id, 55, "assembling the SHAP summary")

    ranking = [
        {"feature": name, "mean_abs_shap": float(value)}
        for name, value in summary.ranking()
    ]
    # the preview matrices carry only the top-ranked feature columns
    # (the ranking above carries every feature — the bound is on the
    # wire size, never on the honest inventory)
    keep = [
        str(row["feature"])
        for row in ranking[:_MAX_PREVIEW_FEATURES]
    ]
    indices = [summary.names.index(name) for name in keep]
    values = np.asarray(summary.values, dtype=float)
    feature_values = np.asarray(summary.feature_values, dtype=float)
    preview = {
        "max_features": _MAX_PREVIEW_FEATURES,
        "features": keep,
        "values": values[:, indices].tolist() if indices else [],
        "feature_values": (
            feature_values[:, indices].tolist() if indices else []
        ),
    }

    artifacts: list[dict] = []
    if figure:
        if manager is not None and job_id is not None:
            manager.report_progress(
                job_id, 80, "rendering the SHAP figures"
            )
        for filename, plot in (
            ("shap-importance.png", plot_shap_importance),
            ("shap-beeswarm.png", plot_shap_beeswarm),
        ):
            if artifact_store is None:
                break
            try:
                fig = plot(summary)
            except (DataValidationError, DependencyError) as exc:
                raise HTTPException(
                    status_code=422, detail=str(exc)
                ) from exc
            with tempfile.TemporaryDirectory(prefix="pharmaml-shap-") as tmp:
                target = Path(tmp) / filename
                export_figure(fig, target)
                data = target.read_bytes()
            record = artifact_store.register(
                kind="figure",
                filename=filename,
                content_type="image/png",
                data=data,
                meta={"model_id": model_record.model_id},
                provenance={
                    "workflow": "ml",
                    "model_id": model_record.model_id,
                    **({"job_id": job_id} if job_id else {}),
                },
            )
            artifacts.append(record.view())
            close_figure(fig)

    return {
        "explain": {
            "model_id": model_record.model_id,
            "model_name": summary.model_name,
            "task": summary.task,
            "engine": "shap_summary",
            "n_rows_available": len(X),
            "n_samples": int(summary.n_samples),
            "n_features": len(summary.names),
            "base_value": (
                None if summary.base_value is None
                else float(summary.base_value)
            ),
            "ranking": ranking,
            "preview": preview,
            "artifacts": artifacts,
        }
    }


@router.post("/feature-permutation")
def feature_permutation_route(
    req: FeaturePermutationRequest, request: Request
) -> dict:
    """Bounded, model-agnostic output-sensitivity diagnostic for tabular estimators."""
    model_store = request.app.state.model_store
    model_record = model_store.get(req.model_id)
    if model_record is None:
        raise HTTPException(status_code=404, detail="Unknown model_id.")
    if model_record.task not in {"regression", "classification"}:
        raise HTTPException(
            status_code=422,
            detail=(
                "feature permutation supports supervised tabular regression/classification "
                "models; use the model family's dedicated explanation lane otherwise"
            ),
        )
    if isinstance(model_record.model, GraphClassifier):
        raise HTTPException(
            status_code=422,
            detail="graph models require graph-aware attribution, not tabular feature permutation",
        )
    if isinstance(
        model_record.model,
        (SequenceCNNClassifier, SequenceCNNRegressor, TabularAutoencoder),
    ):
        raise HTTPException(
            status_code=422,
            detail="this model family does not expose a compatible supervised tabular feature matrix",
        )
    if model_record.task == "classification" and not hasattr(
        model_record.model, "predict_proba"
    ):
        raise HTTPException(
            status_code=422,
            detail="classification output sensitivity requires predict_proba support",
        )

    dataset_id = req.dataset_id or model_record.dataset_id
    dataset_store = request.app.state.dataset_store
    dataset = dataset_store.get(dataset_id) if dataset_id else None
    if dataset is None:
        raise HTTPException(
            status_code=404,
            detail="Unknown dataset_id; register a compatible dataset or pass dataset_id.",
        )
    if not isinstance(dataset.X, pd.DataFrame):
        raise HTTPException(
            status_code=422,
            detail="feature permutation requires a tabular numeric dataset",
        )
    model_features = list(model_record.features)
    if not model_features:
        raise HTTPException(
            status_code=422,
            detail="the trained model record carries no input feature names",
        )
    missing = [name for name in model_features if name not in dataset.X.columns]
    if missing:
        raise HTTPException(
            status_code=422,
            detail=(
                "the selected dataset is missing model input features: "
                + ", ".join(missing[:20])
            ),
        )

    if req.feature_columns is None:
        if len(model_features) > 64:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"the model has {len(model_features)} features; choose at most 64 "
                    "feature_columns explicitly to keep the permutation run bounded"
                ),
            )
        selected_features = model_features
    else:
        selected_features = req.feature_columns
        if len(set(selected_features)) != len(selected_features):
            raise HTTPException(
                status_code=422, detail="feature_columns must not contain duplicates"
            )
        unknown = [name for name in selected_features if name not in model_features]
        if unknown:
            raise HTTPException(
                status_code=422,
                detail=(
                    "feature_columns must be selected from the trained model's "
                    "input features; unknown: " + ", ".join(unknown[:20])
                ),
            )

    n_rows_available = len(dataset.X)
    rng = np.random.default_rng(req.seed)
    if n_rows_available > req.max_rows:
        sample_rows = np.sort(
            rng.choice(n_rows_available, size=req.max_rows, replace=False)
        )
    else:
        sample_rows = np.arange(n_rows_available, dtype=int)

    # Bound materialization BEFORE converting to NumPy: even very wide
    # chemistry descriptor matrices are reduced to at most max_rows here.
    try:
        sampled_frame = dataset.X.iloc[sample_rows].loc[:, model_features]
        sampled_matrix = sampled_frame.to_numpy(dtype=float, copy=False)
    except (TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=422,
            detail=f"the model's ordered input columns must be numeric: {exc}",
        ) from exc

    finite_mask = np.isfinite(sampled_matrix).all(axis=1)
    matrix = sampled_matrix[finite_mask]
    n_rows_sampled = len(sampled_matrix)
    n_rows_complete = len(matrix)
    n_rows_skipped = n_rows_sampled - n_rows_complete
    if n_rows_complete < 2:
        raise HTTPException(
            status_code=422,
            detail=(
                "feature permutation needs at least two complete finite rows "
                f"within the bounded sample (sampled={n_rows_sampled}, "
                f"complete={n_rows_complete}, skipped={n_rows_skipped})"
            ),
        )
    feature_indices = [model_features.index(name) for name in selected_features]

    try:
        result = feature_permutation(
            model_record.model,
            matrix,
            matrix[0],
            n_repeats=req.n_repeats,
            seed=req.seed,
            output_index=req.output_index,
            feature_indices=feature_indices,
        )
    except (XaiError, DataValidationError, DependencyError, ModelError, ValueError, TypeError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    rows = [
        {
            "feature": name,
            "mean_output_drop": float(value),
            "absolute_mean_output_change": float(abs(value)),
        }
        for name, value in zip(selected_features, result.attributions)
    ]
    rows.sort(key=lambda item: item["absolute_mean_output_change"], reverse=True)
    classes = getattr(model_record.model, "classes_", None)
    output_label = (
        json_safe(classes[req.output_index])
        if model_record.task == "classification"
        and classes is not None
        and req.output_index < len(classes)
        else None
    )
    return {
        "sensitivity": {
            "model_id": model_record.model_id,
            "model_name": model_record.name,
            "task": model_record.task,
            "dataset_id": dataset_id,
            "dataset_name": dataset.name,
            "n_rows_available": n_rows_available,
            "n_rows_sampled": n_rows_sampled,
            "n_rows_complete": n_rows_complete,
            "n_rows_skipped": n_rows_skipped,
            "n_samples": len(matrix),
            "n_features_total": len(model_features),
            "n_features_probed": len(selected_features),
            "feature_columns": selected_features,
            "n_repeats": req.n_repeats,
            "seed": req.seed,
            "output_index": req.output_index,
            "output_label": output_label,
            "score_kind": (
                "mean_predicted_probability"
                if model_record.task == "classification"
                else "mean_prediction"
            ),
            "ranking": rows,
            "method": "feature_permutation",
            "method_note": result.note,
            "interpretation_note": (
                "Positive values mean the mean selected model output fell after "
                "permutation; negative values mean it rose. This label-free "
                "sensitivity is not a predictive-performance metric or causal effect. "
                "Correlated inputs can share or distort permutation effects."
            ),
        }
    }


@router.post("/integrated-gradients")
def integrated_gradients_route(
    req: IntegratedGradientsRequest, request: Request
) -> dict:
    """Bounded local attribution for fitted tabular Torch estimators.

    The selected row is explained through the estimator's public output:
    class probability for classification, or original-scale prediction
    for regression. The default reference is the per-feature median of
    a seeded, bounded sample from the selected registered dataset.
    """
    model_store = request.app.state.model_store
    model_record = model_store.get(req.model_id)
    if model_record is None:
        raise HTTPException(status_code=404, detail="Unknown model_id.")
    if model_record.task not in {"regression", "classification"}:
        raise HTTPException(
            status_code=422,
            detail="integrated gradients supports supervised tabular models only",
        )
    if not supports_torch_tabular_attribution(model_record.model):
        raise HTTPException(
            status_code=422,
            detail=(
                "integrated gradients supports DeepMLP, ResidualMLP and "
                "TabularTransformer classifiers/regressors; graph, sequence-CNN, "
                "D-MPNN and autoencoder models require their own explanation lane"
            ),
        )

    dataset_id = req.dataset_id or model_record.dataset_id
    dataset = (
        request.app.state.dataset_store.get(dataset_id)
        if dataset_id is not None
        else None
    )
    if dataset is None:
        raise HTTPException(
            status_code=404,
            detail="Unknown dataset_id; register a compatible dataset or pass dataset_id.",
        )
    if not isinstance(dataset.X, pd.DataFrame):
        raise HTTPException(
            status_code=422,
            detail="integrated gradients requires a numeric tabular dataset",
        )
    model_features = list(model_record.features)
    if not model_features:
        raise HTTPException(
            status_code=422,
            detail="the trained model record carries no ordered input feature names",
        )
    if len(model_features) > 4096:
        raise HTTPException(
            status_code=422,
            detail=(
                f"the model has {len(model_features)} input features; this local "
                "attribution lane is bounded to 4096 features"
            ),
        )
    missing = [name for name in model_features if name not in dataset.X.columns]
    if missing:
        raise HTTPException(
            status_code=422,
            detail=(
                "the selected dataset is missing model input features: "
                + ", ".join(missing[:20])
            ),
        )
    if req.row_index >= len(dataset.X):
        raise HTTPException(
            status_code=422,
            detail=(
                f"row_index {req.row_index} is out of range for the selected "
                f"dataset ({len(dataset.X)} rows; zero-based positions)"
            ),
        )

    try:
        row_frame = dataset.X.iloc[[req.row_index]].loc[:, model_features]
        row = row_frame.to_numpy(dtype=float, copy=False).reshape(-1)
    except (TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=422,
            detail=f"the model's ordered input columns must be numeric: {exc}",
        ) from exc
    if row.size != len(model_features) or not np.isfinite(row).all():
        raise HTTPException(
            status_code=422,
            detail=(
                "the selected row contains missing or non-finite model inputs; "
                "choose a complete finite row"
            ),
        )

    baseline_rows_sampled = 0
    baseline_rows_complete = 0
    baseline_rows_skipped = 0
    if req.baseline == "zero":
        baseline = np.zeros_like(row)
    else:
        available = len(dataset.X)
        rng = np.random.default_rng(req.seed)
        if available > req.max_baseline_rows:
            positions = np.sort(
                rng.choice(
                    available,
                    size=req.max_baseline_rows,
                    replace=False,
                )
            )
        else:
            positions = np.arange(available, dtype=int)
        try:
            baseline_frame = (
                dataset.X.iloc[positions].loc[:, model_features]
            )
            baseline_matrix = baseline_frame.to_numpy(dtype=float, copy=False)
        except (TypeError, ValueError) as exc:
            raise HTTPException(
                status_code=422,
                detail=f"the model's ordered input columns must be numeric: {exc}",
            ) from exc
        finite = np.isfinite(baseline_matrix).all(axis=1)
        baseline_rows_sampled = len(baseline_matrix)
        baseline_rows_complete = int(finite.sum())
        baseline_rows_skipped = baseline_rows_sampled - baseline_rows_complete
        if baseline_rows_complete < 2:
            raise HTTPException(
                status_code=422,
                detail=(
                    "the dataset-median baseline needs at least two complete "
                    "finite rows in its bounded sample "
                    f"(sampled={baseline_rows_sampled}, "
                    f"complete={baseline_rows_complete}, "
                    f"skipped={baseline_rows_skipped})"
                ),
            )
        baseline = np.median(baseline_matrix[finite], axis=0)

    try:
        result = torch_integrated_gradients(
            model_record.model,
            row,
            steps=req.steps,
            baseline=baseline,
            output_index=req.output_index,
        )
        row_input = pd.DataFrame([row], columns=model_features)
        baseline_input = pd.DataFrame([baseline], columns=model_features)
        if model_record.task == "classification":
            row_output = np.asarray(
                model_record.model.predict_proba(row_input), dtype=float
            ).reshape(1, -1)[0]
            baseline_output = np.asarray(
                model_record.model.predict_proba(baseline_input), dtype=float
            ).reshape(1, -1)[0]
            output_value = float(row_output[req.output_index])
            baseline_output_value = float(baseline_output[req.output_index])
            classes = getattr(model_record.model, "classes_", None)
            output_label = (
                json_safe(classes[req.output_index])
                if classes is not None and req.output_index < len(classes)
                else None
            )
            score_kind = "predicted_probability"
        else:
            output_value = float(
                np.asarray(model_record.model.predict(row_input), dtype=float).reshape(-1)[0]
            )
            baseline_output_value = float(
                np.asarray(model_record.model.predict(baseline_input), dtype=float).reshape(-1)[0]
            )
            output_label = None
            score_kind = "original_scale_prediction"
    except (
        XaiError, DataValidationError, DependencyError, ModelError,
        ValueError, TypeError, IndexError,
    ) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    rows = [
        {
            "feature": feature,
            "input_value": float(value),
            "baseline_value": float(base_value),
            "attribution": float(attribution),
            "absolute_attribution": float(abs(attribution)),
        }
        for feature, value, base_value, attribution in zip(
            model_features, row, baseline, result.attributions
        )
    ]
    rows.sort(
        key=lambda item: item["absolute_attribution"],
        reverse=True,
    )
    return {
        "attribution": {
            "model_id": model_record.model_id,
            "model_name": model_record.name,
            "task": model_record.task,
            "dataset_id": dataset_id,
            "dataset_name": dataset.name,
            "row_index": req.row_index,
            "n_features": len(model_features),
            "steps": req.steps,
            "seed": req.seed,
            "output_index": req.output_index,
            "output_label": output_label,
            "score_kind": score_kind,
            "output_value": output_value,
            "baseline_output_value": baseline_output_value,
            "baseline_strategy": req.baseline,
            "baseline_rows_sampled": baseline_rows_sampled,
            "baseline_rows_complete": baseline_rows_complete,
            "baseline_rows_skipped": baseline_rows_skipped,
            "convergence_delta": float(result.convergence_delta or 0.0),
            "ranking": rows,
            "method": result.method,
            "method_note": result.note,
            "interpretation_note": (
                "Integrated Gradients attributes the difference between the "
                "selected row and the stated baseline to input features along "
                "a straight-line path. Positive attribution pushes the selected "
                "output above its baseline value; negative attribution pushes "
                "it below. The convergence delta is the completeness residual, "
                "not a model-accuracy score. Attribution depends on the selected "
                "baseline and is not a causal effect. The straight-line path and "
                "feature-wise median baseline live in tabular feature space: for "
                "chemical descriptors/fingerprints they may leave the valid "
                "molecular manifold and need not correspond to a real molecule. "
                "This is not a molecular perturbation or counterfactual."
            ),
        }
    }


@router.post("/explain")
def explain(req: ExplainRequest, request: Request) -> dict:
    model_store = request.app.state.model_store
    model_record = model_store.get(req.model_id)
    if model_record is None:
        raise HTTPException(status_code=404, detail="Unknown model_id.")
    if isinstance(model_record.model, GraphClassifier):
        # the SHAP surface is tabular; graph models are refused up front
        # with the GNN explainability pointer instead of a misleading
        # dataset miss
        raise HTTPException(
            status_code=422,
            detail=(
                f"model {req.model_id} is a graph model; the SHAP summary "
                "covers tabular models — graph explainability rides "
                "pharmaml.ml.gnnxai in the backend library"
            ),
        )
    if isinstance(
        model_record.model, (SequenceCNNClassifier, SequenceCNNRegressor)
    ):
        # the SHAP surface is tabular; sequence models have their own lane
        raise HTTPException(
            status_code=422,
            detail=(
                f"model {req.model_id} is a sequence model; the SHAP summary "
                "covers tabular models — sequence models predict through "
                "POST /api/v1/dl/cnn-predict"
            ),
        )
    if isinstance(model_record.model, TabularAutoencoder):
        # the SHAP surface is supervised-tabular; an unsupervised
        # autoencoder has no SHAP path at all
        raise HTTPException(
            status_code=422,
            detail=(
                f"model {req.model_id} is an unsupervised autoencoder; the "
                "SHAP summary covers supervised tabular models — the AE "
                "lane is POST /api/v1/dl/autoencoder-encode"
            ),
        )
    dataset_store = request.app.state.dataset_store
    dataset_id = req.dataset_id or model_record.dataset_id
    dataset = dataset_store.get(dataset_id) if dataset_id else None
    if dataset is None:
        raise HTTPException(
            status_code=404,
            detail=(
                "the model's training dataset is not registered in this "
                "session; re-upload it (POST /api/v1/datasets) and pass "
                "dataset_id"
            ),
        )
    X = dataset.X
    if req.mode == "sync":
        return {
            "mode": "sync",
            **_explain_body(
                model_record,
                X,
                req.max_rows,
                req.figure,
                artifact_store=request.app.state.artifact_store,
            ),
        }
    manager = request.app.state.job_manager
    record = manager.submit(
        "ml.explain",
        "ml",
        _explain_body,
        configuration={
            "model_id": req.model_id,
            "dataset_id": dataset_id,
            "n_rows_available": len(X),
            "max_rows": req.max_rows,
            "figure": req.figure,
        },
        model_record=model_record,
        X=X,
        max_rows=req.max_rows,
        figure=req.figure,
        artifact_store=request.app.state.artifact_store,
        manager=manager,
    )
    return {"mode": "job", "job": record.public()}


# ------------------------------------------------------------- drift (ML-5)


def _feature_drift_row(feature: Any) -> dict[str, Any]:
    """One per-feature drift row, JSON-safe, verdict verbatim."""
    return {
        "feature": feature.name,
        "psi": float(feature.psi),
        "ks_statistic": (
            None if feature.ks_statistic is None else float(feature.ks_statistic)
        ),
        "ks_pvalue": (
            None if feature.ks_pvalue is None else float(feature.ks_pvalue)
        ),
        "reference_mean": float(feature.reference_mean),
        "current_mean": float(feature.current_mean),
        "mean_direction": feature.mean_direction,
        "verdict": feature.verdict,
    }


@router.post("/drift")
def drift(req: DriftRequest, request: Request) -> dict:
    """ML-5 — the batch-level distribution-shift verdict (sync).

    ``detect_drift`` over the stored frames: the reference (the
    model's own training dataset restricted to its feature
    vocabulary, or a registered dataset) vs the current registered
    dataset.  Per-feature PSI + KS, the credit-risk verdicts, the
    drifted list worst-first — the engine's own exported constants
    ride the payload so the GUI never re-encodes a threshold.
    """
    try:
        req._exactly_one_reference()
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    dataset_store = request.app.state.dataset_store
    if req.model_id is not None:
        model_record = request.app.state.model_store.get(req.model_id)
        if model_record is None:
            raise HTTPException(status_code=404, detail="Unknown model_id.")
        reference_dataset_id = model_record.dataset_id
        if reference_dataset_id is None:
            raise HTTPException(
                status_code=422,
                detail=(
                    "model " + req.model_id + " carries no training "
                    "dataset_id (a persisted-bundle reload); pass "
                    "dataset_id=... as the drift reference instead"
                ),
            )
        reference_dataset = dataset_store.get(reference_dataset_id)
        if reference_dataset is None:
            raise HTTPException(
                status_code=404,
                detail=(
                    "the model's training dataset " + reference_dataset_id
                    + " is no longer registered in this session; "
                    "re-upload it or pass dataset_id=... explicitly"
                ),
            )
        reference = reference_dataset.X
        # the model's own feature vocabulary, in its own order (the
        # engine skips features the current frame lacks — the AD
        # box's honesty, never a 422 over a missing column)
        features: list[str] | None = (
            list(model_record.features)
            if req.features is None
            else req.features
        )
        reference_label = {
            "kind": "model",
            "model_id": model_record.model_id,
            "name": model_record.name,
            "dataset_id": reference_dataset_id,
        }
    else:
        reference_dataset = dataset_store.get(req.dataset_id or "")
        if reference_dataset is None:
            raise HTTPException(status_code=404, detail="Unknown dataset_id.")
        reference = reference_dataset.X
        features = req.features
        reference_label = {
            "kind": "dataset",
            "dataset_id": reference_dataset.dataset_id,
            "name": reference_dataset.name,
        }
    current = dataset_store.get(req.new_dataset_id)
    if current is None:
        raise HTTPException(
            status_code=404,
            detail="Unknown new_dataset_id.",
        )
    try:
        report = detect_drift(reference, current.X, features=features)
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {
        "mode": "sync",
        "reference": {
            **reference_label,
            "n_reference_rows": len(reference),
        },
        "current": {
            "dataset_id": current.dataset_id,
            "name": current.name,
            "n_rows": int(report.n_rows),
        },
        "warn_psi": float(report.warn_psi),
        "shift_psi": float(report.shift_psi),
        "n_features": len(report.features),
        "n_drifted": report.n_drifted,
        "drift_share": float(report.drift_share),
        "features": [_feature_drift_row(f) for f in report.features],
        "drifted": [_feature_drift_row(f) for f in report.drifted],
        "summary": str(report),
    }


def _feature_selection_body(
    dataset_id: str,
    dataset_X: pd.DataFrame,
    dataset_y: pd.Series | None,
    k: int,
    method: str,
    cv: int | None,
    random_state: int | None,
    task: str | None,
    target: str | None,
    source_sha256: str | None,
    cancel_event=None,
) -> dict:
    """part25 Phase 3 items 21-23 — the real top_k_report call over the
    registered dataset's numeric feature matrix (supervised methods
    consume the dataset target; unsupervised methods never do)."""
    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("Cancelled before the selection stage.")
    report = top_k_report(
        dataset_X,
        dataset_y if method in ("f_classif", "mutual_info") else None,
        k=k,
        method=method,
        cv=cv if cv is not None else 5,
        random_state=random_state,
        task=task,
    )
    report["dataset_id"] = dataset_id
    report["source_dataset_sha256"] = source_sha256
    report["target"] = target
    report["task"] = task
    report["n_rows"] = len(dataset_X)
    return report


@router.post("/feature-selection")
def feature_selection(
    req: FeatureSelectionRequest, request: Request
) -> dict:
    """part25 Phase 3 — the leakage-safe Top-K selection lane."""
    store = request.app.state.dataset_store
    dataset = store.get(req.dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    if req.method in {"f_classif", "mutual_info"} and req.cv is None:
        raise HTTPException(
            status_code=422,
            detail="Supervised feature selection requires a CV fold count.",
        )
    manager = request.app.state.job_manager
    if req.mode == "sync":
        return {
            "mode": "sync",
            "report": _feature_selection_body(
                req.dataset_id, dataset.X, dataset.y,
                req.k, req.method,
                req.cv if req.method in {"f_classif", "mutual_info"} else None,
                req.random_state if req.random_state is not None else 42,
                dataset.task, dataset.target, dataset.sha256,
            ),
        }
    record = manager.submit(
        "ml.feature_selection",
        "ml",
        _feature_selection_body,
        configuration={
            "dataset_id": req.dataset_id,
            "k": req.k,
            "method": req.method,
            "cv": req.cv if req.method in {"f_classif", "mutual_info"} else None,
            "random_state": req.random_state if req.random_state is not None else 42,
            "task": dataset.task,
        },
        dataset_id=req.dataset_id,
        dataset_X=dataset.X,
        dataset_y=dataset.y,
        k=req.k,
        method=req.method,
        cv=req.cv if req.method in {"f_classif", "mutual_info"} else None,
        random_state=req.random_state if req.random_state is not None else 42,
        task=dataset.task,
        target=dataset.target,
        source_sha256=dataset.sha256,
    )
    return {"mode": "job", "job": record.public()}


# -- extended figure families (HPO diagnostics, eval panels, SHAP extras) --


class MLFigureRequest(BaseModel):
    """POST /api/v1/ml/figure — the extended chart artifact request.

    One dispatch for the route-less plot generators: HPO diagnostics
    (from the client's own trial rows), the extended evaluation panels,
    and the extended SHAP/permutation/correlation panels (computed from
    a session model + its registered dataset).  Every family runs the
    real ``pharmaml.viz`` generator and registers the exported bytes.
    """

    family: Literal[
        "hpo-history",
        "hpo-slice",
        "hpo-parallel-coordinate",
        "hpo-param-importances",
        "hpo-edf",
        "hpo-timeline",
        "hpo-intermediate-values",
        "decision-curve",
        "subgroup-performance",
        "gp-uncertainty",
        "prediction-intervals",
        "feature-importance",
        "permutation-importance",
        "shap-waterfall",
        "shap-dependence",
        "shap-heatmap",
        "shap-force",
        "shap-group-difference",
        "permutation-heatmap",
        "signed-correlations",
        "correlation-heatmap",
    ]
    model_id: str | None = None
    dataset_id: str | None = None
    max_rows: int = Field(default=200, ge=2, le=_MAX_EXPLAIN_ROWS)
    trials: list[dict[str, Any]] | None = Field(default=None, max_length=500)
    title: str | None = None
    format: Literal["PNG", "SVG", "TIFF", "JPEG"] = "PNG"
    dpi: int = Field(default=150, ge=72, le=300)
    sample: int = Field(default=0, ge=0, le=_MAX_EXPLAIN_ROWS)
    feature: str | None = None
    color_by: str | None = None
    top_n: int | None = Field(default=None, ge=1, le=100)
    group_column: str | None = None
    metric: str | None = None
    min_group_size: int = Field(default=10, ge=1)
    n_repeats: int = Field(default=5, ge=1, le=30)
    y_true: list[float] | None = None
    scores: list[float] | None = None
    y_pred: list[float] | None = None
    y_sigma: list[float] | None = None
    y_lower: list[float] | None = None
    y_upper: list[float] | None = None
    z: float = Field(default=1.96, gt=0.0, le=10.0)
    alpha: float = Field(default=0.1, gt=0.0, lt=1.0)


_HPO_FAMILIES = (
    "hpo-history",
    "hpo-slice",
    "hpo-parallel-coordinate",
    "hpo-param-importances",
    "hpo-edf",
    "hpo-timeline",
    "hpo-intermediate-values",
)
_SHAP_FAMILIES = (
    "feature-importance",
    "permutation-importance",
    "shap-waterfall",
    "shap-dependence",
    "shap-heatmap",
    "shap-force",
    "shap-group-difference",
    "permutation-heatmap",
    "signed-correlations",
    "correlation-heatmap",
)


def _hpo_trial_results(rows: list[dict[str, Any]] | None):
    from pharmaml.exceptions import DataValidationError
    from pharmaml.ml.tuner import TrialResult

    if not rows:
        raise DataValidationError(
            "the HPO figure families need trials=[{number, params, score, ...}]"
        )
    trials = []
    for index, row in enumerate(rows):
        if not isinstance(row, dict):
            raise DataValidationError(f"trial row {index} must be an object")
        params = row.get("params", row.get("hyperparameters", {}))
        if not isinstance(params, dict):
            raise DataValidationError(f"trial row {index}: params must be an object")
        raw_score = row.get("score", row.get("value"))
        if not isinstance(raw_score, (int, float)) or isinstance(raw_score, bool):
            raise DataValidationError(f"trial row {index}: score must be numeric")
        raw_std = row.get("score_std", 0.0)
        fold_scores = row.get("fold_scores")
        raw_duration = row.get("duration")
        raw_id = row.get("number", row.get("trial_id"))
        trials.append(
            TrialResult(
                trial_id=(
                    int(raw_id) if raw_id is not None else index + 1
                ),
                hyperparameters=dict(params),
                score=float(raw_score),
                score_std=float(raw_std) if isinstance(raw_std, (int, float)) else 0.0,
                state=row.get("state"),
                duration=(
                    float(raw_duration)
                    if isinstance(raw_duration, (int, float)) and not isinstance(raw_duration, bool)
                    else None
                ),
                fold_scores=(
                    tuple(float(value) for value in fold_scores)
                    if isinstance(fold_scores, list) and fold_scores
                    else None
                ),
            )
        )
    return trials


def _figure_model_dataset(request: Request, req: MLFigureRequest):
    from pharmaml.exceptions import DataValidationError

    if not req.model_id:
        raise DataValidationError(
            f"the {req.family} figure family needs model_id"
        )
    model_record = request.app.state.model_store.get(req.model_id)
    if model_record is None:
        raise HTTPException(status_code=404, detail="Unknown model_id.")
    dataset_id = req.dataset_id or model_record.dataset_id
    if not dataset_id:
        raise DataValidationError(
            f"the {req.family} figure family needs dataset_id"
        )
    dataset = request.app.state.dataset_store.get(dataset_id)
    if dataset is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")
    return model_record, dataset


def _figure_shap_summary(model_record: Any, X: pd.DataFrame) -> Any:
    from pharmaml.ml.explain import shap_summary

    return shap_summary(model_record.model, X)


def _build_ml_figure(req: MLFigureRequest, request: Request, store: Any) -> Any:
    from pharmaml.exceptions import DataValidationError
    from pharmaml.viz.ml_eval_plots import (
        plot_decision_curve,
        plot_gp_uncertainty,
        plot_prediction_intervals,
        plot_subgroup_performance,
    )
    from pharmaml.viz.ml_optim_plots import (
        plot_edf,
        plot_intermediate_values,
        plot_optimization_history,
        plot_parallel_coordinate,
        plot_param_importances,
        plot_slice,
        plot_timeline,
    )
    from pharmaml.viz.ml_shap_plots import (
        plot_correlation_heatmap,
        plot_feature_importance,
        plot_permutation_heatmap,
        plot_permutation_importance,
        plot_shap_dependence,
        plot_shap_force,
        plot_shap_group_difference,
        plot_shap_heatmap,
        plot_shap_waterfall,
        plot_signed_correlations,
    )

    title_kw = {"title": req.title} if req.title else {}
    if req.family in _HPO_FAMILIES:
        from pharmaml.ml.tuner import param_importances

        trials = _hpo_trial_results(req.trials)
        if req.family == "hpo-history":
            return plot_optimization_history(trials, **title_kw)
        if req.family == "hpo-slice":
            return plot_slice(trials, **title_kw)
        if req.family == "hpo-parallel-coordinate":
            return plot_parallel_coordinate(trials, **title_kw)
        if req.family == "hpo-param-importances":
            return plot_param_importances(
                param_importances(trials), top_n=req.top_n, **title_kw
            )
        if req.family == "hpo-edf":
            return plot_edf(trials, **title_kw)
        if req.family == "hpo-timeline":
            return plot_timeline(trials, **title_kw)
        return plot_intermediate_values(trials, **title_kw)

    if req.family == "decision-curve":
        from pharmaml.ml.decision import decision_curve_from_scores

        if req.y_true is not None and req.scores is not None:
            curve = decision_curve_from_scores(req.y_true, req.scores)
        else:
            model_record, dataset = _figure_model_dataset(request, req)
            if not hasattr(model_record.model, "predict_proba"):
                raise DataValidationError(
                    "the decision curve needs a classification model with predict_proba"
                )
            X = dataset.X.head(req.max_rows)
            y = np.asarray(dataset.y)[: len(X)]
            proba = np.asarray(model_record.model.predict_proba(X), dtype=float)
            curve = decision_curve_from_scores(y, proba[:, -1])
        return plot_decision_curve(curve, title=req.title or "Decision curve")

    if req.family == "subgroup-performance":
        from pharmaml.ml.subgroups import subgroup_report

        model_record, dataset = _figure_model_dataset(request, req)
        X = dataset.X.head(req.max_rows)
        y = dataset.y.iloc[: len(X)] if hasattr(dataset.y, "iloc") else np.asarray(dataset.y)[: len(X)]
        column = req.group_column or dataset.target
        if column not in dataset.frame.columns:
            raise DataValidationError(
                f"group column {column!r} is not in the dataset columns {list(dataset.frame.columns)}"
            )
        report = subgroup_report(
            model_record.model,
            X,
            y,
            dataset.frame[column].to_numpy()[: len(X)],
            task=model_record.task,
            min_group_size=req.min_group_size,
            column=column,
        )
        metric = req.metric or ("accuracy" if model_record.task == "classification" else "r2")
        return plot_subgroup_performance(report, metric=metric, title=req.title)

    if req.family == "gp-uncertainty":
        if req.y_true is None or req.y_pred is None or req.y_sigma is None:
            raise DataValidationError(
                "gp-uncertainty needs y_true, y_pred and y_sigma arrays"
            )
        return plot_gp_uncertainty(
            req.y_true, req.y_pred, req.y_sigma, z=req.z,
            title=req.title or "Gaussian process predictions with uncertainty",
        )

    if req.family == "prediction-intervals":
        if req.y_true is None or req.y_pred is None or req.y_lower is None or req.y_upper is None:
            raise DataValidationError(
                "prediction-intervals needs y_true, y_pred, y_lower and y_upper arrays"
            )
        return plot_prediction_intervals(
            req.y_true, req.y_pred, req.y_lower, req.y_upper,
            alpha=req.alpha,
            title=req.title or "Prediction intervals (quantile regression)",
        )

    # SHAP / permutation / correlation families: registered model + dataset
    model_record, dataset = _figure_model_dataset(request, req)
    X = dataset.X.head(req.max_rows)
    y_full = dataset.y
    y_sample = y_full.iloc[: len(X)] if hasattr(y_full, "iloc") else np.asarray(y_full)[: len(X)]

    if req.family == "signed-correlations":
        from pharmaml.chem.interpret import signed_feature_correlations

        y_numeric = pd.to_numeric(pd.Series(y_sample), errors="coerce")
        if y_numeric.isna().all():
            raise DataValidationError(
                "signed-correlations needs a numeric target column"
            )
        corr = signed_feature_correlations(X, y_numeric)
        return plot_signed_correlations(
            corr, top=req.top_n or 10, title=req.title or ""
        )

    if req.family == "correlation-heatmap":
        return plot_correlation_heatmap(X, title=req.title or "")

    if req.family in ("permutation-importance", "permutation-heatmap"):
        from pharmaml.ml.evaluation import permutation_feature_importance

        importance = permutation_feature_importance(
            model_record.model,
            X,
            y_sample,
            task=model_record.task,
            n_repeats=req.n_repeats,
            feature_names=[str(c) for c in X.columns],
        )
        if req.family == "permutation-importance":
            return plot_permutation_importance(
                importance, top_n=req.top_n,
                title=req.title or "Permutation importance",
            )
        return plot_permutation_heatmap(
            {model_record.name or "model": importance},
            top=req.top_n,
            title=req.title or "",
        )

    summary = _figure_shap_summary(model_record, X)
    if req.family == "feature-importance":
        mapping = {name: float(value) for name, value in summary.ranking()}
        return plot_feature_importance(
            mapping,
            top_n=req.top_n if req.top_n is not None else 15,
            title=req.title or "Feature importance",
        )
    if req.family == "shap-waterfall":
        return plot_shap_waterfall(
            summary, req.sample, max_display=req.top_n or 10,
            title=req.title or "SHAP waterfall",
        )
    if req.family == "shap-dependence":
        if not req.feature:
            raise DataValidationError("shap-dependence needs feature=<name>")
        return plot_shap_dependence(
            summary, req.feature, color_by=req.color_by,
            title=req.title or "SHAP dependence",
        )
    if req.family == "shap-heatmap":
        return plot_shap_heatmap(
            summary, max_display=req.top_n or 10,
            title=req.title or "SHAP heatmap",
        )
    if req.family == "shap-force":
        return plot_shap_force(
            summary, req.sample, max_display=req.top_n or 10,
            title=req.title or "SHAP force",
        )
    # shap-group-difference: split by the target (classification: first
    # class; regression: above/below the median) -- a real cohort from
    # the dataset's own labels, never a fabricated mask.
    from pharmaml.ml.explain import group_difference

    y_array = np.asarray(y_sample)
    if model_record.task == "classification":
        classes = list(getattr(model_record.model, "classes_", []))
        if not classes:
            classes = sorted(set(y_array.tolist()))
        mask = y_array == classes[0]
        label = f"{dataset.target} = {classes[0]}"
    else:
        numeric = pd.to_numeric(pd.Series(y_array), errors="coerce")
        if numeric.isna().all():
            raise DataValidationError(
                "shap-group-difference needs a numeric target for the median split"
            )
        median = float(numeric.median())
        mask = numeric.to_numpy(dtype=float) > median
        label = f"{dataset.target} > median ({median:g})"
    difference = group_difference(summary, mask, label=label)
    return plot_shap_group_difference(
        difference,
        top_n=req.top_n or 10,
        title=req.title or "SHAP group difference",
    )


@router.post("/figure")
def ml_figure(req: MLFigureRequest, request: Request) -> dict:
    """Render one extended ML chart (HPO / eval / SHAP) as an artifact."""
    from pharmaml.exceptions import DataValidationError, DependencyError, ModelError

    from ._figure_utils import register_figure

    store = request.app.state.artifact_store
    try:
        figure = _build_ml_figure(req, request, store)
        artifact = register_figure(
            store,
            figure,
            f"ml-{req.family}",
            format=req.format,
            dpi=req.dpi,
            meta={
                "family": req.family,
                **({"model_id": req.model_id} if req.model_id else {}),
                **({"dataset_id": req.dataset_id} if req.dataset_id else {}),
            },
            provenance={
                "workflow": "ml",
                **({"model_id": req.model_id} if req.model_id else {}),
            },
        )
    except HTTPException:
        raise
    except (DataValidationError, DependencyError, ModelError, ValueError, TypeError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {"family": req.family, "artifact": artifact}


# -- part35 Phase 4: active-learning query lane ------------------------------


class ActiveLearningQueryRequest(BaseModel):
    """``POST /ml/active-learning/query`` body.

    A thin contract over :mod:`pharmaml.ml.active_learning`: labeled
    dataset rows train the default model, pool dataset rows are ranked
    by the chosen query strategy, and the selected batch carries the
    full §14.1 retention set (id, smiles, predicted, uncertainty,
    rationale). The pool dataset's own target column is ignored.
    """

    labeled_dataset_id: str
    pool_dataset_id: str
    feature_columns: list[str] = Field(min_length=1)
    target_column: str
    smiles_column: str | None = None
    id_column: str | None = None
    strategy: Literal[
        "uncertainty",
        "margin",
        "entropy",
        "committee",
        "diversity",
        "representative",
    ] = "uncertainty"
    n_query: int = Field(default=10, ge=1, le=1000)
    random_state: int = Field(default=0, ge=0, le=2_147_483_647)


@router.post("/active-learning/query")
def active_learning_query(
    req: ActiveLearningQueryRequest, request: Request
) -> dict:
    """Rank pool candidates with the real active-learning loop.

    The engine runs without RDKit: one labeled/pool split, a real
    model fit, and the selected batch with its per-molecule rationale.
    Unknown datasets are 404s; missing columns, NaN labels and an
    unknown strategy are the engine's typed 422s. Imported labels are
    never fabricated here — the route only ranks unlabeled candidates.
    """
    from pharmaml.ml.active_learning import (
        QUERY_STRATEGIES,
        ActiveLearningLoop,
    )

    store = request.app.state.dataset_store
    labeled = store.get(req.labeled_dataset_id)
    if labeled is None:
        raise HTTPException(
            status_code=404,
            detail=f"Unknown dataset_id {req.labeled_dataset_id!r}.",
        )
    pool = store.get(req.pool_dataset_id)
    if pool is None:
        raise HTTPException(
            status_code=404,
            detail=f"Unknown dataset_id {req.pool_dataset_id!r}.",
        )
    pool_columns = [str(c) for c in pool.frame.columns]
    for label, column in (
        ("smiles_column", req.smiles_column),
        ("id_column", req.id_column),
    ):
        if column is not None and column not in pool_columns:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"{label} {column!r} not in the pool dataset; "
                    f"available: {pool_columns[:20]}"
                ),
            )
    try:
        loop = ActiveLearningLoop(
            labeled.frame,
            pool.frame,
            feature_columns=list(req.feature_columns),
            target_column=req.target_column,
            smiles_column=req.smiles_column,
            id_column=req.id_column,
            random_state=req.random_state,
        )
        batch = loop.query(n_query=req.n_query, strategy=req.strategy)
    except (ValueError, DataValidationError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    exported_ids = [str(value) for value in batch["id"].tolist()]
    run = request.app.state.active_learning_runs.register(
        loop=loop,
        labeled_dataset_id=req.labeled_dataset_id,
        pool_dataset_id=req.pool_dataset_id,
        feature_columns=list(req.feature_columns),
        target_column=req.target_column,
        smiles_column=req.smiles_column,
        id_column=req.id_column,
        strategy=req.strategy,
        n_query=req.n_query,
        random_state=req.random_state,
        exported_ids=exported_ids,
    )
    candidates = json_safe(batch.to_dict("records"))
    return {
        "run_id": run.run_id,
        "labeled_dataset_id": req.labeled_dataset_id,
        "pool_dataset_id": req.pool_dataset_id,
        "feature_columns": list(req.feature_columns),
        "target_column": req.target_column,
        "smiles_column": req.smiles_column,
        "id_column": req.id_column,
        "settings": {
            "strategy": req.strategy,
            "n_query": req.n_query,
            "random_state": req.random_state,
        },
        "counts": {
            "n_labeled": len(loop.labeled),
            "n_pool": len(loop.pool),
            "n_selected": len(batch),
        },
        "columns": [str(c) for c in batch.columns],
        "candidates": candidates,
        "exported_ids": exported_ids,
        "strategies": list(QUERY_STRATEGIES),
        "engine": "pharmaml.ml.active_learning",
    }


class ActiveLearningLabelRow(BaseModel):
    """One measured experimental label returned for an exported ID."""

    id: str = Field(min_length=1)
    experimental_label: int | float | str | None = None


class ActiveLearningImportLabelsRequest(BaseModel):
    """``POST /ml/active-learning/import-labels`` body.

    The labels ride a real query run (``run_id`` from the query
    answer).  Every ID must be in that run's exported set and must not
    have been imported before; a missing label (``null``) is skipped,
    never guessed.
    """

    run_id: str = Field(min_length=1)
    labels: list[ActiveLearningLabelRow] = Field(min_length=1, max_length=1000)


@router.post("/active-learning/import-labels")
def active_learning_import_labels(
    req: ActiveLearningImportLabelsRequest, request: Request
) -> dict:
    """Import measured labels for one query run's exported candidates.

    The server-side run store holds the live
    :class:`~pharmaml.ml.active_learning.ActiveLearningLoop` whose
    history exported the candidate IDs. The route verifies every ID
    against that run's exported ledger (an unexported or already
    imported ID is a typed 422 refusal), skips null labels instead of
    guessing, then calls the engine's own
    :func:`~pharmaml.ml.active_learning.import_experimental_labels` so
    the pool rows move to the labeled set through the real loop.
    """
    from pharmaml.ml.active_learning import import_experimental_labels

    runs = request.app.state.active_learning_runs
    run = runs.get(req.run_id)
    if run is None:
        raise HTTPException(
            status_code=404,
            detail=f"Unknown active-learning run_id {req.run_id!r}.",
        )
    exported = set(run.exported_ids)
    already = set(run.imported_ids)
    seen: set[str] = set()
    for row in req.labels:
        if row.id in seen:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"id {row.id!r} appears more than once in the labels "
                    "batch — refusing"
                ),
            )
        seen.add(row.id)
        if row.id not in exported:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"id {row.id!r} was never exported by query() — refusing"
                ),
            )
        if row.id in already:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"id {row.id!r} was already imported for run "
                    f"{req.run_id!r} — refusing"
                ),
            )
    labels_frame = pd.DataFrame(
        [
            {"id": row.id, "experimental_label": row.experimental_label}
            for row in req.labels
        ],
        columns=["id", "experimental_label"],
    )
    try:
        imported = int(
            import_experimental_labels(run.loop, labels_frame)
        )
    except (ValueError, DataValidationError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    imported_ids = [
        row.id for row in req.labels if not pd.isna(row.experimental_label)
    ]
    skipped_ids = [
        row.id for row in req.labels if pd.isna(row.experimental_label)
    ]
    runs.mark_imported(run.run_id, imported_ids)
    return {
        "run_id": run.run_id,
        "labeled_dataset_id": run.labeled_dataset_id,
        "pool_dataset_id": run.pool_dataset_id,
        "imported": imported,
        "skipped": len(skipped_ids),
        "counts": {
            "n_labeled": len(run.loop.labeled),
            "n_pool": len(run.loop.pool),
            "n_exported": len(run.exported_ids),
            "n_imported_total": len(run.imported_ids),
        },
        "imported_ids": imported_ids,
        "skipped_ids": skipped_ids,
        "exported_ids": list(run.exported_ids),
        "engine": "pharmaml.ml.active_learning",
    }


class ActiveLearningRetrainRequest(BaseModel):
    """``POST /ml/active-learning/retrain`` body."""

    run_id: str = Field(min_length=1)


@router.post("/active-learning/retrain")
def active_learning_retrain(
    req: ActiveLearningRetrainRequest, request: Request
) -> dict:
    """Refit the stored loop on its imported labels (the §14.1 final step).

    The run must carry at least one imported label, and at least one
    new label since the last retrain — a plain refit with no new data
    is refused instead of relabeled as an active-learning round. The
    route calls the engine's own ``loop.retrain()`` on the live loop
    held by the server-side run store.
    """
    runs = request.app.state.active_learning_runs
    run = runs.get(req.run_id)
    if run is None:
        raise HTTPException(
            status_code=404,
            detail=f"Unknown active-learning run_id {req.run_id!r}.",
        )
    if not run.imported_ids:
        raise HTTPException(
            status_code=422,
            detail=(
                f"run {req.run_id!r} has no imported labels yet — "
                "import labels before retraining"
            ),
        )
    if run.retrained_import_count == len(run.imported_ids):
        raise HTTPException(
            status_code=422,
            detail=(
                f"run {req.run_id!r} has no new imported labels since the "
                "last retrain — import labels before retraining"
            ),
        )
    next_round = run.retrained_round + 1
    try:
        model = run.loop.retrain()
    except (ValueError, DataValidationError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    runs.mark_retrained(run.run_id, len(run.imported_ids), next_round)
    return {
        "run_id": run.run_id,
        "round": next_round,
        "model_class": type(model).__name__,
        "counts": {
            "n_labeled": len(run.loop.labeled),
            "n_pool": len(run.loop.pool),
            "n_exported": len(run.exported_ids),
            "n_imported_total": len(run.imported_ids),
        },
        "engine": "pharmaml.ml.active_learning",
    }


# -- part35 Phase 4: transfer / domain adaptation (meta-learning) lane --------


class TransferEvaluateRequest(BaseModel):
    """``POST /ml/transfer/evaluate`` body.

    A thin contract over :mod:`pharmaml.ml.metalearn`: a family of
    related datasets (one per task, sharing one feature space) is
    split into support/query rows, a first-order MAML meta-model is
    trained on all but one held-out task, and the held-out task is
    scored zero-shot, K-shot (after inner-loop adaptation) and
    from-scratch — the honest three-arm transfer verdict. The held-out
    task's own rows are never seen during meta-training.
    """

    task_dataset_ids: list[str] = Field(min_length=2, max_length=32)
    feature_columns: list[str] = Field(min_length=1)
    target_column: str = Field(min_length=1)
    held_out_index: int = Field(default=-1)
    n_support: int = Field(default=24, ge=2)
    n_query: int = Field(default=24, ge=2)
    k: int = Field(default=4, ge=1)
    hidden: int = Field(default=16, ge=1)
    epochs: int = Field(default=100, ge=1)
    inner_steps: int = Field(default=2, ge=1)
    inner_lr: float = Field(default=0.02, gt=0.0)
    meta_lr: float = Field(default=0.01, gt=0.0)
    scratch_steps: int = Field(default=200, ge=1)
    meta_batch_size: int | None = None
    random_state: int = Field(default=42, ge=0, le=2_147_483_647)


@router.post("/transfer/evaluate")
def transfer_evaluate(
    req: TransferEvaluateRequest, request: Request
) -> dict:
    """Run the honest three-arm transfer verdict over a task family.

    The engine is pure NumPy and needs no RDKit: each task dataset is
    split into support/query rows, the meta-model is trained on the
    non-held-out tasks, and the held-out task is scored zero-shot,
    K-shot (inner-loop adaptation on K support rows) and from-scratch
    (a same-architecture network trained on the same K rows). Unknown
    datasets, feature/target mismatches, non-numeric targets, and
    short tasks are typed 422s; the held-out task's rows never enter
    meta-training.
    """
    from pharmaml.ml.metalearn import (
        TaskSplit,
        few_shot_report,
        fomaml_train,
    )

    store = request.app.state.dataset_store
    tasks: list[Any] = []
    task_views: list[dict[str, Any]] = []
    for dataset_id in req.task_dataset_ids:
        dataset = store.get(dataset_id)
        if dataset is None:
            raise HTTPException(
                status_code=404,
                detail=f"Unknown dataset_id {dataset_id!r}.",
            )
        tasks.append(dataset)
        task_views.append(dataset.view() if hasattr(dataset, "view") else {"dataset_id": dataset_id})

    n_tasks = len(tasks)
    held_out_index = req.held_out_index
    if held_out_index < 0:
        held_out_index = n_tasks + held_out_index
    if held_out_index < 0 or held_out_index >= n_tasks:
        raise HTTPException(
            status_code=422,
            detail=(
                f"held_out_index {req.held_out_index} is out of range for "
                f"{n_tasks} tasks (valid: -{n_tasks}..{n_tasks - 1})"
            ),
        )

    feature_columns = list(req.feature_columns)
    target_column = req.target_column
    n_needed = req.n_support + req.n_query

    splits: list[TaskSplit] = []
    task_summaries: list[dict[str, Any]] = []
    for index, dataset in enumerate(tasks):
        frame = dataset.frame if hasattr(dataset, "frame") else None
        if frame is None:
            raise HTTPException(
                status_code=422,
                detail=f"task {index} has no frame",
            )
        columns = [str(c) for c in frame.columns]
        missing_features = [c for c in feature_columns if c not in columns]
        if missing_features:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"task {index} is missing feature columns "
                    f"{missing_features}; available: {columns[:20]}"
                ),
            )
        if target_column not in columns:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"task {index} is missing target column "
                    f"{target_column!r}; available: {columns[:20]}"
                ),
            )
        if len(frame) < n_needed:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"task {index} has {len(frame)} rows but needs at least "
                    f"{n_needed} ({req.n_support} support + {req.n_query} "
                    f"query)"
                ),
            )
        X = frame[feature_columns].to_numpy(dtype=float)
        try:
            y = frame[target_column].to_numpy(dtype=float)
        except (TypeError, ValueError) as exc:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"task {index} target column {target_column!r} is not "
                    f"numeric: {exc}"
                ),
            ) from exc
        if not np.isfinite(X).all() or not np.isfinite(y).all():
            raise HTTPException(
                status_code=422,
                detail=f"task {index} carries non-finite feature or target values",
            )
        # honest OLS estimate of the task weights (the true weights are
        # unknown for real data; this is a descriptive proxy only)
        try:
            weights, *_ = np.linalg.lstsq(X, y, rcond=None)
            weights_tuple = tuple(float(v) for v in weights)
        except (np.linalg.LinAlgError, ValueError):
            weights_tuple = tuple(0.0 for _ in feature_columns)
        x_support = X[: req.n_support]
        y_support = y[: req.n_support].reshape(-1, 1)
        x_query = X[req.n_support : req.n_support + req.n_query]
        y_query = y[req.n_support : req.n_support + req.n_query].reshape(-1, 1)
        split = TaskSplit(
            weights=weights_tuple,
            x_support=x_support,
            y_support=y_support,
            x_query=x_query,
            y_query=y_query,
        )
        if req.k > req.n_support:
            raise HTTPException(
                status_code=422,
                detail=(
                    f"k={req.k} exceeds the support size {req.n_support} "
                    f"of task {index}"
                ),
            )
        splits.append(split)
        task_summaries.append(
            {
                "index": index,
                "dataset_id": req.task_dataset_ids[index],
                "n_rows": len(frame),
                "n_support": int(req.n_support),
                "n_query": int(req.n_query),
                "held_out": bool(index == held_out_index),
            }
        )

    train_tasks = [s for i, s in enumerate(splits) if i != held_out_index]
    new_task = splits[held_out_index]

    try:
        meta = fomaml_train(
            train_tasks,
            hidden=req.hidden,
            epochs=req.epochs,
            inner_steps=req.inner_steps,
            inner_lr=req.inner_lr,
            meta_lr=req.meta_lr,
            meta_batch_size=req.meta_batch_size,
            seed=req.random_state,
        )
    except (ValueError, DataValidationError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    try:
        report = few_shot_report(
            meta,
            new_task,
            k=req.k,
            inner_steps=req.inner_steps,
            scratch_steps=req.scratch_steps,
            seed=req.random_state,
        )
    except (ValueError, DataValidationError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    return {
        "n_tasks": n_tasks,
        "n_train_tasks": len(train_tasks),
        "held_out_index": held_out_index,
        "held_out_dataset_id": req.task_dataset_ids[held_out_index],
        "feature_columns": feature_columns,
        "target_column": target_column,
        "counts": {
            "n_support": int(req.n_support),
            "n_query": int(req.n_query),
            "k": int(req.k),
        },
        "tasks": task_summaries,
        "meta": {
            "hidden": int(req.hidden),
            "epochs": int(req.epochs),
            "inner_steps": int(req.inner_steps),
            "inner_lr": float(req.inner_lr),
            "meta_lr": float(req.meta_lr),
            "final_loss": float(meta.history.final_loss),
            "n_epochs": int(meta.history.n_epochs),
            "train_losses": [float(v) for v in meta.history.train_losses],
        },
        "report": {
            "k": int(report.k),
            "inner_steps": int(report.inner_steps),
            "pearson_zero_shot": float(report.pearson_zero_shot),
            "pearson_k_shot": float(report.pearson_k_shot),
            "pearson_scratch": float(report.pearson_scratch),
            "transfer_gain": float(report.transfer_gain),
        },
        "engine": "pharmaml.ml.metalearn",
    }


# -- part35 follow-up: multi-task learning (the masked-label engine) lane ----


class MultitaskAnalyzeRequest(BaseModel):
    """``POST /ml/multitask/analyze`` body.

    A thin contract over :mod:`pharmaml.ml.multitask`: one dataset,
    one feature block, several task columns whose labels are sparsely
    observed.  The engine's explicit missing-label mask is reported
    verbatim (per task: labelled / missing counts and the complete /
    any / none row counts); training fits one clone per task on that
    task's own labelled rows and scores it on its own labelled test
    rows.  A task with no labelled test row reports ``None`` metrics --
    never a fabricated number.  ``task_types`` maps a task column to
    ``"regression"`` or ``"classification"`` (omitted tasks default
    to regression).
    """

    dataset_id: str = Field(min_length=1)
    feature_columns: list[str] = Field(min_length=1)
    task_columns: list[str] = Field(min_length=1)
    task_types: dict[str, str] | None = None
    test_size: float = Field(default=0.25, gt=0.0, lt=1.0)
    random_state: int = Field(default=42, ge=0, le=2_147_483_647)


@router.post("/multitask/analyze")
def multitask_analyze(
    req: MultitaskAnalyzeRequest, request: Request
) -> dict:
    """Run the masked-label multi-task verdict over one dataset.

    The engine is pure scikit-learn and needs no RDKit: the label mask
    is derived from the frame itself (blank/None/NaN/non-numeric text
    are missing -- never imputed), one estimator is fitted per task on
    that task's labelled training rows only, and every task is scored
    on its own labelled test rows.  Unknown datasets, missing or
    overlapping columns, and unknown task types are typed 422s.
    """
    from pharmaml.ml.multitask import TASK_TYPES, train_multitask

    store = request.app.state.dataset_store
    dataset = store.get(req.dataset_id)
    if dataset is None:
        raise HTTPException(
            status_code=404,
            detail=f"Unknown dataset_id {req.dataset_id!r}.",
        )
    frame = getattr(dataset, "frame", None)
    if frame is None:
        raise HTTPException(
            status_code=422,
            detail=f"dataset {req.dataset_id!r} has no frame to analyze",
        )
    columns = [str(c) for c in frame.columns]
    missing_columns = [
        c for c in list(req.feature_columns) + list(req.task_columns)
        if c not in columns
    ]
    if missing_columns:
        raise HTTPException(
            status_code=422,
            detail=(
                f"columns {missing_columns} are not in the dataset; "
                f"available: {columns[:24]}"
            ),
        )
    overlap = sorted(set(req.feature_columns) & set(req.task_columns))
    if overlap:
        raise HTTPException(
            status_code=422,
            detail=(
                f"columns {overlap} appear in both feature_columns and "
                "task_columns -- a label column cannot also be a feature"
            ),
        )
    task_types = dict(req.task_types or {})
    unknown_tasks = [t for t in task_types if t not in req.task_columns]
    if unknown_tasks:
        raise HTTPException(
            status_code=422,
            detail=(
                f"task_types names tasks {unknown_tasks} that are not in "
                "task_columns"
            ),
        )
    bad_types = {
        t: v for t, v in task_types.items() if v not in TASK_TYPES
    }
    if bad_types:
        raise HTTPException(
            status_code=422,
            detail=(
                f"task types {bad_types} are invalid; valid: "
                f"{sorted(TASK_TYPES)}"
            ),
        )
    try:
        result = train_multitask(
            frame,
            list(req.feature_columns),
            list(req.task_columns),
            task_types=task_types or None,
            test_size=req.test_size,
            random_state=req.random_state,
        )
    except DataValidationError as exc:
        raise HTTPException(
            status_code=422,
            detail=f"multitask contract violation: {exc}",
        ) from exc
    return {
        "mode": "sync",
        "schema": result["schema"],
        **result,
        "dataset_id": req.dataset_id,
        "n_rows": len(frame),
        "feature_columns": list(req.feature_columns),
        "engine": "pharmaml.ml.multitask",
    }

# -- part35 follow-up: multi-task learning lane -------------------------------


class MultitaskTrainRequest(BaseModel):
    """``POST /ml/multitask/train`` body.

    A thin contract over :mod:`pharmaml.ml.multitask`: one registered
    dataset carries a feature block and at least two task columns whose
    labels are sparsely observed.  Missing labels are never imputed or
    guessed; each task is fit on its own labelled rows only.
    """

    dataset_id: str = Field(min_length=1)
    feature_columns: list[str] = Field(min_length=1)
    task_columns: list[str] = Field(min_length=2, max_length=32)
    task_types: dict[str, Literal["regression", "classification"]] | None = None
    test_size: float = Field(default=0.25, gt=0.0, lt=1.0)
    random_state: int = Field(default=42, ge=0, le=2_147_483_647)


@router.post("/multitask/train")
def multitask_train(req: MultitaskTrainRequest, request: Request) -> dict:
    """Run the masked multi-task fit over one registered dataset.

    The engine is pure scikit-learn (no RDKit gate).  Unknown datasets
    are 404; unknown columns, a task with no labelled training row and
    every other engine contract violation are the engine's own typed
    422 refusals, never a fabricated metric.
    """
    from pharmaml.exceptions import DataValidationError
    from pharmaml.ml.multitask import train_multitask

    dataset = request.app.state.dataset_store.get(req.dataset_id)
    if dataset is None:
        raise HTTPException(
            status_code=404,
            detail=f"Unknown dataset_id {req.dataset_id!r}.",
        )
    frame = dataset.frame if hasattr(dataset, "frame") else None
    if frame is None:
        raise HTTPException(
            status_code=422, detail=f"dataset {req.dataset_id!r} has no frame"
        )
    try:
        result = train_multitask(
            frame,
            list(req.feature_columns),
            list(req.task_columns),
            task_types=req.task_types,
            test_size=float(req.test_size),
            random_state=int(req.random_state),
        )
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {
        "dataset_id": req.dataset_id,
        "result": result,
        "engine": "pharmaml.ml.multitask",
    }


# ------------------------------------------------------------------ model card


def _card_format(fmt: str | None) -> str:
    value = (fmt or "md").strip().lower()
    if value in {"markdown", "md", "text", "txt"}:
        return "md"
    if value in {"html", "htm"}:
        return "html"
    if value in {"json"}:
        return "json"
    if value in {"pdf"}:
        return "pdf"
    return "md"


def _card_content_type(fmt: str) -> str:
    if fmt == "html":
        return "text/html; charset=utf-8"
    if fmt == "json":
        return "application/json"
    if fmt == "pdf":
        return "application/pdf"
    return "text/markdown; charset=utf-8"


def _card_extension(fmt: str) -> str:
    if fmt == "html":
        return "html"
    if fmt == "json":
        return "json"
    if fmt == "pdf":
        return "pdf"
    return "md"


def _model_card_body(
    model_id: str | None,
    dataset_id: str | None,
    fmt: str,
    request: Request,
) -> dict:
    """Render a model card for a session-trained model.

    ``dataset_id`` (optional) feeds the applicability-domain box from
    the registered training frame; without it the card carries the box
    recorded at train time (if any) and says so honestly otherwise.
    ``fmt`` selects the rendered artefact (``md`` / ``html`` / ``json``);
    the card dict is always returned alongside.
    """
    model_store = request.app.state.model_store
    if not model_id:
        raise HTTPException(status_code=422, detail="model_id is required.")
    record = model_store.get(model_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Unknown model_id.")

    dataset = None
    if dataset_id is not None:
        dataset = request.app.state.dataset_store.get(dataset_id)
        if dataset is None:
            raise HTTPException(
                status_code=404, detail="Unknown dataset_id."
            )

    import tempfile
    from pathlib import Path

    from pharmaml.ml.model_card import (
        build_model_card,
        model_card_html,
        model_card_markdown,
        model_card_pdf,
    )
    from pharmaml.ml.persistence import (
        feature_ranges_from_frame,
        save_model,
    )

    training_frame = None
    feature_ranges = None
    if dataset is not None:
        frame = dataset.frame
        target = dataset.target if dataset.target is not None else record.target
        if target is not None and target in frame.columns:
            training_frame = frame.drop(columns=[target])
        else:
            training_frame = frame
        feature_ranges = feature_ranges_from_frame(
            training_frame, record.features
        ) or None

    metrics: dict[str, Any] = {}
    if record.cv_mean is not None:
        try:
            metrics["cv_mean"] = float(record.cv_mean)
        except (TypeError, ValueError):
            metrics["cv_mean"] = record.cv_mean
    if record.cv_std is not None:
        try:
            metrics["cv_std"] = float(record.cv_std)
        except (TypeError, ValueError):
            metrics["cv_std"] = record.cv_std

    fmt = _card_format(fmt)
    with tempfile.TemporaryDirectory(prefix="pharmaml-model-card-") as tmp:
        model_path = Path(tmp) / "model.joblib"
        save_model(
            record.model,
            model_path,
            name=record.name,
            task=record.task,
            features=record.features,
            best_params=record.best_params,
            metrics=metrics,
            target=record.target,
            feature_ranges=feature_ranges,
        )
        card = build_model_card(model_path, training_frame=training_frame)

    markdown = model_card_markdown(card)
    html_text = model_card_html(card)

    if fmt == "html":
        content: str | None = html_text
    elif fmt == "json":
        content = json.dumps(card, indent=2, sort_keys=True, default=str)
    else:
        content = markdown

    if fmt == "pdf":
        data = model_card_pdf(card)
    else:
        data = str(content).encode("utf-8")

    artifact_store = request.app.state.artifact_store
    artifact = None
    try:
        artifact = artifact_store.register(
            kind="model_card",
            filename=f"{record.name or 'model'}-card.{_card_extension(fmt)}",
            content_type=_card_content_type(fmt),
            data=data,
            meta={"model_id": record.model_id, "fmt": fmt},
            provenance={
                "workflow": "ml",
                "model_id": record.model_id,
                **({"dataset_id": dataset_id} if dataset_id else {}),
            },
        ).view()
    except Exception:  # pragma: no cover - artifact store full is environmental  # noqa: BLE001
        # the artifact store's documented size cap (ValueError) and any
        # other registration refusal: the card still returns, artifact-less
        artifact = None

    answer = {
        "mode": "sync",
        "engine": "pharmaml.ml.model_card",
        "model_id": record.model_id,
        "dataset_id": dataset_id,
        "fmt": fmt,
        "format": fmt,
        "card": card,
        "model_card": card,
        "markdown": markdown,
        "md": markdown,
        "text": markdown,
        "html": html_text,
        "artifact": artifact,
        "pdf_bytes": len(data) if fmt == "pdf" else None,
        "pdf_note": (
            "the PDF bytes ride the registered artifact (the digest-"
            "verified artifacts lane); JSON never carries the binary"
            if fmt == "pdf"
            else None
        ),
    }
    if fmt != "pdf":
        answer["content"] = content
    return answer


@router.get("/trained/{model_id}/model-card")
def model_card_for_trained(
    model_id: str,
    request: Request,
    dataset_id: str | None = None,
    fmt: str = "md",
) -> dict:
    """``GET /api/v1/ml/trained/{model_id}/model-card`` — render a model
    card (md / html / json) and register it as an artifact."""
    return _model_card_body(
        model_id=model_id, dataset_id=dataset_id, fmt=fmt, request=request
    )
