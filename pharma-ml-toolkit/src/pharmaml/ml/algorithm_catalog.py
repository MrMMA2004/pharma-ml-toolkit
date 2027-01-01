"""The algorithm taxonomy: every requested algorithm, categorised and
carded (part25 Phase 15).

The part25 Phase-15 list names thirty-one algorithm families plus
one framework; the Linear/Ridge/Lasso/ElasticNet line is carried as
four cards, giving thirty-six algorithm cards plus the MDP framework
card -- thirty-seven entries in all.  This module is that list as **queryable data** -- each
entry a model card in miniature with the seven fields the phase
demands (task, schema, hyperparameters, validation, resources,
limitations, persistence) plus the two honesty fields the toolkit
adds everywhere: the ``engine`` it delegates to (audited against the
live tree -- :mod:`pharmaml.ml.models`' 33-family registry,
:mod:`pharmaml.ml.unsupervised`, :mod:`pharmaml.ml.clustering`,
:mod:`pharmaml.ml.hierarchical`, :mod:`pharmaml.ml.manifold`,
:mod:`pharmaml.ml.anomaly`, :mod:`pharmaml.ml.reinforce`,
:mod:`pharmaml.ml.sequences`, :mod:`pharmaml.ml.cnn`,
:mod:`pharmaml.ml.transformer`, :mod:`pharmaml.ml.gnn`,
:mod:`pharmaml.ml.autoencoder`, :mod:`pharmaml.ml.multiobjective`)
and the ``status`` verdict:

* ``native`` -- a first-class engine in this toolkit (reused, never
  duplicated; the phase's "reuse current engines" rule).
* ``external`` -- an external library wired through a registry
  family with the toolkit's thread policy on top (XGBoost,
  LightGBM, CatBoost ride their own wheels).
* ``reference`` -- catalogued for taxonomy completeness with NO
  engine: the card says so; a GAN entry that implied a fitted GAN
  would be a lie.

The semantic corrections the phase demands are stated in the cards,
not implied: MDP is a FRAMEWORK (not an algorithm), clustering is
UNSUPERVISED, t-SNE is a VISUALIZATION/manifold method (not a
prediction classifier), GAN/Diffusion are GENERATIVE (not
predictive).

Examples
--------
>>> from pharmaml.ml.algorithm_catalog import (
...     algorithm_categories, get_algorithm, list_algorithms,
...     search_algorithms)

>>> categories = algorithm_categories()
>>> categories["clustering"]["n_algorithms"]
5

The card for one algorithm -- every field present:

>>> card = get_algorithm("logistic_regression")
>>> card.task
'binary/multiclass probability classification'
>>> card.status
'native'
>>> "models" in card.engine
True

t-SNE says what it is:

>>> tsne = get_algorithm("t_sne")
>>> "visualization" in tsne.limitations.lower()
True
>>> "classifier" in tsne.limitations.lower()
True

Search finds by name, task or limitation:

>>> [a.name for a in search_algorithms("score-function")]
['policy_gradient']

An unknown name is a typed error, not a silent None:

>>> get_algorithm("perceptron_v9")
Traceback (most recent call last):
...
pharmaml.exceptions.DataValidationError: unknown algorithm 'perceptron_v9' (known: 36 algorithms + 1 framework -- use list_algorithms())
"""

from __future__ import annotations

from dataclasses import dataclass

from pharmaml.exceptions import DataValidationError
from pharmaml.logger import get_logger

_LOG = get_logger(__name__)

__all__ = [
    "ALGORITHM_CATALOG",
    "CATEGORIES",
    "AlgorithmSpec",
    "algorithm_card_markdown",
    "algorithm_categories",
    "catalog_audit",
    "get_algorithm",
    "list_algorithms",
    "search_algorithms",
]

#: The nine taxonomy categories (MDP rides "framework").
CATEGORIES: tuple[str, ...] = (
    "supervised_classification",
    "supervised_regression",
    "clustering",
    "dimensionality_reduction",
    "anomaly_detection",
    "reinforcement_learning",
    "evolutionary_optimization",
    "neural_architecture",
    "framework",
)


@dataclass(frozen=True)
class AlgorithmSpec:
    """One algorithm's card: the seven phase fields + engine + status."""

    name: str
    categories: tuple[str, ...]
    task: str
    schema: str
    hyperparameters: dict[str, str]
    validation: str
    resources: str
    limitations: str
    persistence: str
    engine: str
    status: str
    tags: tuple[str, ...] = ()

    def card(self) -> dict[str, object]:
        """The JSON-safe card (the API surface)."""
        return {
            "name": self.name,
            "categories": list(self.categories),
            "task": self.task,
            "schema": self.schema,
            "hyperparameters": dict(self.hyperparameters),
            "validation": self.validation,
            "resources": self.resources,
            "limitations": self.limitations,
            "persistence": self.persistence,
            "engine": self.engine,
            "status": self.status,
            "tags": list(self.tags),
        }


def _spec(
    name: str,
    categories: tuple[str, ...],
    task: str,
    schema: str,
    hyperparameters: dict[str, str],
    validation: str,
    resources: str,
    limitations: str,
    persistence: str,
    engine: str,
    status: str = "native",
    tags: tuple[str, ...] = (),
) -> AlgorithmSpec:
    return AlgorithmSpec(
        name=name, categories=categories, task=task, schema=schema,
        hyperparameters=hyperparameters, validation=validation,
        resources=resources, limitations=limitations,
        persistence=persistence, engine=engine, status=status, tags=tags,
    )


_REGISTRY = "pharmaml.ml.models (the 33-family registry)"

ALGORITHM_CATALOG: dict[str, AlgorithmSpec] = {
    # ---------------- supervised classification ----------------
    "logistic_regression": _spec(
        "logistic_regression",
        ("supervised_classification",),
        "binary/multiclass probability classification",
        "X: numeric feature matrix -> y: class labels; predict_proba in [0,1]",
        {
            "C": "inverse regularization (default 1.0)",
            "penalty": "l2 (l1/elasticnet via the solver)",
            "class_weight": "None or 'balanced'",
        },
        "stratified CV; report calibration (Brier/reliability), not accuracy alone",
        "CPU, seconds; scales to ~1e5 rows x ~1e3 features",
        "a linear decision boundary; probabilities need calibration for "
        "imbalanced classes",
        "joblib bundle via pharmaml.ml.persistence (the model card rides it)",
        _REGISTRY,
    ),
    "decision_tree": _spec(
        "decision_tree",
        ("supervised_classification", "supervised_regression"),
        "axis-aligned rule induction (classification and regression)",
        "X: numeric/categorical-encoded -> y: labels or continuous",
        {
            "max_depth": "None (grow until leaves are pure)",
            "min_samples_leaf": "1",
            "criterion": "gini/entropy (cls); squared_error (reg)",
        },
        "CV; inspect depth vs score -- an unpruned tree memorises",
        "CPU, seconds; memory grows with leaf count",
        "high variance alone (see Random Forest); unstable to small data shifts; "
        "axis-aligned splits only",
        "joblib bundle via pharmaml.ml.persistence",
        _REGISTRY,
    ),
    "random_forest": _spec(
        "random_forest",
        ("supervised_classification", "supervised_regression"),
        "bagged ensemble of decorrelated decision trees",
        "X: numeric matrix -> y: labels or continuous; OOB score available",
        {
            "n_estimators": "trees (default 100)",
            "max_features": "features per split (sqrt for classification)",
            "n_jobs": "the parallelism budget (see pharmaml.ml.parallelism)",
        },
        "CV + out-of-bag score; feature importances are impurity-biased -- "
        "state the caveat",
        "CPU-parallel (n_jobs); RAM ~ n_estimators x tree size",
        "extrapolates poorly beyond the training range; importance bias",
        "joblib bundle via pharmaml.ml.persistence",
        _REGISTRY,
    ),
    "svm": _spec(
        "svm",
        ("supervised_classification", "supervised_regression"),
        "margin-based classification (SVC) and epsilon-insensitive regression (SVR)",
        "X: SCALED numeric matrix -> y: labels (SVC) or continuous (SVR)",
        {
            "C": "margin slack (default 1.0)",
            "kernel": "rbf default; linear/poly/sigmoid",
            "gamma": "rbf/poly bandwidth ('scale' default)",
        },
        "CV over C/gamma on SCALED features; probability needs Platt "
        "calibration (enable_probability) -- state it",
        "CPU; O(n^2-3) kernel cost -- the sample-size wall is ~1e4-1e5",
        "kernel SVM does not scale to large n; no native probability "
        "(the Platt layer is a calibration, not a law)",
        "joblib bundle via pharmaml.ml.persistence",
        _REGISTRY,
    ),
    "xgboost": _spec(
        "xgboost",
        ("supervised_classification", "supervised_regression"),
        "gradient-boosted trees (the external engine, wired + thread-policied)",
        "X: numeric matrix (integer-encoded labels for classification)",
        {
            "n_estimators": "rounds (default 100)",
            "learning_rate": "shrinkage (default 0.3)",
            "max_depth": "per-tree depth (default 6)",
            "n_jobs": "ONE thread policy honoured by the toolkit",
        },
        "early-stopping CV with a FIXED eval split; never tune on the test fold",
        "CPU-parallel; the DLLs ship with the wheel (Windows smoke-tested)",
        "overfits without early stopping; label encoding required (the "
        "registry wraps it); import costs the DLL load",
        "joblib bundle via pharmaml.ml.persistence (the registry family)",
        "external: xgboost (wired through " + _REGISTRY + ")",
        "external",
        tags=("boosting",),
    ),
    "adaboost": _spec(
        "adaboost",
        ("supervised_classification", "supervised_regression"),
        "adaptive boosting of weak learners (reweighted, not residual-based)",
        "X: numeric matrix -> y: labels or continuous",
        {
            "n_estimators": "rounds (default 50)",
            "learning_rate": "contribution shrinkage (default 1.0)",
            "estimator": "the weak learner (depth-1 tree default)",
        },
        "CV; watch the train/test gap -- AdaBoost degrades on noisy labels",
        "CPU, sequential rounds",
        "sensitive to label noise (the reweighting amplifies outliers); "
        "NOT residual gradient boosting (see gradient_boosting)",
        "joblib bundle via pharmaml.ml.persistence",
        _REGISTRY,
        tags=("boosting",),
    ),
    "gradient_boosting": _spec(
        "gradient_boosting",
        ("supervised_classification", "supervised_regression"),
        "Friedman's residual gradient boosting (sequential shallow trees)",
        "X: numeric matrix -> y: labels or continuous",
        {
            "n_estimators": "rounds (default 100)",
            "learning_rate": "shrinkage (default 0.1)",
            "subsample": "stochastic fraction (default 1.0)",
        },
        "CV with early stopping; the staged_predictor gives the per-round "
        "curve -- use it",
        "CPU, sequential; LightGBM/CatBoost are the large-data kin",
        "sequential (no n_jobs parallelism across rounds); slow on wide data",
        "joblib bundle via pharmaml.ml.persistence",
        _REGISTRY,
        tags=("boosting",),
    ),
    "naive_bayes": _spec(
        "naive_bayes",
        ("supervised_classification",),
        "generative independence-assuming classification (Gaussian/Bernoulli/Multinomial)",
        "X: Gaussian-numeric / Bernoulli-binary / Multinomial-count -> y: labels",
        {
            "var_smoothing": "Gaussian variance floor (default 1e-9)",
            "alpha": "count smoothing (multinomial/bernoulli, default 1.0)",
        },
        "CV; the three variants match the feature type -- state which and why",
        "CPU, milliseconds -- the fastest family in the registry",
        "the independence assumption is almost never true; probability "
        "calibration is generally poor",
        "joblib bundle via pharmaml.ml.persistence",
        _REGISTRY + " (gaussian_nb / bernoulli_nb / multinomial_nb)",
    ),
    "knn": _spec(
        "knn",
        ("supervised_classification", "supervised_regression"),
        "instance-based neighbourhood voting/averaging",
        "X: SCALED numeric matrix -> y: labels or continuous",
        {
            "n_neighbors": "k (default 5)",
            "weights": "uniform or distance",
            "metric": "euclidean default; any scipy metric",
        },
        "CV over k; scale features first or the distance is unit-blind",
        "lazy: fit is O(1), predict is O(n_train) per query -- RAM holds "
        "the training set",
        "no model to inspect (the data IS the model); the curse of "
        "dimensionality; unscaled features break the metric",
        "joblib bundle (stores the training matrix) via pharmaml.ml.persistence",
        _REGISTRY,
    ),
    # ---------------- supervised regression ----------------
    "linear_regression": _spec(
        "linear_regression",
        ("supervised_regression",),
        "ordinary least squares",
        "X: numeric matrix -> y: continuous",
        {"fit_intercept": "True"},
        "residual diagnostics (QQ, homoscedasticity), not just R^2; "
        "coefficients need the scaled frame to be comparable",
        "CPU, instant; normal equations / lstsq",
        "the linear-in-parameters assumption; collinearity inflates "
        "coefficient variance (see Ridge)",
        "joblib bundle via pharmaml.ml.persistence",
        _REGISTRY,
    ),
    "ridge": _spec(
        "ridge",
        ("supervised_regression",),
        "L2-penalized linear regression",
        "X: numeric matrix -> y: continuous",
        {"alpha": "penalty strength (default 1.0)"},
        "CV over alpha on a log grid; coefficients shrink smoothly to zero",
        "CPU, instant",
        "shrinks but never zeroes coefficients (feature selection needs Lasso)",
        "joblib bundle via pharmaml.ml.persistence",
        _REGISTRY,
    ),
    "lasso": _spec(
        "lasso",
        ("supervised_regression",),
        "L1-penalized linear regression (sparsifying)",
        "X: numeric matrix -> y: continuous",
        {"alpha": "penalty strength (default 1.0)"},
        "CV over alpha; report the selected feature count (the sparsity IS "
        "the result)",
        "CPU, fast (coordinate descent)",
        "among correlated features picks one arbitrarily; the sign of a "
        "selected coefficient can flip with alpha (see ElasticNet)",
        "joblib bundle via pharmaml.ml.persistence",
        _REGISTRY,
    ),
    "elastic_net": _spec(
        "elastic_net",
        ("supervised_regression",),
        "L1+L2 mixed-penalty regression",
        "X: numeric matrix -> y: continuous",
        {"alpha": "total penalty", "l1_ratio": "0=Ridge, 1=Lasso"},
        "CV over the (alpha, l1_ratio) grid",
        "CPU, fast",
        "two hyperparameters to tune; the mix is problem-dependent",
        "joblib bundle via pharmaml.ml.persistence",
        _REGISTRY,
    ),
    # ---------------- clustering (unsupervised) ----------------
    "k_means": _spec(
        "k_means",
        ("clustering",),
        "centroid-based partitioning (K-Means++ seeding)",
        "X: SCALED numeric matrix -> cluster labels (no y)",
        {
            "n_clusters": "k (required)",
            "init": "k-means++ (the smarter seeding, default)",
            "n_init": "restarts (default 10)",
        },
        "no labels exist: silhouette + inertia elbow + stability across "
        "seeds; state that k is a choice, not a finding",
        "CPU, seconds; MiniBatchKMeans for large n",
        "assumes isotropic, similar-size, convex clusters; k must be "
        "chosen; scale features first or the larger-variance feature "
        "dominates",
        "the fitted centers + labels (pharmaml.ml.unsupervised record)",
        "pharmaml.ml.unsupervised (pca/kmeans/gmm lane)",
        tags=("unsupervised",),
    ),
    "hierarchical": _spec(
        "hierarchical",
        ("clustering",),
        "agglomerative bottom-up clustering (the dendrogram family)",
        "X: numeric matrix -> nested partitions (cut at a height or k)",
        {
            "n_clusters": "cut height / cluster count",
            "linkage": "ward default; complete/average/single",
            "metric": "euclidean (ward requires it)",
        },
        "dendrogram inspection + cophenetic correlation; no single "
        "validity score -- show the tree",
        "CPU; O(n^2) distance matrix -- the sample wall ~1e4",
        "no undo: early merges are irrevocable; O(n^2) memory; ward "
        "assumes euclidean",
        "the linkage matrix / fitted model (pharmaml.ml.hierarchical)",
        "pharmaml.ml.hierarchical",
        tags=("unsupervised",),
    ),
    "dbscan": _spec(
        "dbscan",
        ("clustering",),
        "density-based clustering with noise (arbitrary shapes, no k)",
        "X: numeric matrix -> cluster labels + noise label -1",
        {
            "eps": "neighbourhood radius (required)",
            "min_samples": "core-point density (default 5)",
        },
        "k-distance plot to choose eps; report the noise fraction -- a "
        "clustering that hides its noise is lying",
        "CPU; index-accelerated, scales to ~1e5",
        "eps is global (one density for all clusters); border points are "
        "order-dependent; no predict for new points",
        "the fitted model + labels (pharmaml.ml.clustering)",
        "pharmaml.ml.clustering (the part18 §4.3 lane)",
        tags=("unsupervised",),
    ),
    "meanshift": _spec(
        "meanshift",
        ("clustering",),
        "mode-seeking kernel-density climbing (k emerges, not chosen)",
        "X: numeric matrix -> cluster labels (k discovered)",
        {
            "bandwidth": "the kernel width (None = estimated)",
            "bin_seeding": "speed option (default True)",
        },
        "bandwidth sensitivity sweep; the discovered k must be reported "
        "with the bandwidth that produced it",
        "CPU, slower than k-means (every point climbs)",
        "bandwidth dominates the result; struggles in high dimensions; "
        "no predict",
        "the fitted model + labels (pharmaml.ml.clustering)",
        "pharmaml.ml.clustering (the part18 §4.3 lane)",
        tags=("unsupervised",),
    ),
    "spectral": _spec(
        "spectral",
        ("clustering",),
        "graph-Laplacian embedding + k-means (connectivity clusters)",
        "X: numeric matrix (or affinity) -> cluster labels",
        {
            "n_clusters": "k (required)",
            "affinity": "rbf default; nearest_neighbors, precomputed",
            "gamma": "rbf bandwidth",
        },
        "eigengap heuristic + cluster stability; state the affinity "
        "parameters -- they ARE the clustering",
        "CPU; the eigendecomposition is O(n^3)-ish -- small n only",
        "expensive beyond ~1e4 points; affinity parameterisation decides "
        "everything; no predict",
        "the fitted model + labels (pharmaml.ml.clustering)",
        "pharmaml.ml.clustering (the part18 §4.3 lane)",
        tags=("unsupervised",),
    ),
    # ---------------- dimensionality reduction ----------------
    "pca": _spec(
        "pca",
        ("dimensionality_reduction",),
        "linear orthogonal projection onto variance-maximal axes",
        "X: SCALED numeric matrix -> Z (scores) + loadings + explained "
        "variance ladder",
        {
            "n_components": "dimensions kept (or a variance budget)",
            "svd_solver": "full default in the toolkit lane",
        },
        "the explained-variance ladder; report the scaling choice -- PCA "
        "on unscaled features is a variance of the units, not the data",
        "CPU, seconds; full SVD is O(min(n^2 p, n p^2))",
        "linear only; components are variance-optimal NOT "
        "interpretability-optimal; sign/direction is arbitrary",
        "the fitted PCA record (pharmaml.ml.unsupervised)",
        "pharmaml.ml.unsupervised (pca_reduce)",
    ),
    "t_sne": _spec(
        "t_sne",
        ("dimensionality_reduction",),
        "nonlinear manifold embedding for VISUALIZATION",
        "X: numeric matrix (sampled <= 6000 in the toolkit lane) -> 2D/3D "
        "embedding",
        {
            "perplexity": "the local/global mix (2-100; the toolkit "
            "validates n > perplexity)",
            "n_components": "2 (visualization default)",
            "random_state": "seeded -- t-SNE is stochastic",
        },
        "cluster shapes in a t-SNE plot are NOT distances or densities; "
        "validate structure with a second method, never on the picture "
        "alone",
        "CPU, minutes at 1e3-1e4 rows; O(n^2) memory",
        "a VISUALIZATION method, not a prediction classifier: no "
        "out-of-sample transform, no feature importance, no decision "
        "boundary -- reading clusters off a t-SNE plot as classes is the "
        "classic over-read",
        "the embedding record (pharmaml.ml.manifold)",
        "pharmaml.ml.manifold (tsne among isomap/lle/mds/spectral)",
        tags=("visualization", "manifold"),
    ),
    # ---------------- anomaly detection ----------------
    "isolation_forest": _spec(
        "isolation_forest",
        ("anomaly_detection",),
        "isolation-based anomaly scoring (random cuts isolate outliers fast)",
        "X: numeric matrix (usually UNLABELED) -> anomaly score + label",
        {
            "contamination": "expected outlier fraction ('auto' or a "
            "float; state the assumption)",
            "n_estimators": "trees (default 100)",
            "random_state": "seeded",
        },
        "if labeled anomalies exist: precision/recall at the chosen "
        "threshold; if not, state that the contamination parameter IS "
        "the hypothesis",
        "CPU, seconds; subsamples of 256 per tree",
        "contamination must be assumed, not learned; scores are relative "
        "(not probabilities); struggles with dense multimodal data",
        "the fitted model (pharmaml.ml.anomaly)",
        "pharmaml.ml.anomaly (the part18 §4.5 lane)",
        tags=("unsupervised",),
    ),
    # ---------------- reinforcement learning ----------------
    "q_learning": _spec(
        "q_learning",
        ("reinforcement_learning",),
        "off-policy TD(0) value learning (the tabular control baseline)",
        "MDP: states x actions -> Q-table; needs an environment with "
        "discrete S x A",
        {
            "alpha": "learning rate (0,1]",
            "gamma": "discount",
            "epsilon": "exploration (epsilon-greedy)",
            "episodes": "training rounds",
        },
        "learning curves (return per episode) + the greedy-policy "
        "evaluation; a Q-table without its curve is unaudited",
        "CPU, instant (tabular)",
        "EXPERIMENTAL lane; tabular only (state explosion beyond ~1e5 "
        "cells); the MDP framing must genuinely fit the problem",
        "the Q-table + training curve (pharmaml.ml.reinforce)",
        "pharmaml.ml.reinforce (QLearningAgent / q_learning)",
        tags=("experimental",),
    ),
    "sarsa": _spec(
        "sarsa",
        ("reinforcement_learning",),
        "on-policy TD(0) control (learns the policy it actually follows)",
        "MDP: states x actions -> Q-table",
        {
            "alpha": "learning rate", "gamma": "discount",
            "epsilon": "exploration (on-policy: it is part of the "
            "learned behaviour)",
        },
        "same as Q-learning; contrast with Q-learning to expose the "
        "on/off-policy difference honestly",
        "CPU, instant (tabular)",
        "EXPERIMENTAL lane; tabular only; learns the SAFE policy under "
        "exploration (not the greedy optimum)",
        "the Q-table + training curve (pharmaml.ml.reinforce)",
        "pharmaml.ml.reinforce (SarsaAgent / sarsa)",
        tags=("experimental",),
    ),
    "dqn": _spec(
        "dqn",
        ("reinforcement_learning",),
        "deep Q-network (the Q-function as a network + experience replay)",
        "MDP: states (can be continuous) x discrete actions -> trained "
        "network",
        {
            "hidden": "layer widths", "replay_capacity": "buffer size",
            "gamma": "discount", "epsilon schedule": "decay",
        },
        "return curves + evaluation under the greedy policy; replay "
        "stability across seeds",
        "CPU/GPU minutes; torch tensors (the toolkit ships CPU torch)",
        "EXPERIMENTAL lane; discrete actions only (continuous needs "
        "actor-critic); notoriously seed-sensitive",
        "torch state dict + config (pharmaml.ml.reinforce)",
        "pharmaml.ml.reinforce (dqn_train)",
        tags=("experimental", "neural"),
    ),
    "policy_gradient": _spec(
        "policy_gradient",
        ("reinforcement_learning",),
        "REINFORCE: the policy itself is the parameter (score-function "
        "ascent)",
        "MDP: states -> action distribution (softmax over actions)",
        {
            "alpha": "step size", "gamma": "discount",
            "baseline": "moving-average variance reduction (the toolkit "
            "default)",
        },
        "return variance across seeds (the honest REINFORCE cost); "
        "per-episode curves",
        "CPU, tabular in the toolkit lane",
        "EXPERIMENTAL lane; high variance without a baseline; "
        "on-policy (data is consumed once)",
        "the policy table (pharmaml.ml.reinforce)",
        "pharmaml.ml.reinforce (reinforce_train)",
        tags=("experimental",),
    ),
    "actor_critic": _spec(
        "actor_critic",
        ("reinforcement_learning",),
        "actor (policy) + critic (value) learned jointly",
        "MDP: states -> action probabilities (actor) + state values "
        "(critic)",
        {
            "alpha_actor": "policy step", "alpha_critic": "value step",
            "gamma": "discount",
        },
        "actor loss + critic loss + return curves (all three); divergence "
        "between actor and critic is the classic failure",
        "CPU, tabular in the toolkit lane",
        "EXPERIMENTAL lane; two learning rates to balance; can oscillate "
        "when the critic chases the actor",
        "the actor + critic tables (pharmaml.ml.reinforce)",
        "pharmaml.ml.reinforce (actor_critic_train)",
        tags=("experimental",),
    ),
    # ---------------- evolutionary optimization ----------------
    "genetic_algorithm": _spec(
        "genetic_algorithm",
        ("evolutionary_optimization",),
        "population-based evolutionary search (selection/crossover/mutation)",
        "candidate solutions -> fitness; the population evolves",
        {
            "population": "pool size", "generations": "rounds",
            "crossover/mutation rates": "the variation operators",
        },
        "best-fitness-per-generation curve + diversity metric; a GA "
        "without its convergence curve is a random search with extra "
        "steps",
        "CPU; population x generations evaluations",
        "the toolkit ships NSGA-II (the multi-objective genetic "
        "algorithm) in pharmaml.ml.multiobjective -- the classic "
        "single-objective bit-string GA is REFERENCE-ONLY (no engine); "
        "no convergence guarantee, only empirical curves",
        "the final population + the Pareto front (NSGA-II)",
        "pharmaml.ml.multiobjective (NSGA-II; the MOEA lane)",
        tags=("evolutionary",),
    ),
    # ---------------- neural architectures ----------------
    "mlp": _spec(
        "mlp",
        ("supervised_classification", "supervised_regression",
         "neural_architecture"),
        "the multi-layer perceptron (dense feed-forward network)",
        "X: numeric matrix -> y: labels or continuous",
        {
            "hidden_layer_sizes": "(100,) default",
            "activation": "relu default",
            "learning_rate_init": "step (default 1e-3)",
        },
        "CV + the loss curve (the toolkit records it); early stopping on "
        "a validation split",
        "CPU (the registry family) or torch (the dnn families); minutes",
        "unscaled inputs stall the optimizer; the capacity/size trade "
        "needs the loss curve, not a single score",
        "joblib (sklearn MLP) or torch state (pharmaml.ml.models ann/dnn)",
        _REGISTRY + " (ann / dnn / dnn_numpy)",
        tags=("neural",),
    ),
    "cnn": _spec(
        "cnn",
        ("neural_architecture",),
        "convolutional network (translation-equivariant local filters)",
        "X: grid tensors (images, spectrograms, contact maps) -> labels "
        "or features",
        {
            "channels/filters": "per-conv width",
            "kernel_size": "filter extent",
            "pooling": "downsampling",
        },
        "held-out accuracy + filter-response inspection; data "
        "augmentation stated (or its absence stated)",
        "CPU slow / GPU fast; the toolkit ships CPU torch",
        "needs grid-structured input (a molecule must be featurized to "
        "a grid/graph first); parameter-hungry",
        "torch state dict (pharmaml.ml.cnn)",
        "pharmaml.ml.cnn",
        tags=("neural",),
    ),
    "rnn": _spec(
        "rnn",
        ("neural_architecture",),
        "recurrent network (the hidden state carries the sequence)",
        "X: sequences (timesteps x features) -> labels or per-step outputs",
        {
            "hidden_size": "state width",
            "num_layers": "stacking",
            "nonlinearity": "tanh (the classic Elman cell)",
        },
        "teacher-forced + free-running evaluation (both); sequence "
        "boundaries respected (see the splits lane)",
        "CPU; sequential over time (no time parallelism)",
        "vanishing gradients over long horizons (the reason LSTM "
        "exists); slow (sequential)",
        "torch state (pharmaml.ml.sequences -- from-scratch RNN)",
        "pharmaml.ml.sequences (sliding windows + from-scratch RNN/LSTM)",
        tags=("neural", "sequence"),
    ),
    "lstm": _spec(
        "lstm",
        ("neural_architecture",),
        "long short-term memory (gated recurrence for long horizons)",
        "X: sequences -> labels or per-step outputs",
        {
            "hidden_size": "state width",
            "num_layers": "stacking",
            "bidirectional": "see both directions (labeling tasks)",
        },
        "as RNN: forced + free-running; horizon-ablation to show the "
        "gates actually help",
        "CPU; sequential, heavier than plain RNN",
        "more parameters (the gates); still sequential; the toolkit lane "
        "is from-scratch (small nets)",
        "torch/numpy state (pharmaml.ml.sequences -- the from-scratch LSTM)",
        "pharmaml.ml.sequences",
        tags=("neural", "sequence"),
    ),
    "transformer": _spec(
        "transformer",
        ("neural_architecture",),
        "attention-based sequence architecture (parallel over positions)",
        "X: token/feature sequences -> labels or generated sequences",
        {
            "d_model": "embedding width",
            "nhead": "attention heads",
            "num_layers": "depth",
        },
        "held-out loss + attention-map inspection; the quadratic "
        "attention cost stated with the context length",
        "GPU-class for real workloads; CPU torch is demo-scale only",
        "data-hungry; O(L^2) attention in sequence length L; positional "
        "encoding choices matter",
        "torch state dict (pharmaml.ml.transformer)",
        "pharmaml.ml.transformer",
        tags=("neural", "sequence", "attention"),
    ),
    "autoencoder": _spec(
        "autoencoder",
        ("neural_architecture", "anomaly_detection",
         "dimensionality_reduction"),
        "bottleneck reconstruction network (embedding + anomaly scoring)",
        "X: numeric matrix -> reconstruction + the bottleneck embedding; "
        "anomaly score = reconstruction error",
        {
            "bottleneck": "the latent width",
            "hidden": "encoder/decoder widths",
            "epochs": "training rounds",
        },
        "reconstruction error distribution + a threshold with its "
        "precision/recall (if labels exist); the embedding validated "
        "downstream",
        "CPU/GPU minutes; the toolkit lane is numpy/torch small nets",
        "reconstruction error conflates novelty with noise; the "
        "threshold is a choice, not a discovery; no predict() contract "
        "for new-point anomaly scores without refit discipline",
        "torch state (pharmaml.ml.autoencoder)",
        "pharmaml.ml.autoencoder",
        tags=("neural",),
    ),
    "gan": _spec(
        "gan",
        ("neural_architecture",),
        "generative adversarial network (generator vs discriminator)",
        "noise -> generated samples; the discriminator's real/fake "
        "judgement",
        {
            "latent_dim": "noise width",
            "d_steps": "discriminator steps per generator step",
            "lr_g / lr_d": "the two learning rates",
        },
        "no single metric: sample quality + diversity + discriminator "
        "balance, all three reported",
        "GPU-class; training instability is the method's own property",
        "GENERATIVE (not predictive); mode collapse + training "
        "instability are endemic; REFERENCE-ONLY in this toolkit -- no "
        "engine is shipped, and this card is taxonomy, not a claim",
        "none (no engine shipped)",
        "none (reference entry -- the generative chemistry lane uses "
        "sequence models, not GANs)",
        "reference",
        tags=("neural", "generative"),
    ),
    "diffusion": _spec(
        "diffusion",
        ("neural_architecture",),
        "denoising diffusion (iterative noising/denoising generative "
        "process)",
        "noise -> denoised samples over a Markov chain of steps",
        {
            "timesteps": "the chain length",
            "noise_schedule": "the beta schedule",
            "network": "the denoiser (commonly a U-Net)",
        },
        "sample quality + likelihood bounds; the schedule sensitivity "
        "stated",
        "GPU-class; inference is the full chain (slow by construction)",
        "GENERATIVE (not predictive); inference cost = timesteps per "
        "sample; REFERENCE-ONLY in this toolkit -- no engine is shipped",
        "none (no engine shipped)",
        "none (reference entry)",
        "reference",
        tags=("neural", "generative"),
    ),
    "gnn": _spec(
        "gnn",
        ("neural_architecture",),
        "graph neural network (message passing over molecular graphs)",
        "X: molecular graphs (atoms=nodes, bonds=edges) -> labels or "
        "embeddings",
        {
            "hidden": "message width",
            "depth": "message-passing rounds",
            "pooling": "graph-level readout",
        },
        "scaffold-aware splits (a random split grades memorization -- "
        "use pharmaml.ml.splits scaffold strategy); report the readout",
        "CPU/GPU; graph batching is memory-shape-sensitive",
        "the message-passing depth bounds the receptive field; needs "
        "REAL graphs (SMILES in, not flat descriptors); over-smoothing "
        "at depth",
        "torch state (pharmaml.ml.gnn / pharmaml.ml.mpnn)",
        "pharmaml.ml.gnn (+ pharmaml.ml.mpnn the message-passing lane)",
        tags=("neural", "graph"),
    ),
    # ---------------- the framework ----------------
    "mdp": _spec(
        "mdp",
        ("framework",),
        "the Markov Decision Process FRAMEWORK (S, A, P, R, gamma) -- "
        "not an algorithm",
        "a PROBLEM formulation: states, actions, transition "
        "probabilities, rewards, discount",
        {
            "gamma": "the discount (the only 'knob' of the framework)",
            "S, A": "the state/action spaces (discrete or continuous)",
        },
        "an MDP is validated by MODELING fit (does the Markov property "
        "hold? are the rewards actually the objective?), not by a score",
        "n/a (a formulation)",
        "MDP is a FRAMEWORK, not an algorithm: Q-learning/SARSA/DQN/"
        "policy-gradient/actor-critic are algorithms that SOLVE an MDP; "
        "calling MDP an algorithm is the taxonomy error this card exists "
        "to correct",
        "n/a (the formulation is stated, not saved)",
        "the RL entries above (pharmaml.ml.reinforce)",
        tags=("framework",),
    ),
}

#: The names part25 Phase 15 explicitly requests (the audit list).
REQUESTED_ALGORITHMS: tuple[str, ...] = (
    "logistic_regression", "linear_regression", "decision_tree",
    "random_forest", "svm", "xgboost", "adaboost", "gradient_boosting",
    "naive_bayes", "knn", "k_means", "hierarchical", "dbscan",
    "meanshift", "spectral", "pca", "t_sne", "isolation_forest", "mlp",
    "cnn", "rnn", "lstm", "transformer", "autoencoder", "gan",
    "diffusion", "gnn", "q_learning", "sarsa", "dqn", "policy_gradient",
    "actor_critic", "genetic_algorithm", "mdp",
)


def algorithm_categories() -> dict[str, dict[str, object]]:
    """The nine categories with their member counts.

    Examples
    --------
    >>> from pharmaml.ml.algorithm_catalog import algorithm_categories
    >>> cats = algorithm_categories()
    >>> cats["framework"]["n_algorithms"]
    1
    >>> cats["reinforcement_learning"]["n_algorithms"]
    5
    """
    out: dict[str, dict[str, object]] = {}
    for category in CATEGORIES:
        members = [
            spec.name for spec in ALGORITHM_CATALOG.values()
            if category in spec.categories
        ]
        out[category] = {
            "n_algorithms": len(members),
            "algorithms": sorted(members),
        }
    return out


def list_algorithms(category: str | None = None) -> list[dict[str, object]]:
    """Every card (optionally filtered to one category).

    Examples
    --------
    >>> from pharmaml.ml.algorithm_catalog import list_algorithms
    >>> cards = list_algorithms()
    >>> len(cards)
    37
    >>> clustering = list_algorithms("clustering")
    >>> {c["name"] for c in clustering} == {
    ...     "k_means", "hierarchical", "dbscan", "meanshift", "spectral"}
    True
    >>> list_algorithms("nonsense")
    Traceback (most recent call last):
    ...
    pharmaml.exceptions.DataValidationError: unknown category 'nonsense' (known: ['anomaly_detection', 'clustering', 'dimensionality_reduction', 'evolutionary_optimization', 'framework', 'neural_architecture', 'reinforcement_learning', 'supervised_classification', 'supervised_regression'])
    """
    if category is not None and category not in CATEGORIES:
        raise DataValidationError(
            f"unknown category {category!r} (known: {sorted(CATEGORIES)})"
        )
    cards = [
        spec.card() for spec in ALGORITHM_CATALOG.values()
        if category is None or category in spec.categories
    ]
    cards.sort(key=lambda c: str(c["name"]))
    return cards


def get_algorithm(name: str) -> AlgorithmSpec:
    """One algorithm's card (unknown names are typed errors).

    Examples
    --------
    >>> from pharmaml.ml.algorithm_catalog import get_algorithm
    >>> get_algorithm("pca").status
    'native'
    """
    try:
        return ALGORITHM_CATALOG[name]
    except KeyError as exc:
        raise DataValidationError(
            f"unknown algorithm {name!r} (known: {len(ALGORITHM_CATALOG) - 1} "
            "algorithms + 1 framework -- use list_algorithms())"
        ) from exc


def search_algorithms(query: str) -> list[AlgorithmSpec]:
    """Case-insensitive search over name, task, engine and limitations.

    Examples
    --------
    >>> from pharmaml.ml.algorithm_catalog import search_algorithms
    >>> [a.name for a in search_algorithms("generative")]
    ['diffusion', 'gan', 'naive_bayes']
    """
    needle = query.strip().lower()
    if not needle:
        raise DataValidationError("the search query must not be empty")
    hits = [
        spec for spec in ALGORITHM_CATALOG.values()
        if any(
            needle in field.lower()
            for field in (
                spec.name, spec.task, spec.engine, spec.limitations,
                " ".join(spec.tags),
            )
        )
    ]
    hits.sort(key=lambda s: s.name)
    return hits


def catalog_audit() -> dict[str, object]:
    """The honest coverage audit: statuses, categories, the requested
    list checked name by name.

    Examples
    --------
    >>> from pharmaml.ml.algorithm_catalog import catalog_audit
    >>> audit = catalog_audit()
    >>> audit["n_entries"], audit["n_requested_present"]
    (37, 34)
    >>> audit["statuses"]["reference"]
    ['diffusion', 'gan']
    """
    statuses: dict[str, list[str]] = {"native": [], "external": [], "reference": []}
    for spec in ALGORITHM_CATALOG.values():
        statuses[spec.status].append(spec.name)
    missing = [
        name for name in REQUESTED_ALGORITHMS if name not in ALGORITHM_CATALOG
    ]
    extra = [
        name for name in ALGORITHM_CATALOG if name not in REQUESTED_ALGORITHMS
    ]
    return {
        "n_entries": len(ALGORITHM_CATALOG),
        "n_algorithms": sum(
            1 for s in ALGORITHM_CATALOG.values() if s.status != "framework"
        ),
        "statuses": {k: sorted(v) for k, v in statuses.items()},
        "requested_list": list(REQUESTED_ALGORITHMS),
        "n_requested_present": sum(
            1 for name in REQUESTED_ALGORITHMS if name in ALGORITHM_CATALOG
        ),
        "requested_missing": missing,
        "beyond_the_requested_list": extra,
        "engine_rule": (
            "every native/external card names the module that implements "
            "it (reuse, never duplicate); reference cards name no engine "
            "because none is shipped -- the card is taxonomy, not a claim"
        ),
    }


def algorithm_card_markdown(name: str) -> str:
    """Render one card as Markdown (the report surface).

    Examples
    --------
    >>> from pharmaml.ml.algorithm_catalog import algorithm_card_markdown
    >>> md = algorithm_card_markdown("isolation_forest")
    >>> md.splitlines()[0]
    '## isolation_forest'
    >>> 'contamination' in md
    True
    """
    spec = get_algorithm(name)
    lines = [
        f"## {spec.name}",
        "",
        f"- **Categories**: {', '.join(spec.categories)}",
        f"- **Status**: {spec.status}",
        f"- **Task**: {spec.task}",
        f"- **Schema**: {spec.schema}",
        f"- **Engine**: {spec.engine}",
        "",
        "### Hyperparameters",
    ]
    lines.extend(f"- `{k}`: {v}" for k, v in spec.hyperparameters.items())
    lines.extend(["", "### Validation", spec.validation, "",
                  "### Resources", spec.resources, "",
                  "### Limitations", spec.limitations, "",
                  "### Persistence", spec.persistence])
    if spec.tags:
        lines.extend(["", f"**Tags**: {', '.join(spec.tags)}"])
    return "\n".join(lines)
