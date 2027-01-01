"""Classification/regression evaluation figures
(confusion, ROC/PR, calibration, decision curves, subgroups, training
history, residuals, leaderboards, CV scores).
"""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any

import numpy as np
import pandas as pd

from pharmaml.exceptions import DataValidationError, ModelError
from pharmaml.logger import get_logger
from pharmaml.viz._compat import PALETTE, new_figure
from pharmaml.viz._ml_plot_helpers import (
    _normalise_history,
    _require_numeric_metric,
    _unwrap_confusion,
)

_LOG = get_logger(__name__)


def plot_confusion_matrix(
    confusion,
    labels: list[Any] | None = None,
    normalize: bool = False,
    title: str = "Confusion matrix",
) -> Any:
    """Heat-map of predicted-vs-true class counts.

    Mirrors the legacy ``Classification/*.py`` confusion-matrix PNG but
    annotates each cell with both the count and its row-share, works for
    binary **and multiclass** problems, and colour-scales by correctness
    when ``normalize=True``.

    Parameters
    ----------
    confusion:
        A square count matrix, a
        :class:`~pharmaml.ml.evaluation.ClassificationReport` (labels
        are read automatically), or any object exposing
        ``.confusion``/``.labels``.
    labels:
        Class labels in matrix order (optional when a report is passed).
    normalize:
        Scale colours by row-normalized shares instead of raw counts.

    Returns
    -------
    matplotlib.figure.Figure
    """
    matrix, labels = _unwrap_confusion(confusion, labels)
    n = matrix.shape[0]
    display = matrix / matrix.sum(axis=1, keepdims=True) if normalize else matrix

    # Per-cell annotations are only readable while cells stay inch-sized,
    # and the canvas must not grow with the class count: an
    # ID-column-as-target run (420 classes) once tried a 464-inch canvas
    # plus 176k text artists (GBs of artists) before this guard.  Beyond
    # the limit the matrix renders as a plain heat-map with small ticks.
    annotated = n <= 50
    side = 2.2 + 1.1 * min(n, 12)
    fig, ax = new_figure(figsize=(side, 2.2 + 1.0 * min(n, 12)))
    image = ax.imshow(display, cmap="YlGnBu", vmin=0)
    fig.colorbar(image, ax=ax, fraction=0.046, pad=0.04)

    if annotated:
        threshold = display.max() / 2.0 if display.max() else 0.0
        for i in range(n):
            for j in range(n):
                share = matrix[i, j] / matrix[i].sum() if matrix[i].sum() else 0.0
                # a float-dtype matrix (e.g. re-plotted normalized counts) must
                # not hit the ":d" format code — cast integer annotations
                cell = f"{display[i, j]:.2f}" if normalize else f"{round(float(display[i, j])):d}"
                annotation = cell + f"\n({share:.0%})"
                ax.text(
                    j, i, annotation, ha="center", va="center", fontsize=9,
                    color="white" if display[i, j] > threshold else "#1F2937",
                )
    tick_labels = [str(label) for label in labels]
    tick_size = 9 if annotated else max(4, 9 - n // 40)
    ax.set_xticks(range(n), tick_labels, rotation=45, ha="right",
                  fontsize=tick_size)
    ax.set_yticks(range(n), tick_labels, fontsize=tick_size)
    ax.set_xlabel("Predicted label")
    ax.set_ylabel("True label")
    suffix = " (row-normalized)" if normalize else ""
    if not annotated:
        suffix += f" — {n} classes, cells unannotated"
    ax.set_title(title + suffix)
    ax.grid(False)
    return fig


def plot_roc_curves(
    model: Any,
    X_test: np.ndarray | pd.DataFrame,
    y_test: np.ndarray | pd.Series | list,
    title: str = "ROC curves",
) -> Any:
    """Receiver-operating curves — binary or one-vs-rest multiclass.

    Reproduces the legacy per-class ROC PNGs (``AUC {cls}={auc:.3f}``
    legend entries) for any classifier with ``predict_proba``:

    * binary targets    → one curve for the positive class;
    * 3+ class targets  → one curve per class (one-vs-rest), each in a
      different house colour, sharing the diagonal reference.

    Parameters
    ----------
    model:
        Fitted estimator or Pipeline exposing ``predict_proba``.
    X_test, y_test:
        Held-out features and labels.

    Returns
    -------
    matplotlib.figure.Figure

    Raises
    ------
    ModelError
        If the model lacks ``predict_proba`` or the fitted ``classes_``
        attribute (``classes_`` is set during ``fit`` — a stub exposing
        only ``predict_proba`` used to die with a raw ``AttributeError``).
    """
    from sklearn.metrics import auc as sk_auc
    from sklearn.metrics import roc_curve

    if not hasattr(model, "predict_proba"):
        raise ModelError(
            "plot_roc_curves needs a model with predict_proba; "
            "fit a probabilistic classifier (logistic_regression, random_forest, ...)"
        )
    if not hasattr(model, "classes_"):
        raise ModelError(
            "plot_roc_curves needs a FITTED model: predict_proba is present "
            "but classes_ is not (classes_ is set during fit)"
        )

    proba = np.asarray(model.predict_proba(X_test))
    classes = list(model.classes_)
    y_true = np.asarray(y_test)

    fig, ax = new_figure(figsize=(7.0, 6.0))
    ax.plot([0, 1], [0, 1], linestyle="--", color="#9CA3AF", label="chance")

    if len(classes) == 2:
        scores = proba[:, 1]
        fpr, tpr, _ = roc_curve(y_true, scores, pos_label=classes[1])
        area = sk_auc(fpr, tpr)
        ax.plot(fpr, tpr, color=PALETTE[0], lw=2.2,
                label=f"AUC {classes[1]}={area:.3f}")
    else:
        for index, cls in enumerate(classes):
            binary_truth = (y_true == cls).astype(int)
            scores = proba[:, index]
            try:
                fpr, tpr, _ = roc_curve(binary_truth, scores)
            except ValueError as exc:
                _LOG.warning("ROC for class %r skipped: %s", cls, exc)
                continue
            area = sk_auc(fpr, tpr)
            ax.plot(fpr, tpr, lw=2.0, color=PALETTE[index % len(PALETTE)],
                    label=f"AUC {cls}={area:.3f}")

    ax.set_xlabel("False positive rate")
    ax.set_ylabel("True positive rate")
    ax.set_title(title)
    ax.set_xlim(-0.02, 1.02)
    ax.set_ylim(-0.02, 1.05)
    ax.legend(loc="lower right", fontsize=9)
    return fig


def plot_pr_curves(
    model: Any,
    X_test: np.ndarray | pd.DataFrame,
    y_test: np.ndarray | pd.Series | list,
    title: str = "Precision-Recall curves",
) -> Any:
    """Precision-Recall curves — binary or one-vs-rest multiclass.

    The ``xxx.ipynb`` cell 28 evaluation's PR half (the notebook drew
    OvR PR curves for every model; the toolkit shipped only the ROC
    twin).  Mirrors :func:`plot_roc_curves`'s contract exactly:

    * binary targets    → one curve for the positive class, with its
      average precision (AP) in the legend;
    * 3+ class targets  → one one-vs-rest curve per class, each with
      its AP, each in a different house colour.

    Where ROC's chance line is the diagonal, PR's honest baseline is
    the class PREVALENCE (a no-skill classifier predicts positives at
    that rate): each multiclass curve carries its own dashed baseline
    at that class's positive fraction, and the binary curve carries
    one at the positive-class prevalence — the "no skill" line every
    PR-curve explainer draws but the notebook's own plot omitted.

    Parameters
    ----------
    model:
        Fitted estimator or Pipeline exposing ``predict_proba``.
    X_test, y_test:
        Held-out features and labels.

    Returns
    -------
    matplotlib.figure.Figure

    Raises
    ------
    ModelError
        If the model lacks ``predict_proba`` or the fitted
        ``classes_`` attribute (the same guards as
        :func:`plot_roc_curves`).
    """
    from sklearn.metrics import average_precision_score, precision_recall_curve

    if not hasattr(model, "predict_proba"):
        raise ModelError(
            "plot_pr_curves needs a model with predict_proba; "
            "fit a probabilistic classifier (logistic_regression, random_forest, ...)"
        )
    if not hasattr(model, "classes_"):
        raise ModelError(
            "plot_pr_curves needs a FITTED model: predict_proba is present "
            "but classes_ is not (classes_ is set during fit)"
        )

    proba = np.asarray(model.predict_proba(X_test))
    classes = list(model.classes_)
    y_true = np.asarray(y_test)

    fig, ax = new_figure(figsize=(7.0, 6.0))

    if len(classes) == 2:
        scores = proba[:, 1]
        binary_truth = (y_true == classes[1]).astype(int)
        precision, recall, _ = precision_recall_curve(binary_truth, scores)
        ap = average_precision_score(binary_truth, scores)
        prevalence = float(binary_truth.mean())
        ax.axhline(prevalence, linestyle="--", color="#9CA3AF",
                   label=f"no skill ({prevalence:.2f})")
        ax.plot(recall, precision, color=PALETTE[0], lw=2.2,
                label=f"AP {classes[1]}={ap:.3f}")
    else:
        for index, cls in enumerate(classes):
            binary_truth = (y_true == cls).astype(int)
            scores = proba[:, index]
            try:
                precision, recall, _ = precision_recall_curve(binary_truth, scores)
                ap = average_precision_score(binary_truth, scores)
            except ValueError as exc:
                _LOG.warning("PR curve for class %r skipped: %s", cls, exc)
                continue
            prevalence = float(binary_truth.mean())
            color = PALETTE[index % len(PALETTE)]
            ax.axhline(prevalence, linestyle="--", color=color, alpha=0.35,
                       lw=1.0, label=f"no skill {cls} ({prevalence:.2f})")
            ax.plot(recall, precision, lw=2.0, color=color,
                    label=f"AP {cls}={ap:.3f}")

    ax.set_xlabel("Recall")
    ax.set_ylabel("Precision")
    ax.set_title(title)
    ax.set_xlim(-0.02, 1.02)
    ax.set_ylim(-0.02, 1.05)
    ax.legend(loc="upper right", fontsize=9)
    return fig


def plot_calibration_curve(
    model: Any,
    X_test: np.ndarray | pd.DataFrame,
    y_test: np.ndarray | pd.Series | list,
    n_bins: int = 10,
    title: str = "Calibration (reliability diagram)",
) -> Any:
    """Reliability diagram — are the predicted probabilities honest?

    A diagnostic the legacy scripts never drew: discrimination (ROC)
    says *whether* the model ranks actives above inactives, calibration
    says whether a predicted ``0.8`` really means 80 % positives. Poorly
    calibrated probabilities quietly corrupt threshold choices, expected
    cost calculations and consensus rescoring.

    * binary targets    → one curve (positive class) with its Brier score;
    * 3+ class targets  → one one-vs-rest curve per class, each with its
      Brier score, sharing the diagonal reference.

    Parameters
    ----------
    model:
        Fitted estimator or Pipeline exposing ``predict_proba``.
    X_test, y_test:
        Held-out features and labels.
    n_bins:
        Probability bins for the diagram (classic: 10).

    Returns
    -------
    matplotlib.figure.Figure

    Raises
    ------
    ModelError
        If the model lacks ``predict_proba`` or the fitted ``classes_``
        attribute (``classes_`` is set during ``fit`` — a stub exposing
        only ``predict_proba`` used to die with a raw ``AttributeError``).
    DataValidationError
        If ``n_bins < 2``.
    """
    from sklearn.calibration import calibration_curve
    from sklearn.metrics import brier_score_loss

    if not hasattr(model, "predict_proba"):
        raise ModelError(
            "plot_calibration_curve needs a model with predict_proba; "
            "fit a probabilistic classifier (logistic_regression, random_forest, ...)"
        )
    if not hasattr(model, "classes_"):
        raise ModelError(
            "plot_calibration_curve needs a FITTED model: predict_proba is "
            "present but classes_ is not (classes_ is set during fit)"
        )
    if n_bins < 2:
        raise DataValidationError(f"n_bins must be >= 2, got {n_bins}")

    proba = np.asarray(model.predict_proba(X_test))
    classes = list(model.classes_)
    y_true = np.asarray(y_test)

    if len(classes) == 2:
        curves = [(classes[1], (y_true == classes[1]).astype(int), proba[:, 1])]
    else:
        curves = [
            (cls, (y_true == cls).astype(int), proba[:, index])
            for index, cls in enumerate(classes)
        ]

    fig, ax = new_figure(figsize=(6.6, 6.0))
    ax.plot([0, 1], [0, 1], linestyle="--", color="#9CA3AF",
            label="perfectly calibrated")

    for index, (cls, truth, scores) in enumerate(curves):
        fraction_positive, mean_predicted = calibration_curve(
            truth, scores, n_bins=n_bins, strategy="uniform"
        )
        brier = brier_score_loss(truth, scores)
        ax.plot(
            mean_predicted, fraction_positive, marker="o", lw=1.9,
            color=PALETTE[index % len(PALETTE)],
            label=f"{cls} — Brier {brier:.3f}",
        )

    ax.set_xlabel("mean predicted probability")
    ax.set_ylabel("observed fraction of positives")
    ax.set_title(title)
    ax.set_xlim(-0.02, 1.02)
    ax.set_ylim(-0.02, 1.05)
    ax.legend(loc="upper left", fontsize=9)
    return fig


def plot_decision_curve(
    curve: Any,
    title: str = "Decision curve",
    *,
    annotate_region: bool = True,
) -> Any:
    """Decision curve — net benefit against the "treat all" / "treat none" defaults.

    The companion to the reliability diagram: calibration says whether the
    probabilities are honest, the decision curve says whether *acting* on
    them beats the two strategies that need no model.  The model's net
    benefit (net true positives per subject) is drawn against the threshold
    grid, over the "treat all" line and the "treat none" line at zero; the
    band where the model clears "treat all" is the useful region.

    Parameters
    ----------
    curve:
        A :class:`pharmaml.ml.decision.DecisionCurve`.
    title:
        Plot title.
    annotate_region:
        Shade and label the threshold interval where the model beats
        "treat all".

    Returns
    -------
    matplotlib.figure.Figure

    Raises
    ------
    DataValidationError
        If the curve carries no points.
    """
    from pharmaml.exceptions import DataValidationError

    points = list(curve.points)
    if not points:
        raise DataValidationError("decision curve has no points to plot")
    thresholds = np.array([p.threshold for p in points], dtype=float)
    net = np.array([p.net_benefit for p in points], dtype=float)
    treat_all = np.array([p.treat_all_net_benefit for p in points], dtype=float)

    fig, ax = new_figure(figsize=(7.4, 5.6))
    region = curve.useful_region
    if annotate_region and region is not None:
        ax.axvspan(region[0], region[1], color=PALETTE[0], alpha=0.10, lw=0)
        ax.annotate(
            "beats 'treat all'",
            xy=((region[0] + region[1]) / 2, 0.0),
            xytext=(0, 6), textcoords="offset points",
            ha="center", va="bottom", fontsize=8, color=PALETTE[0],
        )
    ax.axhline(0.0, color="#9CA3AF", linestyle="--", lw=1.4, label="treat none")
    ax.plot(thresholds, treat_all, color="#9CA3AF", linestyle="-", lw=1.8,
            label="treat all")
    ax.plot(thresholds, net, color=PALETTE[1 % len(PALETTE)], lw=2.2, label="model")

    ax.set_xlabel("threshold probability")
    ax.set_ylabel("net benefit (net true positives / subject)")
    ax.set_title(f"{title}  ·  cost ratio {curve.cost_ratio:g}")
    ax.set_xlim(0.0, 1.0)
    ax.legend(loc="upper right", fontsize=9)
    return fig


def plot_subgroup_performance(
    report: Any,
    metric: str = "accuracy",
    title: str | None = None,
    *,
    annotate_overall: bool = True,
) -> Any:
    """Subgroup bar chart — one bar per group, against the overall value.

    The visual twin of :class:`pharmaml.ml.subgroups.SubgroupReport`: a
    horizontal bar per subgroup for the chosen metric, ordered weakest to
    strongest, with the aggregate drawn as a dashed reference line so the
    gap that matters (the group that underperforms the whole) is read off
    at a glance.  Groups flagged ``insufficient`` are drawn hollow and
    hatched — a slice too small to trust is shown, not hidden.

    Parameters
    ----------
    report:
        A :class:`pharmaml.ml.subgroups.SubgroupReport`.
    metric:
        Which metric to plot (must be one the report carries).
    title:
        Plot title (defaults to the metric name and grouping column).
    annotate_overall:
        Draw the dashed overall-value reference line and label it.

    Returns
    -------
    matplotlib.figure.Figure

    Raises
    ------
    DataValidationError
        If the metric is unknown or no subgroup carries a numeric value
        for it.
    """
    from pharmaml.exceptions import DataValidationError

    if metric not in report.metric_names:
        raise DataValidationError(
            f"metric {metric!r} is not in this report; "
            f"known: {', '.join(report.metric_names)}"
        )
    rows = [
        (group.value, group.metrics.get(metric), group.sufficient)
        for group in report.subgroups
        if group.metrics.get(metric) is not None
    ]
    if not rows:
        raise DataValidationError(
            f"no subgroup carries a numeric {metric!r} to plot"
        )
    rows.sort(key=lambda row: row[1])  # weakest at the bottom
    labels = [row[0] for row in rows]
    values = [float(row[1]) for row in rows]
    sufficient = [row[2] for row in rows]

    fig, ax = new_figure(figsize=(7.6, 0.5 * len(rows) + 2.4))
    y = np.arange(len(rows))
    colors = [PALETTE[1 % len(PALETTE)] if ok else "white" for ok in sufficient]
    ax.barh(y, values, color=colors, edgecolor=PALETTE[0], lw=1.0)
    for index, ok in enumerate(sufficient):
        if not ok:
            ax.patches[index].set_hatch("///")

    overall = report.overall.get(metric)
    if annotate_overall and overall is not None:
        ax.axvline(float(overall), color="#9CA3AF", linestyle="--", lw=1.4,
                   label=f"overall = {float(overall):.3f}")
        ax.legend(loc="lower right", fontsize=9)

    ax.set_yticks(y)
    ax.set_yticklabels(labels)
    ax.set_xlabel(metric)
    ax.set_ylabel(report.column)
    ax.set_title(title or f"{metric} by {report.column!r}")
    return fig


def plot_learning_curve(
    model: Any,
    X: np.ndarray | pd.DataFrame,
    y: np.ndarray | pd.Series | list,
    cv: int = 5,
    scoring: str | None = None,
    train_sizes: np.ndarray | list[float] | None = None,
    title: str = "Learning curve",
) -> Any:
    """Training-set size vs CV score — is more data still buying accuracy?

    The honest answer to "should we assay 500 more compounds?" that a
    single CV number cannot give:

    * both curves converging to a plateau → more data will not help much;
    * validation still climbing at the right edge → more data *will* help;
    * a persistent gap between the curves → variance/overfitting, not a
      data problem.

    Parameters
    ----------
    model:
        Any scikit-learn compatible estimator (cloned per fold).
    X, y:
        Full training features and labels.
    cv:
        Fold count for the cross-validation at each size.
    scoring:
        Scorer name (default: estimator's ``score``).
    train_sizes:
        Absolute or fractional sizes; default ``10 % … 100 %`` in 8 steps.

    Returns
    -------
    matplotlib.figure.Figure
    """
    from sklearn.model_selection import learning_curve as sklearn_learning_curve

    if cv < 2:
        raise DataValidationError(f"cv must be >= 2, got {cv}")
    if train_sizes is None:
        train_sizes = np.linspace(0.1, 1.0, 8)

    sizes, train_scores, val_scores = sklearn_learning_curve(
        model, X, y, cv=cv, scoring=scoring, train_sizes=train_sizes, n_jobs=None,
    )
    train_mean = train_scores.mean(axis=1)
    train_std = train_scores.std(axis=1)
    val_mean = val_scores.mean(axis=1)
    val_std = val_scores.std(axis=1)

    fig, ax = new_figure(figsize=(8.4, 5.4))
    ax.fill_between(sizes, train_mean - train_std, train_mean + train_std,
                    alpha=0.15, color=PALETTE[0], linewidth=0)
    ax.plot(sizes, train_mean, marker="o", lw=1.9, color=PALETTE[0],
            label=f"training score ({train_mean[-1]:.3g})")
    ax.fill_between(sizes, val_mean - val_std, val_mean + val_std,
                    alpha=0.15, color=PALETTE[1], linewidth=0)
    ax.plot(sizes, val_mean, marker="s", lw=1.9, color=PALETTE[1],
            label=f"CV score ({val_mean[-1]:.3g})")

    gap = float(train_mean[-1] - val_mean[-1])
    verdict = (
        f"gap ≈ {gap:.2f} — overfitting dominates, more data alone will not close it"
        if gap > 0.15
        else "curves converging — additional data has diminishing returns"
    )
    ax.set_xlabel("training samples")
    ax.set_ylabel(scoring or "score")
    ax.set_title(f"{title}\n{verdict}")
    ax.legend(loc="lower right", fontsize=9)
    return fig


def plot_training_history(
    history: Any,
    title: str = "Training history",
) -> Any:
    """Epoch-by-epoch loss curves with the early-stopping verdict.

    The deep estimators of :mod:`pharmaml.ml.neural` record their whole
    optimisation in ``history_`` (one ``{'epoch', 'train_loss',
    'val_loss'}`` record per epoch); this figure turns it into the two
    curves a deep-learning run deserves -- training and validation loss
    on one axis -- plus the verdict a bare number cannot give:

    * a dashed line marks the best-validation epoch (the weights that
      were actually restored);
    * training that ended *on* the best epoch reports "still improving
      -- more epochs may pay off";
    * anything else reports how many patience-window epochs ran after
      the best;
    * a run without a validation split (``val_split=0``) says so
      instead of silently showing one curve.

    Parameters
    ----------
    history:
        The ``history_`` of a fitted deep estimator -- a list of
        per-epoch dicts or an equivalent DataFrame (duck-typed like the
        other viz helpers).  ``val_loss`` records may be ``None``
        (plotted as gaps) or absent entirely.
    title:
        Figure title (left-anchored; the verdict rides on the second
        line).

    Returns
    -------
    matplotlib.figure.Figure

    Raises
    ------
    DataValidationError
        When ``history`` is empty, holds records without the
        ``epoch``/``train_loss`` keys, or carries non-numeric losses.
    """
    frame = _normalise_history(history)
    try:
        epochs = pd.to_numeric(frame["epoch"], errors="raise").to_numpy(dtype=float)
        train = pd.to_numeric(frame["train_loss"], errors="raise").to_numpy(dtype=float)
        # val_loss legally holds None (no validation split / gap epochs):
        # coerce, so missing epochs plot as gaps instead of raising.
        val = pd.to_numeric(frame["val_loss"], errors="coerce").to_numpy(dtype=float)
    except (TypeError, ValueError) as exc:
        raise DataValidationError(
            f"history holds non-numeric values -- conversion failed: {exc}"
        ) from exc

    fig, ax = new_figure(figsize=(8.4, 5.0))
    ax.plot(
        epochs, train, color=PALETTE[0], lw=1.9, marker="o", ms=3.5,
        label=f"training loss (final {train[-1]:.3g})",
    )
    has_val = bool(np.isfinite(val).any())
    if has_val:
        mask = np.isfinite(val)
        best_index = int(np.nanargmin(val))
        best_epoch = int(epochs[best_index])
        ax.plot(
            epochs[mask], val[mask], color=PALETTE[1], lw=1.9, marker="s", ms=3.5,
            label=f"validation loss (best {val[best_index]:.3g} @ epoch {best_epoch})",
        )
        ax.axvline(epochs[best_index], color=PALETTE[1], lw=1.0, ls="--", alpha=0.6)
        stale = len(epochs) - 1 - best_index
        verdict = (
            "validation still improving at the final epoch — more epochs may pay off"
            if stale == 0
            else f"early stopped {stale} epoch(s) after the best (epoch {best_epoch})"
        )
    else:
        verdict = "no validation split — early stopping was disabled (val_split = 0)"
    ax.set_xlabel("epoch")
    ax.set_ylabel("loss")
    ax.set_title(f"{title}\n{verdict}", fontsize=11, loc="left", pad=10)
    ax.legend(fontsize=9, frameon=False)
    return fig


def plot_predicted_vs_actual(
    y_true: np.ndarray | pd.Series | list,
    y_pred: np.ndarray | list,
    metrics: Mapping[str, float] | None = None,
    title: str = "Predicted vs actual",
) -> Any:
    """Parity scatter for regression, with the identity reference line.

    Upgrades the legacy ``Regression/*.py`` figure: the diagonal
    ``ŷ = y`` line is now labelled, and an optional ``metrics`` mapping
    (e.g. ``{"RMSE": 0.38, "R²": 0.77}``) is rendered as a summary box.
    """
    truth = np.asarray(y_true, dtype=float)
    prediction = np.asarray(y_pred, dtype=float)
    if truth.shape != prediction.shape:
        raise DataValidationError(
            f"y_true {truth.shape} and y_pred {prediction.shape} must match"
        )
    if truth.size == 0:
        raise DataValidationError("no values to plot (empty y_true/y_pred)")

    fig, ax = new_figure(figsize=(6.4, 6.0))
    low = float(min(truth.min(), prediction.min()))
    high = float(max(truth.max(), prediction.max()))
    pad = 0.05 * (high - low or 1.0)
    limits = (low - pad, high + pad)
    ax.plot(limits, limits, linestyle="--", color="#9CA3AF", label="perfect prediction (ŷ = y)")
    ax.scatter(truth, prediction, s=28, alpha=0.75, color=PALETTE[0], edgecolor="white",
               linewidth=0.4)
    ax.set_xlim(*limits)
    ax.set_ylim(*limits)
    ax.set_xlabel("actual")
    ax.set_ylabel("predicted (ŷ)")
    ax.set_title(title)

    if metrics:
        text = "  ".join(f"{key}={value:.4g}" for key, value in metrics.items())
        ax.text(0.03, 0.97, text, transform=ax.transAxes, va="top", ha="left", fontsize=9,
                bbox={"boxstyle": "round,pad=0.35", "facecolor": "white",
                      "edgecolor": "#D1D5DB", "alpha": 0.9})
    ax.legend(loc="lower right", fontsize=9)
    return fig


def plot_gp_uncertainty(
    y_true: np.ndarray | pd.Series | list,
    y_pred: np.ndarray | list,
    y_sigma: np.ndarray | list,
    z: float = 1.96,
    metrics: Mapping[str, float] | None = None,
    title: str = "Gaussian process predictions with uncertainty",
) -> Any:
    """Parity scatter with ``± z·σ`` error bars — the GP's honest readout.

    The companion to :func:`plot_predicted_vs_actual` for models that
    know what they do not know: every prediction is drawn with its
    ``z``-sigma error bar (``z=1.96`` — the two-sided 95% band), and
    the coverage statistic — the share of test points whose bar
    actually straddles the truth — is annotated, because a calibrated
    GP straddles ~95% of them and an over-confident one visibly less.

    Parameters
    ----------
    y_true, y_pred:
        Held-out targets and the GP's predictive means.
    y_sigma:
        The GP's per-point predictive standard deviation (e.g. from
        :func:`pharmaml.ml.predict_with_uncertainty`), same length as
        ``y_true``.
    z:
        Error-bar width in sigmas (default 1.96 — the 95% band).
    metrics:
        Optional summary box content, same contract as
        :func:`plot_predicted_vs_actual`.

    Raises
    ------
    DataValidationError
        On length mismatches, empty input or a negative sigma.
    """
    truth = np.asarray(y_true, dtype=float)
    prediction = np.asarray(y_pred, dtype=float)
    sigma = np.asarray(y_sigma, dtype=float)
    if truth.shape != prediction.shape or truth.shape != sigma.shape:
        raise DataValidationError(
            f"y_true {truth.shape}, y_pred {prediction.shape} and y_sigma "
            f"{sigma.shape} must match"
        )
    if truth.size == 0:
        raise DataValidationError("no values to plot (empty y_true/y_pred)")
    if float(sigma.min()) < 0.0:
        raise DataValidationError(
            f"y_sigma must be non-negative (found min {sigma.min():.4g}) — "
            "a predictive std can never be negative"
        )
    if not z > 0.0:
        raise DataValidationError(f"z must be positive, got {z!r}")

    fig, ax = new_figure(figsize=(6.4, 6.0))
    low = float(min(truth.min(), prediction.min()) - z * float(sigma.max()))
    high = float(max(truth.max(), prediction.max()) + z * float(sigma.max()))
    pad = 0.05 * (high - low or 1.0)
    limits = (low - pad, high + pad)
    ax.plot(limits, limits, linestyle="--", color="#9CA3AF", label="perfect prediction (ŷ = y)")
    covered = np.abs(truth - prediction) <= z * sigma
    coverage = float(covered.mean())
    ax.errorbar(
        truth,
        prediction,
        yerr=z * sigma,
        fmt="none",
        ecolor=PALETTE[2],
        elinewidth=1.2,
        capsize=2.5,
        alpha=0.85,
        label=f"±{z:g}·σ error bar",
    )
    ax.scatter(truth, prediction, s=28, alpha=0.9, color=PALETTE[0],
               edgecolor="white", linewidth=0.4, zorder=3,
               label="test predictions")
    ax.set_xlim(*limits)
    ax.set_ylim(*limits)
    ax.set_xlabel("actual")
    ax.set_ylabel("predicted (ŷ)")
    ax.set_title(title)

    lines = [f"coverage ±{z:g}·σ = {coverage * 100:.1f}%"]
    if metrics:
        lines.append("  ".join(f"{key}={value:.4g}" for key, value in metrics.items()))
    ax.text(
        0.03,
        0.97,
        "\n".join(lines),
        transform=ax.transAxes,
        va="top",
        ha="left",
        fontsize=9,
        bbox={"boxstyle": "round,pad=0.35", "facecolor": "white",
              "edgecolor": "#D1D5DB", "alpha": 0.9},
    )
    ax.legend(loc="lower right", fontsize=9)
    return fig


def plot_prediction_intervals(
    y_true: np.ndarray | pd.Series | list,
    y_pred: np.ndarray | list,
    y_lower: np.ndarray | list,
    y_upper: np.ndarray | list,
    alpha: float = 0.1,
    metrics: Mapping[str, float] | None = None,
    title: str = "Prediction intervals (quantile regression)",
) -> Any:
    """Parity scatter with the quantile-regression prediction band.

    The honest twin of :func:`plot_gp_uncertainty` for models whose
    uncertainty is a bracket, not a sigma: the median predictions
    scatter against the truth, the interval endpoints draw a band
    around them, and the coverage statistic — the share of test points
    whose interval actually straddles the truth — is annotated, because
    a calibrated quantile trio straddles ~``1 - alpha`` of them and a
    miscalibrated one visibly less.

    The band is drawn through the test rows sorted by actual value —
    the ``D2.py`` upload's deliberate calibration-style choice, kept:
    in the parity plane the ribbon stays visually coherent instead of
    zig-zagging with row order.

    Parameters
    ----------
    y_true, y_pred:
        Held-out targets and the median quantile predictions.
    y_lower, y_upper:
        The interval endpoints per test row (``y_lower <= y_upper``).
    alpha:
        The interval's tail mass, used only for the legend label
        (default 0.1 — a 90% band).
    metrics:
        Optional summary box content, same contract as
        :func:`plot_predicted_vs_actual`.

    Raises
    ------
    DataValidationError
        On length mismatches, empty input, or crossed bounds
        (``y_lower > y_upper`` — the quantile record repairs crossings,
        so raw crossed input reaching this plot is a caller bug).
    """
    truth = np.asarray(y_true, dtype=float)
    prediction = np.asarray(y_pred, dtype=float)
    lower = np.asarray(y_lower, dtype=float)
    upper = np.asarray(y_upper, dtype=float)
    if truth.shape != prediction.shape or truth.shape != lower.shape \
            or truth.shape != upper.shape:
        raise DataValidationError(
            f"y_true {truth.shape}, y_pred {prediction.shape}, y_lower "
            f"{lower.shape} and y_upper {upper.shape} must match"
        )
    if truth.size == 0:
        raise DataValidationError("no values to plot (empty y_true/y_pred)")
    if np.any(lower > upper):
        bad = int((lower > upper).sum())
        raise DataValidationError(
            f"y_lower exceeds y_upper on {bad} row(s) -- prediction "
            "intervals must be ordered bounds"
        )
    if not 0.0 < alpha < 1.0:
        raise DataValidationError(f"alpha must be in (0, 1), got {alpha!r}")

    fig, ax = new_figure(figsize=(6.4, 6.0))
    low = float(min(truth.min(), prediction.min(), lower.min()))
    high = float(max(truth.max(), prediction.max(), upper.max()))
    pad = 0.05 * (high - low or 1.0)
    limits = (low - pad, high + pad)
    ax.plot(limits, limits, linestyle="--", color="#9CA3AF",
            label="perfect prediction (ŷ = y)")
    order = np.argsort(truth, kind="stable")
    ax.fill_between(
        truth[order],
        lower[order],
        upper[order],
        alpha=0.25,
        color=PALETTE[2],
        linewidth=0,
        label=f"{(1.0 - alpha) * 100:.0f}% prediction interval",
    )
    covered = (truth >= lower) & (truth <= upper)
    coverage = float(covered.mean())
    mean_width = float((upper - lower).mean())
    ax.scatter(truth, prediction, s=28, alpha=0.85, color=PALETTE[0],
               edgecolor="white", linewidth=0.4, zorder=3,
               label="median prediction")
    ax.set_xlim(*limits)
    ax.set_ylim(*limits)
    ax.set_xlabel("actual")
    ax.set_ylabel("predicted (ŷ)")
    ax.set_title(title)

    lines = [
        f"coverage = {coverage * 100:.1f}%",
        f"mean width = {mean_width:.4g}",
    ]
    if metrics:
        lines.append("  ".join(f"{key}={value:.4g}" for key, value in metrics.items()))
    ax.text(
        0.03,
        0.97,
        "\n".join(lines),
        transform=ax.transAxes,
        va="top",
        ha="left",
        fontsize=9,
        bbox={"boxstyle": "round,pad=0.35", "facecolor": "white",
              "edgecolor": "#D1D5DB", "alpha": 0.9},
    )
    ax.legend(loc="lower right", fontsize=9)
    return fig


def plot_residuals(
    y_true: np.ndarray | pd.Series | list,
    y_pred: np.ndarray | list,
    title: str = "Residual diagnostics",
) -> Any:
    """Residuals vs predicted (left) and residual histogram (right).

    A residual view the legacy scripts never produced — heteroscedastic
    fans and skewed error distributions become visible at a glance.
    """
    truth = np.asarray(y_true, dtype=float)
    prediction = np.asarray(y_pred, dtype=float)
    if truth.size == 0:  # same contract as plot_predicted_vs_actual (not a
        # silent empty figure — every sibling plotter raises typed on empty)
        raise DataValidationError("no values to plot (empty y_true/y_pred)")
    residuals = truth - prediction

    fig, (ax_res, ax_hist) = new_figure(nrows=1, ncols=2, figsize=(11.0, 4.8))
    ax_res.axhline(0.0, linestyle="--", color="#9CA3AF")
    ax_res.scatter(prediction, residuals, s=26, alpha=0.75, color=PALETTE[1],
                   edgecolor="white", linewidth=0.4)
    ax_res.set_xlabel("predicted (ŷ)")
    ax_res.set_ylabel("residual (y − ŷ)")
    ax_res.set_title("Residuals vs predicted")

    ax_hist.hist(residuals, bins=min(30, max(8, len(residuals) // 4)), color=PALETTE[0],
                 alpha=0.85, edgecolor="white")
    ax_hist.axvline(0.0, linestyle="--", color="#9CA3AF")
    ax_hist.set_xlabel("residual (y − ŷ)")
    ax_hist.set_ylabel("count")
    ax_hist.set_title("Residual distribution")
    fig.suptitle(title, y=1.02)
    return fig


def plot_model_comparison(
    leaderboard: pd.DataFrame,
    metric: str | None = None,
    title: str = "Cross-validated model leaderboard",
) -> Any:
    """Leaderboard as horizontal bars with per-fold std error bars.

    Turns the :func:`~pharmaml.ml.training.compare_models` DataFrame
    into a figure: models sorted by their mean CV metric, error bars
    showing fold-to-fold variability, values annotated at the bar ends.

    Parameters
    ----------
    leaderboard:
        DataFrame from ``compare_models`` — a ``model`` column plus
        ``<metric>_mean`` / ``<metric>_std`` columns.  NaN metric cells
        stay legal (they model failed CV runs); duplicated column
        names and non-numeric metric cells do not.
    metric:
        Metric name when the frame contains several; defaults to the
        first ``*_mean`` column found.

    Returns
    -------
    matplotlib.figure.Figure

    Raises
    ------
    DataValidationError
        If the frame lacks a ``model`` or ``<metric>_mean`` column,
        carries duplicated column names (a duplicated ``model`` column
        used to render every y-tick as "model"), or holds non-numeric
        cells in the metric columns.
    """
    duplicated = leaderboard.columns[leaderboard.columns.duplicated()]
    if len(duplicated):
        # A duplicated 'model' column turns frame["model"] into a
        # multi-column DataFrame whose iteration yields COLUMN names, so
        # every y-tick silently read "model"; duplicated metric columns
        # break the Series selection outright.
        raise DataValidationError(
            f"duplicate column names: {list(duplicated)} — rename or drop "
            "the duplicates before plotting"
        )
    if "model" not in leaderboard.columns:
        raise DataValidationError("leaderboard needs a 'model' column (compare_models output)")
    if metric is None:
        mean_cols = [c for c in leaderboard.columns if c.endswith("_mean")]
        if not mean_cols:
            raise DataValidationError(
                "no '<metric>_mean' column found in the leaderboard frame"
            )
        metric = mean_cols[0][: -len("_mean")]

    mean_col = f"{metric}_mean"
    std_col = f"{metric}_std"
    if mean_col not in leaderboard.columns:
        raise DataValidationError(f"column {mean_col!r} not found in the leaderboard")
    _require_numeric_metric(leaderboard, mean_col)
    if std_col in leaderboard.columns:
        _require_numeric_metric(leaderboard, std_col)

    frame = leaderboard.sort_values(mean_col, ascending=True)
    values = frame[mean_col].to_numpy(dtype=float)
    errors = frame[std_col].to_numpy(dtype=float) if std_col in frame.columns else None

    fig, ax = new_figure(figsize=(8.6, 0.62 * len(frame) + 1.6))
    positions = np.arange(len(frame))
    ax.barh(positions, values, xerr=errors, color=PALETTE[0], alpha=0.88,
            edgecolor="white", height=0.62, error_kw={"elinewidth": 1.1, "capsize": 3})
    for pos, value in zip(positions, values):
        if np.isfinite(value):
            ax.text(value, pos, f" {value:.4g}", va="center", ha="left", fontsize=9)
    ax.set_yticks(positions, [str(name) for name in frame["model"]])
    ax.set_xlabel(f"mean CV {metric} (± std across folds)" if errors is not None
                  else f"mean CV {metric}")
    ax.set_title(title)
    return fig


def plot_class_distribution(
    class_counts: Mapping[Any, int] | Any,
    title: str = "Class distribution",
) -> Any:
    """Bar chart of class balance (accepts a mapping or a ``Dataset``)."""
    if hasattr(class_counts, "class_counts") and class_counts.class_counts is not None:
        class_counts = class_counts.class_counts
    if not isinstance(class_counts, Mapping):
        raise DataValidationError(
            "class_counts must be a mapping {label: count} or a classification Dataset"
        )
    if not class_counts:
        raise DataValidationError("class_counts is empty — nothing to plot")

    labels = [str(key) for key in class_counts]
    counts = [int(value) for value in class_counts.values()]
    total = sum(counts)

    fig, ax = new_figure(figsize=(1.9 * len(labels) + 3.4, 5.0))
    bars = ax.bar(labels, counts, color=PALETTE[: len(labels)], alpha=0.9, width=0.62,
                  edgecolor="white")
    for bar, count in zip(bars, counts):
        ax.text(bar.get_x() + bar.get_width() / 2.0, bar.get_height(),
                f"{count}\n({count / total:.0%})", ha="center", va="bottom", fontsize=9)
    ax.set_ylabel("samples")
    ax.set_title(f"{title} — {total} sample(s), {len(labels)} class(es)")
    return fig


def plot_cv_scores(
    cv_scores: Any,
    model_name: str | None = None,
    metric: str | None = None,
    title: str = "Cross-validation fold scores",
) -> Any:
    """Per-fold CV scores as bars with the mean line and ±std band.

    Accepts a :class:`~pharmaml.ml.training.TrainingResult` or a plain
    array-like of fold scores — the spread across folds is the honest
    uncertainty the legacy scripts hid behind a single mean.
    """
    if hasattr(cv_scores, "cv_scores") and cv_scores.cv_scores is not None:
        model_name = model_name or getattr(cv_scores, "name", None)
        scores = np.asarray(cv_scores.cv_scores, dtype=float)
    else:
        scores = np.asarray(cv_scores, dtype=float)
    scores = scores.reshape(-1)
    if scores.size == 0:
        raise DataValidationError("no CV fold scores to plot")

    mean = float(scores.mean())
    std = float(scores.std())
    label = model_name or "model"
    metric_label = metric or "score"

    fig, ax = new_figure(figsize=(7.6, 4.6))
    positions = np.arange(1, len(scores) + 1)
    ax.bar(positions, scores, color=PALETTE[0], alpha=0.85, width=0.6, edgecolor="white")
    ax.axhline(mean, color=PALETTE[1], lw=2.0,
               label=f"mean = {mean:.4g}")
    ax.axhspan(mean - std, mean + std, color=PALETTE[1], alpha=0.14,
               label=f"± 1 std = {std:.4g}")
    ax.set_xticks(positions, [f"fold {i}" for i in positions])
    ax.set_ylabel(metric_label)
    ax.set_title(f"{title} — {label}")
    ax.legend(fontsize=9, loc="best")
    return fig
