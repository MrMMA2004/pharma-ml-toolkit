"""Visual diagnostics for machine-learning results.

Restores and upgrades the figures the legacy scripts hard-coded:

* ``Classification/RF.py``  → ``plt.savefig('confusion_matrix.png')`` and
  one ROC curve per class — now :func:`plot_confusion_matrix` and
  :func:`plot_roc_curves`, which share one code path for binary and
  multiclass targets.
* ``Regression/RF.py``      → ``Predicted vs Actual`` scatter — now
  :func:`plot_predicted_vs_actual`, plus a residual companion.
* ``Applicability_domain_analysis.py`` (user upload) → the combined
  reliability figure — now :func:`plot_applicability_domain` (training
  kNN-distance histogram + distance-vs-prediction scatter, inside /
  outside the domain colour-coded).

New chart types the originals never had: model-leaderboard bars with
CV error bars (:func:`plot_model_comparison`), class balance
(:func:`plot_class_distribution`), feature importance
(:func:`plot_feature_importance`) and per-fold CV scores
(:func:`plot_cv_scores`).

Every function returns a matplotlib ``Figure`` (Agg backend, safe on
headless machines); persist it with
:func:`pharmaml.viz.save_figure` in png/svg/pdf.

Examples
--------
>>> from pharmaml.viz import close_figure
>>> from pharmaml.viz.ml_plots import plot_confusion_matrix
>>> fig = plot_confusion_matrix([[3, 1], [0, 4]], labels=["active", "inactive"])
>>> len(fig.axes)            # heat-map axes + colour bar
2
>>> ax = fig.axes[0]
>>> (ax.get_xlabel(), ax.get_ylabel(), ax.get_title())
('Predicted label', 'True label', 'Confusion matrix')
>>> plot_confusion_matrix([[1, 2, 3], [4, 5, 6]])   # non-square -> typed error
Traceback (most recent call last):
...
pharmaml.exceptions.DataValidationError: confusion matrix must be square, got shape (2, 3)
>>> close_figure(fig)

>>> from pharmaml.viz.ml_plots import plot_predicted_vs_actual
>>> fig = plot_predicted_vs_actual([1.0, 2.0, 3.0], [0.9, 2.2, 2.8])
>>> len(fig.axes), fig.axes[0].get_xlabel(), fig.axes[0].get_ylabel()
(1, 'actual', 'predicted (ŷ)')
>>> plot_predicted_vs_actual([1.0, 2.0], [1.0, 2.0, 3.0])
Traceback (most recent call last):
...
pharmaml.exceptions.DataValidationError: y_true (2,) and y_pred (3,) must match
>>> close_figure(fig)

>>> from pharmaml.viz import figure_to_base64, save_figure
>>> from pharmaml.viz.ml_plots import plot_class_distribution
>>> fig = plot_class_distribution({"active": 30, "inactive": 10})
>>> fig.axes[0].get_ylabel(), fig.axes[0].get_title()
('samples', 'Class distribution — 40 sample(s), 2 class(es)')
>>> out = save_figure(fig, "/tmp/pharmaml_doctest_class_distribution.png")
>>> out.as_posix()
'/tmp/pharmaml_doctest_class_distribution.png'
>>> figure_to_base64(fig, fmt="gif")
Traceback (most recent call last):
...
pharmaml.exceptions.DataValidationError: Unsupported figure format 'gif'; supported: png, svg, pdf
>>> close_figure(fig); out.unlink()

>>> from pharmaml.viz.ml_plots import plot_feature_importance
>>> fig = plot_feature_importance({"logp": 0.8, "mw": 0.4, "tpsa": 0.1})
>>> len(fig.axes[0].patches)                 # every feature by default
3
>>> close_figure(fig)
>>> plot_feature_importance({"logp": 0.8, "mw": 0.4}, top_n=0)
Traceback (most recent call last):
...
pharmaml.exceptions.DataValidationError: top_n must be a positive integer or None, got 0

>>> from pharmaml.viz.ml_plots import plot_gp_uncertainty
>>> fig = plot_gp_uncertainty([1.0, 2.0, 3.0], [1.1, 1.9, 3.2], [0.1, 0.2, 0.3])
>>> fig.axes[0].get_xlabel(), fig.axes[0].get_ylabel()
('actual', 'predicted (ŷ)')
>>> close_figure(fig)
>>> plot_gp_uncertainty([1.0], [1.0], [-0.1])   # a std can never be negative
Traceback (most recent call last):
...
pharmaml.exceptions.DataValidationError: y_sigma must be non-negative (found min -0.1) — a predictive std can never be negative
>>> plot_gp_uncertainty([1.0, 2.0], [1.0], [0.1, 0.1])
Traceback (most recent call last):
...
pharmaml.exceptions.DataValidationError: y_true (2,), y_pred (1,) and y_sigma (2,) must match

>>> from pharmaml.viz.ml_plots import plot_training_history
>>> history = [
...     {"epoch": 1, "train_loss": 0.9, "val_loss": 1.0},
...     {"epoch": 2, "train_loss": 0.6, "val_loss": 0.8},
...     {"epoch": 3, "train_loss": 0.5, "val_loss": 0.85},
...     {"epoch": 4, "train_loss": 0.45, "val_loss": 0.9},
... ]
>>> fig = plot_training_history(history)
>>> ax = fig.axes[0]
>>> ax.get_xlabel(), ax.get_ylabel()
('epoch', 'loss')
>>> len(ax.get_legend().get_texts())       # training + validation curves
2
>>> close_figure(fig)
>>> fig = plot_training_history([{"epoch": 1, "train_loss": 0.9}])
>>> len(fig.axes[0].get_legend().get_texts())   # no val column -> one curve
1
>>> close_figure(fig)
>>> plot_training_history([])
Traceback (most recent call last):
...
pharmaml.exceptions.DataValidationError: history is empty -- pass the fitted estimator's history_ (any DeepMLP*/ResidualMLP* fit leaves it on the estimator)
>>> plot_training_history([{"epoch": 1}])
Traceback (most recent call last):
...
pharmaml.exceptions.DataValidationError: history is missing column(s) ['train_loss'] -- expected records with epoch, train_loss and optionally val_loss
"""

from __future__ import annotations

# The split (r466) moved the private helpers to _ml_plot_helpers and the
# family modules import them from there; only the one externally-observed
# private name (tests/test_split_categorical imports it from here) stays
# re-exported on the compatibility surface.
from pharmaml.viz._ml_plot_helpers import _extract_importances  # noqa: F401
from pharmaml.viz.ml_domain_plots import (
    plot_applicability_domain,
    plot_gmm_selection,
    plot_hexbin_density,
    plot_kde_density,
    plot_kmeans_diagnostics,
    plot_manifold_embedding,
    plot_pca_variance,
    plot_williams,
)
from pharmaml.viz.ml_eval_plots import (
    plot_calibration_curve,
    plot_class_distribution,
    plot_confusion_matrix,
    plot_cv_scores,
    plot_decision_curve,
    plot_gp_uncertainty,
    plot_learning_curve,
    plot_model_comparison,
    plot_pr_curves,
    plot_predicted_vs_actual,
    plot_prediction_intervals,
    plot_residuals,
    plot_roc_curves,
    plot_subgroup_performance,
    plot_training_history,
)
from pharmaml.viz.ml_optim_plots import (
    plot_edf,
    plot_intermediate_values,
    plot_optimization_history,
    plot_parallel_coordinate,
    plot_param_importances,
    plot_slice,
    plot_timeline,
)
from pharmaml.viz.ml_shap_plots import (
    plot_correlation_heatmap,
    plot_feature_importance,
    plot_permutation_heatmap,
    plot_permutation_importance,
    plot_shap_beeswarm,
    plot_shap_dependence,
    plot_shap_force,
    plot_shap_group_difference,
    plot_shap_heatmap,
    plot_shap_importance,
    plot_shap_waterfall,
    plot_signed_correlations,
)

__all__ = [
    "plot_applicability_domain",
    "plot_calibration_curve",
    "plot_class_distribution",
    "plot_confusion_matrix",
    "plot_correlation_heatmap",
    "plot_cv_scores",
    "plot_decision_curve",
    "plot_edf",
    "plot_feature_importance",
    "plot_gmm_selection",
    "plot_gp_uncertainty",
    "plot_hexbin_density",
    "plot_intermediate_values",
    "plot_kde_density",
    "plot_kmeans_diagnostics",
    "plot_learning_curve",
    "plot_manifold_embedding",
    "plot_model_comparison",
    "plot_optimization_history",
    "plot_parallel_coordinate",
    "plot_param_importances",
    "plot_pca_variance",
    "plot_permutation_heatmap",
    "plot_permutation_importance",
    "plot_pr_curves",
    "plot_predicted_vs_actual",
    "plot_prediction_intervals",
    "plot_residuals",
    "plot_roc_curves",
    "plot_shap_beeswarm",
    "plot_shap_dependence",
    "plot_shap_force",
    "plot_shap_group_difference",
    "plot_shap_heatmap",
    "plot_shap_importance",
    "plot_shap_waterfall",
    "plot_signed_correlations",
    "plot_slice",
    "plot_subgroup_performance",
    "plot_timeline",
    "plot_training_history",
    "plot_williams",
]
