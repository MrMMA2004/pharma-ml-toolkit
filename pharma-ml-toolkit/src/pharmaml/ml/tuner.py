"""Keras-tuner-style hyperparameter search for scikit-compatible models.

Re-implements the programming model of `Keras Tuner
<https://keras.io/keras_tuner/>`_ — the ``HyperParameters`` space
object whose ``Int`` / ``Float`` / ``Choice`` / ``Boolean`` / ``Fixed``
methods are *called inside a model-building function* to draw values,
and the ``RandomSearch`` / ``Hyperband`` tuners that drive it — over
ANY scikit-learn-compatible estimator, with no TensorFlow requirement
(the toolkit's deep estimators are PyTorch; the legacy ANN is sklearn's
MLP).  The same ``hypermodel(hp) -> estimator`` contract works for all
of them::

    from pharmaml.ml.tuner import HyperParameters, RandomSearch
    from pharmaml.ml.tuner import build_ann_regressor

    tuner = RandomSearch(build_ann_regressor, objective="r2",
                         max_trials=12, cv=3, seed=42)
    results = tuner.search(X, y)
    results.best_params            # {'n_layers': 2, 'units': 64, ...}
    results.best_score             # mean cross-validated r2
    results.best_estimator         # refitted on the full data

Search strategy: every trial draws one value per registered
hyperparameter from a seeded NumPy generator (``Int``/``Float`` honour
``step``; ``Choice`` samples uniformly; ``Boolean`` is a two-way
``Choice``), builds the estimator, and scores it with
:func:`sklearn.model_selection.cross_val_score`.  Higher scores win —
sklearn scorer convention (``'r2'``, ``'accuracy'``, ``roc_auc'`, ...);
custom callables ``score = f(estimator, X, y)`` are accepted with the
same higher-is-better contract.  A trial whose estimator raises is
recorded as failed (``score = nan``) and the search continues; a search
in which every trial fails raises :class:`~pharmaml.exceptions.ModelError`.

:func:`Hyperband` implements the classic successive-halving schedule
(Li et al., 2013): brackets of configs start at a small resource
budget, and only the top ``1/eta`` survive each rung.  The resource is
a hyperparameter the hypermodel declares by name (``epochs`` for the
deep estimators, ``max_iter`` for the sklearn ANN) whose value the
tuner overrides per rung.

:func:`TPESearch` absorbs Optuna's flagship Tree-structured Parzen
Estimator (no optuna dependency — the programming model, exactly like
the Keras-Tuner round): per hyperparameter, one Parzen (KDE) mixture is
fitted to the best ``gamma(n) = min(ceil(0.1 n), 25)`` completed trials
and one to the rest, ``n_ei_candidates`` candidates are drawn from the
"below" mixture and the argmax of ``log pdf_below - log pdf_above``
(the expected-improvement surrogate) wins; the first
``n_startup_trials`` informative trials are plain uniform draws.
:class:`PercentilePruner` / :func:`MedianPruner` implement Optuna's
report/should-prune fold loop — a trial whose running CV mean falls
below a percentile of the completed trials at the same fold is cut
short and recorded with ``state='pruned'`` — and
:func:`param_importances` ranks the hyperparameters of a finished
search with Optuna's random-forest MDI evaluator.  Trial records carry
Optuna's states (complete/pruned/fail), the per-fold intermediates and
the trial durations.

Determinism: sampling, k-fold splitting and estimator seeds all derive
from ``seed``, so two searches with the same seed and data produce
identical results.

Examples
--------
>>> from pharmaml.ml.tuner import HyperParameters, RandomSearch, build_ann_regressor

The space is collected by calling the hypermodel once with a fresh
``HyperParameters`` (values unset -> defaults returned, specs recorded):

>>> hp = HyperParameters()
>>> estimator = build_ann_regressor(hp)
>>> sorted(spec.name for spec in hp.space)
['alpha', 'learning_rate_init', 'max_iter', 'n_layers', 'units']
>>> estimator.max_iter               # the declared default
400

A trial-time ``HyperParameters`` returns the oracle's values instead:

>>> hp = HyperParameters(values={"n_layers": 2, "units": 64, "alpha": 1e-3,
...                              "learning_rate_init": 1e-3, "max_iter": 300})
>>> build_ann_regressor(hp).hidden_layer_sizes
(64, 64)

>>> import numpy as np
>>> rng = np.random.default_rng(7)
>>> X = rng.uniform(0, 1, (80, 3))
>>> y = 3.0 * X[:, 0] + 1.0
>>> tuner = RandomSearch(build_ann_regressor, objective="r2",
...                      max_trials=3, cv=2, seed=11)
>>> results = tuner.search(X, y)
>>> len(results.trials)              # one TrialResult per trial
3
>>> results.best_score > 0.9         # a linear surface is learnable
True
>>> twin = RandomSearch(build_ann_regressor, objective="r2",
...                     max_trials=3, cv=2, seed=11).search(X, y)
>>> twin.best_params == results.best_params   # deterministic
True
>>> results.summary().splitlines()[0]
'RandomSearch: 3 trial(s), objective=r2'

>>> RandomSearch(build_ann_regressor, objective="not_a_scorer").search(X, y)
Traceback (most recent call last):
...
pharmaml.exceptions.ModelError: unknown objective 'not_a_scorer' — pass a sklearn scorer name (e.g. 'r2', 'neg_mean_squared_error', 'accuracy', 'roc_auc') or a callable(estimator, X, y) -> float
>>> RandomSearch(build_ann_regressor, max_trials=0).search(X, y)
Traceback (most recent call last):
...
pharmaml.exceptions.ModelError: max_trials must be an integer >= 1, got 0

(The r469 split: the engine half — specs/results/pruners/trial
machinery/RandomSearch — now lives in :mod:`pharmaml.ml._tuner_engine`,
the search-algorithms half — TPE/Hyperband/importance/builders/registry —
in :mod:`pharmaml.ml._tuner_search`; this hub re-exports both so the
public surface above is unchanged, the r465 catalog / r468 features
precedent.)
"""

from __future__ import annotations

from pharmaml.ml._tuner_engine import (  # noqa: F401 -- private, externally probed (the test census)
    HyperParameters,
    MedianPruner,
    PercentilePruner,
    RandomSearch,
    TrialResult,
    TunerResults,
    _collect_space,
    _intermediate_curve,
    _make_splitter,
    build_ann_classifier,
    build_ann_regressor,
    build_deep_classifier,
    build_deep_regressor,
    build_hsvr,
    hypermodel_by_name,
    make_cv_splitter,
    registry_hypermodel,
    registry_hypermodels,
    resource_bounds,
)
from pharmaml.ml._tuner_search import (  # noqa: F401 -- private, externally probed (the test census)
    Hyperband,
    HyperparameterImportance,
    TPESearch,
    _below_above_split,
    _gamma,
    _hyperband_total_trials,
    param_importances,
)

__all__ = [
    "HyperParameters",
    "Hyperband",
    "HyperparameterImportance",
    "MedianPruner",
    "PercentilePruner",
    "RandomSearch",
    "TPESearch",
    "TrialResult",
    "TunerResults",
    "build_ann_classifier",
    "build_ann_regressor",
    "build_deep_classifier",
    "build_deep_regressor",
    "build_hsvr",
    "hypermodel_by_name",
    "make_cv_splitter",
    "param_importances",
    "registry_hypermodel",
    "registry_hypermodels",
    "resource_bounds",
]
