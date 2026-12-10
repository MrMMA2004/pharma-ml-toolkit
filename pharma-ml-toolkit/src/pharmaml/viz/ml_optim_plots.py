"""Hyperparameter-optimisation figures (Optuna-style histories,
slices, parallel coordinates, param importances, EDF, timelines).
"""

from __future__ import annotations

from collections.abc import Sequence
from typing import Any

import numpy as np
import pandas as pd

from pharmaml.exceptions import DataValidationError
from pharmaml.logger import get_logger
from pharmaml.viz._compat import PALETTE, new_figure
from pharmaml.viz._ml_plot_helpers import (
    _check_top_n,
    _completed_trials,
    _unwrap_trials,
)

_LOG = get_logger(__name__)


def plot_optimization_history(
    results: Any,
    *,
    title: str = "Optimization history",
) -> Any:
    """The objective per trial + the best-so-far step line (100x-160).

    ``optuna.visualization.matplotlib.plot_optimization_history``'s
    figure: one dot per COMPLETED trial (x = trial number, y = its
    cross-validated objective), the best-so-far step line tying every
    running improvement together, and -- the house's honest addition
    over the upstream -- every PRUNED trial as an open amber marker at
    its last reported intermediate (the running fold mean the pruner
    acted on), so the pruner's own work is visible instead of hidden.

    Parameters
    ----------
    results:
        A :class:`~pharmaml.ml.tuner.TunerResults` record or a list of
        :class:`~pharmaml.ml.tuner.TrialResult` records.
    title:
        Chart title (the objective label rides the y axis).

    Returns
    -------
    matplotlib.figure.Figure

    Raises
    ------
    DataValidationError
        If ``results`` is neither form, carries no trials, or no trial
        resolved 'complete' with a finite score.

    Examples
    --------
    >>> from pharmaml.ml.tuner import TrialResult
    >>> trials = [TrialResult(1, {"units": 8}, 0.5, 0.01),
    ...           TrialResult(2, {"units": 16}, 0.8, 0.01),
    ...           TrialResult(3, {"units": 32}, float("nan"), float("nan"),
    ...                       state="pruned", fold_scores=(0.1, 0.2))]
    >>> fig = plot_optimization_history(trials)
    >>> ax = fig.axes[0]
    >>> ax.get_xlabel(), ax.get_ylabel()
    ('trial', 'objective')
    >>> len(ax.collections) >= 2          # completed + pruned markers
    True
    >>> len(ax.lines) >= 1                # the best-so-far step line
    True
    """
    trials, objective = _unwrap_trials(results)
    completed = _completed_trials(trials)
    if not completed:
        raise DataValidationError(
            "plot_optimization_history needs at least one completed trial "
            "with a finite score -- every trial failed or was pruned"
        )
    fig, ax = new_figure(figsize=(8.4, 5.2))
    ids = np.array([float(t.trial_id) for t in completed])
    scores = np.array([float(t.score) for t in completed])
    ax.scatter(ids, scores, s=34, color=PALETTE[0], alpha=0.85, zorder=3,
               label="completed trial")
    best = np.maximum.accumulate(scores)
    ax.step(ids, best, where="post", color=PALETTE[2], lw=1.6, zorder=2,
            label="best so far")
    pruned = [t for t in trials if getattr(t, "resolved_state", "") == "pruned"]
    if pruned:
        pruned_ids, pruned_values = [], []
        for trial in pruned:
            folds = trial.fold_scores
            if folds:
                pruned_ids.append(float(trial.trial_id))
                pruned_values.append(float(np.asarray(folds, dtype=float)[-1]))
        if pruned_ids:
            ax.scatter(pruned_ids, pruned_values, s=30, facecolors="none",
                       edgecolors=PALETTE[1], lw=1.4, zorder=3,
                       label="pruned (last intermediate)")
    ax.set_xlabel("trial")
    ax.set_ylabel(objective)
    ax.set_title(title, fontsize=11)
    ax.legend(loc="best", fontsize=9)
    return fig


def plot_slice(
    results: Any,
    *,
    params: Sequence[str] | None = None,
    title: str = "Slice plot",
) -> Any:
    """One param-vs-objective panel per hyperparameter (100x-160).

    ``optuna.visualization.matplotlib.plot_slice``'s figure: the
    objective (y) against each hyperparameter's value (x), one subplot
    per param, completed trials only (a pruned or failed trial owns no
    full-budget score to place).  Numeric params keep their numeric
    axis; categorical / boolean params get category-index positions
    with their values as tick labels.  ``params=None`` shows every
    hyperparameter the trials declare (the first completed trial's
    declaration order).

    Parameters
    ----------
    results:
        A :class:`~pharmaml.ml.tuner.TunerResults` record or a list of
        :class:`~pharmaml.ml.tuner.TrialResult` records.
    params:
        The hyperparameter names to show; ``None`` shows all.  An
        unknown name is the typed refusal.
    title:
        Chart title (the objective label rides the y axes).

    Returns
    -------
    matplotlib.figure.Figure

    Raises
    ------
    DataValidationError
        If ``results`` is neither form, no trial resolved 'complete',
        or ``params`` names a hyperparameter no completed trial
        declares.

    Examples
    --------
    >>> from pharmaml.ml.tuner import TrialResult
    >>> trials = [TrialResult(1, {"units": 8, "alpha": 0.1}, 0.5, 0.01),
    ...           TrialResult(2, {"units": 16, "alpha": 0.2}, 0.8, 0.01)]
    >>> fig = plot_slice(trials)
    >>> len(fig.axes)                     # one panel per param
    2
    >>> fig.axes[0].get_xlabel()
    'units'
    """
    trials, objective = _unwrap_trials(results)
    completed = _completed_trials(trials)
    if not completed:
        raise DataValidationError(
            "plot_slice needs at least one completed trial with a finite "
            "score -- every trial failed or was pruned"
        )
    declared = list(dict.fromkeys(
        key for trial in completed for key in trial.hyperparameters
    ))
    chosen = declared if params is None else [str(p) for p in params]
    if not chosen:
        raise DataValidationError(
            "params must name at least one hyperparameter the trials declare"
        )
    unknown = [name for name in chosen if name not in declared]
    if unknown:
        raise DataValidationError(
            f"params names hyperparameter(s) no completed trial declares: "
            f"{', '.join(unknown)} -- declared: {', '.join(declared)}"
        )
    scores = np.array([float(t.score) for t in completed])
    n_cols = 2 if len(chosen) > 1 else 1
    n_rows = (len(chosen) + n_cols - 1) // n_cols
    fig, axes = new_figure(
        nrows=n_rows, ncols=n_cols, figsize=(4.4 * n_cols, 3.4 * n_rows + 0.8)
    )
    axes_array = np.atleast_1d(axes).ravel()
    for ax, name in zip(axes_array, chosen):
        raw = [trial.hyperparameters[name] for trial in completed]
        numeric = all(
            isinstance(value, (int, float, np.integer, np.floating))
            and not isinstance(value, bool)
            for value in raw
        )
        if numeric:
            xs = np.array([float(value) for value in raw])
            ax.scatter(xs, scores, s=30, color=PALETTE[0], alpha=0.85)
            ax.set_xlabel(name)
        else:
            categories = list(dict.fromkeys(str(value) for value in raw))
            positions = {category: float(i) for i, category in enumerate(categories)}
            xs = np.array([positions[str(value)] for value in raw])
            ax.scatter(xs, scores, s=30, color=PALETTE[0], alpha=0.85)
            ax.set_xticks(list(positions.values()),
                          list(positions.keys()), fontsize=8)
            ax.set_xlabel(name)
        ax.set_ylabel(objective)
        ax.tick_params(labelsize=8)
    for ax in axes_array[len(chosen):]:
        ax.set_visible(False)
    fig.suptitle(title, fontsize=11)
    fig.tight_layout(rect=(0, 0, 1, 0.96))
    return fig


def plot_parallel_coordinate(
    results: Any,
    *,
    params: Sequence[str] | None = None,
    title: str = "Parallel coordinates",
) -> Any:
    """One polyline per trial across the params + objective (100x-160).

    ``optuna.visualization.matplotlib.plot_parallel_coordinate``'s
    figure: every completed trial as a polyline whose first axes are
    the hyperparameters (each min-max normalised to [0, 1], tick
    labels carrying the real values) and whose LAST axis is the
    objective itself; the line colour is the trial's score through the
    house amber->teal ramp, so good and bad configurations separate
    at a glance.  Categorical / boolean params use category indices.

    Parameters
    ----------
    results:
        A :class:`~pharmaml.ml.tuner.TunerResults` record or a list of
        :class:`~pharmaml.ml.tuner.TrialResult` records.
    params:
        The hyperparameter names to show; ``None`` shows all.
    title:
        Chart title.

    Returns
    -------
    matplotlib.figure.Figure

    Raises
    ------
    DataValidationError
        If ``results`` is neither form, or fewer than TWO trials
        resolved 'complete' with finite scores (a single line has no
        comparative story -- the honest refusal).

    Examples
    --------
    >>> from pharmaml.ml.tuner import TrialResult
    >>> trials = [TrialResult(1, {"units": 8}, 0.5, 0.01),
    ...           TrialResult(2, {"units": 16}, 0.8, 0.01),
    ...           TrialResult(3, {"units": 32}, 0.65, 0.01)]
    >>> fig = plot_parallel_coordinate(trials)
    >>> ax = fig.axes[0]
    >>> ax.get_xticklabels()[0].get_text().split("=")[0]
    'units'
    """
    trials, objective = _unwrap_trials(results)
    completed = _completed_trials(trials)
    if len(completed) < 2:
        raise DataValidationError(
            f"plot_parallel_coordinate needs at least two completed trials "
            f"with finite scores to compare, got {len(completed)}"
        )
    declared = list(dict.fromkeys(
        key for trial in completed for key in trial.hyperparameters
    ))
    chosen = declared if params is None else [str(p) for p in params]
    if not chosen:
        raise DataValidationError(
            "params must name at least one hyperparameter the trials declare"
        )
    unknown = [name for name in chosen if name not in declared]
    if unknown:
        raise DataValidationError(
            f"params names hyperparameter(s) no completed trial declares: "
            f"{', '.join(unknown)} -- declared: {', '.join(declared)}"
        )
    scores = np.array([float(t.score) for t in completed])
    columns: list[tuple[str, np.ndarray, list[str] | None, float, float]] = []
    for name in chosen:
        raw = [trial.hyperparameters[name] for trial in completed]
        numeric = all(
            isinstance(value, (int, float, np.integer, np.floating))
            and not isinstance(value, bool)
            for value in raw
        )
        if numeric:
            values = np.array([float(value) for value in raw])
            columns.append((name, values, None, float(values.min()), float(values.max())))
        else:
            category_list = list(dict.fromkeys(str(value) for value in raw))
            positions = {category: float(i) for i, category in enumerate(category_list)}
            values = np.array([positions[str(value)] for value in raw])
            columns.append((name, values, category_list, 0.0, float(len(category_list) - 1)))
    lo, hi = float(scores.min()), float(scores.max())

    def normalized(values: np.ndarray, low: float, high: float) -> np.ndarray:
        span = high - low
        if span <= 0.0:
            return np.full(values.shape, 0.5)
        return (values - low) / span

    fig, ax = new_figure(figsize=(8.8, 5.4))
    xs = np.arange(len(columns) + 1)
    from matplotlib.cm import ScalarMappable
    from matplotlib.colors import LinearSegmentedColormap, Normalize

    cmap = LinearSegmentedColormap.from_list(
        "pharmaml_score", [PALETTE[1], "#FFFFFF", PALETTE[0]]
    )
    colour_values = normalized(scores, lo, hi)
    for row_index, trial in enumerate(completed):
        ys = [normalized(column[1], column[3], column[4])[row_index] for column in columns]
        ys.append(colour_values[row_index])
        ax.plot(xs, ys, lw=1.3, alpha=0.75, color=cmap(colour_values[row_index]))
    # the range (or the categories) of every param rides BELOW its axis --
    # the normalised positions alone would be unreadable.
    for position, (name, _values, categories, low, high) in enumerate(columns):
        footer = (
            f"{name}: " + " | ".join(categories)
            if categories is not None
            else f"{name}: {low:g} … {high:g}"
        )
        ax.text(position, -0.09, footer, ha="center", va="top", fontsize=8,
                transform=ax.get_xaxis_transform())
    ax.set_xticks(xs)
    ax.set_xticklabels([column[0] for column in columns] + [objective], fontsize=9)
    ax.set_ylim(-0.02, 1.02)
    ax.set_xlim(-0.25, len(xs) - 0.75)
    ax.set_ylabel("normalised value")
    ax.set_title(title, fontsize=11)
    sm = ScalarMappable(cmap=cmap, norm=Normalize(vmin=lo, vmax=hi))
    fig.colorbar(sm, ax=ax, fraction=0.046, pad=0.04).set_label(objective)
    return fig


def plot_param_importances(
    importances: Any,
    *,
    top_n: int | None = None,
    title: str = "Hyperparameter importances",
) -> Any:
    """The MDI hyperparameter-importance bars (100x-160).

    ``optuna.visualization.matplotlib.plot_param_importances``'s
    figure: one horizontal bar per hyperparameter, the random forest's
    normalised mean-decrease-in-impurity attribution, largest at the
    top, the value labelled at the bar's end.  Accepts the
    :class:`~pharmaml.ml.tuner.HyperparameterImportance` record OR its
    ``as_frame`` DataFrame (``parameter`` / ``importance`` columns) --
    the same dual-form contract as :func:`plot_feature_importance`.

    Parameters
    ----------
    importances:
        A :class:`~pharmaml.ml.tuner.HyperparameterImportance` record,
        or a DataFrame with ``parameter`` / ``importance`` columns.
    top_n:
        How many params to show (largest first); ``None`` shows all.
    title:
        Chart title (the method rides it).

    Returns
    -------
    matplotlib.figure.Figure

    Raises
    ------
    DataValidationError
        If ``importances`` carries neither the record attributes nor
        the DataFrame columns.

    Examples
    --------
    >>> from pharmaml.ml.tuner import HyperparameterImportance
    >>> record = HyperparameterImportance(
    ...     names=("lr", "depth"), importances=(0.8, 0.2), n_trials=6,
    ...     objective="r2")
    >>> fig = plot_param_importances(record)
    >>> [tick.get_text() for tick in fig.axes[0].get_yticklabels()]
    ['depth', 'lr']
    """
    _check_top_n(top_n)
    if hasattr(importances, "names") and hasattr(importances, "importances"):
        names = [str(name) for name in importances.names]
        values = np.asarray(importances.importances, dtype=float)
        method = str(getattr(importances, "method", "mdi"))
    elif isinstance(importances, pd.DataFrame) and {
        "parameter", "importance"
    }.issubset(importances.columns):
        names = [str(name) for name in importances["parameter"].tolist()]
        values = importances["importance"].to_numpy(dtype=float)
        method = "importance"
    else:
        raise DataValidationError(
            "importances must be a HyperparameterImportance record "
            "(names/importances) or a DataFrame with parameter/importance "
            f"columns, got {type(importances).__name__}"
        )
    if len(names) != len(values):
        raise DataValidationError(
            f"names carries {len(names)} label(s) for {len(values)} importance(s)"
        )
    keep = len(values) if top_n is None else min(int(top_n), len(values))
    order = np.argsort(-values, kind="stable")[:keep][::-1]

    fig, ax = new_figure(figsize=(8.4, 0.5 * len(order) + 1.8))
    positions = np.arange(len(order))
    ax.barh(positions, values[order], color=PALETTE[0], alpha=0.88,
            height=0.62, edgecolor="white")
    for pos, value in zip(positions, values[order]):
        ax.text(value, pos, f" {value:.4g}", va="center", ha="left", fontsize=9)
    ax.set_yticks(positions, [names[int(index)] for index in order])
    ax.set_xlabel(f"importance ({method})")
    ax.set_title(title, fontsize=11)
    return fig


def plot_edf(
    results: Any,
    *,
    title: str = "Objective EDF",
) -> Any:
    """The empirical CDF of the completed trials' scores (100x-160).

    ``optuna.visualization.matplotlib.plot_edf``'s figure: the
    empirical distribution function of the objective over the
    completed trials -- x = the objective value, y = the fraction of
    trials at or below it, drawn as the step curve with the quartile
    markers (Q1 / median / Q3) annotated.  The figure the "how spread
    are my trials, where does the good tail start" question asks.

    Parameters
    ----------
    results:
        A :class:`~pharmaml.ml.tuner.TunerResults` record or a list of
        :class:`~pharmaml.ml.tuner.TrialResult` records.
    title:
        Chart title.

    Returns
    -------
    matplotlib.figure.Figure

    Raises
    ------
    DataValidationError
        If ``results`` is neither form or no trial resolved 'complete'
        with a finite score.

    Examples
    --------
    >>> from pharmaml.ml.tuner import TrialResult
    >>> trials = [TrialResult(i, {"units": 8 * i}, float(i) / 4.0, 0.01)
    ...           for i in range(1, 6)]
    >>> fig = plot_edf(trials)
    >>> ax = fig.axes[0]
    >>> ax.get_xlabel(), ax.get_ylabel()
    ('objective', 'fraction of trials ≤ value')
    """
    trials, objective = _unwrap_trials(results)
    completed = _completed_trials(trials)
    if not completed:
        raise DataValidationError(
            "plot_edf needs at least one completed trial with a finite "
            "score -- every trial failed or was pruned"
        )
    scores = np.sort(np.array([float(t.score) for t in completed]))
    fraction = np.arange(1, scores.size + 1) / scores.size

    fig, ax = new_figure(figsize=(7.6, 5.2))
    ax.step(scores, fraction, where="post", color=PALETTE[0], lw=1.8)
    ax.scatter(scores, fraction, s=26, color=PALETTE[0], alpha=0.85, zorder=3)
    for quantile, label in ((25, "Q1"), (50, "median"), (75, "Q3")):
        value = float(np.percentile(scores, quantile))
        level = float(np.mean(scores <= value))
        ax.axvline(value, color=PALETTE[2], lw=0.8, ls=":", alpha=0.8)
        ax.annotate(
            f"{label} = {value:.4g}", xy=(value, level), xytext=(6, 0),
            textcoords="offset points", fontsize=8, va="center",
            color=PALETTE[2],
        )
    ax.set_xlabel(objective)
    ax.set_ylabel("fraction of trials ≤ value")
    ax.set_ylim(0.0, 1.05)
    ax.set_title(f"{title} — {scores.size} completed trial(s)", fontsize=11)
    return fig


def plot_timeline(
    results: Any,
    *,
    title: str = "Trial timeline",
) -> Any:
    """Per-trial duration bars coloured by state (100x-160).

    ``optuna.visualization.matplotlib.plot_timeline``'s figure,
    honestly translated: the upstream plots wall-clock start->end
    stamps of possibly-parallel trials; the toolkit's searches are
    strictly sequential, so the honest twin is a stacked-duration
    Gantt -- trial i's bar starts where trial i-1's ended, the bar's
    WIDTH is the trial's recorded ``duration`` seconds, and the colour
    is the resolved state (complete = teal, pruned = amber, fail =
    red).  Trials without a recorded duration are excluded and named
    in the title's suffix line.

    Parameters
    ----------
    results:
        A :class:`~pharmaml.ml.tuner.TunerResults` record or a list of
        :class:`~pharmaml.ml.tuner.TrialResult` records.
    title:
        Chart title.

    Returns
    -------
    matplotlib.figure.Figure

    Raises
    ------
    DataValidationError
        If ``results`` is neither form, or no trial carries a recorded
        duration (the cross_val_score fast path records none -- run a
        search with a pruner to get durations).

    Examples
    --------
    >>> from pharmaml.ml.tuner import TrialResult
    >>> trials = [TrialResult(1, {"units": 8}, 0.5, 0.01, duration=1.5),
    ...           TrialResult(2, {"units": 16}, float("nan"), float("nan"),
    ...                       state="pruned", duration=0.5)]
    >>> fig = plot_timeline(trials)
    >>> ax = fig.axes[0]
    >>> ax.get_xlabel()
    'cumulative seconds'
    """
    trials, _objective = _unwrap_trials(results)
    timed = [t for t in trials if getattr(t, "duration", None) is not None]
    if not timed:
        raise DataValidationError(
            "plot_timeline needs trials with a recorded duration -- none of "
            f"the {len(trials)} trial(s) carry one (the cross_val_score fast "
            "path records none; a pruner-wired search does)"
        )
    excluded = len(trials) - len(timed)
    state_colours = {"complete": PALETTE[0], "pruned": PALETTE[1], "fail": PALETTE[3]}
    state_labels = {"complete": "complete", "pruned": "pruned", "fail": "fail"}

    fig, ax = new_figure(figsize=(8.6, 0.42 * len(timed) + 1.8))
    positions = np.arange(len(timed))[::-1]
    cursor = 0.0
    present: dict[str, str] = {}
    for position, trial in zip(positions, timed):
        duration = float(trial.duration or 0.0)
        state = getattr(trial, "resolved_state", "complete")
        colour = state_colours.get(state, PALETTE[2])
        present.setdefault(state, state_labels.get(state, state))
        ax.barh(position, duration, left=cursor, height=0.6, color=colour,
                alpha=0.88, edgecolor="white")
        ax.text(cursor + duration, position, f" {duration:.2f}s", va="center",
                ha="left", fontsize=8, color=PALETTE[2])
        cursor += duration
    ax.set_yticks(positions, [f"trial {t.trial_id}" for t in timed])
    ax.set_xlabel("cumulative seconds")
    suffix = f" — {excluded} without a recorded duration excluded" if excluded else ""
    ax.set_title(title + suffix, fontsize=11)
    if present:
        from matplotlib.patches import Patch as plt_Patch

        handles = [
            plt_Patch(color=state_colours[state], label=label)
            for state, label in present.items()
        ]
        ax.legend(handles=handles, loc="lower right", fontsize=8)
    return fig


def plot_intermediate_values(
    results: Any,
    *,
    title: str = "Intermediate values",
) -> Any:
    """The per-trial running fold-mean curves (100x-160).

    ``optuna.visualization.matplotlib.plot_intermediate_values``'s
    figure: one curve per trial that reported intermediates -- for the
    toolkit that is every pruner-wired trial, whose reported values
    are the RUNNING mean of the fold scores after each fold (exactly
    what :class:`~pharmaml.ml.tuner.PercentilePruner` acted on).
    Completed trials draw as solid teal lines with circle markers;
    pruned trials as dashed amber lines ending at their prune fold;
    the x axis is the 1-based fold index.

    Parameters
    ----------
    results:
        A :class:`~pharmaml.ml.tuner.TunerResults` record or a list of
        :class:`~pharmaml.ml.tuner.TrialResult` records.
    title:
        Chart title (the objective label rides the y axis).

    Returns
    -------
    matplotlib.figure.Figure

    Raises
    ------
    DataValidationError
        If ``results`` is neither form, or no trial carries
        ``fold_scores`` (the cross_val_score fast path records none --
        run a search with a pruner to get intermediates).

    Examples
    --------
    >>> from pharmaml.ml.tuner import TrialResult
    >>> trials = [TrialResult(1, {"units": 8}, 0.5, 0.01,
    ...                       fold_scores=(0.4, 0.5, 0.6)),
    ...           TrialResult(2, {"units": 16}, float("nan"), float("nan"),
    ...                       state="pruned", fold_scores=(0.1, 0.2))]
    >>> fig = plot_intermediate_values(trials)
    >>> ax = fig.axes[0]
    >>> ax.get_xlabel()
    'fold (running mean)'
    """
    trials, objective = _unwrap_trials(results)
    reporting = [
        t for t in trials
        if getattr(t, "fold_scores", None) is not None and len(t.fold_scores) > 0
    ]
    if not reporting:
        raise DataValidationError(
            "plot_intermediate_values needs trials with fold_scores -- none "
            f"of the {len(trials)} trial(s) carry them (the cross_val_score "
            "fast path records none; a pruner-wired search does)"
        )
    fig, ax = new_figure(figsize=(8.4, 5.2))
    present: set[str] = set()
    for trial in reporting:
        folds = np.asarray(trial.fold_scores, dtype=float)
        running = np.cumsum(folds) / np.arange(1, folds.size + 1)
        steps = np.arange(1, folds.size + 1)
        state = getattr(trial, "resolved_state", "complete")
        present.add(state)
        if state == "pruned":
            ax.plot(steps, running, ls="--", color=PALETTE[1], lw=1.5,
                    marker="o", ms=4, alpha=0.9,
                    label=f"trial {trial.trial_id} (pruned)")
        else:
            ax.plot(steps, running, ls="-", color=PALETTE[0], lw=1.5,
                    marker="o", ms=4, alpha=0.9,
                    label=f"trial {trial.trial_id}")
    ax.set_xlabel("fold (running mean)")
    ax.set_ylabel(objective)
    ax.set_title(title, fontsize=11)
    if len(present) > 1 or len(reporting) <= 8:
        ax.legend(fontsize=8, loc="best")
    else:
        from matplotlib.lines import Line2D as plt_Line2D

        ax.legend([plt_Line2D([], [], color=PALETTE[0], marker="o", ms=4)],
                  ["completed trial"], fontsize=8, loc="best")
    return fig
