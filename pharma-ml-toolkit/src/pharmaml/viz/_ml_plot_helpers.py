"""Shared private helpers for the ml_plots family modules.

The r466 ml_plots split moved the 4,532-line monolith into four family
modules (eval / shap / domain / optim); the thirteen private helpers that
cross family lines live here so each family imports them without
circularity (ml_plots.py stays the compatibility hub re-exporting all
55 names).
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from typing import Any

import numpy as np
import pandas as pd

from pharmaml.exceptions import DataValidationError
from pharmaml.logger import get_logger

_LOG = get_logger(__name__)


def _check_top_n(top_n: int | None) -> None:
    """Typed guard for the shared ``top_n`` contract.

    Mirrors ``docking_plots._check_top_n``: ``None`` -> all rows, a
    positive integer -> that many rows, anything else (``0``/negative/
    non-int/bool) raises.  Pre-fix ``plot_feature_importance`` read
    ``top_n=0`` as "empty figure" and ``-1`` as "all but one" while
    ``plot_top_ligands`` read both as "all rows" (100x-41-B).
    """
    if top_n is not None and (
        isinstance(top_n, bool) or not isinstance(top_n, (int, np.integer)) or top_n < 1
    ):
        raise DataValidationError(
            f"top_n must be a positive integer or None, got {top_n!r}"
        )


def _unwrap_confusion(confusion, labels: list[Any] | None):
    """Accept a raw matrix, a ``ClassificationReport`` or a ``Dataset``."""
    if hasattr(confusion, "confusion") and hasattr(confusion, "labels"):
        # ClassificationReport
        return np.asarray(confusion.confusion), list(confusion.labels)
    matrix = np.asarray(confusion)
    if matrix.ndim != 2 or matrix.shape[0] != matrix.shape[1]:
        raise DataValidationError(
            f"confusion matrix must be square, got shape {matrix.shape}"
        )
    if labels is None:
        labels = [str(i) for i in range(matrix.shape[0])]
    if len(labels) != matrix.shape[0]:
        raise DataValidationError(
            f"{len(labels)} labels do not match a {matrix.shape[0]}x{matrix.shape[0]} matrix"
        )
    return matrix, list(labels)


def _normalise_history(history: Any) -> pd.DataFrame:
    """Coerce a training ``history`` into a DataFrame (typed errors).

    Accepts the per-epoch record list any :mod:`pharmaml.ml.neural`
    estimator leaves on ``history_`` (``{'epoch', 'train_loss',
    'val_loss'}`` dicts -- ``val_loss`` may be ``None``), or an
    equivalent pandas DataFrame; a missing ``val_loss`` column is added
    as all-``NaN`` so downstream code has one shape to handle.
    """
    if isinstance(history, pd.DataFrame):
        frame = history
    else:
        try:
            # dict(record) also raises ValueError on plain strings ("ab"),
            # which are iterable but not per-epoch records -- catch both.
            records = [dict(record) for record in history]
        except (TypeError, ValueError) as exc:
            raise DataValidationError(
                f"history must be a list of per-epoch records or a DataFrame, "
                f"got {type(history).__name__}"
            ) from exc
        frame = pd.DataFrame.from_records(records)
    if frame.empty:
        raise DataValidationError(
            "history is empty -- pass the fitted estimator's history_ "
            "(any DeepMLP*/ResidualMLP* fit leaves it on the estimator)"
        )
    missing = [
        column for column in ("epoch", "train_loss") if column not in frame.columns
    ]
    if missing:
        raise DataValidationError(
            f"history is missing column(s) {missing} -- expected records with "
            "epoch, train_loss and optionally val_loss"
        )
    if "val_loss" not in frame.columns:
        frame = frame.assign(val_loss=np.nan)
    return frame


def _require_numeric_metric(frame: pd.DataFrame, column: str) -> None:
    """Reject non-numeric cells in a leaderboard metric column, typed.

    NaN cells stay legal — ``compare_models`` keeps failed models as
    NaN rows.  A string cell used to leak a raw ``TypeError`` from
    ``sort_values`` (mixed '<' comparison) or a raw ``ValueError`` from
    ``to_numpy(dtype=float)`` (100x-41-B corner).
    """
    values = frame[column]
    numeric = pd.to_numeric(values, errors="coerce")
    bad = values.notna() & numeric.isna()
    if bad.any():
        offenders = ", ".join(
            f"{frame.loc[idx, 'model']}: {values.loc[idx]!r}"
            for idx in frame.index[bad][:5]
        )
        raise DataValidationError(
            f"column {column!r} contains non-numeric value(s) ({offenders}); "
            "model-comparison metrics must be numeric"
        )


def _extract_importances(model_or_mapping, feature_names: list[str] | None):
    """Normalise ``model`` / ``{name: value}`` inputs into (names, values)."""
    if isinstance(model_or_mapping, Mapping):
        names = [str(key) for key in model_or_mapping]
        values = np.asarray(list(model_or_mapping.values()), dtype=float)
        return names, values

    estimator = model_or_mapping
    if hasattr(estimator, "named_steps"):  # sklearn Pipeline
        for step in reversed(list(estimator.named_steps.values())):
            if hasattr(step, "feature_importances_") or hasattr(step, "coef_"):
                estimator = step
                break
    if hasattr(estimator, "feature_importances_"):
        values = np.asarray(estimator.feature_importances_, dtype=float)
    elif hasattr(estimator, "coef_"):
        coef = np.asarray(estimator.coef_, dtype=float)
        values = np.abs(coef).max(axis=0) if coef.ndim > 1 else np.abs(coef)
    else:
        raise DataValidationError(
            "could not extract feature importances: pass a tree/linear model, "
            "a Pipeline containing one, or an explicit {feature: importance} mapping"
        )

    # A Pipeline's preprocessing steps (impute/scale/one-hot) know the
    # transformed feature names — use them so one-hot expanded columns
    # stay readable instead of "x0, x1, ...".
    if (
        feature_names is None
        and hasattr(model_or_mapping, "named_steps")
        and len(model_or_mapping.named_steps) > 1
    ):
        try:
            expanded = list(model_or_mapping[:-1].get_feature_names_out())
        except Exception:  # noqa: BLE001 — capability probe; transformers vary
            expanded = []
        if expanded and len(expanded) == len(values):
            feature_names = expanded
    if feature_names is None:
        feature_names = [f"x{i}" for i in range(len(values))]
    if len(feature_names) != len(values):
        raise DataValidationError(
            f"{len(feature_names)} feature names for {len(values)} importance values"
        )
    return [str(name) for name in feature_names], values


def _extract_permutation(importance: Any) -> tuple[list[str], np.ndarray, np.ndarray]:
    """Names / means / stds out of a record or its ``as_frame`` twin.

    Accepts the :class:`~pharmaml.ml.evaluation.PermutationImportance`
    record (attribute access), any object with the same three
    attributes, or the DataFrame the record's ``as_frame`` returns
    (``feature`` / ``importance_mean`` / ``importance_std`` columns).
    """
    names: Any = None
    means: Any = None
    stds: Any = None
    if isinstance(importance, pd.DataFrame):
        missing = [
            column
            for column in ("feature", "importance_mean", "importance_std")
            if column not in importance.columns
        ]
        if missing:
            raise DataValidationError(
                "permutation frame must carry the columns feature / "
                "importance_mean / importance_std (missing: "
                + ", ".join(missing)
                + ") -- pass the PermutationImportance record or its "
                "as_frame() output"
            )
        names = importance["feature"].tolist()
        means = importance["importance_mean"].to_numpy(dtype=float)
        stds = importance["importance_std"].to_numpy(dtype=float)
    else:
        names = getattr(importance, "names", None)
        means = getattr(importance, "means", None)
        stds = getattr(importance, "stds", None)
    if names is None or means is None or stds is None:
        raise DataValidationError(
            "importance must be a PermutationImportance record (names/"
            "means/stds attributes) or its as_frame() DataFrame -- got "
            f"{type(importance).__name__}"
        )
    names_list = [str(name) for name in list(names)]
    means_array = np.asarray(means, dtype=float)
    stds_array = np.asarray(stds, dtype=float)
    if not (len(names_list) == len(means_array) == len(stds_array)):
        raise DataValidationError(
            f"names ({len(names_list)}), means ({len(means_array)}) and "
            f"stds ({len(stds_array)}) must carry one entry per feature"
        )
    return names_list, means_array, stds_array


def _unwrap_shap_record(summary: Any) -> tuple[list[str], np.ndarray, np.ndarray]:
    """The ShapSummary-record contract shared by the SHAP figures.

    Returns ``(names, values, feature_values)`` after the same shape
    checks :func:`plot_shap_beeswarm` runs; the ``as_frame`` DataFrame
    form is refused with the pointer to the bar chart (its means-only
    sibling), the message the beeswarm established.
    """
    if not (
        hasattr(summary, "names")
        and hasattr(summary, "values")
        and hasattr(summary, "feature_values")
    ):
        raise DataValidationError(
            "this figure needs the ShapSummary RECORD (the full values "
            "matrix + feature_values) -- the DataFrame form carries only "
            "the bar chart's means; use plot_shap_importance for that"
        )
    names = [str(name) for name in summary.names]
    values = np.asarray(summary.values, dtype=float)
    feature_values = np.asarray(summary.feature_values, dtype=float)
    if values.ndim != 2 or values.shape != feature_values.shape:
        raise DataValidationError(
            f"values shape {values.shape} must match feature_values shape "
            f"{feature_values.shape} (n_samples x n_features)"
        )
    if len(names) != values.shape[1]:
        raise DataValidationError(
            f"names carries {len(names)} label(s) for {values.shape[1]} column(s)"
        )
    return names, values, feature_values


def _sample_index(sample: Any, n_samples: int) -> int:
    """Typed guard for the local-explanation row index (waterfall/force)."""
    if isinstance(sample, bool) or not isinstance(sample, (int, np.integer)):
        raise DataValidationError(
            f"sample must be an integer row index, got {sample!r}"
        )
    index = int(sample)
    if not 0 <= index < n_samples:
        raise DataValidationError(
            f"sample index {index} is out of range for {n_samples} row(s) -- "
            f"valid range 0..{n_samples - 1}"
        )
    return index


def _equal_width_bins(column: np.ndarray, bins: int) -> np.ndarray:
    """Equal-width bin indices, clamped into ``[0, bins - 1]``."""
    lo = float(np.min(column))
    hi = float(np.max(column))
    if hi <= lo:
        return np.zeros(len(column), dtype=int)
    indices = ((column - lo) / (hi - lo) * bins).astype(int)
    return np.clip(indices, 0, bins - 1)


def _binned_r2(x: np.ndarray, color: np.ndarray, y: np.ndarray, bins: int = 10) -> float:
    """``R^2`` of the 2-D binned cell-mean prediction of ``y``.

    Both columns discretised into ``bins`` equal-width bins, the cell
    means of ``y`` looked up per observation, and the residual sum of
    squares scored against the total -- the shared engine of the
    auto-interaction pick below.
    """
    x_bins = _equal_width_bins(x, bins)
    c_bins = _equal_width_bins(color, bins)
    sums = np.zeros((bins, bins))
    counts = np.zeros((bins, bins))
    np.add.at(sums, (x_bins, c_bins), y)
    np.add.at(counts, (x_bins, c_bins), 1.0)
    predicted = np.where(counts > 0, sums / np.maximum(counts, 1.0), y.mean())
    total = float(np.sum((y - y.mean()) ** 2))
    if total <= 0.0:
        return 0.0
    sse_2d = float(np.sum((y - predicted[x_bins, c_bins]) ** 2))
    return 1.0 - sse_2d / total


def _auto_interaction(
    names: list[str],
    feature_index: int,
    values: np.ndarray,
    feature_values: np.ndarray,
) -> str | None:
    """Pick the strongest interacting feature, or ``None``.

    shap's ``approximate_interactions`` heuristic (its ``utils/legacy``
    module), honestly documented as such: for every candidate
    ``k != feature`` BOTH the x column and the candidate are
    discretised into 10 equal-width bins, the 2-D cell-mean prediction
    of y scores ``R^2 = 1 - SSE_2d / SSE_total``, and the best
    candidate wins (ties resolve first-declared).  A CONSTANT
    candidate column scores 0 (no spread, no explanatory power); when
    every candidate is degenerate the answer is ``None`` -- no honest
    colour exists.
    """
    x = feature_values[:, feature_index]
    y = values[:, feature_index]
    total = float(np.sum((y - y.mean()) ** 2))
    if total <= 0.0:
        return None
    best_name: str | None = None
    best_score = 0.0
    for candidate in range(len(names)):
        if candidate == feature_index:
            continue
        column = feature_values[:, candidate]
        if float(np.max(column) - np.min(column)) == 0.0:
            continue  # a constant candidate scores 0 by definition
        score = _binned_r2(x, column, y)
        if score > best_score:  # strict: first-declared wins ties
            best_name, best_score = names[candidate], score
    return best_name


def _unwrap_trials(results: Any) -> tuple[list[Any], str]:
    """``(trials, objective label)`` from a TunerResults or a bare list.

    The duck-typed front door every study figure shares: a
    ``TunerResults`` (anything exposing ``.trials`` and ``.objective``)
    or a plain sequence of trial records (each carrying ``trial_id``,
    ``hyperparameters``, ``score`` and ``resolved_state``).  Anything
    else is the typed refusal.
    """
    trials: Any = None
    objective = "objective"
    if hasattr(results, "trials") and hasattr(results, "objective"):
        trials = list(results.trials)
        objective = str(results.objective)
    elif isinstance(results, Sequence) and not isinstance(results, (str, bytes)):
        trials = list(results)
    else:
        raise DataValidationError(
            "the study figures accept a TunerResults record or a list of "
            "TrialResult records, got "
            + type(results).__name__
        )
    if not trials:
        raise DataValidationError(
            "the study carries no trials -- run a search first "
            "(RandomSearch / TPESearch / Hyperband .search(X, y))"
        )
    for trial in trials:
        if not (hasattr(trial, "trial_id") and hasattr(trial, "score")):
            raise DataValidationError(
                "every trials entry must be a TrialResult record "
                "(trial_id / hyperparameters / score / resolved_state), got "
                + type(trial).__name__
            )
    return trials, objective


def _completed_trials(trials: list[Any]) -> list[Any]:
    """The resolved-'complete' trials with finite scores, in trial order."""
    return [
        t
        for t in trials
        if getattr(t, "resolved_state", "complete") == "complete"
        and bool(np.isfinite(float(t.score)))
    ]
