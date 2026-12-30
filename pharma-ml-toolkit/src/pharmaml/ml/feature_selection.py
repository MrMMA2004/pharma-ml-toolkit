"""part25 §6 Phase 3 items 21/22/23 — the leakage-safe Top-K lane.

The selection contract:

* **Supervised selection is fold-fit, never global.**
  :class:`FoldAwareTopK` is a sklearn pipeline step — placed inside a
  ``Pipeline`` it is refit on every CV train fold by
  ``cross_val_score``/``GridSearchCV`` (the leakage-safe composition by
  construction).  :func:`top_k_report` runs the per-fold selection
  explicitly and reports each fold's chosen set and scores, so a
  feature whose signal lives in only part of the data is *visible* as
  a per-fold disagreement instead of being laundered into one global
  ranking (the classic selection-before-split leak).
* **Without a target, only unsupervised methods are legal** (item 22):
  ``variance`` ranks by variance, ``redundancy`` greedily prunes
  highly-correlated copies — and the report carries
  ``claims_predictive_relevance: False``.  A supervised method with no
  target is a typed rejection.
* **Provenance persists** (item 23): method, k, cv, seed, the full
  feature-id list, the selected columns, per-fold scores (supervised)
  or full scores (unsupervised), and the engine version.
* **k is validated, never clamped** (§7.1): ``k <= 0``, ``k`` greater
  than the feature count, and bool k are typed rejections.
"""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

import pharmaml
from pharmaml.exceptions import DataValidationError

SUPERVISED_METHODS = ("f_classif", "mutual_info")
UNSUPERVISED_METHODS = ("variance", "redundancy")

#: the |correlation| above which the redundancy lane treats a feature
#: as a copy of an already-selected one (documented default).
REDUNDANCY_THRESHOLD = 0.95


def _validate_k(k: Any, n_features: int) -> int:
    if isinstance(k, bool) or not isinstance(k, (int, np.integer)):
        raise DataValidationError(
            f"k must be an integer (bool rejected), got {k!r}"
        )
    k = int(k)
    if k <= 0:
        raise DataValidationError(f"k must be >= 1, got {k}")
    if k > n_features:
        raise DataValidationError(
            f"k={k} exceeds the number of features ({n_features}) -- "
            "k is validated, never silently clamped"
        )
    return k


def _as_frame(X: Any) -> pd.DataFrame:
    if isinstance(X, pd.DataFrame):
        frame = X
    else:
        frame = pd.DataFrame(np.asarray(X))
    non_numeric = [
        str(c) for c in frame.columns if not pd.api.types.is_numeric_dtype(frame[c])
    ]
    if non_numeric:
        raise DataValidationError(
            "feature selection requires numeric features; non-numeric "
            f"column(s): {', '.join(non_numeric[:8])}"
        )
    return frame


def _score_function(method: str, y: pd.Series):
    if method == "f_classif":
        from sklearn.feature_selection import f_classif

        return f_classif
    if method == "mutual_info":
        from sklearn.feature_selection import (
            mutual_info_classif,
            mutual_info_regression,
        )

        if pd.api.types.is_float_dtype(y) and len(np.unique(y)) > 10:
            return mutual_info_regression
        return mutual_info_classif
    raise DataValidationError(
        f"unknown selection method {method!r} -- supervised: "
        f"{', '.join(SUPERVISED_METHODS)}; unsupervised: "
        f"{', '.join(UNSUPERVISED_METHODS)}"
    )


class FoldAwareTopK:
    """A fold-fit top-k selector (sklearn-compatible pipeline step).

    ``fit(X, y)`` scores the features on THE FRAME IT IS GIVEN — inside
    a Pipeline that is the CV train fold, never the full dataset; the
    selector stores ``selected_`` (column labels for DataFrame input,
    positional indices otherwise) and ``scores_`` for the provenance
    lane.
    """

    def __init__(
        self,
        k: int,
        method: str = "f_classif",
        random_state: int | None = None,
    ) -> None:
        self.k = k
        self.method = method
        self.random_state = random_state

    def fit(self, X: Any, y: Any) -> FoldAwareTopK:
        frame = _as_frame(X)
        k = _validate_k(self.k, frame.shape[1])
        y_series = pd.Series(np.asarray(y))
        if self.method not in SUPERVISED_METHODS:
            raise DataValidationError(
                f"FoldAwareTopK is the supervised selector; method "
                f"{self.method!r} is not supervised "
                f"({', '.join(SUPERVISED_METHODS)})"
            )
        score_fn = _score_function(self.method, y_series)
        kwargs: dict[str, Any] = {}
        if self.method == "mutual_info":
            kwargs["random_state"] = self.random_state
        result = score_fn(frame.to_numpy(dtype=float), y_series, **kwargs)
        # f_classif returns (scores, pvalues); mutual_info returns the
        # bare score array — normalize both shapes.
        scores = result[0] if isinstance(result, tuple) else result
        scores = np.nan_to_num(np.asarray(scores, dtype=float), nan=-np.inf)
        order = np.argsort(scores)[::-1][:k]
        self.selected_ = [frame.columns[i] for i in order]
        self.scores_ = {
            str(frame.columns[i]): float(scores[i]) for i in order
        }
        self.n_features_in_ = frame.shape[1]
        return self

    def transform(self, X: Any) -> Any:
        if isinstance(X, pd.DataFrame):
            return X[self.selected_]
        idx = [int(c) for c in self.selected_]
        return np.asarray(X)[:, idx]

    def fit_transform(self, X: Any, y: Any = None) -> Any:
        return self.fit(X, y).transform(X)


def _kfolds(n: int, cv: int):
    from sklearn.model_selection import KFold

    return KFold(n_splits=cv, shuffle=False)


def _supervised_report(
    frame: pd.DataFrame,
    y: pd.Series,
    *,
    k: int,
    method: str,
    cv: int,
    random_state: int | None,
) -> dict[str, Any]:
    folds = _kfolds(len(frame), cv)
    per_fold: list[dict[str, Any]] = []
    counts: dict[str, int] = {str(c): 0 for c in frame.columns}
    for fold_index, (train_idx, _heldout) in enumerate(
        folds.split(frame.to_numpy())
    ):
        selector = FoldAwareTopK(k=k, method=method, random_state=random_state)
        # the selection sees ONLY the train fold — the held-out rows
        # (features AND target) never influence it (item 21)
        selector.fit(frame.iloc[train_idx], y.iloc[train_idx])
        for name in selector.selected_:
            counts[str(name)] += 1
        per_fold.append(
            {
                "fold": fold_index,
                "selected": [str(c) for c in selector.selected_],
                "scores": {
                    str(name): score
                    for name, score in selector.scores_.items()
                },
            }
        )
    frequency: list[dict[str, Any]] = sorted(
        (
            {"feature": str(name), "folds_selected": int(count)}
            for name, count in counts.items()
        ),
        key=lambda item: -int(item["folds_selected"]),
    )
    stable = [name for name, count in counts.items() if count == cv]
    return {
        "per_fold": per_fold,
        "frequency": frequency,
        "selected_columns": stable,
        "claims_predictive_relevance": True,
        "selection_note": (
            "supervised scores are fit inside each CV fold (never on the "
            "full dataset); selected_columns lists the features chosen in "
            "EVERY fold — per_fold carries each fold's own set"
        ),
    }


def _unsupervised_report(
    frame: pd.DataFrame,
    *,
    k: int,
    method: str,
    random_state: int | None,
) -> dict[str, Any]:
    variances = frame.var(ddof=0)
    scores = {str(c): float(variances[c]) for c in frame.columns}
    ranked = sorted(scores, key=lambda name: -scores[name])
    if method == "variance":
        selected = ranked[:k]
        note = (
            "unsupervised variance ranking — NO predictive relevance is "
            "claimed; a high-variance feature is not an informative one"
        )
        fewer_reason = None
    else:  # redundancy
        selected = []
        corr = frame.corr().abs()
        for name in ranked:
            if len(selected) >= k:
                break
            if all(corr.loc[name, chosen] < REDUNDANCY_THRESHOLD for chosen in selected):
                selected.append(name)
        note = (
            "unsupervised variance-ranked greedy correlation pruning "
            f"(|r| >= {REDUNDANCY_THRESHOLD} counts as a copy) — NO "
            "predictive relevance is claimed"
        )
        fewer_reason = (
            None
            if len(selected) >= k
            else (
                f"redundancy pruning returned {len(selected)} < k={k}: the "
                "remaining candidates are correlated copies of selected "
                "features (an honest count, not an error)"
            )
        )
    # An unsupervised method makes one full-frame selection pass rather
    # than CV folds. Preserve the same frequency-table wire shape as the
    # supervised report: one hit for selected features, zero for others.
    frequency = [
        {"feature": name, "folds_selected": int(name in selected)}
        for name in ranked
    ]
    report: dict[str, Any] = {
        "per_fold": [],
        "scores": scores,
        "frequency": frequency,
        "selected_columns": selected,
        "claims_predictive_relevance": False,
        "selection_note": note,
    }
    if fewer_reason:
        report["fewer_than_k_reason"] = fewer_reason
    return report


def top_k_report(
    X: Any,
    y: Any | None,
    *,
    k: int,
    method: str,
    cv: int = 5,
    random_state: int | None = None,
) -> dict[str, Any]:
    """The item-21/22 selection report with full provenance (item 23)."""
    if method not in SUPERVISED_METHODS + UNSUPERVISED_METHODS:
        raise DataValidationError(
            f"unknown selection method {method!r} -- supervised: "
            f"{', '.join(SUPERVISED_METHODS)}; unsupervised: "
            f"{', '.join(UNSUPERVISED_METHODS)}"
        )
    frame = _as_frame(X)
    k = _validate_k(k, frame.shape[1])
    if method in SUPERVISED_METHODS:
        if y is None:
            raise DataValidationError(
                f"method {method!r} is supervised and requires a target -- "
                "without a target only unsupervised methods are legal "
                f"({', '.join(UNSUPERVISED_METHODS)})"
            )
        y_series = pd.Series(np.asarray(y))
        if len(y_series) != len(frame):
            raise DataValidationError(
                f"target length {len(y_series)} != feature rows {len(frame)}"
            )
        if isinstance(cv, bool) or not isinstance(cv, (int, np.integer)) or cv < 2:
            raise DataValidationError(f"cv must be an integer >= 2, got {cv!r}")
        body = _supervised_report(
            frame,
            y_series,
            k=k,
            method=method,
            cv=int(cv),
            random_state=random_state,
        )
    else:
        # unsupervised: the target plays no role, so a full-frame fit
        # cannot leak one (the reason the lane is legal without y)
        body = _unsupervised_report(
            frame, k=k, method=method, random_state=random_state
        )
    report: dict[str, Any] = {
        "method": method,
        "k": k,
        "cv": cv if method in SUPERVISED_METHODS else None,
        "random_state": random_state,
        "feature_ids": [str(c) for c in frame.columns],
        "engine_version": pharmaml.__version__,
    }
    report.update(body)
    return report


__all__ = [
    "REDUNDANCY_THRESHOLD",
    "SUPERVISED_METHODS",
    "UNSUPERVISED_METHODS",
    "FoldAwareTopK",
    "top_k_report",
]
