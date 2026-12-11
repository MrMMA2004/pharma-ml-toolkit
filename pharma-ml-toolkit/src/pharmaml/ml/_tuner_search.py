"""Search algorithms over the tuner engine (the r469 split).

The search-algorithms half of :mod:`pharmaml.ml.tuner` -- Optuna-style
TPE (the Parzen math, ``TPESearch``), ``Hyperband`` successive halving
and ``HyperparameterImportance``/``param_importances`` — moved VERBATIM when
``tuner`` split along its engine/search seam (the r465 catalog / r468
features precedent); the hub re-exports the public surface so every
caller and the module ``__all__`` keep resolving identically.  The
thirteen engine names (HyperParameters/TrialResult/TunerResults/…/
_run_trials) import from :mod:`pharmaml.ml._tuner_engine` — the single
family-to-engine dependency, one-directional (the engine never imports
this module), no cycle.
"""
from __future__ import annotations

import math
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from typing import Any

import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor

from pharmaml.exceptions import ModelError
from pharmaml.ml._tuner_engine import (
    _LOG,
    HyperModel,
    HyperParameters,
    PercentilePruner,
    TrialResult,
    TunerResults,
    _collect_space,
    _evaluate_trial,
    _HyperParameterSpec,
    _resolve_objective,
    _run_trials,
    _validate_search_args,
    make_cv_splitter,
)


# ---------------------------------------------------------------------------
# TPESearch — Optuna's Tree-structured Parzen Estimator
# ---------------------------------------------------------------------------
def _gamma(n: int, cap: int = 25) -> int:
    """TPE's below-set size: ``gamma(n) = min(ceil(0.1 * n), cap)``.

    Optuna's ``default_gamma`` — the number of best trials the below
    mixture is fitted to::

        >>> from pharmaml.ml.tuner import _gamma
        >>> [_gamma(n) for n in (0, 1, 9, 10, 11, 60, 250)]
        [0, 1, 1, 1, 2, 6, 25]

    The cap clamps the below set for large ``n`` (Optuna pins it at
    25; ``gamma_cap`` lets a search shrink it further).
    """
    return min(math.ceil(0.1 * n), int(cap))


def _below_above_split(
    completed: Sequence[TrialResult], gamma_n: int
) -> tuple[list[TrialResult], list[TrialResult]]:
    """Split the completed trials into the below (best) and above sets.

    Higher-is-better, ties resolved towards the earlier trial (Python's
    stable sort over the evaluation order) — Optuna's
    ``_split_complete_trials`` rule; both sets come back in trial
    order (Optuna sorts its split the same way)::

        >>> from pharmaml.ml.tuner import TrialResult, _below_above_split
        >>> trials = [TrialResult(i, {}, float(i), 0.0) for i in (1, 2, 3)]
        >>> below, above = _below_above_split(trials, 1)
        >>> [t.trial_id for t in below], [t.trial_id for t in above]
        ([3], [1, 2])
        >>> tied = [TrialResult(i, {}, 1.0, 0.0) for i in (1, 2)]
        >>> below, _ = _below_above_split(tied, 1)
        >>> below[0].trial_id          # the tie keeps the earlier trial
        1
    """
    ranked = sorted(completed, key=lambda t: t.score, reverse=True)
    below = sorted(ranked[:gamma_n], key=lambda t: t.trial_id)
    above = sorted(ranked[gamma_n:], key=lambda t: t.trial_id)
    return below, above


def _parzen_kernels(
    observations: Sequence[float], low: float, high: float
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Fit one Parzen (KDE) mixture over ``[low, high]``.

    Optuna's ``_ParzenEstimator`` recipe, univariate form: one normal
    kernel per observation plus ONE prior kernel at the domain centre
    (``sigma = high - low``, weight 1 — ``consider_prior`` with
    ``prior_weight=1``).  The observation bandwidths are the sorted
    neighbour gaps with the array padded at the ends by ``low`` /
    ``high`` (the endpoint rule), clipped by the magic clip to
    ``[(high-low)/min(100, 1+n_kernels), high-low]`` where
    ``n_kernels`` counts observations plus the prior.  Weights are
    uniform over the observations plus the prior, normalized.  A
    zero-observation mixture (the startup edge) is the prior kernel
    alone.

    Returns ``(mus, sigmas, weights)``.
    """
    span = high - low
    mus = np.sort(np.asarray(observations, dtype=float))
    k = int(mus.size)
    if k == 0:
        return (
            np.array([(low + high) / 2.0]),
            np.array([span]),
            np.array([1.0]),
        )
    padded = np.concatenate(([low], mus, [high]))
    sigmas = np.maximum(padded[1:-1] - padded[:-2], padded[2:] - padded[1:-1])
    n_kernels = k + 1  # + 1 for the prior kernel (Optuna's own count)
    sigmas = np.clip(sigmas, span / min(100, 1 + n_kernels), span)
    mus = np.append(mus, (low + high) / 2.0)
    sigmas = np.append(sigmas, span)
    weights = np.full(k + 1, 1.0)
    return mus, sigmas, weights / weights.sum()


def _parzen_logpdf(
    x: float, mus: np.ndarray, sigmas: np.ndarray, weights: np.ndarray
) -> float:
    """``log sum_k w_k * N(x; mu_k, sigma_k)`` — one mixture's log-density."""
    logs = (
        np.log(weights)
        - np.log(np.sqrt(2.0 * np.pi) * sigmas)
        - 0.5 * ((x - mus) / sigmas) ** 2
    )
    peak = float(np.max(logs))
    if peak == -math.inf:
        return -math.inf
    return peak + float(np.log(np.sum(np.exp(logs - peak))))


def _categorical_weights(
    observations: Sequence[Any], values: Sequence[Any]
) -> np.ndarray:
    """Smoothed categorical weights: counts plus a uniform prior.

    Each observed value adds weight 1 to its slot, the prior weight
    1.0 is spread uniformly over the choices, and the vector is
    normalized — a zero-observation mixture is the uniform
    distribution (Optuna's smoothed categorical counts).
    """
    counts = np.zeros(len(values), dtype=float)
    for observed in observations:
        for index, choice in enumerate(values):
            if choice == observed:
                counts[index] += 1.0
                break
    weights = counts + 1.0 / len(values)
    return weights / weights.sum()


def _tpe_sample_categorical(
    values: tuple[Any, ...],
    below_obs: Sequence[Any],
    above_obs: Sequence[Any],
    rng: np.random.Generator,
    n_candidates: int,
) -> Any:
    """Draw one categorical value with the TPE below/above rule.

    Candidates are drawn from the below smoothed counts; each is scored
    by ``log p_below - log p_above`` (a degenerate above set with no
    observations contributes 0 — its uniform log-density is constant
    and would not change the argmax); the argmax wins (ties keep the
    first candidate).
    """
    below_weights = _categorical_weights(below_obs, values)
    above_weights = _categorical_weights(above_obs, values)
    best_index, best_score = 0, -math.inf
    for _ in range(n_candidates):
        index = int(rng.choice(len(values), p=below_weights))
        score = math.log(below_weights[index])
        if above_obs:
            score -= math.log(above_weights[index])
        if score > best_score:
            best_index, best_score = index, score
    return values[best_index]


def _tpe_sample_numeric(
    spec: _HyperParameterSpec,
    below_obs: Sequence[float],
    above_obs: Sequence[float],
    rng: np.random.Generator,
    n_candidates: int,
) -> Any:
    """Draw one int/float value with the Parzen below/above machinery.

    The working domain follows Optuna: plain floats stay in ``[low,
    high]`` (the log domain when ``spec.log`` — observations and bounds
    transformed with ``log``, draws back with ``exp``); stepped floats
    widen the domain by ``+/- step/2`` and round drawn candidates back
    onto the step grid; ints are continuous over ``[low - 0.5,
    high + 0.5]`` and rounded.  Each candidate is drawn from the below
    mixture (component by weights, then a normal clipped to the domain
    bounds — the honest clipped-normal truncation, not Optuna's true
    truncated normal) and scored by ``log pdf_below - log pdf_above``
    evaluated at the candidate's own value; the argmax wins (ties keep
    the first candidate).  A degenerate above set with no observations
    scores 0 for every candidate, i.e. the acquisition reduces to
    ``log pdf_below``.
    """
    log_mode = spec.kind == "float" and bool(spec.log)
    step: float | None = None
    low, high = float(spec.low), float(spec.high)
    if spec.kind == "int":
        # Int slots declare a discrete grid, not low/high bounds — the
        # grid's endpoints ARE the declared [min, max].
        if not spec.values:
            return 0
        low, high = float(spec.values[0]), float(spec.values[-1])
        if high <= low:
            return int(low)
        work_low, work_high = low - 0.5, high + 0.5
        below_work = [float(v) for v in below_obs]
        above_work = [float(v) for v in above_obs]
    elif log_mode:
        if high <= low or low <= 0.0:
            return low
        work_low, work_high = math.log(low), math.log(high)
        below_work = [math.log(float(v)) for v in below_obs]
        above_work = [math.log(float(v)) for v in above_obs]
    else:
        if high <= low:
            return low
        if spec.kind == "float" and spec.step is not None:
            step = float(spec.step)
            work_low, work_high = low - step / 2.0, high + step / 2.0
        else:
            work_low, work_high = low, high
        below_work = [float(v) for v in below_obs]
        above_work = [float(v) for v in above_obs]

    def candidate(x: float) -> tuple[int | float, float]:
        """A clipped draw -> ``(param value, working-domain coordinate)``."""
        if spec.kind == "int":
            int_value = int(min(max(round(x), low), high))
            return int_value, float(int_value)
        if log_mode:
            log_value = float(min(max(math.exp(x), low), high))
            return log_value, math.log(log_value)
        plain = float(min(max(x, low), high))
        if step is not None:
            n_steps = round((plain - low) / step)
            plain = float(min(max(low + n_steps * step, low), high))
        return plain, plain

    below_mus, below_sigmas, below_weights = _parzen_kernels(
        below_work, work_low, work_high
    )
    above_mus, above_sigmas, above_weights = _parzen_kernels(
        above_work, work_low, work_high
    )
    best_value: int | float | None = None
    best_score = -math.inf
    for _ in range(n_candidates):
        index = int(rng.choice(len(below_mus), p=below_weights))
        draw = float(
            min(max(rng.normal(below_mus[index], below_sigmas[index]), work_low), work_high)
        )
        value, coordinate = candidate(draw)
        score = _parzen_logpdf(coordinate, below_mus, below_sigmas, below_weights)
        if above_work:
            score -= _parzen_logpdf(
                coordinate, above_mus, above_sigmas, above_weights
            )
        if score > best_score:
            best_value, best_score = value, score
    if best_value is None:  # pragma: no cover - n_candidates validated >= 1
        return low
    return best_value


def _tpe_sample_param(
    spec: _HyperParameterSpec,
    below_obs: Sequence[Any],
    above_obs: Sequence[Any],
    rng: np.random.Generator,
    n_candidates: int,
) -> Any:
    """Route one slot through the TPE machinery (fixed -> its constant)."""
    if spec.kind == "fixed":
        return spec.values[0]
    if spec.kind in ("choice", "boolean"):
        return _tpe_sample_categorical(
            spec.values, below_obs, above_obs, rng, n_candidates
        )
    return _tpe_sample_numeric(spec, below_obs, above_obs, rng, n_candidates)


def _tpe_values(
    space: Sequence[_HyperParameterSpec],
    trials: Sequence[TrialResult],
    rng: np.random.Generator,
    n_startup_trials: int,
    n_ei_candidates: int,
    gamma_cap: int,
) -> dict[str, Any]:
    """Draw one trial's values with the TPE below/above rule.

    ``n = len(completed) + len(pruned)`` — failed trials never inform
    the sampler (Optuna's own count).  Below ``n_startup_trials``
    every parameter is a uniform ``spec.sample(rng)`` draw — the honest
    bootstrap, and byte-identical to :class:`RandomSearch`'s sequence
    for the same seed.  From there on: ``below`` is the top
    ``gamma(n) = min(ceil(0.1 n), gamma_cap)`` completed trials by
    score, ``above`` every other completed trial (pruned and failed
    trials are excluded from both mixtures — the honest scope; Optuna
    fills its below set with pruned trials once the complete ones run
    out), and each parameter is drawn through the Parzen machinery.
    """
    completed = [t for t in trials if t.resolved_state == "complete"]
    pruned = [t for t in trials if t.resolved_state == "pruned"]
    n = len(completed) + len(pruned)
    if n < n_startup_trials:
        _LOG.debug(
            "tpe trial %d: startup (n=%d < n_startup_trials=%d) — uniform draw",
            len(trials) + 1,
            n,
            n_startup_trials,
        )
        return {spec.name: spec.sample(rng) for spec in space}
    gamma_n = _gamma(n, gamma_cap)
    below, above = _below_above_split(completed, gamma_n)
    _LOG.debug(
        "tpe trial %d: n=%d gamma=%d — below=%d above=%d",
        len(trials) + 1,
        n,
        gamma_n,
        len(below),
        len(above),
    )
    values: dict[str, Any] = {}
    for spec in space:
        below_obs = [t.hyperparameters[spec.name] for t in below]
        above_obs = [t.hyperparameters[spec.name] for t in above]
        values[spec.name] = _tpe_sample_param(
            spec, below_obs, above_obs, rng, n_ei_candidates
        )
    return values


class TPESearch:
    """Tree-structured Parzen Estimator search — Optuna's flagship sampler.

    The ``TPESampler`` programming model absorbed into the house
    ``hypermodel(hp) -> estimator`` contract (no optuna dependency,
    exactly the re-implementation move the Keras-Tuner round made):
    every trial splits the informative trials into a small ``below``
    (best) set of size ``gamma(n) = min(ceil(0.1 n), gamma_cap)`` and
    the ``above`` rest, fits one Parzen (KDE) mixture per
    hyperparameter to each set — the observation-bandwidth / prior
    kernel / magic-clip recipe documented on
    :func:`_parzen_kernels` — draws ``n_ei_candidates`` candidates
    from the below mixture and keeps the argmax of
    ``log pdf_below - log pdf_above`` (the expected-improvement
    surrogate).  The first ``n_startup_trials`` informative trials are
    plain uniform draws.  ``n`` counts COMPLETE + PRUNED trials —
    failed trials never inform the sampler (Optuna's own rule).

    Honest deviations from Optuna (one line each, all recorded in
    ``scratch/shap_optuna_review.md`` §2):

    * sampling is independent per parameter — no multivariate KDE,
      ``group`` decomposition or ``constant_liar`` (the toolkit's
      categorical-rich spaces make the univariate Parzen the honest
      scope);
    * pruned trials are EXCLUDED from both mixtures (Optuna fills the
      below set with pruned trials after the complete ones are used
      up);
    * candidates are clipped normals, not true truncated normals (the
      clip is the documented simplification of Optuna's truncation).

    Same ``search(X, y) -> TunerResults`` contract as
    :class:`RandomSearch`: the winning estimator is rebuilt from
    ``best_params`` and refitted on the full data, progress callbacks
    fire per trial, and two searches with the same seed and data
    produce identical trial sequences.

    Parameters
    ----------
    hypermodel, objective, max_trials, cv, task, seed, on_trial, pruner:
        Same contract as :class:`RandomSearch`.
    n_startup_trials:
        Informative-trial count before the Parzen machinery takes over
        (integer >= 0; the first trials are uniform draws).
    n_ei_candidates:
        Candidates drawn from the below mixture per parameter per
        trial (integer >= 1; Optuna's default 24).
    gamma_cap:
        Upper bound on the below-set size ``gamma(n)`` (integer >= 1;
        Optuna's default cap is 25).

    Raises
    ------
    ModelError
        For invalid constructor values, an unknown objective, a
        hypermodel that does not return a fittable estimator, or when
        every trial fails.

    Examples
    --------
    >>> import numpy as np
    >>> from pharmaml.ml.tuner import RandomSearch, TPESearch, build_ann_regressor
    >>> rng = np.random.default_rng(7)
    >>> X = rng.uniform(0, 1, (60, 3))
    >>> y = 3.0 * X[:, 0] + 1.0
    >>> tuner = TPESearch(build_ann_regressor, objective="r2",
    ...                   max_trials=5, cv=2, seed=11, n_startup_trials=2)
    >>> results = tuner.search(X, y)
    >>> results.best_score > 0.9         # a linear surface is learnable
    True
    >>> results.summary().splitlines()[0]
    'TPESearch: 5 trial(s), objective=r2'
    >>> twin = TPESearch(build_ann_regressor, objective="r2",
    ...                 max_trials=5, cv=2, seed=11,
    ...                 n_startup_trials=2).search(X, y)
    >>> twin.best_params == results.best_params   # deterministic
    True
    >>> rand = RandomSearch(build_ann_regressor, max_trials=2, cv=2,
    ...                     seed=5).search(X, y)
    >>> tpe = TPESearch(build_ann_regressor, max_trials=2, cv=2, seed=5,
    ...                 n_startup_trials=10).search(X, y)
    >>> [t.hyperparameters for t in tpe.trials] == [t.hyperparameters for t in rand.trials]
    True
    >>> TPESearch(build_ann_regressor, max_trials=0).search(X, y)
    Traceback (most recent call last):
    ...
    pharmaml.exceptions.ModelError: max_trials must be an integer >= 1, got 0
    >>> TPESearch(build_ann_regressor, n_ei_candidates=0).search(X, y)
    Traceback (most recent call last):
    ...
    pharmaml.exceptions.ModelError: n_ei_candidates must be an integer >= 1, got 0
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
        n_startup_trials: int = 10,
        n_ei_candidates: int = 24,
        gamma_cap: int = 25,
    ) -> None:
        self.hypermodel = hypermodel
        self.objective = objective
        self.max_trials = max_trials
        self.cv = cv
        self.task = task
        self.seed = seed
        self.on_trial = on_trial
        self.pruner = pruner
        self.n_startup_trials = n_startup_trials
        self.n_ei_candidates = n_ei_candidates
        self.gamma_cap = gamma_cap

    def _validate(self) -> None:
        _validate_search_args(self.max_trials, self.cv, self.task)
        if self.pruner is not None and not isinstance(self.pruner, PercentilePruner):
            raise ModelError(
                "pruner must be a PercentilePruner, got "
                f"{type(self.pruner).__name__}"
            )
        if (
            isinstance(self.n_startup_trials, bool)
            or not isinstance(self.n_startup_trials, (int, np.integer))
            or int(self.n_startup_trials) < 0
        ):
            raise ModelError(
                f"n_startup_trials must be an integer >= 0, "
                f"got {self.n_startup_trials!r}"
            )
        if (
            isinstance(self.n_ei_candidates, bool)
            or not isinstance(self.n_ei_candidates, (int, np.integer))
            or int(self.n_ei_candidates) < 1
        ):
            raise ModelError(
                f"n_ei_candidates must be an integer >= 1, "
                f"got {self.n_ei_candidates!r}"
            )
        if (
            isinstance(self.gamma_cap, bool)
            or not isinstance(self.gamma_cap, (int, np.integer))
            or int(self.gamma_cap) < 1
        ):
            raise ModelError(f"gamma_cap must be an integer >= 1, got {self.gamma_cap!r}")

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

        def oracle(trials: list[TrialResult]) -> dict[str, Any]:
            return _tpe_values(
                space,
                trials,
                rng,
                int(self.n_startup_trials),
                int(self.n_ei_candidates),
                int(self.gamma_cap),
            )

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
            label="TPESearch",
        )


# ---------------------------------------------------------------------------
# Hyperband
# ---------------------------------------------------------------------------
def _hyperband_total_trials(eta: int, r_max: int, r_min: int) -> int:
    """Exact evaluation count of the full Hyperband bracket schedule.

    Mirrors :meth:`Hyperband.search`'s own arithmetic (bracket widths
    and the ``ceil(n / eta)`` rung shrink) without touching a
    hypermodel, so progress consumers can show ``trial / total`` and
    an ETA before the first trial finishes::

        >>> from pharmaml.ml.tuner import _hyperband_total_trials
        >>> _hyperband_total_trials(3, 81, 3)   # the classic textbook grid
        70

    The count assumes no bracket aborts early (every rung producing
    at least one scored config); a doomed bracket stops short and the
    real trial count lands below this figure.
    """
    s_max = math.floor(math.log(r_max / r_min, eta)) if r_max > r_min else 0
    total = 0
    for bracket in range(s_max + 1):
        configs = math.ceil((s_max + 1) * eta**bracket / (bracket + 1))
        for _rung in range(bracket + 1):
            total += configs
            configs = math.ceil(configs / eta)
    return total


class Hyperband:
    """Hyperband successive halving over a resource hyperparameter.

    Classic schedule (Li et al., 2013) with ``eta`` (default 3): bracket
    ``s`` starts ``n(s)`` fresh configs at resource ``max_resource /
    eta**s``; every rung keeps only the top ``ceil(n / eta)`` configs
    and multiplies their resource by ``eta``.  Every rung evaluation is
    recorded as a trial, so ``results.trials`` mixes budgets by design.

    Parameters
    ----------
    hypermodel:
        Callable ``(hp) -> estimator``.  Must declare the resource slot
        by name — e.g. ``hp.Int("epochs", 30, 150)`` — the tuner
        overrides its value per rung (clamped to
        ``[min_resource, max_resource]``).
    resource:
        Name of the resource hyperparameter (default ``'epochs'``).
    max_resource:
        Largest resource budget (integer >= ``min_resource``).
    min_resource:
        Smallest resource budget (>= 1).
    eta:
        Halving/promotion factor (>= 2).
    objective, cv, task, seed:
        Same contract as :class:`RandomSearch`.
    on_trial:
        Optional progress callback invoked after every rung evaluation
        with the payload ``{'trial': i, 'total': n, 'score',
        'best_score', 'error', 'resource'}`` — ``total`` is the exact
        evaluation count of the full bracket schedule (mirrored by
        :func:`_hyperband_total_trials`), so ``i / total`` is a honest
        progress fraction for ETA displays.  A rung where every config
        fails ends its bracket early, leaving ``total`` an overestimate
        for that (already doomed) search.  The callback must never
        raise.

    Raises
    ------
    ModelError
        For invalid constructor values, when the hypermodel does not
        declare the ``resource`` slot, or when every trial fails.

    See Also
    --------
    resource_bounds:
        The declared grid of a shipped hypermodel's resource slot —
        the ``(min_resource, max_resource)`` pair that keeps every
        rung inside the family's declared space.
    """

    def __init__(
        self,
        hypermodel: HyperModel,
        objective: str | Callable[..., float] = "r2",
        resource: str = "epochs",
        max_resource: int = 81,
        min_resource: int = 3,
        eta: int = 3,
        cv: int = 3,
        task: str = "auto",
        seed: int = 42,
        on_trial: Callable[[dict[str, Any]], None] | None = None,
    ) -> None:
        self.hypermodel = hypermodel
        self.objective = objective
        self.resource = resource
        self.max_resource = max_resource
        self.min_resource = min_resource
        self.eta = eta
        self.cv = cv
        self.task = task
        self.seed = seed
        self.on_trial = on_trial

    def _validate(self) -> None:
        for name, value in (("max_resource", self.max_resource),
                            ("min_resource", self.min_resource)):
            if isinstance(value, bool) or not isinstance(value, (int, np.integer)) or int(value) < 1:
                raise ModelError(f"{name} must be an integer >= 1, got {value!r}")
        if int(self.min_resource) > int(self.max_resource):
            raise ModelError(
                f"min_resource {self.min_resource} > max_resource {self.max_resource}"
            )
        if isinstance(self.eta, bool) or not isinstance(self.eta, (int, np.integer)) or int(self.eta) < 2:
            raise ModelError(f"eta must be an integer >= 2, got {self.eta!r}")
        if isinstance(self.cv, bool) or not isinstance(self.cv, (int, np.integer)) or int(self.cv) < 2:
            raise ModelError(f"cv must be an integer >= 2, got {self.cv!r}")
        if self.task not in {"auto", "regression", "classification"}:
            raise ModelError(
                f"task must be 'auto', 'regression' or 'classification', "
                f"got {self.task!r}"
            )

    def search(self, X: Any, y: Any) -> TunerResults:
        """Run the brackets; returns :class:`TunerResults`."""
        self._validate()
        scorer, objective_label = _resolve_objective(self.objective)
        space = _collect_space(self.hypermodel)
        names = {spec.name for spec in space}
        if self.resource not in names:
            raise ModelError(
                f"the hypermodel does not declare the resource hyperparameter "
                f"{self.resource!r} — add hp.Int({self.resource!r}, ...) to the "
                "builder (or pass resource=<declared name>)"
            )
        splitter = make_cv_splitter(self.task, y, int(self.cv))
        rng = np.random.default_rng(int(self.seed))
        eta, r_max, r_min = int(self.eta), int(self.max_resource), int(self.min_resource)
        total_trials = _hyperband_total_trials(eta, r_max, r_min)

        def clamp(value: int) -> int:
            return int(min(max(value, r_min), r_max))

        trials: list[TrialResult] = []
        best: tuple[float, dict[str, Any]] | None = None
        trial_counter = 0

        # Classic Hyperband brackets (Li et al., 2013): bracket ``s``
        # starts ceil((s_max+1) * eta**s / (s+1)) configs at resource
        # max_resource / eta**s and runs exactly ``s + 1`` rungs,
        # keeping the top ceil(n / eta) after each.
        s_max = math.floor(math.log(r_max / r_min, eta)) if r_max > r_min else 0
        for bracket in reversed(range(s_max + 1)):
            n_configs = math.ceil((s_max + 1) * eta**bracket / (bracket + 1))
            r0 = clamp(r_max // eta**bracket)
            configs: list[dict[str, Any]] = [
                {spec.name: spec.sample(rng) for spec in space} for _ in range(n_configs)
            ]
            for rung in range(bracket + 1):
                rung_resource = clamp(r0 * eta**rung)
                scored: list[tuple[float, dict[str, Any]]] = []
                for values in configs:
                    values[self.resource] = rung_resource
                    trial_counter += 1
                    score, std, error = _evaluate_trial(
                        self.hypermodel, values, X, y, scorer, splitter
                    )
                    trials.append(
                        TrialResult(
                            trial_id=trial_counter,
                            hyperparameters=dict(values),
                            score=score,
                            score_std=std,
                            resource=float(rung_resource),
                            error=error,
                        )
                    )
                    if error is None and np.isfinite(score):
                        scored.append((score, values))
                        if best is None or score > best[0]:
                            best = (score, values)
                    if self.on_trial is not None:
                        self.on_trial({
                            "trial": trial_counter,
                            "total": total_trials,
                            "score": score,
                            "best_score": best[0] if best is not None else None,
                            "error": error,
                            "resource": float(rung_resource),
                        })
                if not scored:
                    break  # every config failed at this rung
                scored.sort(key=lambda pair: pair[0], reverse=True)
                keep = math.ceil(len(configs) / eta)
                configs = [values for _, values in scored[:keep]]

        results = TunerResults(trials, objective_label, label="Hyperband")
        if best is not None:
            winner = HyperParameters(values=best[1])
            results._best_estimator = self.hypermodel(winner).fit(X, y)
        return results


# ---------------------------------------------------------------------------
# Hyperparameter importances (Optuna's MDI evaluator)
# ---------------------------------------------------------------------------
@dataclass(frozen=True, slots=True)
class HyperparameterImportance:
    """Per-hyperparameter importances of a finished search.

    The typed record :func:`param_importances` returns — the random
    forest's mean-decrease-in-impurity attribution, summed back per
    original hyperparameter (one-hot groups collapse onto their param)
    and normalized to sum 1.

    Attributes
    ----------
    names:
        The hyperparameter names, in the trials' declaration order.
    importances:
        Normalised importance per name.  A param constant across the
        analysed trials is reported with ``0.0`` — excluded from the
        forest, honestly unmeasured rather than silently dropped.
    n_trials:
        The number of completed trials the forest was fitted on.
    method:
        The evaluator — always ``'mdi'`` (mean decrease in impurity).
    objective:
        The search objective label the importances explain.

    Examples
    --------
    >>> from pharmaml.ml.tuner import HyperparameterImportance
    >>> imp = HyperparameterImportance(
    ...     names=("lr", "depth"), importances=(0.8, 0.2), n_trials=6,
    ...     objective="r2")
    >>> imp.ranking()
    [('lr', 0.8), ('depth', 0.2)]
    >>> imp.ranking(top_n=1)
    [('lr', 0.8)]
    >>> imp.as_frame()["parameter"].tolist()
    ['lr', 'depth']
    >>> print(imp)
    hyperparameter importances (mdi, objective=r2, n=6): lr=0.800, depth=0.200
    """

    names: tuple[str, ...]
    importances: tuple[float, ...]
    n_trials: int
    method: str = "mdi"
    objective: str = ""

    def as_frame(self) -> pd.DataFrame:
        """The importances as a DataFrame (parameter, importance)."""
        return pd.DataFrame(
            {
                "parameter": list(self.names),
                "importance": np.asarray(self.importances, dtype=float),
            }
        )

    def ranking(self, top_n: int | None = None) -> list[tuple[str, float]]:
        """``[(parameter, importance), ...]`` descending by importance.

        Ties resolve alphabetically by name (deterministic ordering).
        """
        order = sorted(
            range(len(self.names)),
            key=lambda i: (-self.importances[i], self.names[i]),
        )
        keep = len(order) if top_n is None else min(int(top_n), len(order))
        return [
            (self.names[i], float(self.importances[i])) for i in order[:keep]
        ]

    def __str__(self) -> str:
        top = self.ranking(top_n=5)
        rendered = ", ".join(f"{name}={value:.3f}" for name, value in top)
        return (
            f"hyperparameter importances ({self.method}, "
            f"objective={self.objective}, n={self.n_trials}): {rendered}"
        )


def param_importances(
    results: TunerResults, *, n_trees: int = 64, seed: int = 42
) -> HyperparameterImportance:
    """Random-forest (MDI) hyperparameter importances of a finished search.

    Optuna's ``get_param_importances`` with the
    ``MeanDecreaseImpurityImportanceEvaluator`` — the evaluator Optuna's
    own docstring spells out in one paragraph: fit a
    :class:`sklearn.ensemble.RandomForestRegressor` on the (encoded
    hyperparameters -> objective score) table of the COMPLETED trials
    and read ``feature_importances_``.  Numeric params (int/float)
    become one column each; choice/boolean/fixed params become one-hot
    columns (``value == choice -> 1.0``), and the one-hot groups are
    summed back onto their original param with ``np.add.at`` (Optuna's
    own recipe).  Importances are normalized to sum 1.0.

    Two honest notes, both Optuna's own behaviour: at least two
    completed trials are required (a one-point forest measures nothing),
    and a param constant across the trials is excluded from the forest
    but still REPORTED, with importance ``0.0``.  The degenerate
    all-zero case (nothing was measurable at all) falls back to the
    uniform distribution over the names.

    Parameters
    ----------
    results:
        A finished search's :class:`TunerResults`.
    n_trees:
        Trees in the importance forest (default 64, Optuna's own).
    seed:
        The forest's seed — the evaluation is deterministic for a fixed
        seed.

    Returns
    -------
    HyperparameterImportance

    Raises
    ------
    ModelError
        When fewer than two trials resolved ``'complete'``.

    Examples
    --------
    >>> from pharmaml.ml.tuner import TrialResult, TunerResults, param_importances
    >>> trials = [
    ...     TrialResult(1, {"lr": 0.10, "depth": 2}, 0.10, 0.0),
    ...     TrialResult(2, {"lr": 0.30, "depth": 1}, 0.30, 0.0),
    ...     TrialResult(3, {"lr": 0.50, "depth": 2}, 0.50, 0.0),
    ...     TrialResult(4, {"lr": 0.70, "depth": 1}, 0.70, 0.0),
    ...     TrialResult(5, {"lr": 0.90, "depth": 2}, 0.90, 0.0),
    ... ]
    >>> importance = param_importances(TunerResults(trials, "r2"))
    >>> importance.ranking()[0][0]           # lr drives the score exactly
    'lr'
    >>> importance.importances[importance.names.index("lr")] > 0.5
    True
    >>> importance.n_trials, importance.method
    (5, 'mdi')
    >>> param_importances(TunerResults(trials[:1], "r2"))
    Traceback (most recent call last):
    ...
    pharmaml.exceptions.ModelError: param_importances needs at least 2 completed trials, got 1 (Optuna's own rule)
    """
    completed = [
        t
        for t in results.trials
        if t.resolved_state == "complete" and math.isfinite(t.score)
    ]
    if len(completed) < 2:
        raise ModelError(
            f"param_importances needs at least 2 completed trials, "
            f"got {len(completed)} (Optuna's own rule)"
        )
    names: list[str] = []
    for trial in completed:
        for name in trial.hyperparameters:
            if name not in names:
                names.append(name)

    encoded: list[np.ndarray] = []
    groups: list[int] = []  # encoded column -> index into names
    for index, name in enumerate(names):
        values = [t.hyperparameters.get(name) for t in completed]
        numeric = all(
            isinstance(v, (int, float, np.integer, np.floating))
            and not isinstance(v, bool)
            for v in values
        )
        if numeric:
            column = np.asarray([float(v) for v in values])  # type: ignore[arg-type]
            if float(column.max()) == float(column.min()):
                continue  # constant — reported at 0.0, excluded from the forest
            encoded.append(column)
            groups.append(index)
        else:
            choices = list(dict.fromkeys(v for v in values if v is not None))
            if len(choices) <= 1:
                continue  # constant — reported at 0.0, excluded from the forest
            for choice in choices:
                encoded.append(
                    np.asarray([1.0 if v == choice else 0.0 for v in values])
                )
                groups.append(index)

    importances = np.zeros(len(names))
    if encoded:
        forest = RandomForestRegressor(
            n_estimators=int(n_trees), random_state=int(seed)
        )
        forest.fit(
            np.column_stack(encoded),
            np.asarray([float(t.score) for t in completed]),
        )
        # Sum the one-hot groups back onto their original param —
        # Optuna's own np.add.at recipe.
        np.add.at(importances, np.asarray(groups), forest.feature_importances_)
    total = float(importances.sum())
    if total > 0.0:
        importances = importances / total
    elif names:
        importances = np.full(len(names), 1.0 / len(names))
    _LOG.debug(
        "param_importances: %d completed trial(s), %d encoded column(s)",
        len(completed),
        len(encoded),
    )
    return HyperparameterImportance(
        names=tuple(names),
        importances=tuple(float(v) for v in importances),
        n_trials=len(completed),
        objective=results.objective,
    )


