"""Training, hyperparameter search and model comparison.

The flagship here is :func:`compare_models` -- a cross-validated
leaderboard across the whole registry.  In the legacy codebase the
same comparison was performed by running 30+ separate scripts and
collating their console output by hand; now one call returns a tidy
DataFrame ranked by the metric of choice.

Examples
--------
>>> import pandas as pd
>>> from pharmaml.ml.training import train_model
>>> X = pd.DataFrame({"x": [0.0, 1.0, 2.0, 3.0, 4.0, 5.0]})
>>> y = pd.Series([1.0, 2.0, 3.0, 4.0, 5.0, 6.0])
>>> result = train_model("ridge", "regression", X, y, tune=False)
>>> (result.name, result.task, result.best_params)
('ridge', 'regression', {})
>>> result.cv_scores is None and result.cv_mean is None    # no search ran
True
>>> round(float(result.model.predict(pd.DataFrame({"x": [10.0]}))[0]), 6)
9.928571
>>> list(result.model.named_steps)      # impute+scale prep wraps the estimator
['prep', 'reg']
>>> train_model("ridge", "regression", X, y, tune=False, cv=1)
Traceback (most recent call last):
...
pharmaml.exceptions.ModelError: cv must be >= 2 folds, got 1
>>> train_model("ridge", "banana", X, y, tune=False)
Traceback (most recent call last):
...
pharmaml.exceptions.ModelError: task must be 'classification' or 'regression', got 'banana'
>>> train_model("ridge", "classification", X, y, tune=False)
Traceback (most recent call last):
...
pharmaml.exceptions.ModelError: Model 'ridge' supports 'regression', not 'classification'

>>> from pharmaml.ml.training import compare_models
>>> X = pd.DataFrame({"x": [0.0, 1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0]})
>>> y = pd.Series([1.0, 3.0, 5.0, 7.0, 9.0, 11.0, 13.0, 15.0])   # y = 2x + 1
>>> board = compare_models(X, y, task="regression",
...                        models=["ridge", "linear_regression"], cv=2)
>>> board["model"].tolist()            # the exact fit outranks the shrunken ridge
['linear_regression', 'ridge']
>>> abs(float(board.iloc[0, 1])) < 1e-9      # ~zero RMSE for the exact fit
True
>>> round(float(board.iloc[1, 1]), 6)        # ridge's L2 shrinkage costs RMSE
-1.661325
"""

from __future__ import annotations

import contextlib
import hashlib
import json
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.metrics import get_scorer_names
from sklearn.model_selection import GridSearchCV, check_cv, cross_validate
from sklearn.pipeline import Pipeline

from pharmaml.exceptions import DataValidationError, JobCancelled, ModelError
from pharmaml.logger import get_logger
from pharmaml.ml.cv_provenance import build_cv_provenance
from pharmaml.ml.models import (
    MODEL_REGISTRY,
    NO_SCALE_MODELS,
    build_model,
    resolve_model_name,
)
from pharmaml.ml.parallelism import (
    apply_internal_parallelism,
    native_thread_limit,
    parallel_backend_context,
    resolve_training_parallelism,
)
from pharmaml.ml.preprocessing import build_preprocessor, has_categorical_columns

_LOG = get_logger(__name__)

# ---------------------------------------------------------------------
# part16 §5.2 -- the worker-death translation clause.
#
def _threadpool_limits(limit: int):
    """The part23 §1.2 native-thread wrap: threadpoolctl when
    importable (the anti-oversubscription budget for BLAS/OpenMP
    pools), else a transparent no-op context — the fit always runs."""
    import contextlib

    import pharmaml.ml.parallelism as _par

    _par._LAST_NATIVE_LIMIT = limit
    try:
        from threadpoolctl import threadpool_limits

        return threadpool_limits(limits=limit)
    except ImportError:
        return contextlib.nullcontext()


# GridSearchCV/cross_validate with n_jobs > 1 run the folds through
# joblib's loky process pool; when the OS kills a worker (excessive
# memory or a native-library crash -- the packaged-app TerminatedWorkerError
# class the directive names), loky raises TerminatedWorkerError and
# the concurrent.futures layer raises BrokenProcessPool.  Both
# propagate raw from the fit with zero actionable guidance.  The
# classes are collected defensively (joblib ships with scikit-learn;
# an environment without it simply yields a smaller tuple).


def _worker_death_exceptions() -> tuple[type[BaseException], ...]:
    from concurrent.futures.process import BrokenProcessPool

    classes: list[type[BaseException]] = [BrokenProcessPool]
    try:
        from joblib.externals.loky.process_executor import (
            TerminatedWorkerError,
        )
    except ImportError:  # pragma: no cover -- joblib absent
        pass
    else:
        classes.append(TerminatedWorkerError)
    return tuple(classes)


_WORKER_DEATH = _worker_death_exceptions()


def _available_memory_probe() -> tuple[int, int] | None:
    """``(available_bytes, total_bytes)`` from psutil, or ``None`` when
    the instrument is absent (part25 Phase 2 item 16 — the evidence the
    worker-death forensics classify on)."""
    try:
        import psutil
    except ImportError:  # pragma: no cover -- psutil is a pinned dep
        return None
    mem = psutil.virtual_memory()
    return int(mem.available), int(mem.total)


def _peak_rss_bytes() -> int | None:
    """The MAIN-process memory high-water mark in bytes
    (``resource.ru_maxrss``), or ``None`` where the platform does not
    provide the instrument.  Honestly scoped: loky/joblib worker
    pools are separate processes — this mark does NOT see them (the
    sampled mark below is the companion that does, at one instant)."""
    try:
        import resource
    except ImportError:  # pragma: no cover -- Windows has no resource
        return None
    peak = getattr(resource.getrusage(resource.RUSAGE_SELF), "ru_maxrss", 0)
    if not peak:
        return None
    # Linux reports KiB; macOS reports bytes.
    import sys

    return int(peak if sys.platform == "darwin" else peak * 1024)


def _sampled_rss_bytes() -> int | None:
    """One post-fit RSS sample: this process plus its live children
    (the loky pool is visible here), or ``None`` without psutil.  A
    SAMPLE at fit end, not a peak — labeled as such in the report."""
    try:
        import psutil
    except ImportError:  # pragma: no cover -- psutil is a pinned dep
        return None
    try:
        proc = psutil.Process()
        total = int(proc.memory_info().rss)
        for child in proc.children(recursive=True):
            try:
                total += int(child.memory_info().rss)
            except psutil.Error:  # pragma: no cover -- raced exit
                continue
        return total
    except psutil.Error:  # pragma: no cover -- raced exit
        return None


def _translate_worker_death(exc: BaseException, n_jobs: int) -> ModelError:
    """Turn a raw worker termination into the typed, actionable error.

    The translation never hides the mechanism: the original class and
    message ride the chain (``raise ... from exc``), the guidance names
    the three real retry levers, and the parallelism setting that was
    in effect is reported so the user can correlate cause and lever.

    part25 Phase 2 item 16 — the two mechanisms are separated by
    EVIDENCE, not guessed: an available-memory probe at translation
    time classifies the death (a hint riding the message, never a
    verdict), and when the probe is unavailable the message says so
    instead of inventing a branch.  No automatic retry exists: the
    sequential lever stays the user's explicit choice (identical
    ``random_state``/params by construction — the caller resubmits the
    same configuration).
    """
    probe = _available_memory_probe()
    if probe is None:
        forensics = (
            "memory probe unavailable (psutil not importable) -- cannot "
            "separate memory pressure from a native-library crash"
        )
    else:
        available, total = probe
        if total > 0 and available < 0.10 * total:
            forensics = (
                f"evidence at translation time: {available:,} of "
                f"{total:,} bytes available -- memory-pressure is the "
                "likely cause (OOM kill); a native-library crash is "
                "the less likely branch"
            )
        else:
            forensics = (
                f"evidence at translation time: {available:,} of "
                f"{total:,} bytes available -- memory pressure at "
                "translation time: low; a native-library crash or an "
                "external kill is the more likely branch"
            )
    return ModelError(
        f"the parallel training workers were terminated by the operating "
        f"system mid-fit ({forensics}; original error: "
        f"{type(exc).__name__}: {exc}). Retry levers, in order of "
        f"effectiveness: train with n_jobs=1 (sequential execution, "
        f"identical results, longer wall-clock), reduce the number of "
        f"features or training rows, or free memory / close other "
        f"applications before training again. The failed run was using "
        f"n_jobs={n_jobs}."
    )

__all__ = ["TrainingResult", "compare_models", "train_model"]


@dataclass(slots=True)
class TrainingResult:
    """Outcome of a single training run.

    Attributes
    ----------
    model:
        The fitted estimator (a Pipeline when preprocessing is inside).
    name:
        Registry name of the trained algorithm.
    task:
        ``'classification'`` or ``'regression'``.
    best_params:
        Hyperparameters chosen by the search (empty when ``tune=False``).
    cv_scores:
        Per-fold scores of the primary metric.  When EVERY fold is
        NaN (degenerate folds, e.g. a class rarer than ``cv``), the
        scores are still returned and ``cv_mean``/``cv_std`` stay NaN —
        a warning naming the fold scores is logged (100x-49-A).
    cv_mean / cv_std:
        Mean/std of ``cv_scores`` — NaN when every fold is NaN (see
        ``cv_scores``; the run is kept, not failed).
    fit_seconds:
        Wall-clock training time.
    parallelism:
        The part23 §1.2 resource report: the requested and effective
        worker counts, the estimator-internal parameter the policy
        set (``n_jobs`` / ``thread_count``), the native-thread budget
        applied during the fit, and the memory advisory — the clamp
        is never silent.  part25 Phase 2 item 13 extends the report
        with the task's resource facts (``cpu_cores``, ``matrix_bytes``,
        ``matrix_kind``, ``matrix_dtype``, ``folds``) and the memory
        high-water marks (``peak_rss_bytes`` — the main-process
        ru_maxrss, the loky pool invisible to it; ``sampled_rss_bytes``
        — one post-fit RSS sample over the process plus its live
        children; ``None`` where the platform lacks the instrument).
    """

    model: Any
    name: str
    task: str
    best_params: dict[str, Any] = field(default_factory=dict)
    cv_scores: np.ndarray | None = None
    cv_mean: float | None = None
    cv_std: float | None = None
    fit_seconds: float = 0.0
    parallelism: dict[str, Any] | None = None
    convergence: dict[str, Any] | None = None
    cv_protocol: dict[str, Any] | None = None


_PRIMARY_METRIC = {
    "classification": "roc_auc_ovo",
    "regression": "neg_root_mean_squared_error",
}

#: Multiclass-safe fallback for classifiers without ``predict_proba``
#: (e.g. ``ridge_classifier``): ``roc_auc_*`` needs probability (or at
#: least decision-function) scores, so those models are scored by
#: balanced accuracy instead of silently producing NaN folds.
_CLASSIFICATION_FALLBACK_METRIC = "balanced_accuracy"


def _select_scorer(pipeline: Pipeline, task: str) -> str:
    """Pick the CV metric for ``pipeline``.

    Classification estimators exposing ``predict_proba`` (logistic
    regression, forests, SVM with ``probability=True``, ...) are scored
    by one-vs-one ROC-AUC, which works for **binary and multiclass**
    targets alike.  Estimators without probabilities fall back to
    balanced accuracy, a label-only metric that also supports any
    number of classes.
    """
    if task == "classification" and not hasattr(pipeline, "predict_proba"):
        _LOG.info(
            "Estimator lacks predict_proba; scoring CV folds with %s "
            "instead of %s",
            _CLASSIFICATION_FALLBACK_METRIC,
            _PRIMARY_METRIC["classification"],
        )
        return _CLASSIFICATION_FALLBACK_METRIC
    return _PRIMARY_METRIC[task]



def _guard_non_negative_features(name: str, X_train: pd.DataFrame | np.ndarray) -> None:
    """Refuse negative features for the count-contract models (typed).

    ``MultinomialNB`` (the handbook's 05.05 caveat) demands
    non-negative inputs; a raw descriptor table bottoms out below zero
    and sklearn would crash mid-fit with its own ``ValueError``.  The
    toolkit's contract instead: fail BEFORE the job starts, naming the
    model, the offending column and its minimum, and the families that
    DO take real-valued features (``gaussian_nb`` among them).
    """
    try:
        if isinstance(X_train, pd.DataFrame):
            numeric = X_train.select_dtypes(include=[np.number])
            if numeric.empty:
                return  # the non-numeric refusal below is sklearn's own
            mins = numeric.min()
            offender, worst = str(mins.idxmin()), float(mins.min())
        else:
            array = np.asarray(X_train, dtype=float)
            offender, worst = "column 0", float(np.nanmin(array))
    except (TypeError, ValueError):
        return  # exotic input: let the estimator's own guards speak
    if worst < 0:
        raise DataValidationError(
            f"train_model: {name!r} needs non-negative features (count tables "
            f"such as fingerprint counts or MACCS keys) -- {offender!r} bottoms "
            f"out at {worst:.3g}.  For real-valued descriptors use gaussian_nb "
            "or any other family."
        )


def _json_metric_scalar(value: Any) -> Any:
    """JSON-safe scalar for observed estimator attributes (honest None)."""
    if value is None or isinstance(value, (bool, str)):
        return value
    if isinstance(value, np.integer):
        return int(value)
    if isinstance(value, np.floating):
        number = float(value)
        return number if np.isfinite(number) else None
    if isinstance(value, int):
        return value
    if isinstance(value, float):
        return value if np.isfinite(value) else None
    return None


def _convergence_metadata(model: Any) -> dict[str, Any]:
    """Observed convergence facts from the fitted estimator or pipeline.

    Unwraps a Pipeline to its final estimator and reads the iteration-budget
    attributes without copying warning output or changing warning filters.
    ``converged`` is ``False`` when an estimator with a positive ``max_iter``
    used all its iterations (sklearn's MLP ConvergenceWarning condition is
    ``n_iter_ == max_iter``), ``True`` when it stopped earlier, and ``None``
    when the estimator exposes no scalar iteration budget.
    """
    estimator = model
    steps = getattr(estimator, "steps", None)
    if isinstance(steps, list) and steps:
        estimator = steps[-1][1]
    n_iter_raw = getattr(estimator, "n_iter_", None)
    if isinstance(n_iter_raw, np.ndarray):
        n_iter: Any = [int(value) for value in n_iter_raw.ravel()]
    else:
        n_iter = _json_metric_scalar(n_iter_raw)
    max_iter = _json_metric_scalar(getattr(estimator, "max_iter", None))
    tol = _json_metric_scalar(getattr(estimator, "tol", None))
    n_iter_no_change = _json_metric_scalar(
        getattr(estimator, "n_iter_no_change", None)
    )
    converged: bool | None = None
    if isinstance(n_iter, int) and isinstance(max_iter, int) and max_iter > 0:
        converged = bool(n_iter < max_iter)
    return {
        "estimator": type(estimator).__name__,
        "n_iter": n_iter,
        "max_iter": max_iter,
        "tol": tol,
        "n_iter_no_change": n_iter_no_change,
        "converged": converged,
    }


def train_model(
    name: str,
    task: str,
    X_train: pd.DataFrame | np.ndarray,
    y_train: pd.Series | np.ndarray,
    tune: bool = True,
    param_grid: dict[str, list[Any]] | None = None,
    cv: int = 5,
    n_jobs: int = 1,
    preprocess: bool = True,
    random_state: int = 42,
    model_params: dict[str, Any] | None = None,
    row_indices: np.ndarray | list[int] | None = None,
    source_rows: int | None = None,
) -> TrainingResult:
    """Train (and optionally grid-search) one registry model.

    Parameters
    ----------
    name:
        Registry key, e.g. ``'random_forest'``.
    task:
        ``'classification'`` or ``'regression'``.
    X_train, y_train:
        Training data.
    tune:
        Run :class:`~sklearn.model_selection.GridSearchCV` with the
        registry default grid (or ``param_grid``).  When False the
        model is fitted once with default/registry parameters.
    param_grid:
        Overrides the registry grid; keys are raw estimator parameter
        names (the ``clf__``/``reg__`` prefix is added automatically).
    cv:
        Number of CV folds for tuning/scoring.
    n_jobs:
        Parallel workers for the search.  The part23 §1.2 default is
        the SAFE SEQUENTIAL 1 (the historical ``-1`` default fed the
        TerminatedWorkerError mechanism: the factories used to spawn
        all-core pools under it).  ``-1`` (all cores) remains a
        legitimate explicit choice — resolved against available
        memory and reported as the count actually used; the
        estimator-internal worker parameter rides the SAME resolved
        count through
        :func:`~pharmaml.ml.parallelism.apply_internal_parallelism`.
        An explicit ``n_jobs``/``thread_count`` pin inside
        ``model_params`` always wins.
    preprocess:
        Wrap the estimator with the standard impute+scale pipeline.
    random_state:
        Reproducibility seed (kept for interface symmetry; estimators
        already receive it from the registry factories).
    model_params:
        Manual hyperparameters, pinned as-is on the estimator before
        anything is fitted (keys are raw estimator parameter names —
        unknown keys raise :class:`~pharmaml.exceptions.ModelError`
        naming the valid ones).  Pinned keys are *excluded* from any
        grid search, so ``tune=True`` searches only the remaining
        grid slots around the user's fixed choices; with ``tune=False``
        the estimator is fitted exactly at these values and they are
        reported back as ``best_params``.  ``None``/empty keeps the
        historical behaviour untouched.

    Returns
    -------
    TrainingResult
        ``cv_scores`` carries the per-fold scores of the winning
        parameter combination.  When every fold is NaN (degenerate
        folds — e.g. a class rarer than ``cv``, where GridSearchCV's
        default ``error_score=NaN`` swallows the per-fold failures),
        the result is STILL returned with ``cv_mean``/``cv_std`` NaN
        and a module-logger warning naming the fold scores — matching
        the contract ``compare_models`` already documents for its NaN
        rows.

    Raises
    ------
    ModelError
        When ``cv < 2`` — the same entry guard ``compare_models`` has;
        pre-fix ``--no-tune`` silently ignored the value and the tuned
        path crashed deep inside GridSearchCV with raw sklearn jargon.
        Also when ``tune`` is enabled and the training data has fewer
        rows than ``cv`` folds: no fold can be built at all, so the
        request fails up front with the row count and fold count named
        instead of letting sklearn's splitter ``ValueError`` penetrate
        raw (27-A).  With ``tune=False`` no cross-validation runs, so a
        dataset smaller than ``cv`` stays usable.

    Notes
    -----
    ``y_train`` is NOT validated for NaN or ±inf here (nothing in
    this module ever guarded it — the historical contract): the
    underlying sklearn fit rejects such targets with its own raw
    ``Input y contains NaN`` / ``Input y contains infinity`` errors.
    :func:`~pharmaml.ml.preprocessing.make_train_test_split` rejects
    NaN targets up front (typed) but lets ±inf through, so clean the
    target before training.
    """
    import time

    if isinstance(cv, int) and cv < 2:
        raise ModelError(f"cv must be >= 2 folds, got {cv}")

    # part23 §1.2 — the ONE resource-control policy: the memory-aware
    # worker count, the estimator-internal worker parameter riding
    # the same count, and the native-thread budget (threadpoolctl) so
    # one training task cannot stack unbounded BLAS/OpenMP pools.
    effective_n_jobs, parallelism_advisory = resolve_training_parallelism(
        n_jobs, X_train, cv=cv if tune else 1,
    )
    key = resolve_model_name(name)
    merged_params, internal_param = apply_internal_parallelism(
        key, model_params, effective_n_jobs,
    )
    if internal_param and merged_params != (model_params or {}):
        parallelism_advisory = {
            **parallelism_advisory,
            "internal_param": internal_param,
            "internal_value": merged_params[internal_param],
        }
    else:
        parallelism_advisory = {
            **parallelism_advisory,
            "internal_param": internal_param,
            "internal_value": (
                merged_params.get(internal_param)
                if internal_param else None
            ),
        }
    native_limit = native_thread_limit(effective_n_jobs)
    parallelism_advisory["native_thread_limit"] = native_limit
    model_params = merged_params or None

    estimator = build_model(name, task)
    if model_params:
        valid = set(estimator.get_params())
        unknown = sorted(set(model_params) - valid)
        if unknown:
            raise ModelError(
                f"model_params for {name!r} name unknown parameter(s) "
                f"{', '.join(unknown)}; valid parameters: "
                f"{', '.join(sorted(valid))}"
            )
        estimator.set_params(**model_params)
    key = resolve_model_name(name)
    spec = MODEL_REGISTRY[key]
    if key in NO_SCALE_MODELS:
        # (100x-157) the count contract, enforced up front -- a raw
        # sklearn crash mid-fit is not an actionable message.
        _guard_non_negative_features(key, X_train)
    encode = has_categorical_columns(X_train)
    if encode:
        _LOG.info(
            "Feature table contains categorical column(s); enabling one-hot "
            "encoding inside the preprocessing pipeline."
        )
    steps = [
        (
            "prep",
            build_preprocessor(
                encode_categorical=encode,
                scale=resolve_model_name(name) not in NO_SCALE_MODELS,
            ),
        )
    ] if preprocess else []
    step_name = "clf" if task == "classification" else "reg"
    pipeline = Pipeline(steps + [(step_name, estimator)])

    grid = param_grid if param_grid is not None else spec.param_grid
    if model_params:
        # Manual values pin their slots: a running grid search tunes
        # only the keys the user left at their defaults.
        grid = {k: v for k, v in grid.items() if k not in model_params}
    prefixed = {f"{step_name}__{k}": v for k, v in grid.items()}

    started = time.perf_counter()
    cv_protocol: dict[str, Any] | None = None
    if tune and prefixed:
        n_samples = int(X_train.shape[0])
        if isinstance(cv, int) and n_samples < cv:
            # Fail up front instead of letting KFold's raw ValueError
            # ("Cannot have number of splits n_splits=5 greater than the
            # number of samples") penetrate to the user (27-A).
            raise ModelError(
                f"cv={cv} folds exceeds the number of training rows "
                f"(n_samples={n_samples}) -- no fold can be built; lower "
                "cv or supply more data"
            )
        scorer = _select_scorer(pipeline, task)
        splitter = check_cv(
            cv=cv,
            y=y_train,
            classifier=(task == "classification"),
        )
        fold_splits = list(splitter.split(X_train, y_train))
        if len(fold_splits) < 2:
            raise ModelError(
                f"cv produced only {len(fold_splits)} fold(s); at least 2 are required"
            )
        mapped_rows = (
            np.arange(n_samples, dtype=np.int64)
            if row_indices is None
            else np.asarray(row_indices)
        )
        source_row_count = (
            n_samples
            if source_rows is None
            else int(source_rows)
        )
        cv_protocol = build_cv_provenance(
            fold_splits,
            row_indices=mapped_rows,
            source_rows=source_row_count,
            feature_names=(
                [str(column) for column in X_train.columns]
                if hasattr(X_train, "columns")
                else [f"x{i}" for i in range(int(X_train.shape[1]))]
            ),
            target=y_train,
        )
        # Fingerprint the exact feature/target payload consumed by GridSearchCV.
        # The source-byte digest is added separately by the RunStore adapter.
        feature_frame = (
            X_train if isinstance(X_train, pd.DataFrame) else pd.DataFrame(X_train)
        )
        target_series = (
            y_train if isinstance(y_train, pd.Series)
            else pd.Series(np.asarray(y_train).reshape(-1))
        )
        content_digest = hashlib.sha256()
        content_digest.update(
            pd.util.hash_pandas_object(
                feature_frame, index=True, categorize=True
            ).to_numpy(dtype=np.uint64).tobytes()
        )
        content_digest.update(
            pd.util.hash_pandas_object(
                target_series, index=True, categorize=True
            ).to_numpy(dtype=np.uint64).tobytes()
        )
        content_digest.update(json.dumps({
            "feature_shape": list(feature_frame.shape),
            "feature_columns": [str(column) for column in feature_frame.columns],
            "feature_dtypes": [str(dtype) for dtype in feature_frame.dtypes],
            "target_shape": list(target_series.shape),
            "target_dtype": str(target_series.dtype),
        }, sort_keys=True, separators=(",", ":")).encode("utf-8"))
        cv_protocol.update({
            "dataset_content_sha256": content_digest.hexdigest(),
            "implementation_sha256": hashlib.sha256(
                Path(__file__).read_bytes()
            ).hexdigest(),
            "cv_strategy": type(splitter).__name__,
            "metric_contract": "pharmaml-ml-grid-cv/1",
            "metric_name": scorer,
            "metric_implementation": (
                f"sklearn.metrics.get_scorer({scorer!r})"
            ),
            "metric_direction": "maximize",
            "hyperparameter_selection": True,
        })
        _LOG.info("Tuning %s (%s) over %d parameter combinations",
                  name, task, int(np.prod([len(v) for v in prefixed.values()])))
        search = GridSearchCV(
            estimator=pipeline,
            param_grid=prefixed,
            cv=fold_splits,
            scoring=scorer,
            n_jobs=effective_n_jobs,
            refit=True,
        )
        try:
            with _threadpool_limits(native_limit), parallel_backend_context():
                search.fit(X_train, y_train)
            candidate_scores = np.asarray(
                search.cv_results_["mean_test_score"], dtype=float
            )
            failed_candidates = int(np.count_nonzero(~np.isfinite(candidate_scores)))
            cv_protocol.update({
                "hpo_candidate_count": int(candidate_scores.size),
                "hpo_completed_candidates": int(candidate_scores.size - failed_candidates),
                "hpo_failed_candidates": failed_candidates,
            })
        except _WORKER_DEATH as exc:
            # part16 §5.2 -- translate the OS worker kill into the
            # typed, actionable ModelError (original chained, never
            # swallowed).
            raise _translate_worker_death(exc, effective_n_jobs) from exc
        fitted = search.best_estimator_
        best_params = {k.removeprefix(f"{step_name}__"): v for k, v in search.best_params_.items()}
        if model_params:
            # the winner carries the pinned values too — report the
            # estimator's ACTUAL parameters, search-found and pinned.
            best_params.update(model_params)
        # Per-fold scores of the winning combination.
        best_index = search.best_index_
        cv_scores = np.array(
            [
                search.cv_results_[f"split{i}_test_score"][best_index]
                for i in range(len(fold_splits))
            ]
        )
    else:
        try:
            with _threadpool_limits(native_limit), parallel_backend_context():
                pipeline.fit(X_train, y_train)
        except _WORKER_DEATH as exc:
            # the no-tune path dies the same way when the estimator
            # itself parallelizes internally (xgboost/lightgbm native
            # pools die as BrokenProcessPool through joblib wrappers)
            raise _translate_worker_death(exc, effective_n_jobs) from exc
        fitted = pipeline
        best_params = dict(model_params) if model_params else {}
        cv_scores = None
    elapsed = time.perf_counter() - started

    cv_mean: float | None
    cv_std: float | None
    if cv_scores is not None:
        if np.isnan(cv_scores).all():
            # GridSearchCV's default error_score=NaN swallows per-fold
            # failures (a class rarer than the cv folds is the classic)
            # into silent NaN fold scores; compare_models warns for the
            # same condition -- keep returning (non-breaking) but make
            # the NaN cv_mean/cv_std visible in the log (100x-41-C G1).
            _LOG.warning(
                "cv_scores for %s are all NaN (fold scores: %s) — degenerate "
                "folds (e.g. a class rarer than cv=%d); cv_mean/cv_std stay NaN",
                name,
                cv_scores.tolist(),
                cv,
            )
        cv_mean, cv_std = float(cv_scores.mean()), float(cv_scores.std())
    else:
        cv_mean = cv_std = None

    # part25 Phase 2 item 13 — the memory high-water marks, honestly
    # scoped: the main-process peak (ru_maxrss) plus one post-fit RSS
    # sample over the process AND its live children (the loky pool is
    # only visible in the sample).  ``None`` when the platform lacks
    # the instrument — never a fabricated number.
    parallelism_advisory["peak_rss_bytes"] = _peak_rss_bytes()
    parallelism_advisory["sampled_rss_bytes"] = _sampled_rss_bytes()

    return TrainingResult(
        model=fitted,
        name=spec.name,
        task=task,
        best_params=best_params,
        cv_scores=cv_scores,
        cv_mean=cv_mean,
        cv_std=cv_std,
        fit_seconds=elapsed,
        parallelism=parallelism_advisory,
        convergence=_convergence_metadata(fitted),
        cv_protocol=cv_protocol,
    )


def compare_models(
    X: pd.DataFrame | np.ndarray,
    y: pd.Series | np.ndarray,
    task: str,
    models: list[str] | None = None,
    cv: int = 5,
    n_jobs: int = 1,
    scoring: str | None = None,
    on_model: Callable[[dict[str, Any]], None] | None = None,
) -> pd.DataFrame:
    """Cross-validated leaderboard over (a subset of) the registry.

    Parameters
    ----------
    X, y:
        Full dataset (splitting happens inside CV folds).
    task:
        ``'classification'`` or ``'regression'``.
    models:
        Registry names to compare; defaults to every *available*
        model supporting the task.  Aliases that resolve to the same
        registry key (``'rf'`` and ``'random_forest'``) collapse into a
        single row.
    cv:
        Fold count (at least 2).
    n_jobs:
        Workers per estimator evaluation.
    scoring:
        Primary metric; defaults to ROC-AUC (one-vs-one) for
        classification and negative RMSE for regression.  When the
        default is used and *any* compared classifier lacks
        ``predict_proba`` (e.g. ``ridge_classifier``), the whole board
        falls back to balanced accuracy so every row stays comparable
        — both metrics support binary **and multiclass** targets.
        A string must be a scikit-learn scorer name (see
        :func:`sklearn.metrics.get_scorer_names`).  Note that scorers
        undefined on single-sample folds (``r2`` under leave-one-out
        ``cv == n_samples``) yield NaN rows — sklearn's own
        ``UndefinedMetricWarning`` contract, kept as-is.
    on_model:
        Optional progress callback invoked after each model finishes
        cross-validating (successfully or not) with the payload
        ``{'model': name, 'index': i, 'total': n}`` — one call per
        leaderboard row, in comparison order.  Designed for GUI
        progress bars and ETA displays; it must never raise.

    Returns
    -------
    pandas.DataFrame
        One row per model with mean/std CV metric and mean fit time,
        sorted by the primary metric (descending).  A model that fails
        to cross-validate keeps its row with a NaN score and sinks to
        the bottom instead of killing the leaderboard.
        The board carries ``model``, ``<metric>_mean``,
        ``<metric>_std``, ``fit_time_s`` and ``folds`` columns;
        ``fit_time_s`` is a wall-clock mean that varies between runs
        and machines, so only the metric columns (and the ranking they
        induce) are reproducible.

    Raises
    ------
    ModelError
        If any requested model is unavailable or task-incompatible,
        the models list is empty, ``cv < 2``, ``scoring`` is not a
        scikit-learn scorer name, or the dataset has fewer rows than
        ``cv`` folds — the last guard keeps a doomed request from
        degrading into a 100%-NaN leaderboard where every model fails
        with the identical splitter error (27-A).
    """
    if task not in {"classification", "regression"}:
        raise ModelError(f"task must be 'classification' or 'regression', got {task!r}")
    if isinstance(cv, int) and cv < 2:
        raise ModelError(f"cv must be >= 2 folds, got {cv}")
    n_samples = int(X.shape[0])
    if isinstance(cv, int) and n_samples < cv:
        # cross_validate runs for every model here; with n_samples < cv
        # every single row would swallow the same raw splitter error
        # below and surface as an all-NaN board instead of an
        # actionable message.
        raise ModelError(
            f"cv={cv} folds exceeds the number of samples "
            f"(n_samples={n_samples}) -- no fold can be built; lower cv "
            "or supply more data"
        )
    # Guard the metric name up front: a typo would otherwise fail inside
    # every per-model try/except below and surface as an all-NaN
    # leaderboard instead of an actionable error.
    if isinstance(scoring, str) and scoring not in get_scorer_names():
        raise ModelError(
            f"Unknown scoring {scoring!r}; valid metric names are listed by "
            "sklearn.metrics.get_scorer_names() (e.g. 'roc_auc', "
            "'balanced_accuracy', 'neg_root_mean_squared_error')"
        )

    if models is None:
        models = [
            spec.name
            for spec in MODEL_REGISTRY.values()
            if spec.available and spec.task in {task, "both"}
        ]
    else:
        resolved: list[str] = []
        for name in models:
            # resolve_model_name's own ModelError already lists the
            # registered names — propagate it verbatim.
            key = resolve_model_name(name)
            spec = MODEL_REGISTRY[key]
            resolved.append(spec.name)
            if not spec.available:
                raise ModelError(
                    f"Model {name!r} requires optional package {spec.requires!r}; "
                    "from the toolkit package root, run python -m pip install -e '.[boosting]'"
                    "or drop it from the list"
                )
            if spec.task not in {task, "both"}:
                raise ModelError(f"Model {name!r} does not support {task}")
        # Aliases may resolve to the same registry key ('rf' and
        # 'random_forest'); collapse duplicates so the leaderboard keeps
        # one row per distinct model.
        models = list(dict.fromkeys(resolved))

    if not models:
        raise ModelError(
            "models list is empty — pass registry names (see "
            "pharmaml.ml.list_models()) or None to compare every available "
            "model for the task"
        )

    encode = has_categorical_columns(X)
    if encode:
        _LOG.info(
            "Feature table contains categorical column(s); enabling one-hot "
            "encoding inside the comparison pipelines."
        )

    # All models in one leaderboard must be scored by the same metric:
    # when *any* member lacks predict_proba (ridge_classifier ...) the
    # whole board falls back to balanced accuracy (multiclass-safe).
    pipelines: dict[str, Pipeline] = {
        name: Pipeline(
            [
                (
                    "prep",
                    build_preprocessor(
                        encode_categorical=encode,
                        scale=resolve_model_name(name) not in NO_SCALE_MODELS,
                    ),
                ),
                ("est", build_model(name, task)),
            ]
        )
        for name in models
    }
    metric = scoring or _select_scorer(pipelines[models[0]], task)
    if (
        scoring is None
        and task == "classification"
        and any(not hasattr(p, "predict_proba") for p in pipelines.values())
    ):
        metric = _CLASSIFICATION_FALLBACK_METRIC
        _LOG.info(
            "Leaderboard contains classifier(s) without predict_proba; "
            "scoring all models with %s", metric
        )

    # part23 §1.2 — the same ONE policy on the leaderboard lane: the
    # memory-aware worker count + the native-thread budget (the
    # estimator factories are already safe-sequential; the internal
    # parameter rides the resolved count per family inside each
    # pipeline's estimator).
    effective_n_jobs, _cm_advisory = resolve_training_parallelism(
        n_jobs, X, cv=cv,
    )
    _cm_native_limit = native_thread_limit(effective_n_jobs)
    rows: list[dict[str, Any]] = []
    for position, name in enumerate(models, start=1):
        pipeline = pipelines[name]
        # the family's internal worker parameter rides the resolved
        # count (a user cannot pin per-model here — the leaderboard is
        # a bulk lane; the factory default + this injection keep it
        # bounded)
        _cm_key = resolve_model_name(name)
        _cm_params, _cm_applied = apply_internal_parallelism(
            _cm_key, None, effective_n_jobs,
        )
        if _cm_applied and _cm_params:
            with contextlib.suppress(Exception):
                pipeline.steps[-1][1].set_params(**_cm_params)
        try:
            with _threadpool_limits(_cm_native_limit), parallel_backend_context():
                result = cross_validate(
                    pipeline, X, y, cv=cv, scoring=metric,
                    n_jobs=effective_n_jobs,
                )
            scores = result["test_score"]
            if np.isnan(scores).any():
                # cross_validate can return NaN folds without raising
                # (e.g. a single-class target breaks proba-based scorers)
                # — make the silent poisoning visible in the log.
                _LOG.warning(
                    "Model %s produced NaN CV scores for metric %r "
                    "(degenerate folds — e.g. a single-class target); "
                    "keeping the row as NaN",
                    name,
                    metric,
                )
            rows.append(
                {
                    "model": name,
                    f"{metric}_mean": float(np.mean(scores)),
                    f"{metric}_std": float(np.std(scores)),
                    "fit_time_s": float(np.mean(result["fit_time"])),
                    "folds": cv,
                }
            )
        except Exception as exc:  # noqa: BLE001 — keep the leaderboard alive on failures
            _LOG.warning("Model %s failed during comparison: %s", name, exc)
            rows.append({"model": name, f"{metric}_mean": np.nan, "folds": cv})
        # one call per completed row (success or failure) — the
        # progress-bar heartbeat for the longest job in the tab.
        # (round 205) inside the guard: the cooperative-stop channel --
        # a False answer stops the leaderboard after this row -- the
        # GUI's Stop button / memory watchdog, so a run-away comparison
        # halts before the OS kills the window.
        if on_model is not None and on_model(
            {"model": name, "index": position, "total": len(models)}
        ) is False:
            raise JobCancelled(
                f"model comparison cancelled after {position}/{len(models)} "
                "models -- stopped at a checkpoint by the caller"
            )

    frame = pd.DataFrame(rows)
    column = f"{metric}_mean"
    return frame.sort_values(column, ascending=False).reset_index(drop=True)


def benchmark_feature_families(
    smiles: pd.Series | list[str],
    y: pd.Series | list | np.ndarray,
    task: str,
    families: list[str] | tuple[str, ...] | None = None,
    model: str | None = None,
    cv: int = 3,
    n_jobs: int = 1,
    scoring: str | None = None,
    on_family: Callable[[dict[str, Any]], bool | None] | None = None,
    checkpoint_dir: str | Path | None = None,
    checkpoint_name: str = "family-benchmark",
    resume: bool = True,
) -> pd.DataFrame:
    """Cross-validated leaderboard ACROSS feature families, one model fixed.

    The library port of ``fak_ml.ipynb`` cells 40-47 (the notebook's
    ``test_fp`` loop: one LGBMRegressor per datamol fingerprint type,
    r2/RMSE collected into a comparison chart).  Here the benchmark
    runs over the toolkit's own :data:`~pharmaml.chem.features.FEATURE_FAMILIES`
    vocabulary with ONE fixed registry model, so the board isolates the
    FEATURISATION effect the way the notebook's loop isolated the
    fingerprint effect.

    Parameters
    ----------
    smiles:
        SMILES strings, one per molecule (row ``i`` aligns with ``y[i]``
        positionally).
    y:
        Targets, positional alignment with ``smiles``.  Molecules the
        featuriser drops take their target row with them.
    task:
        ``'classification'`` or ``'regression'``.
    families:
        Feature families to benchmark; defaults to every family EXCEPT
        ``shape_3d``, ``mordred_3d`` and ``rism`` (all three perform
        per-molecule 3D work; the notebook's own loop covered 2D
        fingerprints only).
    model:
        Registry name of the benchmark model; defaults to
        ``lightgbm`` when installed (the notebook's own choice),
        otherwise ``ridge`` (regression) / ``logistic_regression``
        (classification) -- the fastest always-available twins.
    cv:
        Fold count (at least 2).
    n_jobs:
        Workers for ``cross_validate``.
    scoring:
        Primary metric; same defaults and fallbacks as
        :func:`compare_models` (ROC-AUC ovo for classification with
        balanced-accuracy fallback for proba-less estimators, negative
        RMSE for regression).
    on_family:
        Optional progress callback invoked after each family finishes
        (successfully or not) with the payload
        ``{'family': name, 'index': i, 'total': n}`` -- the GUI
        progress heartbeat.  It must never raise.  Returning exactly
        ``False`` requests a cooperative stop (``JobCancelled`` after the
        current family); any other return value continues the sweep.
    checkpoint_dir:
        Directory for durable per-family checkpoints (MASTER_PROMPT
        Part-3 §20).  When given, after EVERY completed family the
        board-so-far is written atomically (fsync + rename, SHA-256
        self-verified, rotated) to
        ``<checkpoint_dir>/<checkpoint_name>.step-NNNNNN.json``.  A
        run stopped by the ``on_family`` False contract leaves its
        finished families on disk; the NEXT call with the same
        signature resumes from the first unscored family instead of
        recomputing them.  Checkpoint WRITE failures degrade to log
        warnings -- they never kill the benchmark.
    checkpoint_name:
        The checkpoint stem inside ``checkpoint_dir`` (default
        ``family-benchmark``).
    resume:
        Reuse a valid matching checkpoint found in ``checkpoint_dir``
        (default True; ignored when ``checkpoint_dir`` is None).  The
        checkpoint's signature records the task, folds, metric,
        resolved model, family list and a digest of the SMILES; ANY
        mismatch -- different dataset, folds, scoring, model --
        discards the stale checkpoint and starts fresh, so a resumed
        board is only ever assembled from rows computed on exactly
        this request.

    Returns
    -------
    pandas.DataFrame
        One row per family with ``family``, ``n_features``,
        ``n_samples``, ``<metric>_mean``, ``<metric>_std``,
        ``fit_time_s`` and ``folds``, sorted by the primary metric
        (descending).  A family that fails to featurise or
        cross-validate keeps its row with a NaN score and sinks to the
        bottom instead of killing the board.  Only the metric columns
        are reproducible (``fit_time_s`` is wall-clock; a resumed row
        carries the ORIGINAL computation's stored fit time).

    Raises
    ------
    ModelError
        If ``task`` is invalid, ``cv < 2``, a family name is outside
        the feature vocabulary, ``model`` is unknown or task
        incompatible, ``scoring`` is not a scikit-learn scorer name, or
        the dataset has fewer aligned rows than ``cv`` folds — the
        last guard (the compare_models 27-A twin) keeps a doomed
        request from degrading into a 100%-NaN board where every
        family fails with the identical splitter error; a family that
        drops molecules below ``cv`` only AFTER featurisation (bad
        SMILES) keeps its NaN row instead, per the swallow contract
        below.

    Examples
    --------
    >>> from pharmaml.ml.training import benchmark_feature_families
    >>> smiles = ["CCO", "CCCCO", "CCCCCCO", "CCCCCCCCO",
    ...           "CC(=O)O", "CCC(=O)O", "CCCC(=O)O", "O=C(O)C1CCCO1"]
    >>> y = [2.0, 3.0, 4.0, 5.0, 2.5, 3.5, 4.5, 3.0]
    >>> board = benchmark_feature_families(smiles, y, task="regression",
    ...                                    families=("estate",), model="ridge", cv=2)
    >>> list(board.columns)
    ['family', 'n_features', 'n_samples', 'neg_root_mean_squared_error_mean', 'neg_root_mean_squared_error_std', 'fit_time_s', 'folds']
    >>> board["family"].tolist()
    ['estate']
    >>> int(board["n_features"].iloc[0]), int(board["n_samples"].iloc[0])
    (79, 8)
    """
    if task not in {"classification", "regression"}:
        raise ModelError(f"task must be 'classification' or 'regression', got {task!r}")
    if isinstance(cv, int) and cv < 2:
        raise ModelError(f"cv must be >= 2 folds, got {cv}")
    if isinstance(scoring, str) and scoring not in get_scorer_names():
        raise ModelError(
            f"Unknown scoring {scoring!r}; valid metric names are listed by "
            "sklearn.metrics.get_scorer_names() (e.g. 'roc_auc', "
            "'balanced_accuracy', 'neg_root_mean_squared_error')"
        )

    # Lazy imports keep this module's import path rdkit-free (the same
    # rule the features module holds for lightgbm/sklearn).
    from pharmaml.chem.features import FEATURE_FAMILIES, compute_feature_frame

    if families is None:
        # The notebook's own loop covered 2D fingerprints only; all
        # three 3D descriptor families stay opt-in for this benchmark.
        families = [
            name
            for name in FEATURE_FAMILIES
            if name not in {"shape_3d", "mordred_3d", "rism"}
        ]
    family_list = list(families)
    if not family_list:
        raise ModelError("families is empty -- pass at least one feature family name")
    unknown = sorted(set(family_list) - set(FEATURE_FAMILIES))
    if unknown:
        raise ModelError(
            f"unknown feature family {unknown[0]!r}; valid families are: "
            + ", ".join(FEATURE_FAMILIES)
        )

    if model is None:
        lightgbm_spec = MODEL_REGISTRY["lightgbm"]
        model = "lightgbm" if lightgbm_spec.available else (
            "ridge" if task == "regression" else "logistic_regression"
        )
        _LOG.info("benchmark_feature_families default model: %s", model)

    y_series = pd.Series(y) if not isinstance(y, pd.Series) else y.reset_index(drop=True)
    if len(smiles) != len(y_series):
        raise ModelError(
            f"smiles and y must be row-aligned (got {len(smiles)} SMILES "
            f"and {len(y_series)} targets)"
        )
    if isinstance(cv, int) and len(y_series) < cv:
        # cross_validate runs for every family here; with fewer aligned
        # rows than folds every single row would swallow the same raw
        # splitter error inside the per-family try/except below and
        # surface as an all-NaN board instead of an actionable message
        # (the compare_models 27-A guard, hoisted in 100x-150 -- the
        # audit caught the docstring promising this raise while the
        # swallow made it unreachable).
        raise ModelError(
            f"cv={cv} folds exceeds the number of aligned samples "
            f"(n_samples={len(y_series)}) -- no fold can be built; lower "
            "cv or supply more data"
        )

    encode = False  # every feature family emits numeric columns by contract
    pipeline = Pipeline(
        [
            (
                "prep",
                build_preprocessor(
                    encode_categorical=encode,
                    scale=resolve_model_name(model) not in NO_SCALE_MODELS,
                ),
            ),
            ("est", build_model(model, task)),  # unknown/task-mismatch -> ModelError
        ]
    )
    metric = scoring or _select_scorer(pipeline, task)

    # (round 229, Part-3 §20) durable per-family checkpoints: after
    # every completed family the board-so-far lands atomically in
    # checkpoint_dir; a later call with the same signature resumes at
    # the first unscored family instead of recomputing.  Resume is
    # consecutive-from-the-front: any gap between the stored rows and
    # the requested family list stops the reuse there, and the fresh
    # loop recomputes the rest -- a resumed board is never silently
    # missing a family.
    manager = None
    signature: dict[str, Any] | None = None
    if checkpoint_dir is not None:
        from pharmaml.utils.checkpoints import CheckpointManager

        manager = CheckpointManager(checkpoint_dir, checkpoint_name)
        signature = {
            "task": task,
            "cv": cv,
            "metric": metric,
            "model": resolve_model_name(model),
            "families": family_list,
            "smiles_sha1": hashlib.sha1(
                "\n".join(str(item) for item in smiles).encode("utf-8")
            ).hexdigest(),
        }

    rows: list[dict[str, Any]] = []
    start_position = 1
    if manager is not None and resume:
        info = manager.latest()
        if info is not None and info.state.get("signature") == signature:
            stored = {
                str(row.get("family")): row for row in info.state.get("rows", [])
            }
            while (
                start_position <= len(family_list)
                and family_list[start_position - 1] in stored
            ):
                rows.append(stored[family_list[start_position - 1]])
                start_position += 1
            if start_position > 1:
                _LOG.info(
                    "family benchmark resumed: %d/%d families reused from "
                    "checkpoint %s",
                    start_position - 1,
                    len(family_list),
                    info.path.name,
                )
        elif info is not None:
            _LOG.info(
                "family benchmark checkpoint %s does not match this request "
                "(dataset or settings changed) -- starting fresh",
                info.path.name,
            )

    # enumerate's ``start=`` only offsets the counter -- it does NOT
    # skip elements; the resume slice must cut the already-scored
    # families out of the list itself, or the loop would recompute the
    # reused rows AND save them again at shifted steps (the bug the
    # round-229 smoke caught in minutes).
    for position, family in enumerate(
        family_list[start_position - 1 :], start=start_position
    ):
        try:
            frame, _report = compute_feature_frame(smiles, families=(family,))
            aligned_y = y_series.iloc[list(frame.index)]
            if len(aligned_y) < cv:
                raise ModelError(
                    f"cv={cv} folds exceeds the number of aligned samples "
                    f"(n_samples={len(aligned_y)}) for family {family!r}"
                )
            with parallel_backend_context():
                result = cross_validate(
                    pipeline, frame.to_numpy(), aligned_y.to_numpy(),
                    cv=cv, scoring=metric, n_jobs=n_jobs,
                )
            scores = result["test_score"]
            if np.isnan(scores).any():
                _LOG.warning(
                    "Family %s produced NaN CV scores for metric %r "
                    "(degenerate folds); keeping the row as NaN",
                    family, metric,
                )
            rows.append(
                {
                    "family": family,
                    "n_features": int(frame.shape[1]),
                    "n_samples": int(frame.shape[0]),
                    f"{metric}_mean": float(np.mean(scores)),
                    f"{metric}_std": float(np.std(scores)),
                    "fit_time_s": float(np.mean(result["fit_time"])),
                    "folds": cv,
                }
            )
        except Exception as exc:  # noqa: BLE001 — keep the board alive on failures
            _LOG.warning("Family %s failed during benchmarking: %s", family, exc)
            rows.append({"family": family, f"{metric}_mean": np.nan, "folds": cv})
        # (round 229, Part-3 §20) checkpoint AFTER every completed row
        # (success or NaN-swallowed failure), BEFORE the stop check --
        # so a cancelled run keeps everything it actually finished.
        # A write failure must never destroy the benchmark (a 40-minute
        # family sweep losing its board to a full disk would be the
        # real bug): degrade to a warning and keep computing.
        if manager is not None and signature is not None:
            try:
                manager.save(
                    step=position,
                    total=len(family_list),
                    state={"signature": signature, "rows": rows},
                    note=f"family {family!r} scored",
                )
            except Exception as save_exc:  # noqa: BLE001 -- checkpoint is best-effort
                _LOG.warning(
                    "family benchmark checkpoint write failed at %d/%d "
                    "(the run continues without it): %s",
                    position,
                    len(family_list),
                    save_exc,
                )
        # (round 205) inside the guard: the same cooperative-stop
        # contract as the compare leaderboard: False halts the family
        # sweep after this row.
        if on_family is not None and on_family(
            {"family": family, "index": position, "total": len(family_list)}
        ) is False:
            raise JobCancelled(
                f"family benchmark cancelled after {position}/{len(family_list)} "
                "families -- stopped at a checkpoint by the caller"
            )

    board = pd.DataFrame(rows)
    column = f"{metric}_mean"
    return board.sort_values(column, ascending=False).reset_index(drop=True)
