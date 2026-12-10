"""Feature-importance, permutation and SHAP-family figures
(importance bars, beeswarm, waterfall, dependence, heatmap, force, group
difference, signed correlations).
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from typing import Any

import numpy as np
import pandas as pd

from pharmaml.exceptions import DataValidationError
from pharmaml.logger import get_logger
from pharmaml.utils.validation import require_columns
from pharmaml.viz._compat import PALETTE, new_figure
from pharmaml.viz._ml_plot_helpers import (
    _auto_interaction,
    _check_top_n,
    _extract_importances,
    _extract_permutation,
    _sample_index,
    _unwrap_shap_record,
)

_LOG = get_logger(__name__)


def plot_feature_importance(
    model_or_mapping: Any,
    feature_names: list[str] | None = None,
    top_n: int | None = 15,
    title: str = "Feature importance",
) -> Any:
    """Top-N feature importances as horizontal bars.

    Works with tree ensembles (``feature_importances_``), linear models
    (``|coef_|``), wrapped :class:`~sklearn.pipeline.Pipeline` models,
    or a plain ``{feature: importance}`` mapping when you computed the
    scores yourself.

    Parameters
    ----------
    model_or_mapping:
        Fitted estimator, sklearn Pipeline, or ``{feature: importance}``
        mapping.
    feature_names:
        Feature labels (default: ``x0, x1, ...``).
    top_n:
        How many features to show; ``None`` shows every feature.
        Values below 1 and non-integers raise
        :class:`~pharmaml.exceptions.DataValidationError` — the old
        ``0``/``-1`` silently meant "empty figure"/"all but one" here
        while meaning "all rows" in
        :func:`~pharmaml.viz.docking_plots.plot_top_ligands`.
    title:
        Chart title.

    Returns
    -------
    matplotlib.figure.Figure

    Raises
    ------
    DataValidationError
        If importances cannot be extracted from ``model_or_mapping`` or
        ``top_n`` is not a positive integer or ``None``.
    """
    _check_top_n(top_n)
    names, values = _extract_importances(model_or_mapping, feature_names)
    # Stable argsort on the NEGATED values: descending by importance with
    # ties resolving first-declared-wins (matches plot_top_ligands); the
    # trailing reversal only flips display order so the top feature sits
    # highest on the axis. argsort(values)[::-1] would flip tied groups.
    keep = len(values) if top_n is None else min(int(top_n), len(values))
    order = np.argsort(-values, kind="stable")[:keep][::-1]

    fig, ax = new_figure(figsize=(8.4, 0.42 * len(order) + 1.7))
    positions = np.arange(len(order))
    ax.barh(positions, values[order], color=PALETTE[0], alpha=0.88, height=0.62,
            edgecolor="white")
    for pos, value in zip(positions, values[order]):
        ax.text(value, pos, f" {value:.4g}", va="center", ha="left", fontsize=9)
    ax.set_yticks(positions, [names[i] for i in order])
    ax.set_xlabel("importance")
    ax.set_title(title)
    return fig


def plot_permutation_importance(
    importance: Any,
    top_n: int | None = 15,
    title: str = "Permutation importance",
) -> Any:
    """Top-N permutation importances as signed bars with error bars.

    The figure ``D2.py`` drew from its raw
    ``sklearn.inspection.permutation_importance`` result, upgraded with
    the spread the original threw away: every bar carries its
    ``±1 std`` whisker, and NEGATIVE means (shuffling the column HELPED
    -- a noise feature) render in the palette's red instead of teal so
    the eye cannot miss them.

    Parameters
    ----------
    importance:
        A :class:`~pharmaml.ml.evaluation.PermutationImportance` record
        (or any object with ``names`` / ``means`` / ``stds``), or a
        DataFrame with ``feature`` / ``importance_mean`` /
        ``importance_std`` columns (the record's own ``as_frame``
        output).
    top_n:
        How many features to show (largest ``|mean|`` first); ``None``
        shows every feature.  Validated by :func:`_check_top_n`.
    title:
        Chart title.

    Returns
    -------
    matplotlib.figure.Figure

    Raises
    ------
    DataValidationError
        If ``importance`` carries neither the record attributes nor
        the DataFrame columns, the arrays disagree in length, or
        ``top_n`` is invalid.

    Examples
    --------
    >>> from pharmaml.ml.evaluation import PermutationImportance
    >>> import numpy as np
    >>> record = PermutationImportance(
    ...     names=["a", "b", "c"], means=np.array([0.5, -0.2, 0.1]),
    ...     stds=np.array([0.05, 0.02, 0.01]), scoring="r2", n_repeats=5,
    ...     n_samples=30)
    >>> fig = plot_permutation_importance(record)
    >>> ax = fig.axes[0]
    >>> [tick.get_text() for tick in ax.get_yticklabels()]  # bottom -> top
    ['c', 'b', 'a']
    >>> ax.get_xlabel()
    'importance (Δ score when shuffled)'
    >>> plot_permutation_importance(record, top_n=0)
    Traceback (most recent call last):
    ...
    pharmaml.exceptions.DataValidationError: top_n must be a positive integer or None, got 0
    """
    _check_top_n(top_n)
    names, means, stds = _extract_permutation(importance)
    keep = len(means) if top_n is None else min(int(top_n), len(means))
    # Largest |mean| first (stable, first-declared-wins ties), then
    # reversed for display so the strongest feature sits at the top.
    order = np.argsort(-np.abs(means), kind="stable")[:keep][::-1]

    fig, ax = new_figure(figsize=(8.4, 0.42 * len(order) + 1.7))
    positions = np.arange(len(order))
    colors = [PALETTE[3] if means[int(index)] < 0 else PALETTE[0] for index in order]
    ax.barh(
        positions,
        means[order],
        xerr=stds[order],
        color=colors,
        alpha=0.88,
        height=0.62,
        edgecolor="white",
        error_kw={"elinewidth": 1.0, "capsize": 2.5, "ecolor": "#525252"},
    )
    for pos, value in zip(positions, means[order]):
        ax.text(value, pos, f" {value:+.4g}", va="center",
                ha="left" if value >= 0 else "right", fontsize=9)
    ax.axvline(0.0, color="#525252", lw=0.8, ls=":")
    ax.set_yticks(positions, [names[int(index)] for index in order])
    ax.set_xlabel("importance (Δ score when shuffled)")
    ax.set_title(title)
    return fig


def plot_shap_importance(
    summary: Any,
    top_n: int | None = 20,
    title: str = "SHAP importance (mean |value|)",
) -> Any:
    """Top-N mean-|SHAP| horizontal bars -- ``D2.py``'s own top-20 bar.

    The beeswarm's compact sibling: one bar per feature, the mean
    magnitude of the feature's SHAP values (how hard the feature
    pushes the model output, either direction), largest first.  Accepts
    the :class:`~pharmaml.ml.explain.ShapSummary` record (or its
    ``as_frame`` output with ``feature`` / ``mean_abs_shap`` columns)
    -- the plotting layer never needs shap installed.

    Parameters
    ----------
    summary:
        A :class:`~pharmaml.ml.explain.ShapSummary` record, or a
        DataFrame with ``feature`` / ``mean_abs_shap`` columns.
    top_n:
        How many features to show (largest mean |SHAP| first);
        ``None`` shows every feature.  Validated by
        :func:`_check_top_n`.
    title:
        Chart title.

    Returns
    -------
    matplotlib.figure.Figure

    Raises
    ------
    DataValidationError
        If ``summary`` carries neither the record attributes nor the
        DataFrame columns, or ``top_n`` is invalid.

    Examples
    --------
    >>> from pharmaml.ml.explain import ShapSummary
    >>> import numpy as np
    >>> record = ShapSummary(
    ...     names=["a", "b"], mean_abs=np.array([1.5, 0.5]),
    ...     values=np.zeros((4, 2)), feature_values=np.zeros((4, 2)),
    ...     base_value=None, model_name="GBR", task="regression", n_samples=4)
    >>> fig = plot_shap_importance(record)
    >>> ax = fig.axes[0]
    >>> [tick.get_text() for tick in ax.get_yticklabels()]  # bottom -> top
    ['b', 'a']
    >>> ax.get_xlabel()
    'mean |SHAP value|'
    """
    _check_top_n(top_n)
    if hasattr(summary, "names") and hasattr(summary, "mean_abs"):
        names = [str(name) for name in summary.names]
        means = np.asarray(summary.mean_abs, dtype=float)
    elif isinstance(summary, pd.DataFrame) and {
        "feature",
        "mean_abs_shap",
    }.issubset(summary.columns):
        names = [str(name) for name in summary["feature"].tolist()]
        means = summary["mean_abs_shap"].to_numpy(dtype=float)
    else:
        raise DataValidationError(
            "summary must be a ShapSummary record (names/mean_abs) or a "
            "DataFrame with feature/mean_abs_shap columns, got "
            f"{type(summary).__name__}"
        )
    if len(names) != len(means):
        raise DataValidationError(
            f"names carries {len(names)} label(s) for {len(means)} mean(s)"
        )
    keep = len(means) if top_n is None else min(int(top_n), len(means))
    # largest mean first (stable, first-declared-wins ties), reversed
    # for display so the strongest feature sits at the top.
    order = np.argsort(-means, kind="stable")[:keep][::-1]

    fig, ax = new_figure(figsize=(8.4, 0.42 * len(order) + 1.7))
    positions = np.arange(len(order))
    ax.barh(
        positions,
        means[order],
        color=PALETTE[0],
        alpha=0.88,
        height=0.62,
        edgecolor="white",
    )
    for pos, value in zip(positions, means[order]):
        ax.text(value, pos, f" {value:.4g}", va="center", ha="left", fontsize=9)
    ax.axvline(0.0, color="#525252", lw=0.8, ls=":")
    ax.set_yticks(positions, [names[int(index)] for index in order])
    ax.set_xlabel("mean |SHAP value|")
    ax.set_title(title)
    return fig


def plot_shap_beeswarm(
    summary: Any,
    top_n: int | None = 20,
    *,
    jitter: float = 0.16,
    seed: int = 42,
    point_size: float = 14.0,
    title: str = "SHAP beeswarm",
) -> Any:
    """The SHAP beeswarm in PURE matplotlib -- ``D2.py``'s GAP-5 figure.

    One row per feature (largest mean |SHAP| at the top), one jittered
    point per (sample, feature): the x position is the sample's SHAP
    value (how far the feature pushed THIS prediction from the base),
    the colour is the feature's own value on that sample (the house
    amber->teal ramp -- teal = high values, amber = low), exactly the
    information the original's ``shap.plots.beeswarm`` carried, drawn
    without a single shap plotting import so the viz layer stays
    dependency-free.  The jitter is seeded (``seed``, default 42) so
    two runs of the same summary are byte-identical figures.

    Parameters
    ----------
    summary:
        A :class:`~pharmaml.ml.explain.ShapSummary` record (needs the
        full ``values`` matrix and ``feature_values`` -- the DataFrame
        form is refused with the typed error; the bar chart is its
        sibling).
    top_n:
        How many feature rows to show; ``None`` shows every feature.
    jitter:
        Vertical scatter width per row (0 collapses to a line).
    seed:
        Seed for the row jitter (the house determinism rule).
    point_size:
        Marker size.
    title:
        Chart title.

    Returns
    -------
    matplotlib.figure.Figure

    Raises
    ------
    DataValidationError
        If ``summary`` is not a ShapSummary record, its arrays
        disagree in shape, or ``top_n``/``jitter`` are invalid.

    Examples
    --------
    >>> from pharmaml.ml.explain import ShapSummary
    >>> import numpy as np
    >>> values = np.array([[1.0, -0.5], [0.5, 0.25], [-1.0, 0.5]])
    >>> record = ShapSummary(
    ...     names=["a", "b"], mean_abs=np.abs(values).mean(axis=0),
    ...     values=values, feature_values=values,
    ...     base_value=0.0, model_name="GBR", task="regression", n_samples=3)
    >>> fig = plot_shap_beeswarm(record)
    >>> ax = fig.axes[0]
    >>> [tick.get_text() for tick in ax.get_yticklabels()]  # bottom -> top
    ['b', 'a']
    >>> ax.get_xlabel()  # the base value rides the caption when present
    'SHAP value (impact on model output; base = +0)'
    """
    _check_top_n(top_n)
    if not (hasattr(summary, "values") and hasattr(summary, "feature_values")):
        raise DataValidationError(
            "plot_shap_beeswarm needs the ShapSummary RECORD (the full "
            "values matrix + feature_values) -- the DataFrame form carries "
            "only the bar chart's means; use plot_shap_importance for that"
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
    if not 0.0 <= jitter <= 1.0:
        raise DataValidationError(
            f"jitter must be within [0, 1], got {jitter}"
        )
    mean_abs = np.abs(values).mean(axis=0)
    keep = len(names) if top_n is None else min(int(top_n), len(names))
    # largest mean |SHAP| first, reversed for display (top of the plot).
    order = np.argsort(-mean_abs, kind="stable")[:keep][::-1]
    n_rows = len(order)

    from matplotlib.colors import LinearSegmentedColormap

    fig, ax = new_figure(figsize=(8.6, 0.55 * n_rows + 1.9))
    rng = np.random.default_rng(seed)
    cmap = LinearSegmentedColormap.from_list(
        "pharmaml_feature_value", [PALETTE[1], "#FFFFFF", PALETTE[0]]
    )
    scatter_handles = None
    for row, feature_index in enumerate(order):
        column = values[:, int(feature_index)]
        raw = feature_values[:, int(feature_index)]
        # per-feature value normalisation for the colour ramp: the
        # min/max of THIS feature (a feature-spanning normalisation
        # would paint every row the same half-scale grey).
        span = float(np.max(raw) - np.min(raw))
        normalized = np.zeros_like(raw) if span == 0.0 else (raw - np.min(raw)) / span
        y = np.full_like(column, float(row)) + rng.uniform(
            -jitter, jitter, size=column.shape
        )
        handle = ax.scatter(
            column,
            y,
            c=normalized,
            cmap=cmap,
            vmin=0.0,
            vmax=1.0,
            s=point_size,
            alpha=0.75,
            linewidths=0.0,
        )
        if scatter_handles is None:
            scatter_handles = handle
    ax.axvline(0.0, color="#525252", lw=0.8, ls=":")
    ax.set_yticks(np.arange(n_rows), [names[int(index)] for index in order])
    ax.set_ylim(-0.75, n_rows - 0.25)
    ax.set_xlabel("SHAP value (impact on model output)")
    ax.set_title(title)
    if summary.base_value is not None:
        ax.set_xlabel(
            f"SHAP value (impact on model output; base = {summary.base_value:+.4g})"
        )
    if scatter_handles is not None:
        colorbar = fig.colorbar(scatter_handles, ax=ax, fraction=0.046, pad=0.04)
        colorbar.set_label("feature value (row-normalised)")
    return fig


# ---------------------------------------------------------------------------
# The round-43 SHAP gallery (100x-160): the five remaining signature
# figures of the shap repo's plot gallery, drawn in the same
# pure-matplotlib dialect as the two above -- the viz layer never
# imports shap, only the computation (ml/explain.py) does.
# ---------------------------------------------------------------------------


def plot_shap_waterfall(
    summary: Any,
    sample: int = 0,
    *,
    max_display: int = 10,
    title: str = "SHAP waterfall",
) -> Any:
    """The LOCAL explanation: the base-value -> prediction walk (100x-160).

    ``shap.plots.waterfall``'s signature figure in the house dialect:
    ONE row of the summary, its SHAP contributions drawn as a
    cumulative horizontal-bar walk from the explainer's expected
    output (``summary.base_value``) to the row's prediction
    (``base + sum(values)``) -- POSITIVE bars in the palette's teal
    (``PALETTE[0]``), NEGATIVE ones in its amber (``PALETTE[1]``),
    largest |value| first, thin dashed connectors tying each bar's end
    to the next bar's start, and dashed vertical lines marking both
    ends.  Features beyond ``max_display`` collapse into one summed
    "Σ remaining N features" bar, exactly the upstream collapse.

    Parameters
    ----------
    summary:
        A :class:`~pharmaml.ml.explain.ShapSummary` record WITH a
        ``base_value`` (the walk's starting point) -- a summary that
        carries none is refused with the typed error.
    sample:
        The row to explain (0-based index into the values matrix).
    max_display:
        How many feature bars to draw before the summed remainder;
        validated by :func:`_check_top_n`.
    title:
        Chart title (the explained row index rides it).

    Returns
    -------
    matplotlib.figure.Figure

    Raises
    ------
    DataValidationError
        If ``summary`` is not a ShapSummary record, carries no
        ``base_value``, ``sample`` is out of range, or ``max_display``
        is invalid.

    Examples
    --------
    >>> from pharmaml.ml.explain import ShapSummary
    >>> import numpy as np
    >>> values = np.array([[1.25, -0.5, 0.25], [0.1, 0.2, -0.1]])
    >>> record = ShapSummary(
    ...     names=["a", "b", "c"], mean_abs=np.abs(values).mean(axis=0),
    ...     values=values, feature_values=np.array([[1.0, 2.0, 3.0], [4.0, 5.0, 6.0]]),
    ...     base_value=0.25, model_name="GBR", task="regression", n_samples=2)
    >>> fig = plot_shap_waterfall(record)
    >>> ax = fig.axes[0]
    >>> [tick.get_text() for tick in ax.get_yticklabels()]  # bottom -> top
    ['c = 3.00', 'b = 2.00', 'a = 1.00']
    >>> ends = {round(float(line.get_xdata()[0]), 6) for line in ax.lines
    ...         if len(line.get_xdata()) == 2}
    >>> 0.25 in ends and 1.25 in ends   # the base and the prediction f(x)
    True
    """
    _check_top_n(max_display)
    names, values, feature_values = _unwrap_shap_record(summary)
    base_value = getattr(summary, "base_value", None)
    if base_value is None:
        raise DataValidationError(
            "plot_shap_waterfall needs summary.base_value -- the waterfall "
            "walks from the explainer's expected output; this summary "
            "carries none"
        )
    base = float(base_value)
    index = _sample_index(sample, values.shape[0])
    row = values[index]
    data_row = feature_values[index]

    order = np.argsort(-np.abs(row), kind="stable")
    keep = min(int(max_display), len(row))
    # y tick labels carry the sample's own feature value (shap's
    # show_data convention): "a = 1.24".
    labels = [f"{names[int(i)]} = {data_row[int(i)]:.2f}" for i in order[:keep]]
    amounts = [float(row[int(i)]) for i in order[:keep]]
    remainder_count = len(row) - keep
    if remainder_count > 0:
        labels.append(
            f"Σ remaining {remainder_count} feature"
            f"{'' if remainder_count == 1 else 's'}"
        )
        amounts.append(float(row[order[keep:]].sum()))

    fig, ax = new_figure(figsize=(8.6, 0.55 * len(labels) + 2.0))
    # largest |value| first in the item list, so its bar gets the TOP
    # row (positions reversed for display -- the house convention).
    positions = np.arange(len(labels))[::-1]
    cumulative = base
    ends: list[tuple[float, float]] = []
    for position, amount in zip(positions, amounts):
        color = PALETTE[0] if amount >= 0 else PALETTE[1]
        left = cumulative if amount >= 0 else cumulative + amount
        ax.barh(
            position,
            abs(amount),
            left=left,
            height=0.62,
            color=color,
            alpha=0.9,
            edgecolor="white",
        )
        ax.text(
            left + abs(amount) if amount >= 0 else left,
            position,
            f" {amount:+.2f}",
            va="center",
            ha="left" if amount >= 0 else "right",
            fontsize=9,
        )
        ends.append((cumulative + amount, float(position)))
        cumulative += amount
    # thin dashed connectors between consecutive bar ends
    for step in range(len(ends) - 1):
        x_end, y_cur = ends[step]
        y_next = ends[step + 1][1]
        ax.plot(
            [x_end, x_end], [y_next + 0.31, y_cur - 0.31],
            ls="--", lw=0.7, color="#9CA3AF", zorder=1,
        )
    prediction = base + float(row.sum())
    ax.axvline(base, color="#525252", lw=1.0, ls="--", zorder=2)
    ax.axvline(prediction, color="#525252", lw=1.0, ls="--", zorder=2)
    ax.set_yticks(np.arange(len(labels)), labels[::-1])
    lo = min(base, min(x for x, _ in ends))
    hi = max(base, prediction, max(x for x, _ in ends))
    span = (hi - lo) or 1.0
    ax.set_xlim(lo - 0.07 * span, hi + 0.07 * span)
    ax.set_xlabel("SHAP contribution (model output units)")
    ax.set_title(f"{title} — sample {index} of {values.shape[0]}")
    return fig


def plot_shap_dependence(
    summary: Any,
    feature: str,
    *,
    color_by: str | None = None,
    jitter: float = 0.0,
    point_size: float = 22.0,
    title: str = "SHAP dependence",
) -> Any:
    """One feature's value vs its SHAP value, coloured by its partner (100x-160).

    ``shap.plots.scatter``'s dependence figure: the x axis is the
    feature's own value, the y axis its SHAP value, and the COLOUR is
    the interacting feature's value on the same row (the house
    amber->teal ramp + colorbar, the beeswarm's construction).  The
    colour source is either explicit (``color_by="b"``) or AUTO-PICKED
    by shap's ``approximate_interactions`` heuristic when left as
    ``None`` -- the strongest binned 2-D ``R^2`` candidate (see
    :func:`_auto_interaction`); ``color_by="none"`` (or an all-degenerate
    candidate set) falls back to a plain single-colour scatter.

    Parameters
    ----------
    summary:
        A :class:`~pharmaml.ml.explain.ShapSummary` record (the full
        values matrix + feature_values).
    feature:
        The feature to plot; must be one of ``summary.names``.
    color_by:
        The interacting feature to colour by; ``None`` auto-picks,
        ``"none"`` refuses colour.  Must differ from ``feature`` and
        exist in ``summary.names``.
    jitter:
        Seeded uniform x-jitter as a fraction of the x range (the
        beeswarm's determinism rule, ``default_rng(42)``); ``0``
        plots the raw values.
    point_size:
        Marker size.
    title:
        Chart title (the honest "no interacting colour found" note
        rides it when the auto-pick finds nothing).

    Returns
    -------
    matplotlib.figure.Figure

    Raises
    ------
    DataValidationError
        If ``summary`` is not a ShapSummary record, ``feature`` /
        ``color_by`` name an unknown feature or the same feature, or
        ``jitter`` sits outside ``[0, 1]``.

    Examples
    --------
    >>> from pharmaml.ml.explain import ShapSummary
    >>> import numpy as np
    >>> a = np.arange(8.0)
    >>> b = np.tile([0.0, 1.0], 4)
    >>> shap_a = b.copy()               # a's SHAP value tracks b: the interaction
    >>> values = np.column_stack([shap_a, np.zeros(8)])
    >>> record = ShapSummary(
    ...     names=["a", "b"], mean_abs=np.abs(values).mean(axis=0),
    ...     values=values, feature_values=np.column_stack([a, b]),
    ...     base_value=None, model_name="GBR", task="regression", n_samples=8)
    >>> fig = plot_shap_dependence(record, "a")
    >>> ax = fig.axes[0]
    >>> (ax.get_xlabel(), ax.get_ylabel())
    ('a', 'SHAP value')
    >>> fig.axes[1].get_ylabel()        # the colorbar names the auto-picked colour
    'b value'
    """
    names, values, feature_values = _unwrap_shap_record(summary)
    if feature not in names:
        raise DataValidationError(
            f"feature {feature!r} is not one of the summary's features {names}"
        )
    color_name: str | None = None
    if isinstance(color_by, str) and color_by != "none":
        if color_by == feature:
            raise DataValidationError(
                f"color_by {color_by!r} must differ from feature {feature!r} "
                "-- a feature cannot colour its own dependence plot"
            )
        if color_by not in names:
            raise DataValidationError(
                f"color_by {color_by!r} is not one of the summary's "
                f"features {names}"
            )
        color_name = color_by
    if not 0.0 <= jitter <= 1.0:
        raise DataValidationError(f"jitter must be within [0, 1], got {jitter}")

    feature_index = names.index(feature)
    x = feature_values[:, feature_index]
    y = values[:, feature_index]
    auto_attempted = color_by is None
    if color_name is None and auto_attempted:
        color_name = _auto_interaction(names, feature_index, values, feature_values)

    rng = np.random.default_rng(42)
    x_span = float(np.max(x) - np.min(x))
    x_plot = x + rng.uniform(-jitter, jitter, size=x.shape) * (
        x_span if x_span > 0.0 else 1.0
    )

    from matplotlib.colors import LinearSegmentedColormap

    fig, ax = new_figure(figsize=(7.8, 5.6))
    if color_name is not None:
        color_index = names.index(color_name)
        color_column = feature_values[:, color_index]
        c_span = float(np.max(color_column) - np.min(color_column))
        normalized = (
            np.zeros_like(color_column)
            if c_span == 0.0
            else (color_column - np.min(color_column)) / c_span
        )
        cmap = LinearSegmentedColormap.from_list(
            "pharmaml_feature_value", [PALETTE[1], "#FFFFFF", PALETTE[0]]
        )
        handle = ax.scatter(
            x_plot,
            y,
            c=normalized,
            cmap=cmap,
            vmin=0.0,
            vmax=1.0,
            s=point_size,
            alpha=0.8,
            linewidths=0.0,
        )
        colorbar = fig.colorbar(handle, ax=ax, fraction=0.046, pad=0.04)
        colorbar.set_label(f"{color_name} value")
    else:
        ax.scatter(
            x_plot, y, color=PALETTE[0], s=point_size, alpha=0.8, linewidths=0.0
        )
        if auto_attempted:
            title = f"{title} (no interacting colour found)"
    ax.axhline(0.0, color="#525252", lw=0.8, ls=":")
    ax.set_xlabel(feature)
    ax.set_ylabel("SHAP value")
    ax.set_title(title)
    return fig


def plot_shap_heatmap(
    summary: Any,
    *,
    max_display: int = 10,
    title: str = "SHAP heatmap",
) -> Any:
    """The instances x features SHAP matrix, clustered (100x-160).

    ``shap.plots.heatmap``'s figure: rows are INSTANCES ordered by
    hierarchical clustering (complete linkage over the |SHAP| rows,
    ``scipy.cluster.hierarchy`` -- already a core dependency), columns
    are the top ``max_display`` features by mean |SHAP| (strongest
    first), cells carry the SIGNED SHAP values on the module's
    diverging red->white->teal ramp (zero-centred, the
    ``plot_permutation_heatmap`` construction), and a thin top bar
    panel shows the mean |SHAP| of every displayed feature -- the
    house multi-panel pattern with ``height_ratios`` ``[1, 7]``.

    The honest scope: with fewer than two instances the clustering
    cannot run (linkage needs >= 2 rows) and the input order is kept.

    Parameters
    ----------
    summary:
        A :class:`~pharmaml.ml.explain.ShapSummary` record (the full
        values matrix).
    max_display:
        How many feature columns to show; validated by
        :func:`_check_top_n`.
    title:
        Chart title.

    Returns
    -------
    matplotlib.figure.Figure

    Raises
    ------
    DataValidationError
        If ``summary`` is not a ShapSummary record or ``max_display``
        is invalid.

    Examples
    --------
    >>> from pharmaml.ml.explain import ShapSummary
    >>> import numpy as np
    >>> values = np.array([
    ...     [ 2.0,  0.1, -0.1],
    ...     [ 1.8,  0.0,  0.0],
    ...     [-2.0, -0.1,  0.1],
    ...     [-1.8,  0.0,  0.0]])
    >>> record = ShapSummary(
    ...     names=["a", "b", "c"], mean_abs=np.abs(values).mean(axis=0),
    ...     values=values, feature_values=values,
    ...     base_value=None, model_name="GBR", task="regression", n_samples=4)
    >>> fig = plot_shap_heatmap(record)
    >>> heat = fig.axes[1]            # axes[0] is the importance bar
    >>> [tick.get_text() for tick in heat.get_xticklabels()]  # strongest first
    ['a', 'b', 'c']
    >>> len(fig.axes) >= 2            # the importance bar + the heatmap (+ cbar)
    True
    """
    _check_top_n(max_display)
    names, values, _feature_values = _unwrap_shap_record(summary)
    mean_abs = np.abs(values).mean(axis=0)
    keep = min(int(max_display), len(names))
    feature_order = np.argsort(-mean_abs, kind="stable")[:keep]

    n_samples = int(values.shape[0])
    abs_rows = np.abs(values[:, feature_order])
    instance_order = np.arange(n_samples)
    if n_samples >= 2:
        from scipy.cluster.hierarchy import leaves_list, linkage

        try:
            instance_order = np.asarray(
                leaves_list(linkage(abs_rows, method="complete")), dtype=int
            )
        except ValueError:  # degenerate distances -> keep the input order
            instance_order = np.arange(n_samples)
    matrix = values[np.ix_(instance_order, feature_order)]

    from matplotlib.colors import LinearSegmentedColormap

    fig, (ax_bar, ax_heat) = new_figure(
        2,
        1,
        figsize=(max(6.4, 2.2 + 1.05 * keep), max(3.6, 1.1 + 0.34 * n_samples)),
        gridspec_kw={"height_ratios": [1, 7], "hspace": 0.08},
    )
    ax_bar.bar(
        np.arange(keep),
        mean_abs[feature_order],
        color=PALETTE[0],
        alpha=0.88,
        width=0.62,
        edgecolor="white",
    )
    ax_bar.set_xlim(-0.5, keep - 0.5)
    ax_bar.set_ylabel("mean |SHAP|", fontsize=9)
    ax_bar.set_xticks(np.arange(keep))
    ax_bar.tick_params(labelbottom=False)
    ax_bar.set_title(title)

    cmap = LinearSegmentedColormap.from_list(
        "pharmaml_signed", [PALETTE[3], "#FFFFFF", PALETTE[0]]
    )
    bound = max(float(np.max(np.abs(matrix))), 1e-12)
    image = ax_heat.imshow(matrix, cmap=cmap, vmin=-bound, vmax=bound, aspect="auto")
    fig.colorbar(image, ax=ax_heat, fraction=0.046, pad=0.04, label="SHAP value")
    ax_heat.set_xticks(np.arange(keep), [names[int(i)] for i in feature_order],
                       fontsize=9)
    ax_heat.set_yticks(
        np.arange(n_samples), [str(int(i)) for i in instance_order], fontsize=8
    )
    ax_heat.set_xlabel("feature (strongest first)")
    ax_heat.set_ylabel("instance (clustered)")
    ax_heat.grid(False)
    return fig


def plot_shap_force(
    summary: Any,
    sample: int = 0,
    *,
    max_display: int = 10,
    title: str = "SHAP force",
) -> Any:
    """The additive force plot, static matplotlib twin (100x-160).

    ``shap.plots.force``'s LOCAL explanation on ONE row: the signed
    contributions as stacked segments -- POSITIVES stacked rightward
    from the base value (teal, ``PALETTE[0]``), NEGATIVES leftward
    (amber, ``PALETTE[1]``), largest |value| first, the tail beyond
    ``max_display`` summed into one "Σ remaining" segment.  The base
    value and the prediction ``f(x) = base + sum(values)`` are
    annotated at their positions; a horizontal centre line carries the
    row.  The JS interactive layout (hover, re-stacking, the
    additive-force animation) is honestly out of scope for a desktop
    app -- this is the static twin.

    Parameters
    ----------
    summary:
        A :class:`~pharmaml.ml.explain.ShapSummary` record WITH a
        ``base_value`` -- a summary that carries none is refused with
        the typed error.
    sample:
        The row to explain (0-based index into the values matrix).
    max_display:
        How many feature segments to draw before the summed remainder;
        validated by :func:`_check_top_n`.
    title:
        Chart title (the explained row index rides it).

    Returns
    -------
    matplotlib.figure.Figure

    Raises
    ------
    DataValidationError
        If ``summary`` is not a ShapSummary record, carries no
        ``base_value``, ``sample`` is out of range, or ``max_display``
        is invalid.

    Examples
    --------
    >>> from pharmaml.ml.explain import ShapSummary
    >>> import numpy as np
    >>> values = np.array([[1.25, 0.75, 0.25]])
    >>> record = ShapSummary(
    ...     names=["a", "b", "c"], mean_abs=np.abs(values).mean(axis=0),
    ...     values=values, feature_values=np.array([[1.0, 2.0, 3.0]]),
    ...     base_value=0.5, model_name="GBR", task="regression", n_samples=1)
    >>> fig = plot_shap_force(record)
    >>> ax = fig.axes[0]
    >>> [annotation.get_text() for annotation in ax.texts]
    ['base = +0.5', 'f(x) = +2.75']
    >>> ax.get_xlabel()
    'model output'
    """
    _check_top_n(max_display)
    _names, values, _feature_values = _unwrap_shap_record(summary)
    base_value = getattr(summary, "base_value", None)
    if base_value is None:
        raise DataValidationError(
            "plot_shap_force needs summary.base_value -- the force plot "
            "stacks from the explainer's expected output; this summary "
            "carries none"
        )
    base = float(base_value)
    index = _sample_index(sample, values.shape[0])
    row = values[index]

    order = np.argsort(-np.abs(row), kind="stable")
    keep = min(int(max_display), len(row))
    amounts = [float(row[int(i)]) for i in order[:keep]]
    remainder_count = len(row) - keep
    if remainder_count > 0:
        amounts.append(float(row[order[keep:]].sum()))
    prediction = base + float(row.sum())

    fig, ax = new_figure(figsize=(9.2, 2.6))
    positive_edge = base
    negative_edge = prediction
    for amount in amounts:
        if amount >= 0:
            ax.barh(
                0.0, amount, left=positive_edge, height=0.5,
                color=PALETTE[0], alpha=0.9, edgecolor="white",
            )
            positive_edge += amount
        else:
            ax.barh(
                0.0, -amount, left=negative_edge + amount, height=0.5,
                color=PALETTE[1], alpha=0.9, edgecolor="white",
            )
            negative_edge += amount
    ax.axhline(0.0, color="#525252", lw=0.9)
    ax.axvline(prediction, color="#525252", lw=0.9, ls="--", zorder=2)
    ax.annotate(
        f"base = {base:+.4g}",
        xy=(base, 0.27), xytext=(base, 0.62),
        ha="center", va="center", fontsize=9,
        arrowprops={"arrowstyle": "-", "lw": 0.7, "color": "#9CA3AF"},
    )
    ax.annotate(
        f"f(x) = {prediction:+.4g}",
        xy=(prediction, 0.27), xytext=(prediction, 0.62),
        ha="center", va="center", fontsize=9,
        arrowprops={"arrowstyle": "-", "lw": 0.7, "color": "#9CA3AF"},
    )
    ax.set_yticks([])
    lo = min(base, negative_edge)
    hi = max(base, positive_edge, prediction)
    span = (hi - lo) or 1.0
    ax.set_xlim(lo - 0.08 * span, hi + 0.08 * span)
    ax.set_ylim(-0.8, 0.95)
    ax.set_xlabel("model output")
    ax.set_title(f"{title} — sample {index} of {values.shape[0]}")
    return fig


def plot_shap_group_difference(
    difference: Any,
    *,
    top_n: int = 10,
    title: str = "SHAP group difference",
) -> Any:
    """Cohort mean-SHAP difference bars with bootstrap whiskers (100x-160).

    ``shap.plots.group_difference``'s figure: per feature, the cohort's
    mean SHAP minus the rest's -- horizontal bars sorted by
    |difference| (largest at the top), POSITIVE in teal / NEGATIVE in
    amber, whiskers spanning the record's bootstrap ``low`` to
    ``high``, a vertical zero line, and the cohort label with its
    ``n_group``/``n_rest`` counts riding the title.  Accepts the
    :class:`~pharmaml.ml.explain.GroupDifference` record OR its
    ``as_frame`` DataFrame (``feature`` / ``difference`` / ``low`` /
    ``high`` columns) -- the same dual-form contract as
    :func:`plot_shap_importance`.

    Parameters
    ----------
    difference:
        A :class:`~pharmaml.ml.explain.GroupDifference` record, or a
        DataFrame with ``feature`` / ``difference`` / ``low`` /
        ``high`` columns.
    top_n:
        How many features to show (largest |difference| first);
        validated by :func:`_check_top_n`.
    title:
        Chart title (the label + cohort counts ride it).

    Returns
    -------
    matplotlib.figure.Figure

    Raises
    ------
    DataValidationError
        If ``difference`` carries neither the record attributes nor
        the DataFrame columns, or ``top_n`` is invalid.

    Examples
    --------
    >>> from pharmaml.ml.explain import GroupDifference
    >>> import numpy as np
    >>> record = GroupDifference(
    ...     names=["a", "b"], differences=np.array([0.8, -0.3]),
    ...     low=np.array([0.5, -0.6]), high=np.array([1.1, 0.0]),
    ...     n_group=6, n_rest=4, label="cohort")
    >>> fig = plot_shap_group_difference(record)
    >>> ax = fig.axes[0]
    >>> [tick.get_text() for tick in ax.get_yticklabels()]  # bottom -> top
    ['b', 'a']
    >>> ax.get_xlabel()
    'mean SHAP difference (group - rest)'
    """
    _check_top_n(top_n)
    label: str | None = None
    n_group = 0
    n_rest = 0
    if hasattr(difference, "names") and hasattr(difference, "differences"):
        names = [str(name) for name in difference.names]
        diffs = np.asarray(difference.differences, dtype=float)
        low = np.asarray(difference.low, dtype=float)
        high = np.asarray(difference.high, dtype=float)
        label = str(getattr(difference, "label", "group"))
        n_group = int(getattr(difference, "n_group", 0))
        n_rest = int(getattr(difference, "n_rest", 0))
    elif isinstance(difference, pd.DataFrame) and {
        "feature",
        "difference",
        "low",
        "high",
    }.issubset(difference.columns):
        names = [str(name) for name in difference["feature"].tolist()]
        diffs = difference["difference"].to_numpy(dtype=float)
        low = difference["low"].to_numpy(dtype=float)
        high = difference["high"].to_numpy(dtype=float)
    else:
        raise DataValidationError(
            "difference must be a GroupDifference record (names/differences/"
            "low/high) or a DataFrame with feature/difference/low/high "
            f"columns, got {type(difference).__name__}"
        )
    if not (len(names) == len(diffs) == len(low) == len(high)):
        raise DataValidationError(
            f"names carries {len(names)} label(s) for {len(diffs)} "
            f"difference(s) with {len(low)} low and {len(high)} high bound(s)"
        )
    if diffs.size == 0:
        raise DataValidationError(
            "the group difference is empty -- pass the GroupDifference "
            "record a group_difference() call returns"
        )
    keep = len(diffs) if top_n is None else min(int(top_n), len(diffs))
    order = np.argsort(-np.abs(diffs), kind="stable")[:keep][::-1]

    fig, ax = new_figure(figsize=(8.6, 0.5 * len(order) + 1.9))
    positions = np.arange(len(order))
    colors = [PALETTE[0] if diffs[int(i)] >= 0 else PALETTE[1] for i in order]
    ax.barh(
        positions,
        diffs[order],
        color=colors,
        alpha=0.88,
        height=0.58,
        edgecolor="white",
    )
    # bootstrap whiskers from low to high, capped at the point estimate
    lower = np.maximum(diffs[order] - low[order], 0.0)
    upper = np.maximum(high[order] - diffs[order], 0.0)
    ax.errorbar(
        diffs[order],
        positions,
        xerr=np.vstack([lower, upper]),
        fmt="none",
        ecolor="#374151",
        elinewidth=1.1,
        capsize=3,
        zorder=3,
    )
    ax.axvline(0.0, color="#525252", lw=0.8, ls=":")
    ax.set_yticks(positions, [names[int(i)] for i in order])
    ax.set_xlabel("mean SHAP difference (group - rest)")
    if label is not None:
        ax.set_title(f"{title} — {label} (n={n_group}) vs rest (n={n_rest})")
    else:
        ax.set_title(title)
    return fig


def plot_permutation_heatmap(
    importances: Mapping[str, Any],
    *,
    top: int | None = 10,
    title: str = "",
) -> Any:
    """Cross-model permutation-importance heatmap (features × models).

    The matrix figure ``D2.py`` drew after looping
    ``permutation_importance`` over its base models and meta-learner
    (the audit's GAP 3): which features does EVERY model lean on, and
    where do the meta and the bases disagree?  Rows are features —
    the ``top`` largest mean absolute importances ACROSS models —
    columns are models, cells carry the model's own signed mean
    importance for that feature.  A feature a model never saw (a
    name absent from its record) renders light grey, honestly
    "no vote" instead of a fake zero.

    Parameters
    ----------
    importances:
        Model display name → a
        :class:`~pharmaml.ml.evaluation.PermutationImportance` record
        (or ``as_frame()`` DataFrame) — the direct output of
        :func:`~pharmaml.ml.evaluation.cross_model_importances`, or a
        hand-assembled panel.
    top:
        How many feature rows to show (largest cross-model mean
        ``|importance|`` first); ``None`` shows every feature.
        Validated by :func:`_check_top_n`.
    title:
        Chart title; empty falls back to ``"Cross-model permutation
        importance"``.

    Returns
    -------
    matplotlib.figure.Figure

    Raises
    ------
    DataValidationError
        If ``importances`` is empty, a value carries neither the
        record attributes nor the DataFrame columns (the
        :func:`_extract_permutation` contract), or the assembled
        matrix is entirely undefined.

    Examples
    --------
    >>> import numpy as np
    >>> from pharmaml.ml.evaluation import PermutationImportance
    >>> def rec(means):
    ...     return PermutationImportance(
    ...         names=["signal", "noise"], means=np.asarray(means),
    ...         stds=np.zeros(2), scoring="r2", n_repeats=5, n_samples=30)
    >>> panel = {"ols": rec([0.5, 0.0]), "ridge": rec([0.4, -0.1])}
    >>> fig = plot_permutation_heatmap(panel)
    >>> ax = fig.axes[0]
    >>> [tick.get_text() for tick in ax.get_yticklabels()]   # rows
    ['signal', 'noise']
    >>> [tick.get_text() for tick in ax.get_xticklabels()]   # columns
    ['ols', 'ridge']
    >>> plot_permutation_heatmap({})
    Traceback (most recent call last):
    ...
    pharmaml.exceptions.DataValidationError: importances is empty — pass at least one model's PermutationImportance record (cross_model_importances builds the panel for you)
    """
    _check_top_n(top)
    if not importances:
        raise DataValidationError(
            "importances is empty — pass at least one model's "
            "PermutationImportance record (cross_model_importances builds "
            "the panel for you)"
        )

    model_names = [str(name) for name in importances]
    parsed = {
        name: _extract_permutation(record) for name, record in importances.items()
    }

    # Feature order: every name in first-appearance order, ranked by
    # the cross-model mean |importance| (stable, first-declared wins
    # ties — the module's sort convention).
    appearance: list[str] = []
    magnitudes: dict[str, list[float]] = {}
    for name in model_names:
        names, means, _ = parsed[name]
        for feature, mean in zip(names, means):
            if feature not in magnitudes:
                appearance.append(feature)
                magnitudes[feature] = []
            magnitudes[feature].append(abs(float(mean)))
    cross_mean = {
        feature: sum(magnitudes[feature]) / len(magnitudes[feature])
        for feature in appearance
    }
    ordered = sorted(appearance, key=lambda f: -cross_mean[f])
    keep = len(ordered) if top is None else min(int(top), len(ordered))
    ordered = ordered[:keep]

    # The matrix: rows = features (display order: strongest at the
    # TOP, the bar-chart convention), columns = models, NaN where a
    # model's record lacks the feature.
    matrix = np.full((len(ordered), len(model_names)), np.nan)
    for col, name in enumerate(model_names):
        names, means, _ = parsed[name]
        lookup = {feature: float(mean) for feature, mean in zip(names, means)}
        for row, feature in enumerate(ordered):
            if feature in lookup:
                matrix[row, col] = lookup[feature]
    if not np.isfinite(matrix).any():
        raise DataValidationError(
            "the assembled importance matrix is entirely undefined — no "
            "model's record carries any of the selected features"
        )

    annotated = len(ordered) <= 12 and len(model_names) <= 12
    rows = len(ordered)
    fig, ax = new_figure(
        figsize=(2.6 + 1.15 * len(model_names), 1.6 + 0.62 * rows)
    )
    from matplotlib.colors import LinearSegmentedColormap

    cmap = LinearSegmentedColormap.from_list(
        "pharmaml_signed", [PALETTE[3], "#FFFFFF", PALETTE[0]]
    )
    cmap.set_bad("#E5E7EB")  # features the model never saw
    finite_max = float(np.nanmax(np.abs(matrix)))
    bound = max(finite_max, 1e-12)  # a symmetric, zero-centred scale
    image = ax.imshow(matrix, cmap=cmap, vmin=-bound, vmax=bound,
                      aspect="auto")
    fig.colorbar(image, ax=ax, fraction=0.046, pad=0.04,
                 label="importance (Δ score when shuffled)")

    if annotated:
        for row in range(rows):
            for col in range(len(model_names)):
                value = matrix[row, col]
                if np.isnan(value):
                    continue  # the grey cell already says "no vote"
                ax.text(
                    col, row, f"{value:+.2f}", ha="center", va="center",
                    fontsize=8,
                    color="white" if abs(value) > 0.6 * bound else "#1F2937",
                )
    ax.set_xticks(range(len(model_names)), model_names, rotation=30,
                  ha="right", fontsize=9)
    ax.set_yticks(range(rows), ordered, fontsize=9)
    suffix = "" if annotated else f" — {rows} features, cells unannotated"
    ax.set_title((title or "Cross-model permutation importance") + suffix)
    ax.grid(False)
    return fig


def plot_signed_correlations(
    correlations: pd.Series,
    *,
    top: int | None = 10,
    title: str = "",
    ax: Any = None,
    metric_label: str = "Pearson r",
) -> Any:
    """Top-N signed feature-target correlations as a horizontal bar chart.

    The ``D2.py`` upload's ``Top10_Correlation_Direction`` figure, in
    the toolkit's visual language: the strongest correlations sit at
    the TOP of the chart, POSITIVE bars render in the palette's teal
    and NEGATIVE ones in its red (the upload used green/red — the
    colour semantics are identical, the hues now match every other
    figure), and every bar carries its signed value as text.

    The whisker-free twin of :func:`plot_permutation_importance`:
    a correlation has no ±std to draw, so the bars carry no error
    whiskers — everything else (edge colours, the zero marker line,
    the per-bar value labels, the largest-|value|-at-the-top display
    order) mirrors that sibling exactly.

    The Series is trusted, not re-sorted: the FIRST ``top`` entries
    are plotted in the caller's order, reversed only for display (so
    entry 0 — the strongest, if the Series came from
    :func:`pharmaml.chem.interpret.signed_feature_correlations` —
    lands at the top).  Pass a Series sorted by ``|r|`` descending;
    an unsorted one plots its head, not its top.  NaN entries (an
    undefined correlation) are dropped with a warning before the
    head is taken, mirroring the computation side's honest drop.

    Parameters
    ----------
    correlations:
        Signed correlations indexed by feature name, ``|r|``
        descending (the ``signed_feature_correlations`` output).
    top:
        How many entries to show; ``None`` shows every entry.
        Validated by :func:`_check_top_n`.
    title:
        Chart title; empty falls back to ``"Top {n} features by
        |{metric_label}|"``.
    ax:
        Draw onto an existing axes instead of a fresh figure (the
        caller's axes are used as given — no restyling); the function
        returns that axes' figure.
    metric_label:
        The x-axis label — ``"Pearson r"`` (default) or ``"Spearman ρ"``
        for the rank flavour.

    Returns
    -------
    matplotlib.figure.Figure

    Raises
    ------
    DataValidationError
        If ``correlations`` is not a ``pandas.Series``, its values
        are not numeric, it is empty, every entry is NaN, or ``top``
        is invalid.

    Examples
    --------
    >>> import pandas as pd
    >>> from pharmaml.viz import close_figure
    >>> corr = pd.Series({"logp": 0.9, "mw": -0.8, "tpsa": 0.3})
    >>> fig = plot_signed_correlations(corr)
    >>> chart = fig.axes[0]
    >>> chart.get_xlabel()
    'Pearson r'
    >>> [tick.get_text() for tick in chart.get_yticklabels()]  # bottom -> top
    ['tpsa', 'mw', 'logp']
    >>> len(chart.patches)                                     # every bar
    3
    >>> close_figure(fig)
    >>> fig = plot_signed_correlations(corr, top=2, metric_label="Spearman ρ")
    >>> (len(fig.axes[0].patches), fig.axes[0].get_xlabel())
    (2, 'Spearman ρ')
    >>> close_figure(fig)
    >>> plot_signed_correlations(pd.Series(dtype=float))
    Traceback (most recent call last):
    ...
    pharmaml.exceptions.DataValidationError: no correlations to plot (empty Series)
    >>> plot_signed_correlations(pd.Series({"logp": float("nan")}))
    Traceback (most recent call last):
    ...
    pharmaml.exceptions.DataValidationError: every correlation is NaN (undefined -- constant columns?); nothing to plot
    """
    if not isinstance(correlations, pd.Series):
        raise DataValidationError(
            "correlations must be a pandas.Series sorted by |r| (the "
            "signed_feature_correlations output), got "
            f"{type(correlations).__name__}"
        )
    _check_top_n(top)
    try:
        values_all = correlations.to_numpy(dtype=float)
    except (TypeError, ValueError) as exc:
        raise DataValidationError(
            f"correlation values must be numeric ({exc})"
        ) from exc
    values_all = values_all.reshape(-1)
    if values_all.size == 0:
        raise DataValidationError("no correlations to plot (empty Series)")
    finite = np.isfinite(values_all)
    if not finite.all():
        _LOG.warning(
            "Dropping %d NaN correlation(s) before plotting (undefined "
            "correlations are not a zero)",
            int((~finite).sum()),
        )
    values = values_all[finite]
    names = [str(name) for name, ok in zip(correlations.index, finite) if ok]
    if values.size == 0:
        raise DataValidationError(
            "every correlation is NaN (undefined -- constant columns?); "
            "nothing to plot"
        )

    keep = values.size if top is None else min(int(top), values.size)
    # The caller's order is trusted (head, not top); reversed for
    # display so the strongest entry sits at the top of the chart —
    # the plot_permutation_importance display convention.
    shown_values = values[:keep][::-1]
    shown_names = names[:keep][::-1]

    if ax is None:
        fig, ax = new_figure(figsize=(8.4, 0.42 * keep + 1.7))
    else:
        fig = ax.figure
    positions = np.arange(keep)
    colors = [PALETTE[3] if value < 0 else PALETTE[0] for value in shown_values]
    ax.barh(
        positions,
        shown_values,
        color=colors,
        alpha=0.88,
        height=0.62,
        edgecolor="white",
    )
    for pos, value in zip(positions, shown_values):
        ax.text(value, pos, f" {value:+.4g}", va="center",
                ha="left" if value >= 0 else "right", fontsize=9)
    ax.axvline(0.0, color="#525252", lw=0.8, ls=":")
    ax.set_yticks(positions, shown_names)
    ax.set_xlabel(metric_label)
    ax.set_title(title or f"Top {keep} features by |{metric_label}|")
    return fig


def plot_correlation_heatmap(
    frame: pd.DataFrame,
    *,
    columns: Sequence[str] | None = None,
    method: str = "pearson",
    title: str = "",
) -> Any:
    """Feature × feature correlation heatmap (the seaborn-free port).

    The ``D2.py`` upload's ``Feature_Correlation_Heatmap_with_pEC50``
    figure: the upload called ``sns.heatmap`` on the top-10 features
    plus the target; this port draws the same matrix in pure
    matplotlib (``imshow`` + colour bar + tick labels) so the toolkit
    keeps its matplotlib-only viz contract.  Pass the top-``top``
    columns of :func:`pharmaml.chem.interpret.signed_feature_correlations`
    plus the target column to reproduce the upload's exact figure.

    Two deliberate deviations from the upload: the FULL matrix is
    drawn (the original masked the upper triangle — a seaborn
    styling habit; the symmetric mirror and the trivial 1.0 diagonal
    cost nothing and aid scanning), and the diverging colormap is
    built from the house palette (red → white → teal, mirroring
    :func:`plot_signed_correlations`'s signed-bar colours) instead of
    seaborn's ``coolwarm`` — pinned to the honest correlation range
    ``[-1, 1]`` so the centre IS zero.  Cells whose correlation is
    undefined (a constant column's NaN row) render light grey.

    Parameters
    ----------
    frame:
        Frame carrying the columns to correlate (NaN cells are
        handled pairwise, the ``pandas.corr`` convention).
    columns:
        The columns to correlate, in display order; ``None`` uses
        every NUMERIC column (non-numeric columns are skipped with a
        warning, the ``clean_numeric_frame`` precedent — name them
        explicitly and a non-numeric column raises instead).
    method:
        ``"pearson"`` (default) or ``"spearman"``.
    title:
        Chart title; empty falls back to ``"Feature correlation
        heatmap"``.  The method (``" (spearman)"``) and, past 12
        columns, an ``"cells unannotated"`` note are appended to the
        effective title — the ``plot_confusion_matrix`` convention.

    Returns
    -------
    matplotlib.figure.Figure

    Raises
    ------
    DataValidationError
        If ``frame`` is not a DataFrame, ``method`` is unknown,
        ``columns`` names a missing or non-numeric column, fewer than
        two numeric columns remain, or every correlation is undefined
        (all-constant input).

    Examples
    --------
    >>> import numpy as np, pandas as pd
    >>> from pharmaml.viz import close_figure
    >>> rng = np.random.default_rng(42)
    >>> frame = pd.DataFrame(rng.uniform(size=(60, 4)),
    ...                       columns=["a", "b", "c", "d"])
    >>> fig = plot_correlation_heatmap(frame)
    >>> chart = fig.axes[0]
    >>> [tick.get_text() for tick in chart.get_yticklabels()]
    ['a', 'b', 'c', 'd']
    >>> len(chart.texts)                       # 4x4 cells annotated
    16
    >>> close_figure(fig)
    >>> wide = pd.DataFrame(rng.uniform(size=(30, 14)),
    ...                     columns=[f"f{i}" for i in range(14)])
    >>> fig = plot_correlation_heatmap(wide)   # >12 columns: no annotations
    >>> len(fig.axes[0].texts)
    0
    >>> "unannotated" in fig.axes[0].get_title()
    True
    >>> close_figure(fig)
    >>> plot_correlation_heatmap(frame, columns=["a", "missing"])
    Traceback (most recent call last):
    ...
    pharmaml.exceptions.DataValidationError: Missing required column(s) ['missing']. Available columns: ['a', 'b', 'c', 'd']
    """
    if method not in ("pearson", "spearman"):
        raise DataValidationError(
            f"method must be 'pearson' or 'spearman', got {method!r}"
        )
    if not isinstance(frame, pd.DataFrame):
        raise DataValidationError(
            f"frame must be a pandas.DataFrame, got {type(frame).__name__}"
        )
    if columns is not None:
        column_list = list(columns)
        require_columns(frame, column_list)
        non_numeric = [
            name
            for name in column_list
            if not pd.api.types.is_numeric_dtype(frame[name])
        ]
        if non_numeric:
            raise DataValidationError(
                f"column(s) {non_numeric} are not numeric -- a correlation "
                "heatmap needs numeric columns; drop or coerce them first"
            )
    else:
        column_list = [
            name
            for name in frame.columns
            if pd.api.types.is_numeric_dtype(frame[name])
        ]
        skipped = [name for name in frame.columns if name not in column_list]
        if skipped:
            _LOG.warning(
                "Skipping %d non-numeric column(s): %s", len(skipped), skipped[:10]
            )
    if len(column_list) < 2:
        raise DataValidationError(
            "need at least 2 numeric columns for a correlation heatmap, got "
            f"{len(column_list)}: {column_list}"
        )

    matrix = frame.loc[:, column_list].corr(method=method)
    values = matrix.to_numpy(dtype=float)
    if not np.isfinite(values).any():
        raise DataValidationError(
            "every correlation is undefined (all columns constant?) -- "
            "nothing to heat-map"
        )

    n = len(column_list)
    # Per-cell annotations are only readable while cells stay
    # inch-sized (the plot_confusion_matrix guard: a 464-class canvas
    # once tried 176k text artists); past 12 columns the matrix
    # renders as a plain heat-map with small ticks.
    annotated = n <= 12
    side = 2.2 + 1.1 * min(n, 12)
    fig, ax = new_figure(figsize=(side, 2.2 + 1.0 * min(n, 12)))
    from matplotlib.colors import LinearSegmentedColormap

    cmap = LinearSegmentedColormap.from_list(
        "pharmaml_signed", [PALETTE[3], "#FFFFFF", PALETTE[0]]
    )
    cmap.set_bad("#E5E7EB")  # undefined (constant-column) cells
    image = ax.imshow(values, cmap=cmap, vmin=-1.0, vmax=1.0)
    fig.colorbar(image, ax=ax, fraction=0.046, pad=0.04, label=f"{method} r")

    if annotated:
        for i in range(n):
            for j in range(n):
                value = values[i, j]
                if np.isnan(value):
                    continue  # the grey cell already says "undefined"
                ax.text(
                    j, i, f"{value:+.2f}", ha="center", va="center",
                    fontsize=9 if n <= 8 else 8,
                    color="white" if abs(value) > 0.6 else "#1F2937",
                )
    tick_labels = [str(name) for name in column_list]
    tick_size = 9 if annotated else max(4, 9 - n // 40)
    ax.set_xticks(range(n), tick_labels, rotation=45, ha="right",
                  fontsize=tick_size)
    ax.set_yticks(range(n), tick_labels, fontsize=tick_size)
    suffix = " (spearman)" if method != "pearson" else ""
    if not annotated:
        suffix += f" — {n} features, cells unannotated"
    ax.set_title((title or "Feature correlation heatmap") + suffix)
    ax.grid(False)
    return fig
