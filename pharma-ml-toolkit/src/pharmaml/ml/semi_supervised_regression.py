"""Semi-supervised REGRESSION — iterative self-training for continuous targets.

part26 R21.  The existing ``pharmaml.ml.semi_supervised`` lane is
classification-only by design: ``SelfTrainingClassifier`` and the
probability-threshold pseudo-label rule have no regressor semantics,
and a continuous target must never be forced through them.  This
module is the separate, explicitly named lane the requirement
prescribes.

Method (documented defensibly, not a classification hand-me-down):

Iterative self-training with an *ensemble-agreement* selection rule.
Each iteration fits ``ensemble_size`` clones of the base regressor on
bootstrap resamples of the current labeled pool, predicts every
unlabeled row with the full ensemble, and accepts the rows whose
ensemble standard deviation (the agreement proxy — the regression
twin of a confident probability) falls at or below the
``accept_quantile`` quantile of that iteration's uncertainties.  The
pseudo-label is the ensemble MEAN prediction.  Accepted rows join the
labeled pool; the loop stops at ``max_iter``, when no row is accepted
(``no-accepts``), or when the unlabeled pool is exhausted
(``unlabeled-exhausted``).

Leakage rules (part26 Phase 14, verbatim):

* the caller splits train/validation/test BEFORE pseudo-labeling;
  this function never sees held-out targets;
* only the caller-supplied unlabeled rows may receive pseudo-labels;
* every pseudo-label value, its uncertainty, and the accepted/rejected
  counts are recorded per iteration, together with the stopping
  reason, the seed, the base estimator and the fit seconds.

Examples
--------
>>> import numpy as np
>>> from pharmaml.ml.semi_supervised_regression import (
...     train_semi_supervised_regression,
... )
>>> rng = np.random.default_rng(0)
>>> X_all = rng.normal(size=(60, 3))
>>> y_all = 2.0 * X_all[:, 0] - 1.5 * X_all[:, 1] + 0.3
>>> X_lab, y_lab = X_all[:15], y_all[:15]
>>> X_unl = X_all[15:]
>>> from sklearn.linear_model import Ridge
>>> result = train_semi_supervised_regression(
...     X_lab, y_lab, X_unl, Ridge(), random_state=0,
... )
>>> result.stopping_reason in ("max-iterations", "no-accepts", "unlabeled-exhausted")
True
>>> result.n_labeled_end >= result.n_labeled_start
True
>>> len(result.iterations) <= result.params["max_iter"]
True
>>> result.iterations[0].n_accepted >= 0
True

>>> train_semi_supervised_regression(X_lab, y_lab, np.empty((0, 3)), Ridge())
Traceback (most recent call last):
...
pharmaml.exceptions.DataValidationError: the unlabeled pool is empty -- semi-supervised regression needs unlabeled rows (the classification lane's marker/mask vocabulary carves them; here they are an explicit input)

>>> train_semi_supervised_regression(X_lab, np.full(15, np.nan), X_unl, Ridge())
Traceback (most recent call last):
...
pharmaml.exceptions.DataValidationError: y_labeled carries 15 non-finite value(s) -- a continuous target must be finite on every labeled row
"""

from __future__ import annotations

import time
from dataclasses import dataclass, field
from typing import Any

import numpy as np
from sklearn.base import clone

from pharmaml.exceptions import DataValidationError

__all__ = [
    "SemiSupervisedRegressionResult",
    "train_semi_supervised_regression",
]


@dataclass(frozen=True, slots=True)
class IterationRecord:
    """One self-training iteration's own audit trail."""

    iteration: int
    n_candidate_unlabeled: int
    n_accepted: int
    n_rejected: int
    mean_uncertainty: float
    accept_threshold: float
    pseudo_values: tuple[float, ...] = field(default=())
    uncertainties: tuple[float, ...] = field(default=())


@dataclass(frozen=True, slots=True)
class SemiSupervisedRegressionResult:
    """The typed result of the semi-supervised regression fit."""

    model: Any
    method: str
    n_labeled_start: int
    n_labeled_end: int
    iterations: tuple[IterationRecord, ...]
    stopping_reason: str
    fit_seconds: float
    params: dict[str, Any]


def _as_2d(values: Any, name: str) -> np.ndarray:
    arr = np.asarray(values, dtype=float)
    if arr.ndim == 1:
        arr = arr.reshape(-1, 1)
    if arr.ndim != 2:
        raise DataValidationError(
            f"{name} must be a 1D or 2D numeric array (got ndim={arr.ndim})"
        )
    return arr


def train_semi_supervised_regression(
    X_labeled: Any,
    y_labeled: Any,
    X_unlabeled: Any,
    base_estimator: Any,
    *,
    ensemble_size: int = 5,
    accept_quantile: float = 0.5,
    max_iter: int = 10,
    random_state: int = 42,
) -> SemiSupervisedRegressionResult:
    """Iterative ensemble-agreement self-training for regression.

    Parameters
    ----------
    X_labeled, y_labeled:
        The labeled training pool (features + finite continuous target).
        Split BEFORE calling: held-out rows must never appear here.
    X_unlabeled:
        The unlabeled feature rows eligible for pseudo-labels.
    base_estimator:
        Any scikit-learn regressor (``predict`` required); it is
        cloned, never mutated.
    ensemble_size:
        Bootstrap ensemble size per iteration (>= 2).
    accept_quantile:
        The uncertainty quantile at or below which an unlabeled row is
        accepted (0 < q <= 1).
    max_iter:
        Iteration cap (>= 1).
    random_state:
        Seed for the bootstrap sampling (deterministic replays).

    Returns
    -------
    SemiSupervisedRegressionResult
        The final model (fit on the augmented pool), the per-iteration
        audit trail, and the honest stopping reason.

    Raises
    ------
    DataValidationError
        On an empty labeled pool, a non-finite target, an empty
        unlabeled pool, or invalid hyperparameters.
    """
    if ensemble_size < 2:
        raise DataValidationError(
            f"ensemble_size must be >= 2 (got {ensemble_size}) -- a "
            "one-member ensemble has no agreement to measure"
        )
    if not 0.0 < accept_quantile <= 1.0:
        raise DataValidationError(
            f"accept_quantile must be in (0, 1] (got {accept_quantile})"
        )
    if max_iter < 1:
        raise DataValidationError(f"max_iter must be >= 1 (got {max_iter})")
    if base_estimator is None or not hasattr(base_estimator, "predict"):
        raise DataValidationError(
            "base_estimator must be a regressor with .predict "
            f"(got {type(base_estimator).__name__})"
        )

    X_lab = _as_2d(X_labeled, "X_labeled")
    y_lab = np.asarray(y_labeled, dtype=float).ravel()
    if X_lab.shape[0] == 0:
        raise DataValidationError(
            "the labeled pool is empty -- semi-supervised regression "
            "needs labeled rows to start from"
        )
    if y_lab.shape[0] != X_lab.shape[0]:
        raise DataValidationError(
            f"X_labeled has {X_lab.shape[0]} rows but y_labeled has "
            f"{y_lab.shape[0]} values"
        )
    n_bad = int(np.sum(~np.isfinite(y_lab)))
    if n_bad:
        raise DataValidationError(
            f"y_labeled carries {n_bad} non-finite value(s) -- a "
            "continuous target must be finite on every labeled row"
        )
    X_unl = _as_2d(X_unlabeled, "X_unlabeled")
    if X_unl.shape[0] == 0:
        raise DataValidationError(
            "the unlabeled pool is empty -- semi-supervised regression "
            "needs unlabeled rows (the classification lane's marker/mask "
            "vocabulary carves them; here they are an explicit input)"
        )
    if X_unl.shape[1] != X_lab.shape[1]:
        raise DataValidationError(
            f"X_unlabeled has {X_unl.shape[1]} columns but X_labeled has "
            f"{X_lab.shape[1]} -- the feature spaces must match"
        )

    started = time.perf_counter()
    rng = np.random.default_rng(random_state)
    n_start = X_lab.shape[0]

    pool_X = X_lab.copy()
    pool_y = y_lab.copy()
    remaining_X = X_unl.copy()
    remaining_index = np.arange(remaining_X.shape[0])
    iterations: list[IterationRecord] = []
    stopping_reason = "max-iterations"

    for it in range(1, max_iter + 1):
        if remaining_X.shape[0] == 0:
            stopping_reason = "unlabeled-exhausted"
            break
        # the bootstrap ensemble over the CURRENT labeled pool
        members = []
        for k in range(ensemble_size):
            idx = rng.integers(0, pool_X.shape[0], size=pool_X.shape[0])
            member = clone(base_estimator)
            member.fit(pool_X[idx], pool_y[idx])
            members.append(member)
        preds = np.vstack([m.predict(remaining_X) for m in members])
        point_std = preds.std(axis=0)
        point_mean = preds.mean(axis=0)
        threshold = float(np.quantile(point_std, accept_quantile))
        accept_mask = point_std <= threshold
        n_accepted = int(accept_mask.sum())

        record = IterationRecord(
            iteration=it,
            n_candidate_unlabeled=int(remaining_X.shape[0]),
            n_accepted=n_accepted,
            n_rejected=int((~accept_mask).sum()),
            mean_uncertainty=float(point_std.mean()),
            accept_threshold=threshold,
            pseudo_values=tuple(
                round(float(v), 6) for v in point_mean[accept_mask]
            ),
            uncertainties=tuple(
                round(float(v), 6) for v in point_std[accept_mask]
            ),
        )
        iterations.append(record)

        if n_accepted == 0:
            stopping_reason = "no-accepts"
            break
        pool_X = np.vstack([pool_X, remaining_X[accept_mask]])
        pool_y = np.concatenate([pool_y, point_mean[accept_mask]])
        keep = ~accept_mask
        remaining_X = remaining_X[keep]
        remaining_index = remaining_index[keep]

    final_model = clone(base_estimator)
    final_model.fit(pool_X, pool_y)

    return SemiSupervisedRegressionResult(
        model=final_model,
        method="ensemble_self_training_regression",
        n_labeled_start=n_start,
        n_labeled_end=int(pool_X.shape[0]),
        iterations=tuple(iterations),
        stopping_reason=stopping_reason,
        fit_seconds=time.perf_counter() - started,
        params={
            "ensemble_size": ensemble_size,
            "accept_quantile": accept_quantile,
            "max_iter": max_iter,
            "random_state": random_state,
        },
    )
