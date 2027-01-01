"""Feature ranking, selection and variance filtering (the r468 split).

The selection half of :mod:`pharmaml.chem.features` -- ``rank_features``,
``select_top_features``, ``selection_metadata``,
``recalculate_selected_features``, ``filter_low_variance`` with their
private model/importance helpers, plus ``FeatureSelection`` and
``family_of_column`` -- moved VERBATIM when ``features`` split along its
compute/selection seam; the hub re-exports the public surface so every
caller and the module ``__all__`` keep resolving identically.

One seam was trued openly (the ``cli_commands_ml`` lazy-import
precedent): ``recalculate_selected_features`` lazily imports
``compute_feature_frame`` and ``_as_smiles_list`` from the hub -- the
single family-to-hub runtime dependency; the hub-side annotations
(``FeatureConfig``, ``FeatureReport``) ride ``TYPE_CHECKING`` so no
import cycle exists.
"""
from __future__ import annotations

from collections.abc import Callable, Iterable, Mapping, Sequence
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any

import numpy as np
import pandas as pd

from pharmaml.chem._feature_vocab import (
    _FINGERPRINT_SIZES,
    _RANK_METHODS,
    _RANK_TASKS,
    FAMILY_PREFIXES,
    FEATURE_FAMILIES,
    MORGAN_RADIUS,
)
from pharmaml.logger import get_logger

if TYPE_CHECKING:
    from pharmaml.chem.features import FeatureConfig, FeatureReport

_LOG = get_logger(__name__)


@dataclass(frozen=True, slots=True)
class FeatureSelection:
    """Result of :func:`select_top_features`.

    Attributes
    ----------
    scores:
        The importance scores the selection was based on (as passed in).
    selected:
        Selected column names in rank order -- highest score first, ties
        broken by frame column order.
    family_counts:
        How many selected columns come from each family, in canonical
        :data:`FEATURE_FAMILIES` order (families with no selected column
        are omitted).
    method:
        Label for the ranking method that produced ``scores`` (recorded
        as given, e.g. ``"random_forest"`` or a caller-combined label).
    """

    scores: pd.Series
    selected: list[str]
    family_counts: dict[str, int]
    method: str


def family_of_column(column: str) -> str:
    """Return the feature family a frame column belongs to.

    The inverse of :data:`FAMILY_PREFIXES`: ``"desc_exactmw"`` ->
    ``"descriptors"``, ``"ecfp_bit_17"`` -> ``"ecfp"``.

    Parameters
    ----------
    column:
        Column name of a :func:`compute_feature_frame` frame.

    Returns
    -------
    str
        The family name (one of :data:`FEATURE_FAMILIES`).

    Raises
    ------
    ValueError
        If the column does not start with any known family prefix (a
        ``SMILES`` or ``Target`` column, a typo, an empty string).

    Examples
    --------
    >>> family_of_column("apc_bit_2047")
    'atompair_count'
    """
    for family in FEATURE_FAMILIES:
        if column.startswith(FAMILY_PREFIXES[family]):
            return family
    raise ValueError(
        f"unknown feature-column prefix in {column!r}; columns must start with "
        "one of: "
        + ", ".join(FAMILY_PREFIXES[family] for family in FEATURE_FAMILIES)
    )


def _cfg_radius(config: FeatureConfig | None) -> int:
    """The effective Morgan radius (config override or the MORGAN default).

    NOTE: only the plain Morgan families use this default; ``ecfp3``
    keeps its own historical :data:`ECFP3_RADIUS` when no config rides.
    """
    return int(config.morgan_radius) if config is not None else MORGAN_RADIUS


def _lightgbm_estimators() -> tuple[Any, Any] | None:
    """Return ``(LGBMClassifier, LGBMRegressor)`` or None when lightgbm is absent.

    Imported lazily on every call: lightgbm is an OPTIONAL dependency and
    must never appear on this module's import path (a ``None`` in
    ``sys.modules`` from a test monkeypatch also lands here).
    """
    try:
        from lightgbm import LGBMClassifier, LGBMRegressor
    except ImportError:
        return None
    return LGBMClassifier, LGBMRegressor


def _random_forest_model(task: str, random_state: int) -> Any:
    """Instantiate the random-forest estimator for ``task`` (lazy sklearn)."""
    from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor

    estimator_class = (
        RandomForestClassifier if task == "classification" else RandomForestRegressor
    )
    return estimator_class(n_estimators=200, random_state=random_state)


def _lightgbm_model(task: str, random_state: int) -> Any | None:
    """Instantiate the LightGBM estimator for ``task`` or None if missing."""
    estimators = _lightgbm_estimators()
    if estimators is None:
        return None
    classifier, regressor = estimators
    estimator_class = classifier if task == "classification" else regressor
    return estimator_class(n_estimators=200, random_state=random_state, verbosity=-1)


def _validated_target(
    frame: pd.DataFrame, target: Sequence[float] | None
) -> pd.Series | None:
    """Materialise ``target`` and guard length/NaN/inf BEFORE any model fit."""
    if target is None:
        return None
    y_series = pd.Series(list(target))
    if len(y_series) != len(frame):
        raise ValueError(
            f"target length {len(y_series)} does not match frame length {len(frame)}"
        )
    if bool(y_series.isna().any()):
        raise ValueError(
            "target contains NaN/None values -- clean or drop them before ranking"
        )
    numeric = pd.to_numeric(y_series, errors="coerce")
    if bool(np.isinf(numeric.to_numpy(dtype=float)).any()):
        raise ValueError("target contains non-finite values (+/-inf)")
    return y_series


def _infer_task(y_series: pd.Series) -> str:
    """classification iff the target is non-numeric or has <= 2 unique values."""
    numeric = pd.to_numeric(y_series, errors="coerce")
    non_numeric = bool((numeric.isna() & y_series.notna()).any())
    if non_numeric or int(y_series.nunique()) <= 2:
        return "classification"
    return "regression"


def _model_importances(
    frame: pd.DataFrame,
    y_series: pd.Series,
    *,
    method: str,
    task: str,
    random_state: int,
) -> pd.Series:
    """Fit the chosen estimator and return its per-column importances."""
    x_matrix = frame.fillna(0).astype(float).to_numpy()
    y_values = y_series.to_numpy()
    model: Any
    if method == "lightgbm":
        model = _lightgbm_model(task, random_state)
        if model is None:
            _LOG.info(
                "lightgbm is not installed -- falling back to random_forest ranking"
            )
            model = _random_forest_model(task, random_state)
    else:
        model = _random_forest_model(task, random_state)
    model.fit(x_matrix, y_values)
    importances = np.asarray(model.feature_importances_, dtype=float)
    return pd.Series(importances, index=frame.columns)


def _descending(scores: pd.Series) -> pd.Series:
    """Order a score series descending; ties keep their original position."""
    order = sorted(
        range(len(scores)),
        key=lambda position: (-float(scores.iloc[position]), position),
    )
    return scores.iloc[order]


def rank_features(
    frame: pd.DataFrame,
    target: Sequence[float] | None = None,
    *,
    method: str = "auto",
    task: str = "auto",
    random_state: int = 42,
) -> pd.Series:
    """Rank feature columns by importance, descending.

    Parameters
    ----------
    frame:
        Feature matrix (e.g. from :func:`compute_feature_frame`, but any
        numeric frame works).  NaNs are filled with 0 before ranking.
    target:
        Optional target values, one per frame row.  String labels (a
        ``Sequence[str]`` at runtime) select the classification task.
        ``None`` selects the variance method.
    method:
        ``'auto'`` (variance when ``target`` is None, lightgbm when
        importable, random forest otherwise), ``'variance'``,
        ``'random_forest'`` or ``'lightgbm'``.
    task:
        ``'auto'`` (classification iff the target is non-numeric or has
        <= 2 unique values), ``'classification'`` or ``'regression'``.
        Only used by the model-based methods.
    random_state:
        Seed for the model-based methods (deterministic rankings).

    Returns
    -------
    pandas.Series
        One importance per column of ``frame``, sorted descending, index
        = ``frame.columns`` (ties keep frame column order).  Variance
        scores are ``X.var(axis=0)`` over ``frame.fillna(0)`` (constant
        columns score exactly 0.0); model scores are the fitted
        estimator's ``feature_importances_``.

    Raises
    ------
    ValueError
        If ``method``/``task`` is unknown; if ``target`` is given but its
        length differs from ``frame``; or if ``target`` contains NaN,
        None or +/-inf (guarded BEFORE any model is fitted).  A
        model-based ``method`` with ``target=None`` also raises.

    Notes
    -----
    LightGBM is strictly optional: ``method='lightgbm'`` (explicitly or
    via ``'auto'``) falls back to ``'random_forest'`` -- with an info log
    line -- whenever ``import lightgbm`` fails, so the function never
    raises over a missing optional dependency.  scikit-learn is imported
    inside this call chain, keeping the module import path at
    rdkit + numpy + pandas.
    """
    if method not in _RANK_METHODS:
        raise ValueError(
            f"unknown ranking method {method!r}; valid methods: "
            + ", ".join(_RANK_METHODS)
        )
    if task not in _RANK_TASKS:
        raise ValueError(
            f"unknown task {task!r}; valid tasks: " + ", ".join(_RANK_TASKS)
        )

    y_series = _validated_target(frame, target)

    if method == "auto":
        if target is None:
            method = "variance"
        elif _lightgbm_estimators() is not None:
            method = "lightgbm"
        else:
            method = "random_forest"

    if method == "variance":
        scores = frame.fillna(0).astype(float).var(axis=0)
    else:
        if y_series is None:
            raise ValueError(
                f"method={method!r} requires a target -- pass target=... or use "
                "method='variance'"
            )
        resolved_task = task if task != "auto" else _infer_task(y_series)
        scores = _model_importances(
            frame, y_series, method=method, task=resolved_task, random_state=random_state
        )
    return _descending(scores)


def select_top_features(
    frame: pd.DataFrame,
    scores: pd.Series,
    k: int,
    *,
    median_prefilter: bool = True,
    method: str = "",
) -> FeatureSelection:
    """Select the top-K features with the rar's two-layer strategy.

    Parameters
    ----------
    frame:
        Feature matrix whose columns carry family prefixes (columns from
        :func:`compute_feature_frame`; every column must map through
        :func:`family_of_column`).
    scores:
        Importance scores, e.g. the output of :func:`rank_features`.  Its
        index must equal ``frame.columns`` exactly.
    k:
        Number of features to keep.  Must be a positive integer; ``k``
        greater than or equal to the candidate count returns ALL
        candidates in score order.
    median_prefilter:
        Layer 1 (on by default): within EACH family present in the frame,
        keep only the columns scoring >= that family's median -- the
        rar's per-family ``SelectFromModel(threshold='median')``.  With
        ``False``, every column is a candidate for layer 2.
    method:
        Label recorded verbatim on the returned :class:`FeatureSelection`
        (e.g. the ranking method name); not used for computation.

    Returns
    -------
    FeatureSelection
        The scores as passed in, the selected columns in rank order
        (layer-2 top-K with stable tie-break on frame column order), the
        per-family counts of the selected columns (canonical family
        order), and the ``method`` label.

    Raises
    ------
    ValueError
        If ``scores.index`` differs from ``frame.columns`` (set OR
        order), ``k`` is not an integer (bools rejected) or is <= 0, or a
        column does not carry a known family prefix.

    Notes
    -----
    Both layers are score-order driven and deterministic: given the same
    ``scores`` and column order, the same features are selected.  A
    single-column family always survives layer 1 (its median is its own
    score).
    """
    columns = list(frame.columns)
    score_index = list(scores.index)
    if score_index != columns:
        for position, (label, column) in enumerate(zip(score_index, columns)):
            if label != column:
                raise ValueError(
                    "scores.index must equal frame.columns exactly; mismatch at "
                    f"position {position}: {label!r} != {column!r}"
                )
        raise ValueError(
            "scores.index must equal frame.columns exactly; got "
            f"{len(score_index)} scores for {len(columns)} columns"
        )
    if isinstance(k, bool) or not isinstance(k, (int, np.integer)):
        # ValueError (not TypeError) by contract: k edges must raise ValueError.
        raise ValueError(f"k must be an integer, got {k!r}")  # noqa: TRY004
    k = int(k)
    if k <= 0:
        raise ValueError(f"k must be > 0, got {k}")

    column_families = [family_of_column(column) for column in columns]
    position_of = {column: position for position, column in enumerate(columns)}

    candidates = columns
    if median_prefilter:
        family_positions: dict[str, list[int]] = {}
        for position, family in enumerate(column_families):
            family_positions.setdefault(family, []).append(position)
        kept: list[int] = []
        for positions in family_positions.values():
            median = float(np.median([float(scores.iloc[p]) for p in positions]))
            kept.extend(p for p in positions if float(scores.iloc[p]) >= median)
        candidates = [columns[position] for position in sorted(kept)]

    ordered = sorted(
        candidates,
        key=lambda column: (-float(scores.iloc[position_of[column]]), position_of[column]),
    )
    selected = ordered[: min(k, len(ordered))]

    tallies: dict[str, int] = {}
    for family in (family_of_column(column) for column in selected):
        tallies[family] = tallies.get(family, 0) + 1
    family_counts = {
        family: tallies[family] for family in FEATURE_FAMILIES if family in tallies
    }
    return FeatureSelection(
        scores=scores.copy(),
        selected=selected,
        family_counts=family_counts,
        method=method,
    )


def selection_metadata(
    selection: FeatureSelection,
    report: FeatureReport,
    *,
    k: int,
    families: Iterable[str] | None = None,
) -> dict[str, Any]:
    """Build the JSON-ready metadata dict for a feature-selection run.

    Parameters
    ----------
    selection:
        The :class:`FeatureSelection` produced by
        :func:`select_top_features`.
    report:
        The :class:`FeatureReport` produced alongside the feature frame.
    k:
        The K that was requested (recorded verbatim as ``k_requested``).
    families:
        Optional iterable restricting the ``fingerprint_sizes`` entry to
        the named families (e.g. the families a GUI user ticked).  When
        ``None``, the families recorded in ``report.families`` are used.
        ``families_computed`` always mirrors ``report.families``.

    Returns
    -------
    dict
        Keys: ``selected_features`` (rank order), ``descriptor_names``
        (selected ``desc_`` columns with the prefix stripped),
        ``fingerprint_sizes`` (family -> bit length for the seventeen
        fingerprint families in scope), ``family_counts``,
        ``families_computed``, ``k_requested``, ``method``,
        ``n_molecules``, ``dropped`` (``[row, smiles]`` lists) and
        ``total_features``.  Every value is a plain Python type, so
        ``json.dumps`` works without a ``default=`` hook.

    Raises
    ------
    ValueError
        If ``families`` is a bare string (a common call-site typo that
        would otherwise silently filter by single letters).
    """
    if isinstance(families, str):
        # ValueError (not TypeError): consistent with compute_feature_frame.
        raise ValueError(  # noqa: TRY004 — consistent module error currency
            "families must be an iterable of family names, not a single string; "
            f"got {families!r}"
        )
    computed = set(families) if families is not None else set(report.families)
    descriptor_prefix = FAMILY_PREFIXES["descriptors"]
    return {
        "selected_features": list(selection.selected),
        "descriptor_names": [
            column[len(descriptor_prefix):]
            for column in selection.selected
            if column.startswith(descriptor_prefix)
        ],
        "fingerprint_sizes": {
            family: bits
            for family, bits in _FINGERPRINT_SIZES.items()
            if family in computed
        },
        "family_counts": dict(selection.family_counts),
        "families_computed": dict(report.families),
        "k_requested": int(k),
        "method": selection.method,
        "n_molecules": int(report.n_valid),
        "dropped": [[int(row), str(smi)] for row, smi in report.dropped],
        "total_features": int(report.total_columns),
    }


def recalculate_selected_features(
    smiles: Sequence[str],
    metadata: Mapping[str, Any],
    *,
    n_jobs: int = 1,
    progress: Callable[..., Any] | None = None,
) -> tuple[pd.DataFrame, FeatureReport]:
    """Recalculate a frozen feature selection for NEW molecules.

    The roundtrip half of :func:`selection_metadata`: the metadata dict
    a selection run saved (``selected_features`` in rank order, the
    family ledger, the fingerprint sizes) is replayed against a fresh
    SMILES batch -- only the families the selected columns actually
    need are computed, and the result carries exactly the recorded
    columns, in the recorded rank order.  This is the QSAR workflow's
    "apply the frozen feature set" step: train once, select once, then
    recompute the SAME features for every new screening batch without
    re-running the ranking.

    Parameters
    ----------
    smiles:
        SMILES strings for the new batch (a DataFrame column works
        directly).  A bare string is rejected -- wrap it in a list.
    metadata:
        The dict produced by :func:`selection_metadata` (a mapping of
        the same shape; ``json.load`` of a saved file works directly).
        Only ``selected_features`` is required; the ledger keys
        (``fingerprint_sizes``, ``families_computed``) are cross-checked
        for consistency when present, so a stale metadata file from a
        different build fails loudly instead of silently recomputing a
        drifted vocabulary.
    n_jobs:
        Worker count passed through to :func:`compute_feature_frame`.
    progress:
        Optional ``progress(done, total, note)`` callback passed
        through to :func:`compute_feature_frame` -- including the
        (round 205) cooperative-stop contract: returning ``False``
        halts the replay at a batch boundary with
        :class:`~pharmaml.exceptions.JobCancelled`.

    Returns
    -------
    tuple
        ``(frame, report)``.  ``frame`` has one row per molecule that
        parsed AND computed cleanly (indexed by original input row
        position, name ``"original_index"``) and one column per
        recorded feature, in the metadata's rank order.  ``report`` is
        the :class:`FeatureReport` of the underlying computation -- its
        ``families`` ledger covers every family the selected columns
        needed (NOT the original run's full family set), and its
        ``dropped`` pairs carry the new batch's failures.

    Raises
    ------
    ValueError
        If ``smiles`` is a bare string; ``metadata`` is not a mapping;
        ``selected_features`` is missing, empty or holds duplicates;
        a recorded column has an unknown prefix; the metadata's
        ``fingerprint_sizes`` or ``families_computed`` entries
        contradict this build; or a recorded column does not exist in
        the recomputed frame (a descriptor property this RDKit no
        longer offers -- the honest stale-metadata stop).

    Examples
    --------
    A selection roundtrip: compute, select, record, then recalculate
    the recorded columns for a different molecule set:

    >>> from pharmaml.chem.features import (
    ...     compute_feature_frame, rank_features, select_top_features,
    ... )
    >>> frame, report = compute_feature_frame(
    ...     ["CCO", "CCC", "CCN"], families=("ecfp", "descriptors"))
    >>> scores = rank_features(frame, None, method="variance")
    >>> selection = select_top_features(
    ...     frame, scores.reindex(frame.columns), 5)
    >>> meta = selection_metadata(selection, report, k=5)
    >>> new_frame, new_report = recalculate_selected_features(
    ...     ["CCO", "c1ccccc1"], meta)
    >>> list(new_frame.columns) == meta["selected_features"]
    True
    >>> len(new_report.smiles), new_report.dropped
    (2, [])

    Empty metadata cannot be replayed:

    >>> recalculate_selected_features(["CCO"], {"selected_features": []})
    Traceback (most recent call last):
    ...
    ValueError: metadata carries no selected_features -- recompute a selection with compute_feature_frame + select_top_features first

    A fingerprint-size contradiction is the loud stale-metadata stop:

    >>> recalculate_selected_features(
    ...     ["CCO"], {"selected_features": ["ecfp_bit_17"],
    ...               "fingerprint_sizes": {"ecfp": 1024}})
    Traceback (most recent call last):
    ...
    ValueError: metadata's fingerprint_sizes['ecfp'] says 1024 bits, but this build computes 2048 -- the metadata comes from a different toolkit version; re-select and re-save it
    """
    # the r468 trued seam (the cli_commands_ml lazy-import precedent): the
    # only family->hub runtime dependency.
    from pharmaml.chem.features import _as_smiles_list, compute_feature_frame
    smiles_list = _as_smiles_list(smiles, "smiles")
    if not isinstance(metadata, Mapping):
        raise ValueError(  # noqa: TRY004 — the contract pins ValueError
            f"metadata must be a mapping (the dict selection_metadata "
            f"returns, or json.load of a saved file), not {type(metadata).__name__}"
        )
    selected_raw = metadata.get("selected_features")
    if not isinstance(selected_raw, (list, tuple)) or not selected_raw:
        raise ValueError(
            "metadata carries no selected_features -- recompute a selection "
            "with compute_feature_frame + select_top_features first"
        )
    selected: list[str] = [str(column) for column in selected_raw]
    if len(set(selected)) != len(selected):
        duplicates = sorted(
            {column for column in selected if selected.count(column) > 1}
        )
        raise ValueError(
            f"metadata's selected_features holds duplicates: {duplicates}; "
            "a rank order cannot repeat a column -- the file is corrupt"
        )
    if any(not column.strip() for column in selected):
        raise ValueError(
            "metadata's selected_features holds an empty column name -- "
            "the file is corrupt"
        )

    # which families do the recorded columns need?  (family_of_column
    # raises on an unknown prefix; the error gains the metadata context)
    needed: list[str] = []
    for column in selected:
        try:
            family = family_of_column(column)
        except ValueError as exc:
            raise ValueError(
                f"metadata's selected_features names {column!r}, which is "
                f"not a column this module can compute: {exc}"
            ) from exc
        if family not in needed:
            needed.append(family)

    # cross-check the ledger keys the metadata itself carries -- a
    # stale file from a different build must fail LOUDLY here, not
    # silently recompute a drifted vocabulary.
    recorded_sizes = metadata.get("fingerprint_sizes")
    if isinstance(recorded_sizes, Mapping):
        for family, recorded_bits in recorded_sizes.items():
            if family in _FINGERPRINT_SIZES and int(recorded_bits) != _FINGERPRINT_SIZES[family]:
                raise ValueError(
                    f"metadata's fingerprint_sizes[{family!r}] says "
                    f"{recorded_bits} bits, but this build computes "
                    f"{_FINGERPRINT_SIZES[family]} -- the metadata comes from "
                    "a different toolkit version; re-select and re-save it"
                )
    recorded_families = metadata.get("families_computed")
    if isinstance(recorded_families, Mapping):
        for family in needed:
            if family not in recorded_families:
                raise ValueError(
                    f"metadata's families_computed has no {family!r} entry, "
                    f"yet selected_features names its columns -- the file is "
                    "internally inconsistent"
                )

    # compute only the needed families, in the canonical order
    families = [family for family in FEATURE_FAMILIES if family in needed]
    frame, report = compute_feature_frame(
        smiles_list, families=families, n_jobs=n_jobs, progress=progress
    )

    # restrict to the recorded columns in the recorded rank order; a
    # column that vanished (an RDKit property this build dropped) is
    # the honest stop, not a silent NaN column.
    missing = [column for column in selected if column not in frame.columns]
    if missing:
        preview = ", ".join(missing[:5]) + (" ..." if len(missing) > 5 else "")
        raise ValueError(
            f"{len(missing)} recorded features no longer exist in this "
            f"build's frame ({preview}); the metadata predates a "
            "vocabulary change -- re-select and re-save it"
        )
    return frame.loc[:, selected], report


@dataclass(frozen=True, slots=True)
class VarianceFilterResult:
    """Result of :func:`filter_low_variance`.

    Attributes
    ----------
    frame:
        The filtered frame — kept columns only, original column order
        and original rows untouched (a view-by-copy of the input's
        surviving columns).
    kept:
        Kept column names, in frame order.
    dropped:
        Cut column name -> the variance that got it cut (every entry
        is strictly below ``threshold``, or NaN for an inf-poisoned
        column whose variance is undefined; the record carries its own
        evidence, so an audit never has to recompute).
    threshold:
        The threshold the filter ran with.
    """

    frame: pd.DataFrame
    kept: list[str]
    dropped: dict[str, float]
    threshold: float

    @property
    def n_kept(self) -> int:
        """Number of columns that survived the filter."""
        return len(self.kept)

    @property
    def n_dropped(self) -> int:
        """Number of columns the filter cut."""
        return len(self.dropped)

    def as_dict(self) -> dict[str, Any]:
        """JSON-ready view (the frame itself is not embedded)."""
        return {
            "n_kept": self.n_kept,
            "n_dropped": self.n_dropped,
            "kept": list(self.kept),
            "dropped": dict(self.dropped),
            "threshold": float(self.threshold),
        }

    def __str__(self) -> str:  # pragma: no cover - presentation only
        return (
            f"variance filter (threshold {self.threshold:g}): kept "
            f"{self.n_kept}, dropped {self.n_dropped}"
        )


def filter_low_variance(
    frame: pd.DataFrame,
    *,
    threshold: float = 0.01,
) -> VarianceFilterResult:
    """Cut feature columns whose variance is below ``threshold``.

    The variance-threshold step of the ``xxx.ipynb`` filtering cell
    (``VarianceThreshold(threshold=0.01)`` there, ``D2.py``'s audit GAP
    6 here): a column that never moves cannot separate actives from
    inactives, and a 27k-column frame ships hundreds of them.  The
    companion of :func:`rank_features` — that function RANKS by
    variance, this one CUTS by it, with the same variance definition
    (``frame.fillna(0).var(axis=0)``) so a ranker's scores and this
    filter's verdicts always agree.

    Parameters
    ----------
    frame:
        Feature matrix (e.g. from :func:`compute_feature_frame`).
        Non-numeric columns are NOT filtered — they pass through
        untouched with a warning (a ``SMILES``/target column riding
        along survives, the ``clean_numeric_frame`` precedent).
    threshold:
        Inclusive-exclusive cut: a column is dropped when its variance
        is STRICTLY below ``threshold`` (a variance exactly equal to
        the threshold survives, mirroring sklearn's
        ``VarianceThreshold`` semantics).  Default ``0.01``, the
        notebook's value.  Must be a real number, finite and >= 0
        (bools and numeric strings are rejected at the door -- the
        house guard family; ``float(True)`` is ``1.0`` and
        ``float('0.01')`` is ``0.01``, but neither is an honest
        threshold, 100x-153).

    Returns
    -------
    VarianceFilterResult
        The kept-column frame plus the dropped-column ledger.

    Raises
    ------
    ValueError
        If ``frame`` is not a DataFrame, has fewer than two rows
        (variance is undefined for one), or ``threshold`` is not a
        real number, is negative, or is non-finite.

    Notes
    -----
    Scope honesty: the SAME notebook cell also dropped columns with
    >30% missing values and Pearson-collinear pairs (r > 0.98) — those
    are separate concerns and stay out of this function; the missing
    fraction is a :func:`~pharmaml.ml.preprocessing.clean_numeric_frame`
    -side decision and collinearity needs the pairwise matrix.  NaN
    cells are filled with 0 BEFORE the variance is computed (the
    :func:`rank_features` convention, so the two functions can never
    disagree about a column).

    Undefined variance (100x-153): after the ``fillna(0)`` convention
    a NaN variance can only arise from inf/-inf cells — a poisoned
    column every downstream estimator in this toolkit rejects with a
    typed error.  Such columns are CUT (never silently passed) and
    ledgered as NaN — the same ``undefined`` verdict
    :func:`rank_features` already reports for them, so the twin
    functions stay in agreement.

    Examples
    --------
    >>> import pandas as pd
    >>> frame = pd.DataFrame({
    ...     "moves": [1.0, 2.0, 3.0, 4.0],       # var 1.6667
    ...     "flat": [7.0, 7.0, 7.0, 7.0],        # var 0.0
    ...     "tiny": [1.0, 1.0, 1.0, 1.005],      # var ~0.000006
    ... })
    >>> result = filter_low_variance(frame)
    >>> result.kept, list(result.dropped)
    (['moves'], ['flat', 'tiny'])
    >>> round(result.dropped["flat"], 6)
    0.0
    >>> poisoned = pd.DataFrame({
    ...     "moves": [1.0, 2.0, 3.0, 4.0],
    ...     "bad": [float("inf"), 1.0, 2.0, 3.0],
    ... })
    >>> presult = filter_low_variance(poisoned)
    >>> presult.kept, list(presult.dropped)
    (['moves'], ['bad'])
    >>> import math
    >>> math.isnan(presult.dropped["bad"])  # undefined, never silently kept
    True
    """
    if not isinstance(frame, pd.DataFrame):
        raise ValueError(  # noqa: TRY004 — consistent module error currency
            f"frame must be a pandas.DataFrame, got {type(frame).__name__}"
        )
    if isinstance(threshold, bool) or not isinstance(
        threshold, (int, float, np.integer, np.floating)
    ):
        # (100x-153) the type guard must fire BEFORE float() coerces:
        # float(True) is 1.0 and float('0.01') is 0.01, and the house
        # guard family (interpret's radius/bit, viz's top_n) never lets
        # a non-number through the door.
        raise ValueError(  # noqa: TRY004 — consistent module error currency
            f"threshold must be a real number >= 0, got {threshold!r}"
        )
    threshold = float(threshold)
    if not np.isfinite(threshold) or threshold < 0.0:
        raise ValueError(
            f"threshold must be a finite number >= 0, got {threshold!r}"
        )
    if len(frame) < 2:
        raise ValueError(
            f"variance needs at least 2 rows, got {len(frame)} — a "
            "single-row frame is constant by construction"
        )

    numeric_columns = [
        column
        for column in frame.columns
        if pd.api.types.is_numeric_dtype(frame[column])
    ]
    non_numeric = [
        column for column in frame.columns if column not in numeric_columns
    ]
    if non_numeric:
        _LOG.warning(
            "filter_low_variance: %d non-numeric column(s) pass through "
            "unfiltered: %s",
            len(non_numeric),
            non_numeric[:10],
        )
    if not numeric_columns:
        # Nothing to filter -- the honest result keeps everything
        # (there is no variance to cut on); the caller sees the same
        # frame back with an empty dropped ledger.
        return VarianceFilterResult(
            frame=frame.copy(), kept=list(frame.columns), dropped={}, threshold=threshold
        )

    variances = frame.loc[:, numeric_columns].fillna(0).astype(float).var(axis=0)
    # (100x-153) an UNDEFINED variance (NaN after the fillna(0)
    # convention — finite NaN cells became 0, so this is inf/-inf
    # poison) is CUT, never silently passed: every downstream
    # estimator in the toolkit rejects non-finite inputs with a typed
    # error, and rank_features already reports the same column as
    # NaN.  The ledger entry is NaN (undefined), the warning names
    # the poison.
    undefined = [
        column
        for column in numeric_columns
        if not np.isfinite(float(variances[column]))
    ]
    undefined_set = set(undefined)
    if undefined:
        _LOG.warning(
            "filter_low_variance: %d column(s) carry inf/-inf cells "
            "(undefined variance) -- cut: %s",
            len(undefined),
            undefined[:10],
        )
    kept_numeric = [
        column
        for column in numeric_columns
        if column not in undefined_set
        and not (float(variances[column]) < threshold)
    ]
    dropped: dict[str, float] = {}
    for column in numeric_columns:
        if column in undefined_set:
            dropped[column] = float("nan")
        elif float(variances[column]) < threshold:
            dropped[column] = float(variances[column])
    # A column survives when it is non-numeric (passes through
    # untouched, the warned-about carrier columns) OR numeric with a
    # variance at/above the threshold — frame order preserved.
    kept_set = set(kept_numeric)
    ordered = [
        column
        for column in frame.columns
        if column in kept_set
        or not pd.api.types.is_numeric_dtype(frame[column])
    ]
    return VarianceFilterResult(
        frame=frame.loc[:, ordered].copy(),
        kept=ordered,
        dropped=dropped,
        threshold=threshold,
    )
