"""The best-of-ml-python catalogue: the ML landscape as queryable data.

``lukasmasuch/best-of-ml-python`` was reviewed file by file for this
module: ``projects.yaml`` (the source of truth -- 34 category
definitions plus the 929 curated project entries), the rendered
``README.md`` (the ranked list the repository exists to publish), the
weekly ``history/*.csv`` snapshots that give every project its
stars / license / description at a pinned date, ``config/header.md``
and ``config/footer.md``, ``latest-changes.md`` and
``CONTRIBUTING.md``.  The snapshot embedded here is
``2025-10-30_projects.csv``: **924 projects** (858 across the 34
declared categories plus the 66 the generator files under *Others*),
**5,121,472 stars**, grouped into **35 browsable sections**.

What the catalogue gives the toolkit is the answer to "which library
should I use for X?" offline: every category, every project, its
one-line description, license, star count and best-of score, with
search and ranking on top:

* :func:`catalog_categories` -- the 35 sections with live counts.
* :func:`catalog_projects` -- one category's projects (or all 924),
  best-of score descending.
* :func:`search_catalog` -- case-insensitive substring search over
  names and descriptions, score-ranked.
* :func:`catalog_top` -- the head of a category (or of everything).
* :func:`catalog_summary` -- the snapshot's headline numbers plus the
  license distribution.
* :func:`coverage_table` -- the honest audit: for each of the 34
  categories, whether this toolkit implements the concept natively
  (and in which module), partially, deliberately leaves it to external
  engines, or files it out of scope for a pharma-ML desktop tool.

The audit's verdicts are stated, not implied.  Five categories gained
native surfaces in this round -- privacy-ml (:mod:`pharmaml.ml.privacy`),
recommender-systems (:mod:`pharmaml.ml.recommend`),
nn-search (:mod:`pharmaml.ml.annsearch`), adversarial
(:mod:`pharmaml.ml.adversarial`) and time-series-data
(:mod:`pharmaml.ml.timeseries`) -- which is what "add the missing
items" means for a catalogue repository: not vendoring 924 libraries,
but closing the capability gaps the catalogue exposes.

Attribution and license, stated once: the project metadata below is
a snapshot of the best-of-ml-python collection, (c) its contributors,
distributed by them under CC-BY-SA-4.0; this module embeds that
snapshot with attribution for offline reference, alongside the
toolkit's MIT code.

Examples
--------
>>> from pharmaml.ml.catalog import (
...     catalog_categories, catalog_summary, catalog_top, search_catalog,
... )
>>> summary = catalog_summary()
>>> summary.n_projects
924
>>> summary.n_categories
35
>>> summary.snapshot
'2025-10-30'
>>> catalog_categories()[0].slug
'ml-frameworks'
>>> hits = search_catalog("differential privacy")
>>> hits[0].name
'Opacus'
>>> top = catalog_top(n=1)
>>> top[0].name
'Tensorflow'
"""

from __future__ import annotations

from collections import Counter
from dataclasses import dataclass

from pharmaml.exceptions import DataValidationError
from pharmaml.logger import get_logger
from pharmaml.ml.catalog_data import (
    CATALOG_CATEGORIES,
    CATALOG_LICENSE,
    CATALOG_PROJECTS,
    CATALOG_SNAPSHOT,
    CATALOG_SOURCE_URL,
)

_LOG = get_logger(__name__)

COVERAGE_NATIVE = "native"
COVERAGE_PARTIAL = "partial"
COVERAGE_EXTERNAL = "external"
COVERAGE_OUT_OF_SCOPE = "out-of-scope"

#: The historical public surface, pinned by the r465 large-file split:
#: the snapshot data + provenance arrive from
#: :mod:`pharmaml.ml.catalog_data` (the ~8,500-line verbatim data block);
#: every name ``pharmaml.ml.__init__`` re-exports stays listed here so the
#: compat surface is stated, not accidental.
__all__ = [
    "CATALOG_CATEGORIES",
    "CATALOG_LICENSE",
    "CATALOG_PROJECTS",
    "CATALOG_SNAPSHOT",
    "CATALOG_SOURCE_URL",
    "CATEGORY_COVERAGE",
    "COVERAGE_EXTERNAL",
    "COVERAGE_NATIVE",
    "COVERAGE_OUT_OF_SCOPE",
    "COVERAGE_PARTIAL",
    "CatalogCategory",
    "CatalogProject",
    "CatalogSummary",
    "CoverageEntry",
    "catalog_categories",
    "catalog_projects",
    "catalog_summary",
    "catalog_top",
    "coverage_table",
    "search_catalog",
]


@dataclass(frozen=True)
class CatalogCategory:
    """One catalogue section: slug, title, subtitle, live counts."""

    slug: str
    title: str
    subtitle: str
    project_count: int
    total_stars: int


@dataclass(frozen=True)
class CatalogProject:
    """One catalogue entry, with its category resolved to the title."""

    name: str
    category: str
    category_title: str
    stars: int
    score: int
    license: str
    homepage: str
    description: str


@dataclass(frozen=True)
class CatalogSummary:
    """The snapshot's headline numbers."""

    snapshot: str
    n_projects: int
    n_categories: int
    total_stars: int
    biggest_category: str
    licenses: tuple[tuple[str, int], ...]


@dataclass(frozen=True)
class CoverageEntry:
    """The audit's verdict for one catalogue category.

    ``status`` is one of the module-level ``COVERAGE_*`` constants;
    ``surfaces`` mixes ``pharmaml`` modules (native verdicts) with the
    external flagship libraries the verdict defers to.
    """

    slug: str
    title: str
    status: str
    note: str
    surfaces: tuple[str, ...]


# ---------------------------------------------------------------------------
# The coverage audit: category by category, the honest verdict
# ---------------------------------------------------------------------------

CATEGORY_COVERAGE: tuple[CoverageEntry, ...] = (
    CoverageEntry(
        "ml-frameworks",
        "Machine Learning Frameworks",
        COVERAGE_PARTIAL,
        "The QSAR registry wraps scikit-learn end-to-end (33 models incl. "
        "boosting, stacking, voting) and ml.tensors trains Chollet's dense "
        "nets from scratch; the category's deep-learning engines "
        "(TensorFlow, PyTorch, JAX) stay external by design.",
        ("pharmaml.ml.models", "pharmaml.ml.neural", "pharmaml.ml.tensors"),
    ),
    CoverageEntry(
        "data-viz",
        "Data Visualization",
        COVERAGE_NATIVE,
        "Every toolkit figure is matplotlib -- parity, confusion, ROC, PK "
        "profiles, similarity heat-maps, docking rankings, PDF reports; "
        "the interactive-web tiers (plotly, bokeh) remain external.",
        ("pharmaml.viz",),
    ),
    CoverageEntry(
        "nlp",
        "Text Data & NLP",
        COVERAGE_PARTIAL,
        "The toolkit's string ML is molecular: the SELFIES grammar, RNN and "
        "Transformer sampling over SMILES.  Natural-language pipelines "
        "(spaCy, nltk, transformers) are a different domain and stay "
        "external.",
        ("pharmaml.generative",),
    ),
    CoverageEntry(
        "image",
        "Image Data",
        COVERAGE_EXTERNAL,
        "No image surface exists and none is faked: augmentation, object "
        "detection and segmentation need OpenCV-class engines the toolkit "
        "deliberately does not vendor.",
        (),
    ),
    CoverageEntry(
        "graph",
        "Graph Data",
        COVERAGE_PARTIAL,
        "Similarity-graph analytics ride the chem fingerprints (Tanimoto "
        "heat-maps, clustering); general graph processing and "
        "graph-embedding engines (NetworkX, igraph, PyG) stay external.",
        ("pharmaml.chem", "pharmaml.ml.unsupervised"),
    ),
    CoverageEntry(
        "audio",
        "Audio Data",
        COVERAGE_OUT_OF_SCOPE,
        "Audio analysis is outside a pharma-ML toolkit's remit; librosa "
        "and friends are catalogued but not absorbed.",
        (),
    ),
    CoverageEntry(
        "geospatial-data",
        "Geospatial Data",
        COVERAGE_OUT_OF_SCOPE,
        "Geospatial tooling is out of scope for molecular research data.",
        (),
    ),
    CoverageEntry(
        "financial-data",
        "Financial Data",
        COVERAGE_OUT_OF_SCOPE,
        "Not pharma; the overlapping statistics (bootstrap intervals, "
        "drift tests) already live in pharmaml.ml.stats.",
        ("pharmaml.ml.stats",),
    ),
    CoverageEntry(
        "time-series-data",
        "Time Series Data",
        COVERAGE_NATIVE,
        "Native twice over: ml.sequences (sliding windows, the commonsense "
        "baseline, a from-scratch LSTM forecaster) and this round's "
        "ml.timeseries (ACF/PACF, moving-average seasonal decomposition, "
        "CUSUM changepoints, window-feature tables).  The flagship engines "
        "(statsmodels ARIMA, sktime, Prophet) stay external.",
        ("pharmaml.ml.sequences", "pharmaml.ml.timeseries"),
    ),
    CoverageEntry(
        "medical-data",
        "Medical Data",
        COVERAGE_PARTIAL,
        "Cell-line drug-response screens and omics are native "
        "(pharmaml.biology); medical *imaging* formats (DICOM, NIfTI, "
        "nilearn) stay external.",
        ("pharmaml.biology",),
    ),
    CoverageEntry(
        "tabular",
        "Tabular Data",
        COVERAGE_NATIVE,
        "Table sniffing, numeric cleaning, preprocessing pipelines, IQR "
        "outlier removal and univariate selection are the toolkit's daily "
        "bread.",
        ("pharmaml.utils.io", "pharmaml.ml.preprocessing"),
    ),
    CoverageEntry(
        "ocr",
        "Optical Character Recognition",
        COVERAGE_OUT_OF_SCOPE,
        "OCR pipelines (tesseract wrappers, docai) are out of scope.",
        (),
    ),
    CoverageEntry(
        "data-containers",
        "Data Containers & Structures",
        COVERAGE_EXTERNAL,
        "The toolkit reads and writes through pandas but vendors no "
        "container extensions (modin, vaex-class engines stay external).",
        (),
    ),
    CoverageEntry(
        "data-loading",
        "Data Loading & Extraction",
        COVERAGE_EXTERNAL,
        "The category's single entry is a pointer to the sibling "
        "best-of-python list; the toolkit's own loading surface is "
        "utils.io.",
        ("pharmaml.utils.io",),
    ),
    CoverageEntry(
        "web-scraping",
        "Web Scraping & Crawling",
        COVERAGE_OUT_OF_SCOPE,
        "The category's single entry is the best-of-web-python meta-list; "
        "scraping is out of scope for a desktop pharma tool.",
        (),
    ),
    CoverageEntry(
        "data-pipelines",
        "Data Pipelines & Streaming",
        COVERAGE_OUT_OF_SCOPE,
        "Streaming engines (Kafka-class) are out of scope; the toolkit is "
        "deliberately single-process.",
        (),
    ),
    CoverageEntry(
        "distributed-ml",
        "Distributed Machine Learning",
        COVERAGE_OUT_OF_SCOPE,
        "An honest architectural line: single-process by design (joblib "
        "local parallelism only); Dask/Spark/Ray stay external.",
        (),
    ),
    CoverageEntry(
        "hyperopt",
        "Hyperparameter Optimization & AutoML",
        COVERAGE_NATIVE,
        "ml.tuner already absorbs Optuna's flagship ideas: Tree-structured "
        "Parzen estimators, random/grid search, median pruning, "
        "cross-validated trials with leaderboards.",
        ("pharmaml.ml.tuner",),
    ),
    CoverageEntry(
        "reinforcement-learning",
        "Reinforcement Learning",
        COVERAGE_NATIVE,
        "The generative tab ships the RL family the pharma world actually "
        "uses: a REINVENT-style fragment RL optimiser and a ChemTS-style "
        "MCTS (plus the genetic baseline).",
        ("pharmaml.generative",),
    ),
    CoverageEntry(
        "recommender-systems",
        "Recommender Systems",
        COVERAGE_NATIVE,
        "This round's ml.recommend: user-based and item-based collaborative "
        "filtering with cosine/Pearson neighbourhoods, top-N lists and "
        "leave-one-out hit-rate against the popularity baseline.",
        ("pharmaml.ml.recommend",),
    ),
    CoverageEntry(
        "privacy-ml",
        "Privacy Machine Learning",
        COVERAGE_NATIVE,
        "This round's ml.privacy: Laplace and Gaussian mechanisms, "
        "sequential/parallel composition, budget-split statistics and the "
        "RDP moments-accountant that turns (epsilon, delta, q, steps) into "
        "the DP-SGD noise scale.",
        ("pharmaml.ml.privacy",),
    ),
    CoverageEntry(
        "ml-experiments",
        "Workflow & Experiment Tracking",
        COVERAGE_PARTIAL,
        "Sessions, leaderboards and model bundles with provenance metadata "
        "are native; experiment-tracking *servers* (mlflow, wandb) stay "
        "external.",
        ("pharmaml.ml.persistence",),
    ),
    CoverageEntry(
        "model-serialisation",
        "Model Serialization & Deployment",
        COVERAGE_NATIVE,
        "joblib bundle round-trips with metadata sidecars and input "
        "validation -- the category's core promise, minus the serving "
        "tiers (ONNX, BentoML) which stay external.",
        ("pharmaml.ml.persistence",),
    ),
    CoverageEntry(
        "interpretability",
        "Model Interpretability",
        COVERAGE_NATIVE,
        "SHAP-style Tree and Kernel attributions with interactions and "
        "group differences (ml.explain), permutation and cross-model "
        "importances (ml.evaluation); the full shap library stays external.",
        ("pharmaml.ml.explain", "pharmaml.ml.evaluation"),
    ),
    CoverageEntry(
        "nn-search",
        "Vector Similarity Search (ANN)",
        COVERAGE_NATIVE,
        "This round's ml.annsearch: random-hyperplane LSH with multiprobe, "
        "benchmarked against brute force with recall@k and candidate-set "
        "compression -- the faiss/annoy lesson in plain NumPy.  The "
        "industrial engines stay external.",
        ("pharmaml.ml.annsearch",),
    ),
    CoverageEntry(
        "probabilistics",
        "Probabilistics & Statistics",
        COVERAGE_PARTIAL,
        "The frequentist twin is native (ml.stats: confidence intervals, "
        "bootstrap, t/Mann-Whitney tests, distribution sampling); Bayesian "
        "posterior engines (PyMC, Stan, TFP) stay external.",
        ("pharmaml.ml.stats",),
    ),
    CoverageEntry(
        "adversarial",
        "Adversarial Robustness",
        COVERAGE_NATIVE,
        "This round's ml.adversarial: a zeroth-order L-infinity "
        "coordinate attack that works on any predict callable, per-sample "
        "robustness margins, accuracy-vs-radius audits and noisy "
        "adversarial-training augmentation.",
        ("pharmaml.ml.adversarial",),
    ),
    CoverageEntry(
        "gpu-utilities",
        "GPU & Accelerator Utilities",
        COVERAGE_OUT_OF_SCOPE,
        "No GPU tier: the toolkit runs on CPU NumPy/scikit-learn by design.",
        (),
    ),
    CoverageEntry(
        "tensorflow-utils",
        "Tensorflow Utilities",
        COVERAGE_OUT_OF_SCOPE,
        "No TensorFlow in the dependency tree, deliberately.",
        (),
    ),
    CoverageEntry(
        "jax-utils",
        "Jax Utilities",
        COVERAGE_OUT_OF_SCOPE,
        "No JAX in the dependency tree, deliberately.",
        (),
    ),
    CoverageEntry(
        "sklearn-utils",
        "Sklearn Utilities",
        COVERAGE_NATIVE,
        "The toolkit is sklearn-native end-to-end: registries, pipelines, "
        "metrics and the compatibility layers this category catalogues.",
        ("pharmaml.ml.models", "pharmaml.ml.training"),
    ),
    CoverageEntry(
        "pytorch-utils",
        "Pytorch Utilities",
        COVERAGE_OUT_OF_SCOPE,
        "No PyTorch in the dependency tree; the from-scratch NumPy nets in "
        "ml.tensors cover the teaching role.",
        (),
    ),
    CoverageEntry(
        "db-clients",
        "Database Clients",
        COVERAGE_OUT_OF_SCOPE,
        "File-based I/O only; database clients stay external.",
        (),
    ),
    CoverageEntry(
        "chinese-nlp",
        "Chinese NLP",
        COVERAGE_OUT_OF_SCOPE,
        "Out of scope for a molecular research toolkit.",
        (),
    ),
    CoverageEntry(
        "others",
        "Others",
        COVERAGE_EXTERNAL,
        "The honest bucket: scipy-class engines are dependencies the "
        "toolkit already imports; everything else here stays external.",
        (),
    ),
)


def _category_lookup() -> dict[str, str]:
    """case-folded slug-or-title -> canonical slug."""
    mapping: dict[str, str] = {}
    for slug, title, _subtitle in CATALOG_CATEGORIES:
        mapping[slug.casefold()] = slug
        mapping[title.casefold()] = slug
    return mapping


_LOOKUP = _category_lookup()


def _resolve_category(category: str | None) -> str | None:
    """Accept a slug or a title (any case); ``None`` passes through."""
    if category is None:
        return None
    slug = _LOOKUP.get(category.strip().casefold())
    if slug is None:
        raise DataValidationError(
            f"unknown catalogue category {category!r}; valid slugs: "
            f"{', '.join(s for s, _t, _sub in CATALOG_CATEGORIES)}"
        )
    return slug


def catalog_categories() -> list[CatalogCategory]:
    """The 35 catalogue sections with live project counts and star totals.

    Examples
    --------
    >>> cats = catalog_categories()
    >>> len(cats)
    35
    >>> sum(c.project_count for c in cats)
    924
    """
    counts: Counter[str] = Counter()
    stars: Counter[str] = Counter()
    for slug, _name, star_count, _score, _lic, _home, _desc in CATALOG_PROJECTS:
        counts[slug] += 1
        stars[slug] += star_count
    return [
        CatalogCategory(
            slug=slug,
            title=title,
            subtitle=subtitle,
            project_count=counts.get(slug, 0),
            total_stars=stars.get(slug, 0),
        )
        for slug, title, subtitle in CATALOG_CATEGORIES
    ]


def catalog_projects(category: str | None = None) -> list[CatalogProject]:
    """One category's projects (slug or title), or all 924, score-descending.

    Examples
    --------
    >>> projects = catalog_projects("nn-search")
    >>> len(projects)
    13
    >>> projects[0].category_title
    'Vector Similarity Search (ANN)'
    >>> len(catalog_projects())
    924
    """
    slug = _resolve_category(category)
    titles = {s: t for s, t, _sub in CATALOG_CATEGORIES}
    return [
        CatalogProject(
            name=name,
            category=cat,
            category_title=titles.get(cat, "Others"),
            stars=star_count,
            score=score,
            license=license_id,
            homepage=homepage,
            description=description,
        )
        for cat, name, star_count, score, license_id, homepage, description in CATALOG_PROJECTS
        if slug is None or cat == slug
    ]


def search_catalog(text: str, category: str | None = None, limit: int = 50) -> list[CatalogProject]:
    """Case-insensitive substring search over names and descriptions.

    Matching is ``in`` on the case-folded name and description; results
    keep the catalogue order (score-descending within category order).

    Raises
    ------
    DataValidationError
        On blank text or a non-positive limit.

    Examples
    --------
    >>> hits = search_catalog("approximate nearest")
    >>> hits[0].name
    'Annoy'
    >>> len(search_catalog("scikit", limit=100)) >= 5
    True
    """
    needle = text.strip().casefold()
    if not needle:
        raise DataValidationError("search text must not be blank")
    if limit < 1:
        raise DataValidationError(f"limit must be >= 1, got {limit}")
    pool = catalog_projects(category)
    hits = [
        project
        for project in pool
        if needle in project.name.casefold() or needle in project.description.casefold()
    ]
    _LOG.debug("catalog search %r matched %d projects", text, len(hits))
    return hits[:limit]


def catalog_top(n: int = 10, category: str | None = None) -> list[CatalogProject]:
    """The ``n`` highest-scoring projects in a category (or overall).

    Raises
    ------
    DataValidationError
        On a non-positive ``n``.

    Examples
    --------
    >>> catalog_top(n=1)[0].name
    'Tensorflow'
    >>> catalog_top(n=3, category="nn-search")[0].name
    'Milvus'
    """
    if n < 1:
        raise DataValidationError(f"n must be >= 1, got {n}")
    pool = catalog_projects(category)
    ranked = sorted(pool, key=lambda p: (-p.score, -p.stars, p.name.casefold()))
    return ranked[:n]


def catalog_summary() -> CatalogSummary:
    """The snapshot's headline numbers and license distribution.

    Examples
    --------
    >>> summary = catalog_summary()
    >>> summary.n_projects
    924
    >>> summary.n_categories
    35
    >>> summary.biggest_category
    'Text Data & NLP'
    """
    categories = catalog_categories()
    licenses: Counter[str] = Counter()
    for _cat, _name, _stars, _score, license_id, _home, _desc in CATALOG_PROJECTS:
        licenses[license_id or "unlicensed/unknown"] += 1
    biggest = max(categories, key=lambda c: c.project_count)
    return CatalogSummary(
        snapshot=CATALOG_SNAPSHOT,
        n_projects=len(CATALOG_PROJECTS),
        n_categories=len(CATALOG_CATEGORIES),
        total_stars=sum(p[2] for p in CATALOG_PROJECTS),
        biggest_category=biggest.title,
        licenses=tuple(licenses.most_common(6)),
    )


def coverage_table() -> list[CoverageEntry]:
    """The category-by-category audit, in catalogue order.

    Examples
    --------
    >>> table = coverage_table()
    >>> len(table)
    35
    >>> native = [e for e in table if e.status == "native"]
    >>> len(native) >= 12
    True
    """
    return list(CATEGORY_COVERAGE)
