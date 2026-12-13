"""Tuner engine: hyperparameter specs, trials, pruners (the r469 split).

The engine half of :mod:`pharmaml.ml.tuner` -- ``_HyperParameterSpec``,
``HyperParameters``, ``TrialResult``/``TunerResults``, the pruners,
``make_cv_splitter``/``resource_bounds``, the trial evaluation machinery
(``_evaluate_trial``/``_run_trials``), ``RandomSearch`` with the
``HyperModel`` alias, AND the ready-made hypermodels (the build_*
builders + the registry) -- moved VERBATIM when ``tuner`` split along
its engine/search seam (the r465 catalog / r468 features precedent; the
builders ride the ENGINE because ``resource_bounds``' doctest example
references ``build_ann_regressor`` bare in the module namespace); the
hub re-exports the public surface so every caller and the module
``__all__`` keep resolving identically.
"""
from __future__ import annotations

import math
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from time import perf_counter
from typing import Any

import numpy as np
import pandas as pd
from sklearn.metrics import get_scorer
from sklearn.model_selection import KFold, StratifiedKFold, cross_val_score

from pharmaml.exceptions import ModelError
from pharmaml.logger import get_logger

_LOG = get_logger(__name__)


#: A hypermodel: takes a :class:`HyperParameters`, returns an unfitted
#: scikit-learn-compatible estimator.
HyperModel = Callable[["HyperParameters"], Any]


@dataclass(frozen=True, slots=True)
class _HyperParameterSpec:
    """One registered hyperparameter slot (keras-tuner flavour)."""

    name: str
    kind: str  # 'int' | 'float' | 'choice' | 'boolean' | 'fixed'
    values: tuple[Any, ...] = ()  # discrete grid (int/choice/boolean/fixed)
    low: float = 0.0  # continuous bounds (float)
    high: float = 0.0
    step: float | None = None
    log: bool = False  # sample in the log domain (Optuna's suggest_float(log=True))
    default: Any = None

    def sample(self, rng: np.random.Generator) -> Any:
        """Draw one value from this slot's distribution."""
        if self.kind == "float":
            if self.log:
                # log-domain draw: exp(uniform(log(low), log(high))) —
                # the honest prior for scale parameters (learning rates);
                # the bounds are validated positive at registration
                if self.low <= 0.0 or self.high <= 0.0:
                    raise ModelError(
                        f"hyperparameter {self.name!r}: log sampling requires "
                        f"positive bounds, got [{self.low}, {self.high}]"
                    )
                return float(np.exp(rng.uniform(np.log(self.low), np.log(self.high))))
            if self.step:
                n_steps = round((self.high - self.low) / self.step)
                return float(self.low + self.step * int(rng.integers(0, n_steps + 1)))
            return float(rng.uniform(self.low, self.high))
        index = int(rng.integers(0, len(self.values)))
        value = self.values[index]
        if self.kind == "int":
            return int(value)
        if self.kind == "boolean":
            return bool(value)
        return value


class HyperParameters:
    """The keras-tuner container of hyperparameter definitions.

    Call ``hp.Int(...)`` / ``hp.Float(...)`` / ``hp.Choice(...)`` /
    ``hp.Boolean(...)`` / ``hp.Fixed(...)`` *inside* the hypermodel:
    each call registers the slot (or verifies it is already registered)
    and returns the value chosen for this trial — the default when no
    ``values`` mapping was supplied (the space-collection pass), the
    oracle's value during a trial.

    Parameters
    ----------
    values:
        Optional name -> value mapping for trial mode; unregistered
        names passed by the caller are ignored (the oracle only samples
        slots the hypermodel declares).
    """

    def __init__(self, values: dict[str, Any] | None = None) -> None:
        self.values: dict[str, Any] = dict(values or {})
        self.space: list[_HyperParameterSpec] = []
        self._by_name: dict[str, _HyperParameterSpec] = {}

    # -- registration helpers ------------------------------------------
    def _register(self, spec: _HyperParameterSpec) -> Any:
        """Register ``spec`` (or verify an identical re-registration)."""
        existing = self._by_name.get(spec.name)
        if existing is not None and existing != spec:
            raise ModelError(
                f"hyperparameter {spec.name!r} re-registered with a different "
                f"spec: {existing!r} vs {spec!r}"
            )
        if existing is None:
            self.space.append(spec)
            self._by_name[spec.name] = spec
        if spec.name in self.values:
            return self.values[spec.name]
        return spec.default

    # -- keras-tuner API -------------------------------------------------
    def Int(
        self,
        name: str,
        min_value: int,
        max_value: int,
        step: int | None = None,
        default: int | None = None,
    ) -> int:
        """Register an integer slot and return this trial's value.

        Raises
        ------
        ModelError
            When ``min_value > max_value`` or ``step`` is not positive.
        """
        min_value, max_value = int(min_value), int(max_value)
        if min_value > max_value:
            raise ModelError(
                f"Int({name!r}): min_value {min_value} > max_value {max_value}"
            )
        if step is not None and step <= 0:
            raise ModelError(f"Int({name!r}): step must be > 0, got {step}")
        grid = (
            tuple(range(min_value, max_value + 1, step))
            if step
            else tuple(range(min_value, max_value + 1))
        )
        if not grid:  # pragma: no cover - step always divides into >= 1 value
            grid = (min_value,)
        return self._register(
            _HyperParameterSpec(
                name=name,
                kind="int",
                values=grid,
                default=default if default is not None else grid[0],
            )
        )

    def Float(
        self,
        name: str,
        min_value: float,
        max_value: float,
        step: float | None = None,
        default: float | None = None,
        log: bool = False,
    ) -> float:
        """Register a float slot and return this trial's value.

        ``log=True`` samples in the log domain —
        ``exp(uniform(log(min), log(max)))`` — the honest prior for
        scale parameters such as learning rates (Optuna's own
        recommendation for ``suggest_float``).  It refuses ``step`` (a
        grid and a log prior are contradictory — Optuna's own rule) and
        non-positive bounds (the log domain needs ``min_value > 0``).

        Raises
        ------
        ModelError
            When ``min_value > max_value``, ``step`` is not positive,
            ``log=True`` together with a ``step``, or ``log=True`` with
            ``min_value <= 0``.

        Examples
        --------
        >>> import numpy as np
        >>> from pharmaml.ml.tuner import HyperParameters
        >>> hp = HyperParameters()
        >>> hp.Float("dropout", 0.0, 0.4, step=0.1)   # collection mode: default
        0.0
        >>> hp.Float("lr", 1e-5, 1e-1, log=True)     # the log-domain default
        1e-05
        >>> spec = hp.space[-1]
        >>> rng = np.random.default_rng(0)
        >>> draws = [spec.sample(rng) for _ in range(200)]
        >>> all(1e-5 <= v <= 1e-1 for v in draws)
        True
        >>> min(draws) > 0.0                            # never 0, never negative
        True
        >>> HyperParameters().Float("lr", 1e-5, 1e-1, step=0.1, log=True)
        Traceback (most recent call last):
        ...
        pharmaml.exceptions.ModelError: Float('lr'): log=True requires step=None, got step=0.1
        >>> HyperParameters().Float("lr", 0.0, 1.0, log=True)
        Traceback (most recent call last):
        ...
        pharmaml.exceptions.ModelError: Float('lr'): log=True requires min_value > 0, got 0.0
        """
        min_value, max_value = float(min_value), float(max_value)
        if min_value > max_value:
            raise ModelError(
                f"Float({name!r}): min_value {min_value} > max_value {max_value}"
            )
        if step is not None and step <= 0:
            raise ModelError(f"Float({name!r}): step must be > 0, got {step}")
        if log:
            if step is not None:
                raise ModelError(
                    f"Float({name!r}): log=True requires step=None, got step={step}"
                )
            if min_value <= 0.0:
                raise ModelError(
                    f"Float({name!r}): log=True requires min_value > 0, "
                    f"got {min_value}"
                )
        return self._register(
            _HyperParameterSpec(
                name=name,
                kind="float",
                low=min_value,
                high=max_value,
                step=step,
                log=bool(log),
                default=default if default is not None else min_value,
            )
        )

    def Choice(
        self,
        name: str,
        values: Sequence[Any],
        default: Any = None,
    ) -> Any:
        """Register a categorical slot and return this trial's value.

        Raises
        ------
        ModelError
            When ``values`` is empty.
        """
        if len(values) == 0:
            raise ModelError(f"Choice({name!r}): values must not be empty")
        return self._register(
            _HyperParameterSpec(
                name=name,
                kind="choice",
                values=tuple(values),
                default=default if default is not None else values[0],
            )
        )

    def Boolean(self, name: str, default: bool = False) -> bool:
        """Register a boolean slot and return this trial's value."""
        return self._register(
            _HyperParameterSpec(
                name=name,
                kind="boolean",
                values=(False, True),
                default=bool(default),
            )
        )

    def Fixed(self, name: str, value: Any) -> Any:
        """Register a constant slot (always returns ``value``)."""
        return self._register(
            _HyperParameterSpec(name=name, kind="fixed", values=(value,), default=value)
        )


@dataclass(frozen=True, slots=True)
class TrialResult:
    """One evaluated trial.

    Attributes
    ----------
    trial_id:
        1-based trial number (Hyperband rung evaluations get their own
        ids too).
    hyperparameters:
        The values the oracle assigned (resource overrides included).
    score:
        Mean cross-validated objective; ``nan`` for a failed or pruned
        trial.
    score_std:
        Standard deviation across the CV folds.
    resource:
        The resource budget this trial ran at (Hyperband only; ``None``
        for RandomSearch).
    error:
        The exception message when the trial failed, else ``None``.
    state:
        Optuna's trial state — ``'complete'``, ``'pruned'`` or
        ``'fail'``; ``None`` (the legacy default) is derived on the
        fly by :attr:`resolved_state`.
    fold_scores:
        The per-fold objective values (the pruner loop's partial list
        for a pruned trial); ``None`` when the trial scored through the
        ``cross_val_score`` fast path.
    duration:
        Wall-clock seconds the trial took (sampling + evaluation);
        ``None`` when not recorded.

    Examples
    --------
    >>> from pharmaml.ml.tuner import TrialResult
    >>> TrialResult(1, {"units": 32}, 0.9, 0.02).resolved_state
    'complete'
    >>> TrialResult(2, {}, float("nan"), 0.0, error="ValueError: x").resolved_state
    'fail'
    >>> pruned = TrialResult(3, {}, float("nan"), float("nan"), state="pruned")
    >>> (pruned.resolved_state, pruned.pruned, pruned.failed)
    ('pruned', True, False)
    """

    trial_id: int
    hyperparameters: dict[str, Any]
    score: float
    score_std: float
    resource: float | None = None
    error: str | None = None
    state: str | None = None
    fold_scores: tuple[float, ...] | None = None
    duration: float | None = None

    @property
    def resolved_state(self) -> str:
        """The trial's state — the explicit one, else the derived.

        Derivation for legacy records (``state=None``): a trial with an
        error or a non-finite score is ``'fail'``, everything else
        ``'complete'``.
        """
        if self.state is not None:
            return self.state
        if self.error is not None or not math.isfinite(self.score):
            return "fail"
        return "complete"

    @property
    def failed(self) -> bool:
        """True when the trial resolved to the ``'fail'`` state.

        A PRUNED trial is not failed — it was cut short on purpose and
        keeps its partial :attr:`fold_scores`.
        """
        return self.resolved_state == "fail"

    @property
    def pruned(self) -> bool:
        """True when the pruner cut this trial short."""
        return self.resolved_state == "pruned"


class TunerResults:
    """The outcome of one :meth:`RandomSearch.search` / Hyperband run.

    Attributes
    ----------
    trials:
        Every :class:`TrialResult`, in evaluation order.
    objective:
        The objective label (scorer name or ``'custom'``).
    """

    def __init__(
        self, trials: list[TrialResult], objective: str, label: str = "RandomSearch"
    ) -> None:
        self.trials = trials
        self.objective = objective
        self._label = label
        #: Refit winner, cached by the tuner's search() (None until then).
        self._best_estimator: Any = None
        scored = [
            t
            for t in trials
            if t.resolved_state == "complete" and math.isfinite(t.score)
        ]
        if not scored:
            raise ModelError(
                "every trial failed — the last error was: "
                f"{trials[-1].error if trials else 'no trials ran'}"
            )
        self._best = max(scored, key=lambda t: t.score)

    @property
    def best_trial(self) -> TrialResult:
        """The highest-scoring (finite) trial."""
        return self._best

    @property
    def best_params(self) -> dict[str, Any]:
        """The winning hyperparameters (resource override included)."""
        return dict(self._best.hyperparameters)

    @property
    def best_score(self) -> float:
        """The winning mean cross-validated objective."""
        return self._best.score

    @property
    def best_estimator(self) -> Any:
        """The winning estimator, refitted on the full search data.

        Rebuilt from ``best_params`` and fitted inside
        :meth:`RandomSearch.search`; cached afterwards.
        """
        cached = self._best_estimator
        if cached is None:
            raise ModelError(
                "best_estimator is only available after search() completed "
                "with at least one scoring trial"
            )
        return cached

    def summary(self) -> str:
        """A human-readable leaderboard (top 10 trials by score)."""
        lines = [
            f"{self._label}: {len(self.trials)} trial(s), objective={self.objective}"
        ]
        ranked = sorted(
            (
                t
                for t in self.trials
                if t.resolved_state == "complete" and math.isfinite(t.score)
            ),
            key=lambda t: t.score,
            reverse=True,
        )[:10]
        for trial in ranked:
            resource = "" if trial.resource is None else f", resource={trial.resource:g}"
            lines.append(
                f"  trial {trial.trial_id}: score {trial.score:.4f} "
                f"+/- {trial.score_std:.4f}{resource} | {trial.hyperparameters}"
            )
        failed = sum(1 for t in self.trials if t.failed)
        if failed:
            lines.append(f"  ({failed} trial(s) failed)")
        pruned = sum(1 for t in self.trials if t.pruned)
        if pruned:
            lines.append(f"  ({pruned} trial(s) pruned by the pruner)")
        return "\n".join(lines)

    def trials_frame(self) -> pd.DataFrame:
        """The trials as a DataFrame (one row per trial, params as columns).

        Columns: the original ``trial_id / score / score_std / resource
        / failed`` block, then one column per hyperparameter, then the
        Optuna-style ``state`` / ``duration`` / ``n_folds`` tail.
        """
        rows = []
        for trial in self.trials:
            row: dict[str, Any] = {
                "trial_id": trial.trial_id,
                "score": trial.score,
                "score_std": trial.score_std,
                "resource": trial.resource,
                "failed": trial.failed,
            }
            row.update(trial.hyperparameters)
            row["state"] = trial.resolved_state
            row["duration"] = trial.duration
            row["n_folds"] = len(trial.fold_scores) if trial.fold_scores is not None else 0
            rows.append(row)
        return pd.DataFrame(rows)

    def __repr__(self) -> str:
        return (
            f"<TunerResults: {len(self.trials)} trials, objective={self.objective!r}, "
            f"best_score={self.best_score:.4f}>"
        )


# ---------------------------------------------------------------------------
# Pruners (Optuna's report / should-prune fold loop)
# ---------------------------------------------------------------------------
@dataclass(frozen=True, slots=True)
class PercentilePruner:
    """Prune trials whose running CV mean falls below a percentile.

    The Optuna ``PercentilePruner`` absorbed into the tuners' fold
    loop: after every fold the trial *reports* its running mean
    (Optuna's ``trial.report(value, step)``), and the pruner compares
    it against the completed trials' intermediate values AT THE SAME
    STEP — prune iff the current trial's best running mean is below
    the ``p``-th percentile of them.  The comparison runs on the
    higher-is-better sklearn scorer convention, the inversion of
    Optuna's default minimize direction (Optuna prunes when the
    running loss rises above the percentile; here it is the running
    score falling below it).

    Refusal guards (Optuna's own): fewer than ``n_startup_trials``
    completed trials -> never prune; fewer than ``n_min_trials``
    completed curves long enough to reach the current step -> never
    prune; an all-NaN same-step slice -> never prune (a percentile of
    noise is noise).

    Parameters
    ----------
    percentile:
        The percentile of the completed trials' same-step values the
        current trial's running best must beat, in ``(0, 100]``.
    n_startup_trials:
        Completed trials required before pruning is allowed (>= 1).
    n_min_trials:
        Same-step values required before pruning is allowed (>= 1).

    Raises
    ------
    ModelError
        For a percentile outside ``(0, 100]`` or a count below 1.

    Examples
    --------
    >>> from pharmaml.ml.tuner import MedianPruner, PercentilePruner
    >>> pruner = PercentilePruner(percentile=50.0, n_startup_trials=3)
    >>> pruner.should_prune([[0.9], [0.8]], [0.1])          # below startup
    False
    >>> pruner = PercentilePruner(percentile=50.0, n_startup_trials=2)
    >>> pruner.should_prune([[0.9], [0.8], [0.7]], [0.5])   # median 0.8
    True
    >>> pruner.should_prune([[0.9], [0.8], [0.7]], [0.85])
    False
    >>> MedianPruner(n_startup_trials=2).should_prune([[0.9], [0.8], [0.7]], [0.5])
    True
    >>> PercentilePruner(percentile=0.0)
    Traceback (most recent call last):
    ...
    pharmaml.exceptions.ModelError: percentile must be in (0, 100], got 0.0
    """

    percentile: float = 50.0
    n_startup_trials: int = 5
    n_min_trials: int = 1

    def __post_init__(self) -> None:
        if not 0.0 < float(self.percentile) <= 100.0:
            raise ModelError(
                f"percentile must be in (0, 100], got {self.percentile!r}"
            )
        for name in ("n_startup_trials", "n_min_trials"):
            value = getattr(self, name)
            if (
                isinstance(value, bool)
                or not isinstance(value, (int, np.integer))
                or int(value) < 1
            ):
                raise ModelError(f"{name} must be an integer >= 1, got {value!r}")

    def should_prune(
        self,
        completed_intermediates: Sequence[Sequence[float]],
        current_intermediates: Sequence[float],
    ) -> bool:
        """Whether the current trial should be cut short after a fold.

        Parameters
        ----------
        completed_intermediates:
            The completed trials' intermediate curves (running fold
            means) — one sequence per trial.
        current_intermediates:
            The current trial's running fold means so far; ``step`` is
            its length.
        """
        if not current_intermediates:
            return False
        if len(completed_intermediates) < int(self.n_startup_trials):
            return False
        step = len(current_intermediates)
        values = [
            float(curve[step - 1])
            for curve in completed_intermediates
            if len(curve) >= step
        ]
        if len(values) < int(self.n_min_trials):
            return False
        _LOG.debug(
            "pruner: step %d — %d same-step value(s), percentile %.1f",
            step,
            len(values),
            float(self.percentile),
        )
        threshold = float(np.nanpercentile(values, float(self.percentile)))
        if not math.isfinite(threshold):
            return False  # an all-NaN slice is not a signal
        return float(np.max(current_intermediates)) < threshold


def MedianPruner(n_startup_trials: int = 5, n_min_trials: int = 1) -> PercentilePruner:
    """The median pruner: ``PercentilePruner(50)``.

    Optuna's own definition — ``MedianPruner`` IS the percentile
    pruner at the 50th percentile; this factory mirrors it as the
    module-level shortcut, so ``MedianPruner()`` and
    ``PercentilePruner(percentile=50.0)`` make identical decisions.

    Parameters
    ----------
    n_startup_trials, n_min_trials:
        Same guards as :class:`PercentilePruner`.

    Examples
    --------
    >>> from pharmaml.ml.tuner import MedianPruner
    >>> MedianPruner().percentile
    50.0
    >>> MedianPruner(n_startup_trials=1).should_prune([[0.9], [0.7]], [0.5])
    True
    """
    return PercentilePruner(
        percentile=50.0,
        n_startup_trials=n_startup_trials,
        n_min_trials=n_min_trials,
    )


# ---------------------------------------------------------------------------
# Shared tuner machinery
# ---------------------------------------------------------------------------
def _resolve_objective(objective: str | Callable[..., float]) -> tuple[Any, str]:
    """Map the objective to a sklearn scorer (or pass a callable through)."""
    if callable(objective) and not isinstance(objective, str):
        return objective, "custom"
    try:
        return get_scorer(str(objective)), str(objective)
    except ValueError as exc:
        raise ModelError(
            f"unknown objective {objective!r} — pass a sklearn scorer name "
            "(e.g. 'r2', 'neg_mean_squared_error', 'accuracy', 'roc_auc') or a "
            "callable(estimator, X, y) -> float"
        ) from exc


def _make_splitter(task: str, y: np.ndarray, cv: int) -> Any:
    """The CV splitter for the inferred task (stratified for classes).

    Falls back to a plain shuffled ``KFold`` when stratification is
    impossible — the smallest class holds fewer members than the fold
    count (singleton-class targets that the loader heuristics still
    call classification); ``StratifiedKFold`` would raise on those and
    every trial would fail with an opaque error.
    """
    if task == "auto":
        numeric = np.issubdtype(np.asarray(y).dtype, np.number)
        n_unique = np.unique(y).size
        task = "regression" if numeric and n_unique > 10 else "classification"
    if task == "classification":
        _, counts = np.unique(np.asarray(y), return_counts=True)
        if int(counts.min()) >= int(cv):
            return StratifiedKFold(n_splits=cv, shuffle=True, random_state=0)
        _LOG.debug(
            "stratification impossible (smallest class has %d member(s) < cv=%d)"
            " — falling back to plain KFold",
            int(counts.min()),
            int(cv),
        )
    return KFold(n_splits=cv, shuffle=True, random_state=0)


def make_cv_splitter(task: str, y: Any, cv: int) -> Any:
    """The tuners' fold protocol, as a public helper.

    ``KFold(n_splits=cv, shuffle=True, random_state=0)`` for regression,
    ``StratifiedKFold`` for classification — falling back to the plain
    shuffled ``KFold`` when stratification is impossible (the smallest
    class holds fewer members than the fold count).  The tuners score
    every trial under exactly these folds, so scoring a *baseline*
    configuration with the same splitter is apples-to-apples (the
    playground's Tune button and the tuning notebook both do this).

    Parameters
    ----------
    task:
        ``'auto'`` (numeric targets with > 10 distinct values infer
        regression; anything else classification), ``'regression'`` or
        ``'classification'``.
    y:
        The target vector (anything ``numpy.asarray`` accepts).
    cv:
        Fold count (>= 2).

    Raises
    ------
    ModelError
        For an invalid ``cv`` or ``task`` argument.

    Examples
    --------
    >>> import numpy as np
    >>> from pharmaml.ml.tuner import make_cv_splitter
    >>> make_cv_splitter("regression", np.arange(30.0), 3)
    KFold(n_splits=3, random_state=0, shuffle=True)
    >>> make_cv_splitter("classification", ["a"] * 10 + ["b"] * 10, 2)
    StratifiedKFold(n_splits=2, random_state=0, shuffle=True)
    >>> make_cv_splitter("classification", ["a"] * 2 + ["b"] * 30, 4)
    KFold(n_splits=4, random_state=0, shuffle=True)
    >>> make_cv_splitter("regression", np.arange(10.0), 1)
    Traceback (most recent call last):
    ...
    pharmaml.exceptions.ModelError: cv must be an integer >= 2, got 1
    """
    if (
        isinstance(cv, bool)
        or not isinstance(cv, (int, np.integer))
        or int(cv) < 2
    ):
        raise ModelError(f"cv must be an integer >= 2, got {cv!r}")
    if task not in {"auto", "regression", "classification"}:
        raise ModelError(
            f"task must be 'auto', 'regression' or 'classification', got {task!r}"
        )
    return _make_splitter(task, np.asarray(y), int(cv))


def resource_bounds(hypermodel: HyperModel, resource: str) -> tuple[int, int]:
    """The declared ``[min, max]`` grid of a hypermodel's resource slot.

    The Hyperband ladder for a *shipped* hypermodel: the resource slot's
    own declared bounds ARE the ladder — ``max_resource`` is the grid's
    largest value (the full budget a plain ``Train`` runs at) and
    ``min_resource`` the smallest, so every rung resource stays inside
    the declared space.  The playground's Tune card uses this to size
    ``Hyperband`` without hardcoding the families' grids.

    Parameters
    ----------
    hypermodel:
        Callable ``(hp) -> estimator`` (e.g.
        :func:`build_ann_regressor`).
    resource:
        Name of the resource slot (e.g. ``'max_iter'``, ``'epochs'``).

    Returns
    -------
    tuple[int, int]
        ``(min_resource, max_resource)`` — the declared grid's first
        and last values.

    Raises
    ------
    ModelError
        When the hypermodel does not declare the slot, or declares it
        as anything other than an ``hp.Int`` grid (resources must be
        countable budgets).

    Examples
    --------
    >>> resource_bounds(build_ann_regressor, "max_iter")
    (200, 1000)
    >>> resource_bounds(build_hsvr, "epochs")
    Traceback (most recent call last):
        ...
    pharmaml.exceptions.ModelError: the hypermodel does not declare the resource hyperparameter 'epochs'
    """
    for spec in _collect_space(hypermodel):
        if spec.name == resource:
            if spec.kind != "int" or not spec.values:
                raise ModelError(
                    f"the resource hyperparameter {resource!r} must be an "
                    f"hp.Int slot with a discrete grid, got kind {spec.kind!r}"
                )
            return int(spec.values[0]), int(spec.values[-1])
    raise ModelError(
        f"the hypermodel does not declare the resource hyperparameter "
        f"{resource!r}"
    )


def _collect_space(hypermodel: HyperModel) -> list[_HyperParameterSpec]:
    """Run the hypermodel once in space-collection mode (defaults drawn).

    Raises
    ------
    ModelError
        When the hypermodel raises on its default configuration (the
        space can never be collected) or returns an object without
        ``fit``.
    """
    hp = HyperParameters()
    try:
        estimator = hypermodel(hp)
    except Exception as exc:
        raise ModelError(
            "the hypermodel failed during space collection (the default "
            f"configuration must build): {type(exc).__name__}: {exc}"
        ) from exc
    if not hasattr(estimator, "fit"):
        raise ModelError(
            "the hypermodel must return a scikit-learn-compatible estimator "
            f"with fit(); got {type(estimator).__name__}"
        )
    return hp.space


def _evaluate_trial(
    hypermodel: HyperModel,
    values: dict[str, Any],
    X: Any,
    y: Any,
    scorer: Any,
    splitter: Any,
) -> tuple[float, float, str | None]:
    """Build + cross-validate one config; returns ``(score, std, error)``.

    A fit that raises inside :func:`cross_val_score` is scored ``nan``
    (``error_score=np.nan``) rather than crashing the search; a build
    failure surfaces as the error string instead.
    """
    hp = HyperParameters(values=values)
    try:
        estimator = hypermodel(hp)
        scores = cross_val_score(
            estimator, X, y, scoring=scorer, cv=splitter, error_score=np.nan
        )
    except Exception as exc:  # noqa: BLE001 — a failed trial is a result, not a crash
        return float("nan"), float("nan"), f"{type(exc).__name__}: {exc}"
    return float(np.nanmean(scores)), float(np.nanstd(scores)), None


def _fold_slice(data: Any, indices: Any) -> Any:
    """Row-slice ``X`` / ``y`` for one fold (DataFrame/Series-aware)."""
    if hasattr(data, "iloc"):
        return data.iloc[indices]
    return np.asarray(data)[np.asarray(indices)]


def _intermediate_curve(fold_scores: Sequence[float]) -> list[float]:
    """Running means of the fold scores — the pruner's reported values.

    Optuna's ``trial.report(value, step)`` intermediate curve, in the
    toolkit's fold currency: after fold ``k`` the reported value is
    the mean of the first ``k`` fold scores.

        >>> from pharmaml.ml.tuner import _intermediate_curve
        >>> _intermediate_curve([0.5, 1.0, 1.5])
        [0.5, 0.75, 1.0]
    """
    return [float(np.nanmean(fold_scores[: i + 1])) for i in range(len(fold_scores))]


def _evaluate_trial_folds(
    hypermodel: HyperModel,
    values: dict[str, Any],
    X: Any,
    y: Any,
    scorer: Any,
    splitter: Any,
    pruner: PercentilePruner,
    completed_intermediates: list[list[float]],
) -> tuple[float, float, str | None, str, tuple[float, ...]]:
    """Build + fold-loop one config with pruning reports.

    The manual twin of :func:`_evaluate_trial` used when a pruner is
    wired in: iterate the splitter's folds, build a fresh estimator per
    fold, score with ``scorer(estimator, X_test, y_test)`` (the sklearn
    scorer call convention), and after every fold report the running
    mean to the pruner.  Returns
    ``(score, std, error, state, fold_scores)`` — a pruned trial comes
    back as ``(nan, nan, None, 'pruned', partial_folds)``; a fold that
    raises fails the whole trial with the error string.
    """
    fold_scores: list[float] = []
    try:
        for train_index, test_index in splitter.split(X, y):
            X_train = _fold_slice(X, train_index)
            X_test = _fold_slice(X, test_index)
            y_train = _fold_slice(y, train_index)
            y_test = _fold_slice(y, test_index)
            try:
                estimator = hypermodel(HyperParameters(values=values))
                estimator.fit(X_train, y_train)
                fold_scores.append(float(scorer(estimator, X_test, y_test)))
            except Exception as exc:  # noqa: BLE001 — a failed fold fails the trial
                return (
                    float("nan"),
                    float("nan"),
                    f"{type(exc).__name__}: {exc}",
                    "fail",
                    tuple(fold_scores),
                )
            intermediates = _intermediate_curve(fold_scores)
            _LOG.debug(
                "fold %d: score %.4f intermediate %.4f",
                len(fold_scores),
                fold_scores[-1],
                intermediates[-1],
            )
            if pruner.should_prune(completed_intermediates, intermediates):
                _LOG.debug(
                    "trial pruned after fold %d (running best %.4f)",
                    len(fold_scores),
                    intermediates[-1],
                )
                return float("nan"), float("nan"), None, "pruned", tuple(fold_scores)
    except Exception as exc:  # noqa: BLE001 — a broken splitter is a failed trial
        return (
            float("nan"),
            float("nan"),
            f"{type(exc).__name__}: {exc}",
            "fail",
            tuple(fold_scores),
        )
    if not fold_scores:
        return (
            float("nan"),
            float("nan"),
            "the splitter produced no folds",
            "fail",
            (),
        )
    return (
        float(np.nanmean(fold_scores)),
        float(np.nanstd(fold_scores)),
        None,
        "complete",
        tuple(fold_scores),
    )


def _validate_search_args(max_trials: Any, cv: Any, task: str) -> None:
    """The shared constructor guards (max_trials / cv / task)."""
    if (
        isinstance(max_trials, bool)
        or not isinstance(max_trials, (int, np.integer))
        or int(max_trials) < 1
    ):
        raise ModelError(f"max_trials must be an integer >= 1, got {max_trials!r}")
    if (
        isinstance(cv, bool)
        or not isinstance(cv, (int, np.integer))
        or int(cv) < 2
    ):
        raise ModelError(f"cv must be an integer >= 2, got {cv!r}")
    if task not in {"auto", "regression", "classification"}:
        raise ModelError(
            f"task must be 'auto', 'regression' or 'classification', got {task!r}"
        )


def _run_trials(
    *,
    hypermodel: HyperModel,
    space: list[_HyperParameterSpec],
    oracle: Callable[[list[TrialResult]], dict[str, Any]],
    X: Any,
    y: Any,
    scorer: Any,
    splitter: Any,
    max_trials: int,
    pruner: PercentilePruner | None,
    on_trial: Callable[[dict[str, Any]], None] | None,
    objective_label: str,
    label: str,
) -> TunerResults:
    """The trial loop shared by :class:`RandomSearch` and :class:`TPESearch`.

    ``oracle(trials_so_far)`` draws one trial's values (uniform for
    RandomSearch, the TPE below/above machinery for TPESearch).  With
    a pruner the trial is scored through the manual fold loop
    (:func:`_evaluate_trial_folds`); without one, the
    :func:`cross_val_score` fast path — unchanged behaviour for
    existing callers.  Every trial records its wall-clock duration,
    and the ``on_trial`` payload carries ``state`` and ``fold_scores``
    alongside the original keys.
    """
    trials: list[TrialResult] = []
    best: tuple[float, dict[str, Any]] | None = None  # (score, values)
    for trial_id in range(1, int(max_trials) + 1):
        started = perf_counter()
        values = oracle(trials)
        if pruner is None:
            score, std, error = _evaluate_trial(
                hypermodel, values, X, y, scorer, splitter
            )
            state: str | None = None
            fold_scores: tuple[float, ...] | None = None
        else:
            completed_curves = [
                _intermediate_curve(t.fold_scores)
                for t in trials
                if t.resolved_state == "complete"
                and t.fold_scores is not None
                and len(t.fold_scores) > 0
            ]
            score, std, error, state, fold_scores = _evaluate_trial_folds(
                hypermodel, values, X, y, scorer, splitter, pruner, completed_curves
            )
        trial = TrialResult(
            trial_id=trial_id,
            hyperparameters=values,
            score=score,
            score_std=std,
            error=error,
            state=state,
            fold_scores=fold_scores,
            duration=perf_counter() - started,
        )
        _LOG.debug(
            "trial %d/%d: score %.4f %s", trial_id, max_trials, score, values
        )
        trials.append(trial)
        if error is None and np.isfinite(score) and (best is None or score > best[0]):
            best = (score, values)
        if on_trial is not None:
            on_trial({
                "trial": trial_id,
                "total": int(max_trials),
                "score": score,
                "best_score": best[0] if best is not None else None,
                "error": error,
                "hyperparameters": values,
                "state": trial.resolved_state,
                "fold_scores": trial.fold_scores,
            })

    results = TunerResults(trials, objective_label, label=label)
    if best is not None:
        # Refit the winning configuration on the full data.
        winner = HyperParameters(values=best[1])
        results._best_estimator = hypermodel(winner).fit(X, y)
    return results


# ---------------------------------------------------------------------------
# RandomSearch
# ---------------------------------------------------------------------------
class RandomSearch:
    """Random search over the hypermodel's declared space.

    Parameters
    ----------
    hypermodel:
        Callable ``(hp) -> estimator`` (see :func:`build_ann_regressor`
        for the shape).
    objective:
        sklearn scorer name (``'r2'``, ``'accuracy'``, ...) or a
        callable ``(estimator, X, y) -> float``; higher is better.
    max_trials:
        Number of trials (>= 1).
    cv:
        Cross-validation fold count (>= 2).
    task:
        ``'auto'`` (numeric targets with > 10 distinct values infer
        regression; anything else classification/stratified folds),
        ``'regression'`` or ``'classification'``.
    seed:
        Integer seed for the value sampler and the fold shuffle.
    on_trial:
        Optional progress callback invoked after every trial with the
        payload ``{'trial': i, 'total': max_trials, 'score',
        'best_score', 'error', 'hyperparameters', 'state',
        'fold_scores'}`` — one call per sampled trial, in trial order
        (``best_score`` is ``None`` until a trial succeeds; ``state``
        is the trial's resolved state and ``fold_scores`` its per-fold
        objective values, ``None`` unless a pruner is wired in).
        Designed for GUI progress bars and ETA displays; it must never
        raise.
    pruner:
        Optional :class:`PercentilePruner` — with one, trials are
        scored through the manual fold loop and cut short
        (``state='pruned'``) when their running fold mean falls below
        the pruner's percentile of the completed trials at the same
        fold.  ``None`` (the default) keeps the
        :func:`sklearn.model_selection.cross_val_score` fast path —
        byte-identical behaviour for existing callers.

    Raises
    ------
    ModelError
        For invalid constructor values, an unknown objective, a
        hypermodel that does not return a fittable estimator, or when
        every trial fails.
    """

    def __init__(
        self,
        hypermodel: HyperModel,
        objective: str | Callable[..., float] = "r2",
        max_trials: int = 10,
        cv: int = 3,
        task: str = "auto",
        seed: int = 42,
        on_trial: Callable[[dict[str, Any]], None] | None = None,
        pruner: PercentilePruner | None = None,
    ) -> None:
        self.hypermodel = hypermodel
        self.objective = objective
        self.max_trials = max_trials
        self.cv = cv
        self.task = task
        self.seed = seed
        self.on_trial = on_trial
        self.pruner = pruner

    def _validate(self) -> None:
        _validate_search_args(self.max_trials, self.cv, self.task)
        if self.pruner is not None and not isinstance(self.pruner, PercentilePruner):
            raise ModelError(
                "pruner must be a PercentilePruner, got "
                f"{type(self.pruner).__name__}"
            )

    def search(self, X: Any, y: Any) -> TunerResults:
        """Run the search; returns :class:`TunerResults`.

        The winning estimator is rebuilt from ``best_params`` and fitted
        on the full ``(X, y)`` — available as ``results.best_estimator``.
        With a ``pruner``, trials whose running fold mean falls below
        the pruner's threshold are cut short and recorded with
        ``state='pruned'`` (and their partial fold scores).
        """
        self._validate()
        scorer, objective_label = _resolve_objective(self.objective)
        space = _collect_space(self.hypermodel)
        splitter = make_cv_splitter(self.task, y, int(self.cv))
        rng = np.random.default_rng(int(self.seed))

        def oracle(_trials: list[TrialResult]) -> dict[str, Any]:
            return {spec.name: spec.sample(rng) for spec in space}

        return _run_trials(
            hypermodel=self.hypermodel,
            space=space,
            oracle=oracle,
            X=X,
            y=y,
            scorer=scorer,
            splitter=splitter,
            max_trials=int(self.max_trials),
            pruner=self.pruner,
            on_trial=self.on_trial,
            objective_label=objective_label,
            label="RandomSearch",
        )




# ---------------------------------------------------------------------------
# Ready-made hypermodels
# ---------------------------------------------------------------------------
def build_ann_regressor(hp: HyperParameters) -> Any:
    """sklearn MLP regressor hypermodel (the legacy ANN upgrade).

    Searchable: ``n_layers`` (1-3), ``units`` (16-128 step 16),
    ``alpha`` (L2), ``learning_rate_init`` and the ``max_iter``
    resource (200-1000, step 100).
    """
    from sklearn.neural_network import MLPRegressor

    n_layers = hp.Int("n_layers", 1, 3, default=1)
    units = hp.Int("units", 16, 128, step=16, default=32)
    alpha = hp.Choice("alpha", [1e-4, 1e-3, 1e-2], default=1e-3)
    learning_rate_init = hp.Choice(
        "learning_rate_init", [1e-3, 3e-3], default=1e-3
    )
    max_iter = hp.Int("max_iter", 200, 1000, step=100, default=400)
    return MLPRegressor(
        hidden_layer_sizes=tuple(units for _ in range(n_layers)),
        alpha=alpha,
        learning_rate_init=learning_rate_init,
        max_iter=max_iter,
        random_state=42,
    )


def build_ann_classifier(hp: HyperParameters) -> Any:
    """sklearn MLP classifier hypermodel (the legacy ANN upgrade).

    Same searchable space as :func:`build_ann_regressor`.
    """
    from sklearn.neural_network import MLPClassifier

    n_layers = hp.Int("n_layers", 1, 3, default=1)
    units = hp.Int("units", 16, 128, step=16, default=32)
    alpha = hp.Choice("alpha", [1e-4, 1e-3, 1e-2], default=1e-3)
    learning_rate_init = hp.Choice(
        "learning_rate_init", [1e-3, 3e-3], default=1e-3
    )
    max_iter = hp.Int("max_iter", 200, 1000, step=100, default=400)
    return MLPClassifier(
        hidden_layer_sizes=tuple(units for _ in range(n_layers)),
        alpha=alpha,
        learning_rate_init=learning_rate_init,
        max_iter=max_iter,
        random_state=42,
    )


def build_deep_regressor(hp: HyperParameters) -> Any:
    """Deep MLP regressor hypermodel (PyTorch, ``batchnorm`` searchable).

    Searchable: ``n_layers`` (1-3), ``units`` (16-128 step 16),
    ``dropout`` (0-0.4 step 0.1), ``learning_rate``, ``activation``
    (relu/tanh/gelu) and ``batchnorm`` (Boolean) — plus the ``epochs``
    resource (30-150, step 10).  Requires the optional torch dependency
    (``python -m pip install -e '.[deep]'``).
    """
    from pharmaml.ml.neural import DeepMLPRegressor

    n_layers = hp.Int("n_layers", 1, 3, default=2)
    units = hp.Int("units", 16, 128, step=16, default=64)
    dropout = hp.Float("dropout", 0.0, 0.4, step=0.1, default=0.1)
    learning_rate = hp.Choice("learning_rate", [1e-3, 3e-4], default=1e-3)
    activation = hp.Choice("activation", ["relu", "tanh", "gelu"], default="relu")
    batchnorm = hp.Boolean("batchnorm", default=False)
    epochs = hp.Int("epochs", 30, 150, step=10, default=80)
    return DeepMLPRegressor(
        hidden_layers=tuple(units for _ in range(n_layers)),
        dropout=dropout,
        learning_rate=learning_rate,
        activation=activation,
        batchnorm=batchnorm,
        epochs=epochs,
        patience=10,
        random_state=42,
    )


def build_deep_classifier(hp: HyperParameters) -> Any:
    """Deep MLP classifier hypermodel (PyTorch, ``batchnorm`` searchable).

    Same searchable space as :func:`build_deep_regressor`.
    """
    from pharmaml.ml.neural import DeepMLPClassifier

    n_layers = hp.Int("n_layers", 1, 3, default=2)
    units = hp.Int("units", 16, 128, step=16, default=64)
    dropout = hp.Float("dropout", 0.0, 0.4, step=0.1, default=0.1)
    learning_rate = hp.Choice("learning_rate", [1e-3, 3e-4], default=1e-3)
    activation = hp.Choice("activation", ["relu", "tanh", "gelu"], default="relu")
    batchnorm = hp.Boolean("batchnorm", default=False)
    epochs = hp.Int("epochs", 30, 150, step=10, default=80)
    return DeepMLPClassifier(
        hidden_layers=tuple(units for _ in range(n_layers)),
        dropout=dropout,
        learning_rate=learning_rate,
        activation=activation,
        batchnorm=batchnorm,
        epochs=epochs,
        patience=10,
        random_state=42,
    )


def build_hsvr(hp: HyperParameters) -> Any:
    """:class:`~pharmaml.ml.hierarchical.HierarchicalSVR` hypermodel.

    Searchable: ``n_clusters`` (2-5), ``C``, ``gamma`` and the local
    blending ``alpha`` (0-1, step 0.1).  Declares no resource slot, so
    :class:`Hyperband` over it raises by contract — use
    :class:`RandomSearch`.
    """
    from pharmaml.ml.hierarchical import HierarchicalSVR

    n_clusters = hp.Int("n_clusters", 2, 5, default=3)
    C = hp.Choice("C", [0.1, 1.0, 10.0], default=1.0)
    gamma = hp.Choice("gamma", ["scale", "auto"], default="scale")
    alpha = hp.Float("alpha", 0.0, 1.0, step=0.1, default=0.8)
    return HierarchicalSVR(
        n_clusters=n_clusters, C=C, gamma=gamma, alpha=alpha, random_state=42
    )


# ---------------------------------------------------------------------------
# (100x-169) the registry-grid hypermodels
# ---------------------------------------------------------------------------
#: Registry families that deliberately carry NO generated hypermodel.
#: ``voting`` / ``stacking`` are meta-ensembles over other families (the
#: Ensemble card owns their composition); ``gaussian_process`` /
#: ``gaussian_process_classifier`` grid over kernel OBJECTS, not
#: name->value hyperparameters; ``linear_regression`` has an empty grid;
#: ``ann`` / ``dnn`` / ``hsvr`` have bespoke hand-written spaces above;
#: ``dnn_residual`` / ``dnn_numpy`` are the dnn family's twins (the
#: ``dnn`` token already tunes the family).
_REGISTRY_TUNE_EXCLUSIONS: frozenset[str] = frozenset(
    {
        "voting",
        "stacking",
        "gaussian_process",
        "gaussian_process_classifier",
        "linear_regression",
        "ann",
        "dnn",
        "hsvr",
        "dnn_residual",
        "dnn_numpy",
    }
)

#: Generated builders, keyed ``(registry token, task)`` -- built lazily
#: and cached so ``registry_hypermodel`` is identity-stable (the GUI
#: resolves builders by NAME, the CLI by (token, task), and both must
#: see the very same callable).
_REGISTRY_HYPERMODEL_CACHE: dict[tuple[str, str], HyperModel] = {}


def _registry_tune_pairs() -> list[tuple[str, str]]:
    """The ``(token, task)`` pairs every grid-bearing family offers."""
    from pharmaml.ml.models import MODEL_REGISTRY

    pairs: list[tuple[str, str]] = []
    for key, spec in MODEL_REGISTRY.items():
        if key in _REGISTRY_TUNE_EXCLUSIONS or not spec.param_grid:
            continue
        tasks = (
            ("regression", "classification")
            if spec.task == "both"
            else (spec.task,)
        )
        pairs.extend((key, task) for task in tasks)
    return pairs


def registry_hypermodel(name: str, task: str) -> HyperModel:
    """Derive a hypermodel from a registry family's own ``param_grid``.

    (100x-169) the Tune surfaces (the ``ml tune`` CLI and the
    playground's Tune card) used to search only the three bespoke
    families -- ann / dnn / hsvr -- which is exactly the "hyperparameter
    optimization is only available for limited models" report.  The
    factory here closes the gap: EVERY grid-bearing family in
    :data:`~pharmaml.ml.models.MODEL_REGISTRY` becomes a hypermodel
    whose searchable space IS the registry's own declared grid, so the
    keras-tuner-style searchers (RandomSearch / TPESearch) and the
    registry's GridSearchCV sweep the same values, and the leaderboard's
    ``k=v`` tokens mean the same thing on both surfaces.

    The builder calls :func:`~pharmaml.ml.models.build_model` per trial
    (aliases resolve, dual-task families dispatch to the task's own
    estimator class, ``random_state=42`` comes with the registry's
    factories), then draws every grid slot as an ``hp.Choice`` and
    ``set_params`` the drawn values onto the estimator.  A missing
    optional backend (xgboost / lightgbm / catboost) raises the
    registry's own :class:`~pharmaml.exceptions.DependencyError` from
    the failing trial -- the search's all-trials-failed error carries
    the install hint.

    Parameters
    ----------
    name:
        Registry token or alias (``'random_forest'``, ``'rf'``).
    task:
        ``'regression'`` or ``'classification'``.

    Returns
    -------
    HyperModel
        A cached ``(hp) -> estimator`` builder whose ``__name__``
        follows the module convention --
        ``build_random_forest_regressor`` / ``build_knn_classifier``.

    Raises
    ------
    ModelError
        Unknown family, task mismatch with the registry, or a family
        with no grid to search (the exclusions above).

    Examples
    --------
    >>> builder = registry_hypermodel("random_forest", "regression")
    >>> builder.__name__
    'build_random_forest_regressor'
    >>> hp = HyperParameters()
    >>> estimator = builder(hp)
    >>> sorted(spec.name for spec in hp.space)
    ['max_depth', 'min_samples_split', 'n_estimators']
    >>> estimator.n_estimators            # collection mode: grid[0]
    100

    Trial mode threads the drawn values through:

    >>> hp = HyperParameters(values={"n_neighbors": 11, "weights": "distance"})
    >>> registry_hypermodel("knn", "classification")(hp).n_neighbors
    11

    The builder is cached (identity-stable), and refusals are typed:

    >>> registry_hypermodel("knn", "regression") is registry_hypermodel("knn", "regression")
    True
    >>> registry_hypermodel("banana", "regression")  # doctest: +ELLIPSIS
    Traceback (most recent call last):
    ...
    pharmaml.exceptions.ModelError: Unknown model 'banana'. Registered models: ...
    >>> registry_hypermodel("ridge", "classification")
    Traceback (most recent call last):
    ...
    pharmaml.exceptions.ModelError: Model 'ridge' supports 'regression', not 'classification'
    >>> registry_hypermodel("linear_regression", "regression")
    Traceback (most recent call last):
    ...
    pharmaml.exceptions.ModelError: the model 'linear_regression' declares no param_grid to search
    """
    from pharmaml.ml.models import MODEL_REGISTRY, resolve_model_name

    key = resolve_model_name(name)
    if task not in {"regression", "classification"}:
        raise ModelError(
            f"task must be 'regression' or 'classification', got {task!r}"
        )
    spec = MODEL_REGISTRY[key]
    if spec.task != "both" and spec.task != task:
        raise ModelError(
            f"Model {key!r} supports {spec.task!r}, not {task!r}"
        )
    if not spec.param_grid:
        raise ModelError(
            f"the model {key!r} declares no param_grid to search"
        )
    cached = _REGISTRY_HYPERMODEL_CACHE.get((key, task))
    if cached is not None:
        return cached

    grid = spec.param_grid
    token, suffix = key, "regressor" if task == "regression" else "classifier"

    def build(hp: HyperParameters) -> Any:
        from pharmaml.ml.models import build_model

        estimator = build_model(token, task)
        for slot in sorted(grid):
            values = list(grid[slot])
            estimator.set_params(**{slot: hp.Choice(slot, values)})
        return estimator

    build.__name__ = f"build_{token}_{suffix}"
    build.__qualname__ = build.__name__
    build.__doc__ = (
        f"(100x-169) registry hypermodel for {token!r} ({task}): the "
        f"searchable space IS MODEL_REGISTRY[{token!r}].param_grid -- "
        f"{', '.join(sorted(grid))} -- sampled as hp.Choice slots."
    )
    _REGISTRY_HYPERMODEL_CACHE[(key, task)] = build
    return build


def registry_hypermodels() -> dict[tuple[str, str], HyperModel]:
    """The full ``(token, task) -> builder`` registry-grid mapping.

    Every grid-bearing, non-excluded
    :data:`~pharmaml.ml.models.MODEL_REGISTRY` family for exactly the
    task(s) the registry itself declares.  The CLI's ``ml tune`` and the
    playground's Tune card both resolve through this mapping (plus the
    five bespoke builders), pinned together by the test suite so the
    surfaces cannot drift.

    Examples
    --------
    >>> mapping = registry_hypermodels()
    >>> ("random_forest", "regression") in mapping
    True
    >>> mapping[("ridge", "regression")].__name__
    'build_ridge_regressor'
    >>> ("hsvr", "regression") in mapping      # bespoke, not generated
    False
    >>> ("voting", "regression") in mapping    # meta-ensemble
    False
    """
    return {pair: registry_hypermodel(*pair) for pair in _registry_tune_pairs()}


def hypermodel_by_name(name: str) -> HyperModel:
    """Resolve a hypermodel by its exported builder name.

    The playground's Tune card carries builder NAMES (strings resolved
    on the worker thread, so the GUI never imports ``pharmaml`` at
    module scope); this is the name -> callable side of that contract,
    covering the five bespoke builders plus every generated registry
    builder.  Unknown names raise the typed error.

    Examples
    --------
    >>> hypermodel_by_name("build_hsvr") is build_hsvr
    True
    >>> hypermodel_by_name("build_knn_classifier").__name__
    'build_knn_classifier'
    >>> hypermodel_by_name("build_nope_regressor")
    Traceback (most recent call last):
    ...
    pharmaml.exceptions.ModelError: no hypermodel named 'build_nope_regressor' (known: the build_* builders of pharmaml.ml.tuner)
    """
    bespoke: dict[str, HyperModel] = {
        "build_ann_regressor": build_ann_regressor,
        "build_ann_classifier": build_ann_classifier,
        "build_deep_regressor": build_deep_regressor,
        "build_deep_classifier": build_deep_classifier,
        "build_hsvr": build_hsvr,
    }
    if name in bespoke:
        return bespoke[name]
    for builder in registry_hypermodels().values():
        if builder.__name__ == name:
            return builder
    raise ModelError(
        f"no hypermodel named {name!r} (known: the build_* builders "
        "of pharmaml.ml.tuner)"
    )
