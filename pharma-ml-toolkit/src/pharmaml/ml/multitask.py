"""Multi-task learning with an explicit missing-label mask contract.

A multi-task (multi-label) table holds ONE feature block and several
task columns whose labels are sparsely observed: compounds have an
IC50 for target A, a binary toxicity flag for endpoint B, and no
measurement at all for task C.  Filling those gaps silently is the
failure mode this module exists to prevent.

The mask contract is explicit and reported:

* a label is **present** when the cell parses to a finite number;
* ``None``, blank text, non-numeric text, ``NaN`` and non-finite values
  are **missing** (never imputed, never guessed);
* :func:`label_mask` returns the boolean ``(n_rows, n_tasks)`` mask;
* :func:`label_mask_summary` reports, per task, the labelled and
  missing counts plus the complete/any/none row counts.

Training (:func:`train_multitask`) fits one clone per task on THAT
task's own labelled training rows only, inside a pipeline whose median
imputation and scaling are fit on those rows.  Missing labels in one
task never remove rows from another task.  Every task is typed
(``regression`` or ``classification``) and scored per task on its own
labelled test rows -- regression: R2 / RMSE / MAE; classification:
ROC-AUC / accuracy / F1.  A task with no labelled test row reports
``None`` metrics rather than a fabricated number.

This is a pure scikit-learn engine module (no API route, no UI); it
never claims a shared trunk or cross-task information sharing -- the
per-task fits are independent by construction.  Offline-first, no
learned endpoint model and no experimental fact is assumed.

Examples
--------
>>> import pandas as pd
>>> from pharmaml.ml.multitask import label_mask_summary, train_multitask
>>> frame = pd.DataFrame({
...     "x1": [0.0, 1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0],
...     "x2": [1.0, 0.0, 1.0, 0.0, 1.0, 0.0, 1.0, 0.0],
...     "tox": [1.0, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5, 5.0],
...     "sol": [0.1, 0.2, None, 0.4, 0.5, 0.6, 0.7, 0.8],
... })
>>> summary = label_mask_summary(frame, ["tox", "sol"])
>>> summary["per_task"][1]["n_missing"]
1
>>> result = train_multitask(
...     frame, ["x1", "x2"], ["tox", "sol"], test_size=0.25, random_state=0
... )
>>> result["schema"]
'pharmaml-multitask/1'
>>> result["per_task"][0]["metrics"]["mae"] >= 0.0
True
"""

from __future__ import annotations

import math
from collections.abc import Mapping, Sequence
from typing import Any

import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics import (
    accuracy_score,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    r2_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

from pharmaml.exceptions import DataValidationError

__all__ = [
    "MULTITASK_METRICS",
    "MULTITASK_SCHEMA",
    "TASK_TYPES",
    "label_mask",
    "label_mask_summary",
    "multitask_registry_payload",
    "train_multitask",
]

#: Schema tag carried by every answer from this module.
MULTITASK_SCHEMA = "pharmaml-multitask/1"

#: The two supported task families.
TASK_TYPES = ("regression", "classification")

#: Per-task metric names reported for each task family.
MULTITASK_METRICS: dict[str, tuple[str, ...]] = {
    "regression": ("r2", "rmse", "mae"),
    "classification": ("roc_auc", "accuracy", "f1"),
}

_NOTES = (
    (
        "a label is present only when the cell parses to a finite number; "
        "None, blank text, non-numeric text, NaN and non-finite values are "
        "missing and are never imputed or guessed"
    ),
    (
        "each task is fit on its own labelled training rows only; missing "
        "labels in one task never remove rows from another task"
    ),
    (
        "feature median imputation and scaling are fit on each task's "
        "labelled training rows and applied to its test rows"
    ),
    (
        "metrics are computed per task on that task's own labelled test rows; "
        "a task with no labelled test row reports None, never a number"
    ),
    (
        "the per-task fits are independent -- no shared trunk and no "
        "cross-task label transfer is claimed"
    ),
)


def _check_task_columns(task_columns: Sequence[str]) -> list[str]:
    cols = [str(c) for c in task_columns]
    if not cols:
        raise DataValidationError("multitask: task_columns must not be empty")
    if len(set(cols)) != len(cols):
        raise DataValidationError("multitask: task columns must be unique")
    return cols


def label_mask(frame: pd.DataFrame, task_columns: Sequence[str]) -> np.ndarray:
    """Return the boolean ``(n_rows, n_tasks)`` label mask (True = present).

    Raises :class:`DataValidationError` when the frame is not a
    non-empty DataFrame or a task column is absent.
    """
    if not isinstance(frame, pd.DataFrame):
        raise DataValidationError(
            f"multitask: expected a pandas DataFrame (got {type(frame).__name__})"
        )
    if frame.empty:
        raise DataValidationError("multitask: the frame has no rows")
    cols = _check_task_columns(task_columns)
    missing = [c for c in cols if c not in frame.columns]
    if missing:
        raise DataValidationError(
            f"multitask: task columns not in the dataset: {missing}"
        )
    values = frame[cols].apply(pd.to_numeric, errors="coerce").to_numpy(dtype=float)
    return np.isfinite(values)


def label_mask_summary(
    frame: pd.DataFrame, task_columns: Sequence[str]
) -> dict[str, Any]:
    """Report the present/missing label counts per task and per row."""
    cols = _check_task_columns(task_columns)
    mask = label_mask(frame, cols)
    n_rows = int(mask.shape[0])
    per_task = []
    for j, task in enumerate(cols):
        n_labeled = int(mask[:, j].sum())
        per_task.append(
            {
                "task": task,
                "n_labeled": n_labeled,
                "n_missing": n_rows - n_labeled,
                "label_rate": round(n_labeled / n_rows, 4),
            }
        )
    n_per_row = mask.sum(axis=1)
    return {
        "schema": MULTITASK_SCHEMA,
        "n_rows": n_rows,
        "n_tasks": len(cols),
        "n_labeled_total": int(mask.sum()),
        "n_missing_total": int(n_rows * len(cols) - mask.sum()),
        "n_rows_complete": int((n_per_row == len(cols)).sum()),
        "n_rows_any": int((n_per_row > 0).sum()),
        "n_rows_none": int((n_per_row == 0).sum()),
        "per_task": per_task,
    }


def _resolve_task_types(
    task_columns: list[str],
    task_types: Mapping[str, str] | None,
) -> dict[str, str]:
    resolved = {task: "regression" for task in task_columns}
    if task_types is None:
        return resolved
    unknown = [k for k in task_types if str(k) not in resolved]
    if unknown:
        raise DataValidationError(
            f"multitask: task_types names unknown task column(s): {unknown}"
        )
    for key, value in task_types.items():
        if value not in TASK_TYPES:
            raise DataValidationError(
                f"multitask: task {str(key)!r} has unknown task type {value!r} "
                f"(expected one of {list(TASK_TYPES)})"
            )
        resolved[str(key)] = value
    return resolved


def _default_estimator(task_type: str, random_state: int) -> Any:
    if task_type == "classification":
        return LogisticRegression(max_iter=1000, random_state=random_state)
    return Ridge(alpha=1.0, random_state=random_state)


def _regression_metrics(actual: np.ndarray, predicted: np.ndarray) -> dict[str, Any]:
    out: dict[str, Any] = {"r2": None, "rmse": None, "mae": None}
    if actual.size == 0:
        return out
    out["rmse"] = float(math.sqrt(mean_squared_error(actual, predicted)))
    out["mae"] = float(mean_absolute_error(actual, predicted))
    if actual.size >= 2:
        out["r2"] = float(r2_score(actual, predicted))
    return out


def _roc_auc_or_none(
    model: Any, X_test: np.ndarray, y_true: np.ndarray
) -> float | None:
    if np.unique(y_true).size < 2:
        return None
    try:
        if hasattr(model, "predict_proba"):
            score = model.predict_proba(X_test)[:, 1]
        else:
            score = model.decision_function(X_test)
        return float(roc_auc_score(y_true, score))
    except (AttributeError, IndexError, ValueError):
        return None


def _classification_metrics(
    model: Any,
    X_test: np.ndarray,
    actual: np.ndarray,
    predicted: np.ndarray,
) -> dict[str, Any]:
    out: dict[str, Any] = {"roc_auc": None, "accuracy": None, "f1": None}
    if actual.size == 0:
        return out
    out["accuracy"] = float(accuracy_score(actual, predicted))
    out["f1"] = float(f1_score(actual, predicted, average="weighted", zero_division=0))
    out["roc_auc"] = _roc_auc_or_none(model, X_test, actual)
    return out


def train_multitask(
    frame: pd.DataFrame,
    feature_columns: Sequence[str],
    task_columns: Sequence[str],
    task_types: Mapping[str, str] | None = None,
    base_estimator: Any = None,
    test_size: float = 0.25,
    random_state: int = 42,
) -> dict[str, Any]:
    """Fit one masked model per task and score each task on its own labels.

    ``task_types`` maps a task column to ``"regression"`` or
    ``"classification"``; omitted tasks default to ``"regression"``.
    ``base_estimator`` replaces the default per-task estimator (Ridge /
    LogisticRegression) and is cloned per task.  Returns a JSON-safe
    result dict with the mask summary, split record and per-task
    metrics.  Every contract violation raises
    :class:`DataValidationError` with the offending column or task named.
    """
    if not isinstance(frame, pd.DataFrame):
        raise DataValidationError(
            f"multitask: expected a pandas DataFrame (got {type(frame).__name__})"
        )
    if frame.empty:
        raise DataValidationError("multitask: the frame has no rows")
    tasks = _check_task_columns(task_columns)
    if len(tasks) < 2:
        raise DataValidationError(
            "multitask: at least two task columns are required "
            f"(got {len(tasks)})"
        )
    features = [str(c) for c in feature_columns]
    if not features:
        raise DataValidationError("multitask: feature_columns must not be empty")
    if len(set(features)) != len(features):
        raise DataValidationError("multitask: feature columns must be unique")
    unknown = [
        c for c in [*features, *tasks] if c not in set(map(str, frame.columns))
    ]
    if unknown:
        raise DataValidationError(f"columns not in the dataset: {unknown}")
    if not isinstance(test_size, (int, float)) or not 0.0 < float(test_size) < 1.0:
        raise DataValidationError("multitask: test_size must be in (0, 1)")
    if isinstance(random_state, bool) or not isinstance(random_state, int):
        raise DataValidationError("multitask: random_state must be an integer")
    resolved_types = _resolve_task_types(tasks, task_types)

    X_raw = frame[features].apply(pd.to_numeric, errors="coerce")
    for c in features:
        added_na = int(X_raw[c].isna().sum()) - int(frame[c].isna().sum())
        if added_na > 0:
            raise DataValidationError(f"non-numeric feature column: {c}")
    if X_raw.isna().all(axis=None):
        raise DataValidationError("multitask: feature columns have no numeric value")
    Y_all = frame[tasks].apply(pd.to_numeric, errors="coerce").to_numpy(dtype=float)
    if not np.isfinite(Y_all).any():
        raise DataValidationError(
            "multitask: no task column has any labelled (finite numeric) value"
        )

    rows = np.arange(len(frame))
    train_idx, test_idx = train_test_split(
        rows, test_size=float(test_size), random_state=random_state
    )
    per_task: list[dict[str, Any]] = []
    for j, task in enumerate(tasks):
        task_type = resolved_types[task]
        y = Y_all[:, j]
        y_train_all = y[train_idx]
        y_test_all = y[test_idx]
        train_mask = np.isfinite(y_train_all)
        test_mask = np.isfinite(y_test_all)
        n_train_labeled = int(train_mask.sum())
        n_test_labeled = int(test_mask.sum())
        if n_train_labeled == 0:
            raise DataValidationError(
                f"multitask: task {task!r} has no labelled training row"
            )
        if base_estimator is not None:
            estimator = clone(base_estimator)
        else:
            estimator = _default_estimator(task_type, random_state)
        pipeline = Pipeline(
            [
                ("impute", SimpleImputer(strategy="median")),
                ("scale", StandardScaler()),
                ("model", estimator),
            ]
        )
        X_fit = X_raw.to_numpy(dtype=float)[train_idx][train_mask]
        X_test = X_raw.to_numpy(dtype=float)[test_idx]
        y_fit = y_train_all[train_mask]
        if task_type == "classification":
            if not np.all(np.isclose(y_fit, np.round(y_fit))):
                raise DataValidationError(
                    f"multitask: classification task {task!r} labels must be "
                    "integer class codes"
                )
            y_fit = np.round(y_fit).astype(int)
            classes = np.unique(y_fit)
            if classes.size < 2:
                raise DataValidationError(
                    f"multitask: classification task {task!r} needs at least "
                    f"two classes in its labelled training rows (got "
                    f"{classes.tolist()})"
                )
            pipeline.fit(X_fit, y_fit)
        else:
            pipeline.fit(X_fit, y_fit)

        if n_test_labeled == 0:
            metrics: dict[str, Any] = {
                name: None for name in MULTITASK_METRICS[task_type]
            }
        else:
            predicted_all = pipeline.predict(X_test)
            X_scored = X_test[test_mask]
            y_scored = y_test_all[test_mask]
            predicted = predicted_all[test_mask]
            if task_type == "classification":
                metrics = _classification_metrics(
                    pipeline,
                    X_scored,
                    np.round(y_scored).astype(int),
                    np.round(predicted).astype(int),
                )
            else:
                metrics = _regression_metrics(
                    y_scored, np.asarray(predicted, dtype=float)
                )
        per_task.append(
            {
                "task": task,
                "task_type": task_type,
                "model": type(estimator).__name__,
                "n_train_labeled": n_train_labeled,
                "n_train_missing": len(train_idx) - n_train_labeled,
                "n_test_labeled": n_test_labeled,
                "n_test_missing": len(test_idx) - n_test_labeled,
                "metrics": metrics,
            }
        )

    return {
        "schema": MULTITASK_SCHEMA,
        "features": features,
        "tasks": tasks,
        "task_types": resolved_types,
        "n_rows": len(frame),
        "split": {
            "test_size": float(test_size),
            "random_state": random_state,
            "n_rows_train": int(train_idx.size),
            "n_rows_test": int(test_idx.size),
        },
        "mask": label_mask_summary(frame, tasks),
        "per_task": per_task,
        "notes": list(_NOTES),
    }


def multitask_registry_payload() -> dict[str, Any]:
    """The vocabulary: task types, metric names and the mask contract."""
    return {
        "schema": MULTITASK_SCHEMA,
        "task_types": list(TASK_TYPES),
        "metrics": {k: list(v) for k, v in MULTITASK_METRICS.items()},
        "mask_contract": (
            "a label is present only when the cell parses to a finite "
            "number; None, blank or non-numeric text, NaN and non-finite "
            "values are missing and are never imputed or guessed"
        ),
        "notes": list(_NOTES),
    }
