"""The ONE ML resource-control policy (part23 §1.2).

The user-reported ``TerminatedWorkerError`` mechanism, closed at the
source: the API defaulted ``n_jobs`` to 1 while the estimator
FACTORIES hardcoded ``n_jobs=-1`` (RandomForest / ExtraTrees /
XGBoost / LightGBM; CatBoost's own ``thread_count`` default is every
core).  A sequential outer GridSearchCV still let every fold's
estimator spawn an all-core worker pool, the native BLAS/OpenMP pools
stacked on top, and the oversubscribed executor killed workers.

This module is the single policy every layer rides:

* :func:`resolve_training_parallelism` — the memory-aware worker
  count (moved from the route's private ``_effective_n_jobs`` so the
  library and the API can never drift apart; the route's advisory
  response shape is preserved verbatim).  The estimate is the
  documented conservative floor: the feature matrix is pickled once
  per worker (``workers + 1`` copies) and each fold fits a full
  pipeline, so 4x the matrix bytes per worker lane is the honest
  floor — and the clamp reduces CONCURRENCY, never rows, folds, or
  the hyperparameter search space.
* :func:`apply_internal_parallelism` — sets the family's OWN worker
  parameter (``n_jobs`` for the sklearn/xgb/lgbm families,
  ``thread_count`` for CatBoost) from the resolved effective count;
  an explicit user pin always wins.
* :func:`native_thread_limit` — the threadpoolctl budget so one
  training task cannot stack unbounded native pools: the per-worker
  BLAS/OpenMP thread count shrinks as the worker count grows.

Sequential-by-default everywhere: the factories answer 1, the
library's ``train_model`` defaults to 1, and the API keeps its
documented default of 1.  ``-1`` (all cores) remains a legitimate
explicit user choice — resolved to the real core count for the
memory math, passed through only when the estimate fits, and always
reported as the number actually used.
"""

from __future__ import annotations

import contextlib
import sys
from collections.abc import Iterator
from typing import Any

import pandas as pd

#: registry name -> the estimator-internal parallelism parameter this
#: family exposes.  The audit table: a family here has an internal
#: worker pool whose default must be safe-sequential (1) at the
#: factory; a family absent here has no internal pool by construction
#: (the exhaustive factory test pins membership).
INTERNAL_PARALLELISM_PARAM: dict[str, str] = {
    "random_forest": "n_jobs",
    "extra_trees": "n_jobs",
    "xgboost": "n_jobs",
    "lightgbm": "n_jobs",
    "catboost": "thread_count",
}

#: the documented per-worker working-set factor over the raw feature
#: matrix bytes: the pickled frame copy + the fitted pipeline buffers
#: (imputer + scaler + the estimator's own allocations) — the honest
#: floor, not hype (the route's own comment, preserved).
PER_WORKER_FACTOR = 4

#: the fraction of available memory a training estimate may occupy
#: before the clamp engages.
_MEMORY_HEADROOM = 0.75

#: the last native-thread limit the training path applied (the honest
#: reporter the tests pin — a module-level fact, never a fabrication).
_LAST_NATIVE_LIMIT: int | None = None


def _virtual_memory_available() -> int | None:
    """Available RAM in bytes, or ``None`` when neither probe is usable
    (the honest unclamped degradation — the caller's advisory names the
    missing instrument).

    psutil is the primary probe; when it is absent, the stdlib
    cgroup/``/proc/meminfo`` probe in
    :func:`pharmaml.utils.resources.available_memory_bytes` supplies the
    memory-aware clamp instead of silently disabling it.
    """
    try:
        import psutil
    except ImportError:
        try:
            from pharmaml.utils.resources import available_memory_bytes
        except ImportError:
            return None
        return available_memory_bytes()
    return int(psutil.virtual_memory().available)


def _matrix_bytes(X: pd.DataFrame | Any) -> int:
    if isinstance(X, pd.DataFrame):
        return int(X.memory_usage(deep=True).sum())
    sparse = getattr(X, "format", None)  # scipy.sparse matrices/csr_matrix
    if sparse is not None and hasattr(X, "data"):
        parts = [X.data.nbytes]
        for attr in ("indices", "indptr"):
            value = getattr(X, attr, None)
            if value is not None:
                parts.append(value.nbytes)
        return int(sum(parts))
    return int(getattr(X, "nbytes", 0))


def _matrix_kind(X: pd.DataFrame | Any) -> str:
    """``'sparse'`` for scipy.sparse containers, ``'dense'`` otherwise."""
    return "sparse" if getattr(X, "format", None) is not None else "dense"


def _matrix_dtype(X: pd.DataFrame | Any) -> str | None:
    """The primary dtype of the feature matrix (honestly ``None`` when
    no single dtype describes it)."""
    dtype = getattr(X, "dtype", None)
    if dtype is not None:
        return str(dtype)
    if isinstance(X, pd.DataFrame):
        dtypes = {str(dt) for dt in X.dtypes}
        if len(dtypes) == 1:
            return dtypes.pop()
    return None


def resolve_training_parallelism(
    requested: int,
    X: pd.DataFrame | Any,
    *,
    cv: int = 1,
) -> tuple[int, dict[str, Any]]:
    """Resolve the effective worker count for one training task.

    Returns ``(effective_n_jobs, advisory)`` where the advisory is the
    route-compatible report (``requested`` / ``executed`` / ``reason``
    / ``estimated_bytes`` / ``available_bytes``) — the clamp is never
    silent.  ``-1`` passes through VERBATIM on the comfortable-memory
    path (the documented passthrough clause); the ``executed`` field
    always reports the real resolved count.
    """
    workers = 1 if requested == 0 else requested
    est_workers = workers
    import os

    if requested == -1:
        est_workers = os.cpu_count() or 1
    matrix = _matrix_bytes(X)
    advisory: dict[str, Any] = {
        "requested": requested,
        "executed": est_workers,
        "reason": None,
        "estimated_bytes": None,
        "available_bytes": None,
        # part25 Phase 2 item 13 — the resource facts of THIS task:
        # the core count, the matrix footprint/kind/dtype, and the
        # fold count the memory estimate used (never a reason to
        # reduce folds).
        "cpu_cores": os.cpu_count() or 1,
        "matrix_bytes": matrix,
        "matrix_kind": _matrix_kind(X),
        "matrix_dtype": _matrix_dtype(X),
        "folds": max(1, int(cv)),
    }
    available = _virtual_memory_available()
    if available is None:
        advisory["reason"] = (
            "psutil unavailable -- parallelism unclamped (best-effort)"
        )
        return workers, advisory
    advisory["available_bytes"] = available
    # CV folds multiply the pipeline buffers inside each worker lane
    # (the folds run concurrently under joblib); the fold factor is
    # part of the estimate, never a reason to reduce folds.
    fold_factor = max(1, int(cv))
    per_worker = matrix * PER_WORKER_FACTOR * fold_factor
    estimated = per_worker * (est_workers + 1)
    advisory["estimated_bytes"] = estimated
    if estimated <= int(available * _MEMORY_HEADROOM):
        return workers, advisory
    # reduce concurrency (never the science): drop workers until the
    # estimate fits, floor at 1 — sequential execution always fits if
    # the matrix itself does.
    clamped = est_workers
    while clamped > 1:
        candidate = per_worker * (clamped + 1)
        if candidate <= int(available * _MEMORY_HEADROOM):
            break
        clamped -= 1
    advisory["executed"] = clamped
    advisory["reason"] = (
        f"memory-aware clamp: estimated {estimated:,} bytes over "
        f"{int(available * _MEMORY_HEADROOM):,} budget; reduced "
        f"workers {est_workers} -> {clamped} (concurrency reduced, "
        "never rows/folds/search space)"
    )
    if requested == -1:
        # -1 was the request; the clamp resolves it to a real count
        return clamped, advisory
    return clamped, advisory


def apply_internal_parallelism(
    model_name: str,
    model_params: dict[str, Any] | None,
    n_jobs: int,
) -> tuple[dict[str, Any], str | None]:
    """Set the family's internal worker parameter from the resolved
    effective count.

    ``model_params`` is the caller's pinned parameter dict (or
    ``None``); an explicit pin of the family's internal parameter
    ALWAYS wins (returned untouched).  Returns the merged params plus
    the parameter name that was applied (``None`` for families
    without an internal pool).
    """
    param = INTERNAL_PARALLELISM_PARAM.get(model_name)
    if param is None:
        return (dict(model_params) if model_params else {}), None
    merged = dict(model_params) if model_params else {}
    if param in merged:
        return merged, param  # the user's pin wins, untouched
    # n_jobs=-1 is itself a legitimate estimator value ("all cores")
    # — pass the RESOLVED count through verbatim
    merged[param] = n_jobs
    return merged, param


def native_thread_limit(n_jobs: int) -> int:
    """The threadpoolctl budget for one training task: the per-worker
    native (BLAS/OpenMP) thread count shrinks as the worker count
    grows so the layers cannot oversubscribe the machine.  Sequential
    execution gets the full core budget (one fit may still use BLAS
    parallelism); ``W`` workers get ``cores // W`` native threads
    each (floor 1)."""
    import os

    cores = os.cpu_count() or 1
    workers = 1 if n_jobs in (0, 1) else (n_jobs if n_jobs > 0 else cores)
    if workers <= 1:
        return cores
    return max(1, cores // workers)


def last_native_thread_limit() -> int | None:
    """The last limit the training path actually applied (the honest
    module-level reporter; ``None`` before the first fit)."""
    return _LAST_NATIVE_LIMIT


def is_frozen_executable() -> bool:
    """True when this process runs inside a frozen executable
    (PyInstaller sets ``sys.frozen``)."""
    return bool(getattr(sys, "frozen", False))


@contextlib.contextmanager
def parallel_backend_context() -> Iterator[None]:
    """The joblib backend every ML parallel lane runs under.

    Root cause of the packaged-app ``n_jobs > 1`` failures: joblib's
    default ``loky`` backend is NOT supported inside frozen
    executables (PyInstaller).  loky re-spawns ``sys.executable`` with
    its own worker protocol, which the frozen bootloader cannot
    dispatch, so GridSearchCV / cross_validate workers die as soon as
    ``n_jobs > 1`` (TerminatedWorkerError / BrokenProcessPool).  At
    ``n_jobs=1`` no worker spawns, so the defect stays invisible.

    In a frozen build the ML lanes therefore run on the supported
    in-process ``threading`` backend (the same backend the chemistry
    feature factory already uses).  A normal Python process keeps
    joblib's default loky backend unchanged.
    """
    if not is_frozen_executable():
        with contextlib.nullcontext():
            yield
        return
    try:
        from joblib import parallel_backend
    except ImportError:  # pragma: no cover -- joblib ships with sklearn
        yield
        return
    with parallel_backend("threading"):
        yield
