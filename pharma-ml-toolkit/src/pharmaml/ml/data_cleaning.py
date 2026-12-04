"""Auditable data cleaning with dry-run, provenance and undo (part25
Phase 14).

:mod:`pharmaml.ml.preprocessing` ships the *numeric* QSAR prelude
(impute -> scale inside a Pipeline, IQR outlier fences).  What it does
not give -- and what a regulated data workflow demands -- is an
**audit trail**: which rows changed, which were dropped, why, what the
operation learned from the data, and how to undo a step without ever
touching the raw source.  This module is that trail, as code:

* **Nine operations over the eight required kinds** --
  :class:`RenameOp`, :class:`DuplicatesOp`, :class:`RangeOp`,
  :class:`MissingOp`, :class:`OutlierOp`, :class:`RecodeOp`,
  :class:`ReverseCodeOp`, :class:`DummyOp`, :class:`ScaleOp`
  (reverse/recode is one kind with two forms; score scaling rides
  :class:`ScaleOp`).
* **Never mutate the raw source.**  Every application returns a NEW
  frame; the caller's raw data is preserved by contract, so *undo* is
  a deterministic replay of the chain minus its tail
  (:func:`undo_cleaning`) -- never a destructive inverse.
* **Preview/dry-run first.**  ``apply_cleaning(df, ops, dry_run=True)``
  computes the FULL report (changed rows, dropped rows, per-row
  reasons, learned parameters) but returns ``frame=None``: the audit
  without the artifact.
* **Leakage discipline.**  The learning operations (median/mean fill,
  dummy categories, z-score/min-max scaling) learn their parameters
  from a **fit frame** -- ``apply_cleaning(df, ops, fit_frame=train)``
  fits on the training fold and applies frozen parameters everywhere
  else.  Fitting on the full provided frame is allowed but RECORDED
  (``fit_scope="provided-frame"``) so the provenance names the choice;
  :func:`fit_cleaning` / :class:`CleaningPlan` freeze the plan once
  and apply it fold-safe to any frame.
* **Derived-dataset registry.**  :class:`DerivedDatasetRegistry`
  registers each produced frame with its source name, its operation
  chain and a content fingerprint, so a derived table can always be
  traced back to the operations (and the raw source) that made it.

Examples
--------
>>> import pandas as pd
>>> from pharmaml.ml.data_cleaning import (
...     RenameOp, DuplicatesOp, apply_cleaning, undo_cleaning)

>>> raw = pd.DataFrame({
...     "cmpd_id": ["A", "A", "B"], "logp": [1.0, 1.0, 3.0],
...     "assay": ["hi", "hi", "lo"],
... })

A rename with preview -- the report names the new columns, the frame
is withheld:

>>> result = apply_cleaning(raw, [RenameOp({"cmpd_id": "compound_id"})],
...                         dry_run=True)
>>> result.frame is None
True
>>> result.reports[0].kind
'rename'
>>> result.reports[0].notes
['renamed: cmpd_id -> compound_id']

The real run returns the derived frame; the raw source never changes:

>>> clean = apply_cleaning(raw, [RenameOp({"cmpd_id": "compound_id"})])
>>> "compound_id" in clean.frame.columns
True
>>> "cmpd_id" in raw.columns          # the raw source is untouched
True

Duplicate removal reports the dropped rows with their keep-source:

>>> dedup = apply_cleaning(raw, [DuplicatesOp(subset=("cmpd_id",))])
>>> dedup.frame.shape[0]
2
>>> dedup.reports[0].dropped_rows
[1]
>>> dedup.reports[0].reasons[1]
"duplicate of row 0 (subset=['cmpd_id'], keep='first')"

Undo is a replay of the chain minus its tail (the raw source kept by
the caller is the replay input):

>>> undone = undo_cleaning(raw, [RenameOp({"cmpd_id": "compound_id"}),
...                              DuplicatesOp(subset=("cmpd_id",))])
>>> undone.frame.shape[0]             # the dedup step removed
3
>>> [r.kind for r in undone.reports]
['rename']
>>> undo_cleaning(raw, [RenameOp({})], steps=2)
Traceback (most recent call last):
...
pharmaml.exceptions.DataValidationError: steps=2 exceeds the operation chain (1 op); undo cannot remove more than it has
"""

from __future__ import annotations

import hashlib
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass, field, replace
from typing import Any

import numpy as np
import pandas as pd

from pharmaml.exceptions import DataValidationError
from pharmaml.logger import get_logger

_LOG = get_logger(__name__)

__all__ = [
    "DERIVED_REGISTRY",
    "CleaningPlan",
    "CleaningResult",
    "DerivedDatasetRecord",
    "DerivedDatasetRegistry",
    "DummyOp",
    "DuplicatesOp",
    "MissingOp",
    "OperationReport",
    "OutlierOp",
    "RangeOp",
    "RecodeOp",
    "RenameOp",
    "ReverseCodeOp",
    "ScaleOp",
    "apply_cleaning",
    "cleaning_op_catalog",
    "fit_cleaning",
    "frame_fingerprint",
    "op_from_dict",
    "register_derived_dataset",
    "undo_cleaning",
]

# ---------------------------------------------------------------------------
# The operation vocabulary
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class RenameOp:
    """Rename columns (the mapping keys must exist; no collisions)."""

    mapping: Mapping[str, str]
    kind: str = "rename"


@dataclass(frozen=True)
class DuplicatesOp:
    """Drop duplicate rows over ``subset`` (None = all columns).

    ``keep`` follows the pandas contract: ``"first"``/``"last"`` keep
    one representative, ``"none"`` drops every member of a duplicate
    group.
    """

    subset: Sequence[str] | None = None
    keep: str = "first"
    kind: str = "duplicates"


@dataclass(frozen=True)
class RangeOp:
    """Enforce a value range on one numeric column.

    ``action="drop"`` removes out-of-range rows (each with its
    reason); ``action="clip"`` keeps the row and clips the value.
    """

    column: str
    minimum: float | None = None
    maximum: float | None = None
    action: str = "drop"
    kind: str = "range"


@dataclass(frozen=True)
class MissingOp:
    """Handle missing values (drop rows or fill).

    ``fill_median``/``fill_mean`` are LEARNING strategies: the
    statistic is computed on the FIT frame (the training fold), never
    on the frame being transformed, unless the caller explicitly lets
    the operation fit on the provided frame (recorded in the
    provenance).
    """

    columns: Sequence[str]
    strategy: str = "drop_rows"
    fill_value: Any = None
    kind: str = "missing"


@dataclass(frozen=True)
class OutlierOp:
    """Flag or drop outliers via IQR fences or z-scores.

    ``action="flag"`` adds a boolean ``<column>_outlier`` column per
    audited column instead of dropping rows.  The fences (quartiles,
    IQR, or mean/std) are learned on the FIT frame.
    """

    columns: Sequence[str]
    method: str = "iqr"
    factor: float = 1.5
    action: str = "drop"
    kind: str = "outliers"


@dataclass(frozen=True)
class RecodeOp:
    """Recode values of one column through an explicit mapping.

    Unmapped values pass through unchanged and are LISTED in the
    report notes (the honest "this mapping did not cover everything").
    """

    column: str
    mapping: Mapping[Any, Any]
    kind: str = "recode"


@dataclass(frozen=True)
class ReverseCodeOp:
    """Reverse-code a bounded numeric column (the Likert flip).

    ``new = low + high - old`` for a declared scale ``[low, high]``;
    values outside the declared scale are a validation error (the
    caller declared the scale, the data must honour it).
    """

    column: str
    scale_low: float
    scale_high: float
    kind: str = "reverse"


@dataclass(frozen=True)
class DummyOp:
    """One-hot (dummy) encode categorical columns.

    LEARNING: the category set is frozen from the FIT frame; a value
    unseen at apply time encodes as all zeros and is reported per row.
    """

    columns: Sequence[str]
    drop_first: bool = False
    kind: str = "dummy"


@dataclass(frozen=True)
class ScaleOp:
    """Scale one numeric score column (z-score, min-max or rank).

    LEARNING: the mean/std (z-score), min/max (min-max) are frozen
    from the FIT frame; rank is computed on the transformed frame
    itself (it is a per-frame ordering, not a learned parameter -- the
    report says so).
    """

    column: str
    method: str = "zscore"
    kind: str = "scale"


#: The kinds that LEARN from data and therefore honour the fit-frame
#: discipline.
LEARNING_KINDS: frozenset[str] = frozenset({"missing", "outliers", "dummy", "scale"})

#: Strategy vocabularies, stated once.
_MISSING_STRATEGIES = frozenset({"drop_rows", "fill_median", "fill_mean", "fill_value"})
_OUTLIER_METHODS = frozenset({"iqr", "zscore"})
_OUTLIER_ACTIONS = frozenset({"drop", "flag"})
_RANGE_ACTIONS = frozenset({"drop", "clip"})
_SCALE_METHODS = frozenset({"zscore", "minmax", "rank"})
_KEEP_POLICIES = frozenset({"first", "last", "none"})


def _require_columns(frame: pd.DataFrame, columns: Iterable[str], op: str) -> None:
    missing = [c for c in columns if c not in frame.columns]
    if missing:
        raise DataValidationError(
            f"{op}: column(s) {missing} not in frame "
            f"({sorted(map(str, frame.columns))})"
        )


def _as_frozen(op: Any) -> Any:
    """Freeze mapping/sequence fields so operations are hashable."""
    if isinstance(op, RenameOp):
        return replace(op, mapping=dict(op.mapping))
    if isinstance(op, RecodeOp):
        return replace(op, mapping=dict(op.mapping))
    if isinstance(op, DuplicatesOp):
        return replace(
            op,
            subset=None if op.subset is None else tuple(op.subset),
        )
    if isinstance(op, (RangeOp, MissingOp, OutlierOp, DummyOp, ScaleOp,
                       ReverseCodeOp)):
        if isinstance(op, (MissingOp, OutlierOp, DummyOp)):
            return replace(op, columns=tuple(op.columns))
        return op
    raise DataValidationError(f"unknown cleaning operation: {op!r}")


# ---------------------------------------------------------------------------
# Reports and results
# ---------------------------------------------------------------------------


@dataclass
class OperationReport:
    """The audit record of one applied operation.

    ``changed_rows``/``dropped_rows``/``reasons`` reference POSITIONAL
    row numbers in the SOURCE frame (0-based), stable across the whole
    chain; ``fit_params`` carries the frozen learned parameters (None
    for non-learning operations).
    """

    kind: str
    params: dict[str, Any] = field(default_factory=dict)
    changed_rows: list[int] = field(default_factory=list)
    dropped_rows: list[int] = field(default_factory=list)
    reasons: dict[int, str] = field(default_factory=dict)
    fit_params: dict[str, Any] | None = None
    notes: list[str] = field(default_factory=list)

    def summary(self) -> dict[str, Any]:
        """The JSON-safe summary (the API/preview surface)."""
        return {
            "kind": self.kind,
            "params": self.params,
            "n_changed": len(self.changed_rows),
            "n_dropped": len(self.dropped_rows),
            "changed_rows": self.changed_rows,
            "dropped_rows": self.dropped_rows,
            "reasons": {str(k): v for k, v in self.reasons.items()},
            "fit_params": self.fit_params,
            "notes": self.notes,
        }


@dataclass
class CleaningResult:
    """The outcome of a cleaning chain over one raw source."""

    source_name: str
    fingerprint: str
    ops: list[Any]
    reports: list[OperationReport]
    frame: pd.DataFrame | None
    fit_scope: str
    dry_run: bool = False

    @property
    def n_dropped(self) -> int:
        """Rows dropped by the chain (any operation)."""
        dropped: set[int] = set()
        for report in self.reports:
            dropped.update(report.dropped_rows)
        return len(dropped)

    @property
    def n_changed(self) -> int:
        """Rows changed by the chain (any operation)."""
        changed: set[int] = set()
        for report in self.reports:
            changed.update(report.changed_rows)
        return len(changed)

    def provenance(self) -> dict[str, Any]:
        """The derived-dataset provenance block."""
        return {
            "source_name": self.source_name,
            "source_fingerprint": self.fingerprint,
            "operations": [r.kind for r in self.reports],
            "n_source_rows": int(self.fingerprint_rows),
            "n_derived_rows": (
                None if self.frame is None else int(self.frame.shape[0])
            ),
            "fit_scope": self.fit_scope,
            "dry_run": self.dry_run,
        }

    # the source row count rides the fingerprint material (see
    # frame_fingerprint); kept as a plain attribute for simplicity
    fingerprint_rows: int = 0


def frame_fingerprint(frame: pd.DataFrame) -> str:
    """A stable content fingerprint (sha256, 16 hex chars).

    Deterministic across processes and pandas sessions: column names,
    shape, and the per-object value hashes.  Two frames with equal
    fingerprints are byte-equal as tables.

    Examples
    --------
    >>> import pandas as pd
    >>> from pharmaml.ml.data_cleaning import frame_fingerprint
    >>> a = pd.DataFrame({"x": [1.0, 2.0]})
    >>> frame_fingerprint(a) == frame_fingerprint(pd.DataFrame({"x": [1.0, 2.0]}))
    True
    >>> frame_fingerprint(a) == frame_fingerprint(pd.DataFrame({"x": [2.0, 1.0]}))
    False
    """
    hasher = hashlib.sha256()
    hasher.update(repr([str(c) for c in frame.columns]).encode())
    hasher.update(str(frame.shape).encode())
    for col in frame.columns:
        series = frame[col]
        hashed = pd.util.hash_pandas_object(series, index=False)
        hasher.update(np.asarray(hashed, dtype=np.uint64).tobytes())
        hasher.update(str(series.dtype).encode())
    return hasher.hexdigest()[:16]


# ---------------------------------------------------------------------------
# The executor
# ---------------------------------------------------------------------------


def _fit_material(fit_frame: pd.DataFrame) -> pd.DataFrame:
    """Reset + validate the fit frame (positional discipline)."""
    return fit_frame.reset_index(drop=True)


def _apply_rename(op: RenameOp, frame: pd.DataFrame,
                  report: OperationReport) -> pd.DataFrame:
    _require_columns(frame, op.mapping.keys(), "rename")
    seen: set[str] = set()
    for old, new in op.mapping.items():
        if old == new:
            raise DataValidationError(f"rename: {old!r} maps to itself")
        if new in seen:
            raise DataValidationError(f"rename: duplicate target {new!r}")
        seen.add(new)
    remaining = [c for c in frame.columns if c not in op.mapping]
    collisions = seen.intersection(remaining)
    if collisions:
        raise DataValidationError(
            f"rename: target(s) {sorted(collisions)} collide with existing columns"
        )
    report.notes = [f"renamed: {old} -> {new}" for old, new in op.mapping.items()]
    report.params = {"mapping": dict(op.mapping)}
    return frame.rename(columns=dict(op.mapping))


def _apply_duplicates(op: DuplicatesOp, frame: pd.DataFrame,
                      positions: np.ndarray,
                      report: OperationReport) -> tuple[pd.DataFrame, np.ndarray]:
    if op.keep not in _KEEP_POLICIES:
        raise DataValidationError(
            f"duplicates: keep must be one of {sorted(_KEEP_POLICIES)}, got {op.keep!r}"
        )
    subset = list(op.subset) if op.subset is not None else None
    if subset is not None:
        _require_columns(frame, subset, "duplicates")
    report.params = {
        "subset": subset if subset is not None else "__all__",
        "keep": op.keep,
    }
    pandas_keep: Any = False if op.keep == "none" else op.keep
    dup_mask = frame.duplicated(subset=subset, keep=pandas_keep).to_numpy()
    group_cols = subset if subset is not None else list(frame.columns)
    if len(frame) > 1 and frame.duplicated(subset=subset, keep=False).any():
        for members in frame.groupby(group_cols, sort=False).groups.values():
            group = list(members)
            if len(group) < 2:
                continue
            if op.keep == "first":
                keeper, dropped_members = group[0], group[1:]
            elif op.keep == "last":
                keeper, dropped_members = group[-1], group[:-1]
            else:  # none: every member drops
                keeper, dropped_members = None, group
            for member in dropped_members:
                src = int(positions[member])
                if keeper is None:
                    report.reasons[src] = (
                        "member of an all-duplicate group "
                        "(keep='none' drops every copy)"
                    )
                else:
                    report.reasons[src] = (
                        f"duplicate of row {int(positions[keeper])} "
                        f"(subset={subset if subset is not None else '__all__'}, "
                        f"keep={op.keep!r})"
                    )
    # the mask walk drives the drop list (pandas treats NaN == NaN as
    # duplicates but groupby drops NaN keys, so the group walk above
    # cannot name them) -- every dropped row gets a reason, an
    # unaudited drop is a broken audit
    for local in np.flatnonzero(dup_mask):
        src = int(positions[local])
        report.dropped_rows.append(src)
        if src not in report.reasons:
            report.reasons[src] = (
                f"duplicate row (subset={subset if subset is not None else '__all__'}, "
                f"keep={op.keep!r})"
            )
    keep_mask = ~dup_mask
    return frame.loc[keep_mask].reset_index(drop=True), positions[keep_mask]


def _apply_range(op: RangeOp, frame: pd.DataFrame, positions: np.ndarray,
                 report: OperationReport) -> tuple[pd.DataFrame, np.ndarray]:
    if op.action not in _RANGE_ACTIONS:
        raise DataValidationError(
            f"range: action must be one of {sorted(_RANGE_ACTIONS)}, got {op.action!r}"
        )
    if op.minimum is None and op.maximum is None:
        raise DataValidationError("range: at least one of minimum/maximum is required")
    _require_columns(frame, [op.column], "range")
    values = pd.to_numeric(frame[op.column], errors="coerce")
    report.params = {
        "column": op.column,
        "minimum": op.minimum,
        "maximum": op.maximum,
        "action": op.action,
    }
    below = (
        values < op.minimum if op.minimum is not None else pd.Series(False, index=values.index)
    )
    above = (
        values > op.maximum if op.maximum is not None else pd.Series(False, index=values.index)
    )
    out_of_range = (below | above).to_numpy()
    out_frame = frame
    out_positions = positions
    if op.action == "drop":
        for local in np.flatnonzero(out_of_range):
            src = int(positions[local])
            val = float(values.iloc[local])
            bound = (
                f"< minimum {op.minimum}" if below.iloc[local]
                else f"> maximum {op.maximum}"
            )
            report.dropped_rows.append(src)
            report.reasons[src] = (
                f"range: {op.column}={val} {bound} (drop)"
            )
        keep_mask = ~out_of_range
        out_frame = frame.loc[keep_mask].reset_index(drop=True)
        out_positions = positions[keep_mask]
    else:  # clip
        for local in np.flatnonzero(out_of_range):
            src = int(positions[local])
            old = float(values.iloc[local])
            if below.iloc[local]:
                assert op.minimum is not None  # below implies a minimum
                new = float(op.minimum)
            else:
                assert op.maximum is not None  # above implies a maximum
                new = float(op.maximum)
            report.changed_rows.append(src)
            report.reasons[src] = f"range: clipped {op.column} {old} -> {new}"
        out_frame = frame.copy()
        out_frame[op.column] = values.clip(lower=op.minimum, upper=op.maximum)
    return out_frame, out_positions


def _learn_missing(op: MissingOp, fit_frame: pd.DataFrame) -> dict[str, Any]:
    learned: dict[str, Any] = {}
    if op.strategy in ("fill_median", "fill_mean"):
        for col in op.columns:
            numeric = pd.to_numeric(fit_frame[col], errors="coerce")
            usable = numeric.dropna()
            if usable.empty:
                raise DataValidationError(
                    f"missing: column {col!r} has no {op.strategy[5:]} on the fit "
                    "frame (all values missing or non-numeric)"
                )
            if op.strategy == "fill_median":
                value = usable.median()
                # a non-empty numeric series always yields a median
                # (the empty case raised above); the None arm only
                # satisfies the pandas stub's Optional return
                assert value is not None
                learned[col] = float(value)
            else:
                mean_value = usable.mean()
                assert mean_value is not None  # the same stub arm
                learned[col] = float(mean_value)
    return learned


def _apply_missing(op: MissingOp, frame: pd.DataFrame, positions: np.ndarray,
                   report: OperationReport, learned: dict[str, Any] | None,
                   ) -> tuple[pd.DataFrame, np.ndarray]:
    if op.strategy not in _MISSING_STRATEGIES:
        raise DataValidationError(
            f"missing: strategy must be one of {sorted(_MISSING_STRATEGIES)}, "
            f"got {op.strategy!r}"
        )
    if op.strategy == "fill_value" and op.fill_value is None:
        raise DataValidationError("missing: fill_value required for strategy='fill_value'")
    if not tuple(op.columns):
        raise DataValidationError("missing: at least one column is required")
    _require_columns(frame, op.columns, "missing")
    report.params = {
        "columns": list(op.columns),
        "strategy": op.strategy,
        "fill_value": op.fill_value,
    }
    if learned:
        report.fit_params = dict(learned)
    out_frame = frame
    out_positions = positions
    if op.strategy == "drop_rows":
        missing_mask = frame[list(op.columns)].isna().any(axis=1).to_numpy()
        for local in np.flatnonzero(missing_mask):
            src = int(positions[local])
            which = [
                c for c in op.columns if pd.isna(frame[c].iloc[local])
            ]
            report.dropped_rows.append(src)
            report.reasons[src] = f"missing: null in {which}"
        keep_mask = ~missing_mask
        out_frame = frame.loc[keep_mask].reset_index(drop=True)
        out_positions = positions[keep_mask]
    else:
        out_frame = frame.copy()
        for col in op.columns:
            null_mask = out_frame[col].isna().to_numpy()
            if op.strategy in ("fill_median", "fill_mean"):
                fill = learned[col] if learned else float(
                    pd.to_numeric(out_frame[col], errors="coerce").median()
                )
                label = f"{op.strategy[5:]} {fill} (fit frame)"
            else:
                fill = op.fill_value
                label = f"constant {fill!r}"
            for local in np.flatnonzero(null_mask):
                src = int(positions[local])
                report.changed_rows.append(src)
                report.reasons[src] = f"missing: filled {col} with {label}"
            out_frame[col] = out_frame[col].fillna(fill)
    return out_frame, out_positions


def _learn_outliers(op: OutlierOp, fit_frame: pd.DataFrame) -> dict[str, Any]:
    learned: dict[str, Any] = {}
    for col in op.columns:
        numeric = pd.to_numeric(fit_frame[col], errors="coerce").dropna()
        if op.method == "iqr":
            q1 = float(numeric.quantile(0.25))
            q3 = float(numeric.quantile(0.75))
            iqr = q3 - q1
            learned[col] = {
                "q1": q1, "q3": q3,
                "low": q1 - op.factor * iqr, "high": q3 + op.factor * iqr,
            }
        else:
            mean = float(numeric.mean())
            std = float(numeric.std())
            learned[col] = {"mean": mean, "std": std}
    return learned


def _apply_outliers(op: OutlierOp, frame: pd.DataFrame, positions: np.ndarray,
                    report: OperationReport, learned: dict[str, Any] | None,
                    ) -> tuple[pd.DataFrame, np.ndarray]:
    if op.method not in _OUTLIER_METHODS:
        raise DataValidationError(
            f"outliers: method must be one of {sorted(_OUTLIER_METHODS)}, got {op.method!r}"
        )
    if op.action not in _OUTLIER_ACTIONS:
        raise DataValidationError(
            f"outliers: action must be one of {sorted(_OUTLIER_ACTIONS)}, got {op.action!r}"
        )
    if op.factor <= 0 or not np.isfinite(op.factor):
        raise DataValidationError(
            f"outliers: factor must be finite and > 0, got {op.factor}"
        )
    if not tuple(op.columns):
        raise DataValidationError("outliers: at least one column is required")
    _require_columns(frame, op.columns, "outliers")
    report.params = {
        "columns": list(op.columns),
        "method": op.method,
        "factor": op.factor,
        "action": op.action,
    }
    if learned:
        report.fit_params = learned
    out_frame = frame
    out_positions = positions
    flagged_local = np.zeros(len(frame), dtype=bool)
    for col in op.columns:
        numeric = pd.to_numeric(frame[col], errors="coerce")
        if op.method == "iqr":
            stats = learned[col] if learned else None
            if stats is None:
                q1 = float(numeric.quantile(0.25))
                q3 = float(numeric.quantile(0.75))
                iqr = q3 - q1
                low, high = q1 - op.factor * iqr, q3 + op.factor * iqr
            else:
                low, high = stats["low"], stats["high"]
            mask = ((numeric < low) | (numeric > high)).to_numpy()
            fence = f"fences [{low:.6g}, {high:.6g}]"
        else:
            stats = learned[col] if learned else None
            if stats is None:
                mean, std = float(numeric.mean()), float(numeric.std())
            else:
                mean, std = stats["mean"], stats["std"]
            if std == 0:
                mask = np.zeros(len(frame), dtype=bool)
            else:
                z = (numeric - mean) / std
                mask = (z.abs() > op.factor).to_numpy()
            fence = f"|z| > {op.factor} (mean {mean:.6g}, sd {std:.6g})"
        flagged_local |= mask
        for local in np.flatnonzero(mask):
            src = int(positions[local])
            val = float(numeric.iloc[local])
            report.reasons.setdefault(
                src,
                f"outliers: {col}={val} outside {fence} ({op.action})",
            )
        if op.action == "flag":
            out_frame = out_frame.copy()
            out_frame[f"{col}_outlier"] = mask
    if op.action == "drop":
        for local in np.flatnonzero(flagged_local):
            report.dropped_rows.append(int(positions[local]))
        keep_mask = ~flagged_local
        out_frame = frame.loc[keep_mask].reset_index(drop=True)
        out_positions = positions[keep_mask]
    else:
        for local in np.flatnonzero(flagged_local):
            report.changed_rows.append(int(positions[local]))
    return out_frame, out_positions


def _apply_recode(op: RecodeOp, frame: pd.DataFrame, positions: np.ndarray,
                  report: OperationReport) -> pd.DataFrame:
    _require_columns(frame, [op.column], "recode")
    report.params = {"column": op.column, "mapping": {str(k): str(v) for k, v in op.mapping.items()}}
    values = frame[op.column]
    mapped = values.map(op.mapping)
    hits = values.notna() & mapped.notna() & (values.astype(str) != mapped.astype(str))
    unmapped = sorted({
        str(v) for v in values.unique()
        if v not in op.mapping
    })
    if unmapped:
        report.notes.append(
            f"unmapped values pass through unchanged: {unmapped[:10]}"
        )
    for local in np.flatnonzero(hits.to_numpy()):
        src = int(positions[local])
        old, new = values.iloc[local], mapped.iloc[local]
        report.changed_rows.append(src)
        report.reasons[src] = f"recode: {op.column} {old!r} -> {new!r}"
    out = frame.copy()
    out[op.column] = mapped.where(hits, values)
    return out


def _apply_reverse(op: ReverseCodeOp, frame: pd.DataFrame, positions: np.ndarray,
                   report: OperationReport) -> pd.DataFrame:
    if op.scale_low >= op.scale_high:
        raise DataValidationError(
            f"reverse: scale_low ({op.scale_low}) must be < scale_high ({op.scale_high})"
        )
    _require_columns(frame, [op.column], "reverse")
    values = pd.to_numeric(frame[op.column], errors="coerce")
    bad = values.notna() & (
        (values < op.scale_low) | (values > op.scale_high)
    )
    offenders = sorted({float(v) for v in values[bad]})
    if offenders:
        raise DataValidationError(
            f"reverse: {op.column} values {offenders[:10]} outside the declared "
            f"scale [{op.scale_low}, {op.scale_high}]"
        )
    report.params = {
        "column": op.column,
        "scale_low": op.scale_low,
        "scale_high": op.scale_high,
    }
    out = frame.copy()
    new_values = op.scale_low + op.scale_high - values
    changed = values.notna() & (new_values != values)
    for local in np.flatnonzero(changed.to_numpy()):
        src = int(positions[local])
        report.changed_rows.append(src)
        report.reasons[src] = (
            f"reverse: {op.column} {values.iloc[local]} -> {new_values.iloc[local]} "
            f"(scale [{op.scale_low}, {op.scale_high}])"
        )
    out[op.column] = new_values
    return out


def _learn_dummy(op: DummyOp, fit_frame: pd.DataFrame) -> dict[str, Any]:
    learned: dict[str, Any] = {}
    for col in op.columns:
        cats = [str(c) for c in fit_frame[col].dropna().unique()]
        if op.drop_first and len(cats) > 1:
            cats = cats[1:]
        learned[col] = cats
    return learned


def _apply_dummy(op: DummyOp, frame: pd.DataFrame, positions: np.ndarray,
                 report: OperationReport, learned: dict[str, Any] | None,
                 ) -> pd.DataFrame:
    if not tuple(op.columns):
        raise DataValidationError("dummy: at least one column is required")
    _require_columns(frame, op.columns, "dummy")
    report.params = {
        "columns": list(op.columns),
        "drop_first": op.drop_first,
    }
    if learned:
        report.fit_params = learned
    out = frame.copy()
    for col in op.columns:
        if learned is not None:
            categories = learned[col]
            source = "fit frame"
        else:
            full = [str(c) for c in frame[col].dropna().unique()]
            categories = full[1:] if (op.drop_first and len(full) > 1) else full
            source = "provided frame"
        seen_unseen: set[str] = set()
        for cat in categories:
            out[f"{col}_{cat}"] = (frame[col].astype(str) == cat).astype(int)
        for local in range(len(frame)):
            val = frame[col].iloc[local]
            if pd.notna(val) and str(val) not in categories:
                seen_unseen.add(str(val))
                src = int(positions[local])
                report.changed_rows.append(src)
                report.reasons[src] = (
                    f"dummy: unseen category {str(val)!r} in {col} encoded as "
                    f"all zeros (categories frozen from the {source})"
                )
        if seen_unseen:
            report.notes.append(
                f"{col}: unseen categories {sorted(seen_unseen)[:10]} encoded "
                f"as all zeros (the category set is frozen; refit to admit them)"
            )
        out = out.drop(columns=[col])
    return out


def _learn_scale(op: ScaleOp, fit_frame: pd.DataFrame) -> dict[str, Any]:
    numeric = pd.to_numeric(fit_frame[op.column], errors="coerce")
    if op.method == "zscore":
        mean = float(numeric.mean())
        std = float(numeric.std())
        if not np.isfinite(std) or std == 0:
            raise DataValidationError(
                f"scale: column {op.column!r} has zero/undefined sd on the fit "
                "frame -- z-scoring is not defined"
            )
        return {"mean": mean, "std": std}
    if op.method == "minmax":
        low = float(numeric.min())
        high = float(numeric.max())
        if not (np.isfinite(low) and np.isfinite(high)) or high == low:
            raise DataValidationError(
                f"scale: column {op.column!r} has a degenerate range on the fit "
                "frame -- min-max scaling is not defined"
            )
        return {"min": low, "max": high}
    return {}  # rank: nothing to learn


def _apply_scale(op: ScaleOp, frame: pd.DataFrame, positions: np.ndarray,
                 report: OperationReport, learned: dict[str, Any] | None,
                 ) -> pd.DataFrame:
    if op.method not in _SCALE_METHODS:
        raise DataValidationError(
            f"scale: method must be one of {sorted(_SCALE_METHODS)}, got {op.method!r}"
        )
    _require_columns(frame, [op.column], "scale")
    report.params = {"column": op.column, "method": op.method}
    values = pd.to_numeric(frame[op.column], errors="coerce")
    out = frame.copy()
    if op.method == "zscore":
        if learned is not None:
            mean, std = learned["mean"], learned["std"]
        else:
            mean, std = float(values.mean()), float(values.std())
        if std == 0 or not np.isfinite(std):
            raise DataValidationError(
                f"scale: column {op.column!r} has zero/undefined sd -- "
                "z-scoring is not defined"
            )
        new_values = (values - mean) / std
        report.fit_params = {"mean": mean, "std": std} if learned else None
        label = (
            f"z-score (fit mean {mean:.6g}, sd {std:.6g})" if learned
            else f"z-score (frame mean {mean:.6g}, sd {std:.6g})"
        )
    elif op.method == "minmax":
        if learned is not None:
            low, high = learned["min"], learned["max"]
        else:
            low, high = float(values.min()), float(values.max())
        if high == low:
            raise DataValidationError(
                f"scale: column {op.column!r} has a degenerate range -- "
                "min-max scaling is not defined"
            )
        new_values = (values - low) / (high - low)
        report.fit_params = {"min": low, "max": high} if learned else None
        label = (
            f"min-max (fit range [{low:.6g}, {high:.6g}])" if learned
            else f"min-max (frame range [{low:.6g}, {high:.6g}])"
        )
    else:  # rank -- a per-frame ordering, nothing learned
        new_values = values.rank(pct=True)
        report.fit_params = None
        report.notes.append(
            "rank scaling is computed on the transformed frame (a per-frame "
            "ordering -- nothing is learned, nothing is frozen)"
        )
        label = "percentile rank"
    changed = values.notna() & (new_values != values)
    for local in np.flatnonzero(changed.to_numpy()):
        src = int(positions[local])
        report.changed_rows.append(src)
        report.reasons[src] = (
            f"scale: {op.column} {values.iloc[local]} -> "
            f"{new_values.iloc[local]:.6g} ({label})"
        )
    out[op.column] = new_values
    return out


def _validate_chain(ops: Sequence[Any]) -> list[Any]:
    if not ops:
        raise DataValidationError(
            "the cleaning chain is empty -- nothing to preview or apply"
        )
    frozen: list[Any] = []
    for op in ops:
        if isinstance(op, dict):
            op = op_from_dict(op)
        frozen.append(_as_frozen(op))
    return frozen


def apply_cleaning(
    frame: pd.DataFrame,
    ops: Sequence[Any] | Sequence[dict[str, Any]],
    *,
    dry_run: bool = False,
    source_name: str = "source",
    fit_frame: pd.DataFrame | None = None,
    frozen_params: Mapping[int, dict[str, Any]] | None = None,
) -> CleaningResult:
    """Apply a cleaning chain with a full audit trail.

    Parameters
    ----------
    frame:
        The RAW source frame.  Never mutated; the result carries a NEW
        derived frame (``None`` under ``dry_run=True``).
    ops:
        The operation chain (dataclasses or ``op_from_dict`` dicts).
    dry_run:
        Compute the full report but withhold the derived frame.
    source_name:
        The name recorded in the provenance block.
    fit_frame:
        The frame the LEARNING operations fit on (the training fold).
        ``None`` means the provided frame itself -- allowed, and
        RECORDED as ``fit_scope='provided-frame'`` so the audit names
        the choice (fit on the frame you transform, never on held-out
        data, is the leakage rule this parameter exists to enforce).
    frozen_params:
        Pre-frozen learned parameters (from :class:`CleaningPlan`) --
        when given, learning operations consume them and never refit.

    Examples
    --------
    >>> import pandas as pd
    >>> from pharmaml.ml.data_cleaning import (
    ...     MissingOp, apply_cleaning)
    >>> raw = pd.DataFrame({"logp": [1.0, None, 3.0], "y": [0, 1, 0]})
    >>> res = apply_cleaning(raw, [MissingOp(("logp",), strategy="fill_median")])
    >>> res.reports[0].fit_params
    {'logp': 2.0}
    >>> res.frame["logp"].tolist()
    [1.0, 2.0, 3.0]

    The leakage-free lane: fit on the training fold, apply frozen
    parameters everywhere.

    >>> train = pd.DataFrame({"logp": [10.0, 20.0]})
    >>> held = pd.DataFrame({"logp": [1.0, None, 3.0]})
    >>> frozen = apply_cleaning(
    ...     held, [MissingOp(("logp",), strategy="fill_median")],
    ...     fit_frame=train)
    >>> frozen.reports[0].fit_params     # the TRAIN median, not the held-out's
    {'logp': 15.0}
    >>> frozen.fit_scope
    'fit-frame'
    """
    chain = _validate_chain(ops)
    source = frame.reset_index(drop=True)
    fingerprint = frame_fingerprint(source)
    positions = np.arange(len(source), dtype=np.int64)
    current = source
    reports: list[OperationReport] = []
    fit_scope = (
        "frozen-plan" if frozen_params is not None
        else "fit-frame" if fit_frame is not None
        else "provided-frame"
    )
    learn_from = (
        _fit_material(fit_frame) if fit_frame is not None else current
    )
    for index, op in enumerate(chain):
        frozen = None if frozen_params is None else frozen_params.get(index)
        report = OperationReport(kind=op.kind)
        if isinstance(op, RenameOp):
            current = _apply_rename(op, current, report)
        elif isinstance(op, DuplicatesOp):
            current, positions = _apply_duplicates(op, current, positions, report)
        elif isinstance(op, RangeOp):
            current, positions = _apply_range(op, current, positions, report)
        elif isinstance(op, MissingOp):
            learned = frozen if frozen is not None else _learn_missing(op, learn_from)
            current, positions = _apply_missing(
                op, current, positions, report, learned
            )
        elif isinstance(op, OutlierOp):
            learned = frozen if frozen is not None else _learn_outliers(op, learn_from)
            current, positions = _apply_outliers(
                op, current, positions, report, learned
            )
        elif isinstance(op, RecodeOp):
            current = _apply_recode(op, current, positions, report)
        elif isinstance(op, ReverseCodeOp):
            current = _apply_reverse(op, current, positions, report)
        elif isinstance(op, DummyOp):
            learned = frozen if frozen is not None else _learn_dummy(op, learn_from)
            current = _apply_dummy(op, current, positions, report, learned)
        elif isinstance(op, ScaleOp):
            learned = frozen if frozen is not None else _learn_scale(op, learn_from)
            current = _apply_scale(op, current, positions, report, learned)
        else:  # pragma: no cover - _validate_chain rejects unknowns
            raise DataValidationError(f"unknown cleaning operation: {op!r}")
        reports.append(report)
    return CleaningResult(
        source_name=source_name,
        fingerprint=fingerprint,
        ops=chain,
        reports=reports,
        frame=None if dry_run else current,
        fit_scope=fit_scope,
        dry_run=dry_run,
        fingerprint_rows=len(source),
    )


def undo_cleaning(
    frame: pd.DataFrame,
    ops: Sequence[Any] | Sequence[dict[str, Any]],
    *,
    steps: int = 1,
    source_name: str = "source",
) -> CleaningResult:
    """Undo the LAST ``steps`` operations by replaying the chain's head.

    The raw source is preserved by contract (the caller holds it), so
    undo is a deterministic replay of ``ops[:-steps]`` -- never a
    destructive inverse.  ``steps == len(ops)`` returns the untouched
    source (the full undo); ``steps > len(ops)`` is a validation
    error, and ``steps < 1`` likewise.
    """
    chain = _validate_chain(ops)
    if steps < 1:
        raise DataValidationError(f"steps must be >= 1, got {steps}")
    if steps > len(chain):
        raise DataValidationError(
            f"steps={steps} exceeds the operation chain ({len(chain)} op); "
            "undo cannot remove more than it has"
        )
    head = chain[: len(chain) - steps]
    if not head:
        # the full undo: the raw source itself, with an empty report chain
        source = frame.reset_index(drop=True)
        return CleaningResult(
            source_name=source_name,
            fingerprint=frame_fingerprint(source),
            ops=[],
            reports=[],
            frame=source.copy(),
            fit_scope="undo-to-raw",
            fingerprint_rows=len(source),
        )
    result = apply_cleaning(frame, head, source_name=source_name)
    result.fit_scope = f"undo(-{steps})"
    return result


# ---------------------------------------------------------------------------
# The fitted plan (fold discipline as a first-class object)
# ---------------------------------------------------------------------------


@dataclass
class CleaningPlan:
    """A cleaning chain with its learned parameters FROZEN.

    Built by :func:`fit_cleaning` over a training fold; ``apply`` then
    transforms any frame with the frozen parameters -- the leakage-free
    lane as an object.
    """

    ops: list[Any]
    frozen: dict[int, dict[str, Any]]
    fit_fingerprint: str

    def apply(self, frame: pd.DataFrame, *,
              source_name: str = "source") -> CleaningResult:
        """Apply the frozen plan (learning ops never refit)."""
        return apply_cleaning(
            frame, self.ops, source_name=source_name,
            frozen_params=self.frozen,
        )


def fit_cleaning(
    ops: Sequence[Any] | Sequence[dict[str, Any]],
    train_frame: pd.DataFrame,
) -> CleaningPlan:
    """Fit the chain's learning operations on the TRAINING fold.

    Examples
    --------
    >>> import pandas as pd
    >>> from pharmaml.ml.data_cleaning import ScaleOp, fit_cleaning
    >>> train = pd.DataFrame({"score": [1.0, 2.0, 3.0]})
    >>> plan = fit_cleaning([ScaleOp("score")], train)
    >>> plan.frozen[0]
    {'mean': 2.0, 'std': 1.0}
    >>> plan.apply(pd.DataFrame({"score": [5.0]})).frame["score"].tolist()
    [3.0]
    """
    chain = _validate_chain(ops)
    dry = apply_cleaning(
        train_frame, chain, dry_run=True, source_name="fit-fold"
    )
    frozen = {
        i: report.fit_params
        for i, report in enumerate(dry.reports)
        if report.fit_params is not None
    }
    return CleaningPlan(
        ops=chain, frozen=frozen, fit_fingerprint=dry.fingerprint
    )


# ---------------------------------------------------------------------------
# The derived-dataset registry
# ---------------------------------------------------------------------------


@dataclass
class DerivedDatasetRecord:
    """What the registry remembers about one derived dataset."""

    name: str
    source_name: str
    source_fingerprint: str
    operations: list[str]
    n_rows: int
    n_columns: int
    fingerprint: str
    fit_scope: str

    def summary(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "source_name": self.source_name,
            "source_fingerprint": self.source_fingerprint,
            "operations": self.operations,
            "n_rows": self.n_rows,
            "n_columns": self.n_columns,
            "fingerprint": self.fingerprint,
            "fit_scope": self.fit_scope,
        }


class DerivedDatasetRegistry:
    """An in-memory registry of derived datasets (name -> record).

    A derived dataset is REGISTERED, never anonymous: its record names
    the raw source, the operation chain and both fingerprints, so any
    table can be traced to the operations that made it.
    """

    def __init__(self) -> None:
        self._records: dict[str, DerivedDatasetRecord] = {}

    def register(self, name: str, result: CleaningResult, *,
                 replace: bool = False) -> DerivedDatasetRecord:
        """Register a cleaning result under ``name``.

        Duplicate names are rejected unless ``replace=True`` (the
        explicit overwrite -- a silent replace would break the trail).
        """
        if not name or not isinstance(name, str):
            raise DataValidationError(
                f"derived dataset name must be a non-empty string, got {name!r}"
            )
        if name in self._records and not replace:
            raise DataValidationError(
                f"derived dataset {name!r} already registered "
                "(pass replace=True to overwrite explicitly)"
            )
        if result.frame is None:
            raise DataValidationError(
                "a dry-run result has no derived frame to register"
            )
        record = DerivedDatasetRecord(
            name=name,
            source_name=result.source_name,
            source_fingerprint=result.fingerprint,
            operations=[r.kind for r in result.reports],
            n_rows=int(result.frame.shape[0]),
            n_columns=int(result.frame.shape[1]),
            fingerprint=frame_fingerprint(result.frame),
            fit_scope=result.fit_scope,
        )
        self._records[name] = record
        return record

    def get(self, name: str) -> DerivedDatasetRecord:
        try:
            return self._records[name]
        except KeyError as exc:
            raise DataValidationError(
                f"derived dataset {name!r} is not registered "
                f"(known: {sorted(self._records)})"
            ) from exc

    def list(self) -> list[DerivedDatasetRecord]:
        return [self._records[k] for k in sorted(self._records)]

    def __len__(self) -> int:
        return len(self._records)


#: The process-wide registry (the API lane lists it).
DERIVED_REGISTRY = DerivedDatasetRegistry()


def register_derived_dataset(
    name: str, result: CleaningResult, *, replace: bool = False,
) -> DerivedDatasetRecord:
    """Register a result in the process-wide :data:`DERIVED_REGISTRY`."""
    return DERIVED_REGISTRY.register(name, result, replace=replace)


# ---------------------------------------------------------------------------
# The dict lane (the API surface)
# ---------------------------------------------------------------------------

_OP_CONSTRUCTORS: dict[str, Any] = {
    "rename": lambda p: RenameOp(mapping=p["mapping"]),
    "duplicates": lambda p: DuplicatesOp(
        subset=p.get("subset"), keep=p.get("keep", "first")
    ),
    "range": lambda p: RangeOp(
        column=p["column"], minimum=p.get("minimum"),
        maximum=p.get("maximum"), action=p.get("action", "drop"),
    ),
    "missing": lambda p: MissingOp(
        columns=p["columns"], strategy=p.get("strategy", "drop_rows"),
        fill_value=p.get("fill_value"),
    ),
    "outliers": lambda p: OutlierOp(
        columns=p["columns"], method=p.get("method", "iqr"),
        factor=p.get("factor", 1.5), action=p.get("action", "drop"),
    ),
    "recode": lambda p: RecodeOp(column=p["column"], mapping=p["mapping"]),
    "reverse": lambda p: ReverseCodeOp(
        column=p["column"], scale_low=p["scale_low"],
        scale_high=p["scale_high"],
    ),
    "dummy": lambda p: DummyOp(
        columns=p["columns"], drop_first=p.get("drop_first", False)
    ),
    "scale": lambda p: ScaleOp(
        column=p["column"], method=p.get("method", "zscore")
    ),
}


def op_from_dict(payload: Mapping[str, Any]) -> Any:
    """Build an operation from its JSON dict form.

    Examples
    --------
    >>> from pharmaml.ml.data_cleaning import op_from_dict, DuplicatesOp
    >>> op = op_from_dict({"kind": "duplicates", "params": {"keep": "last"}})
    >>> (op.kind, op.keep)
    ('duplicates', 'last')
    >>> op_from_dict({"kind": "explode"})
    Traceback (most recent call last):
    ...
    pharmaml.exceptions.DataValidationError: unknown cleaning op kind 'explode' (known: ['dummy', 'duplicates', 'missing', 'outliers', 'range', 'recode', 'rename', 'reverse', 'scale'])
    """
    kind = payload.get("kind")
    if kind not in _OP_CONSTRUCTORS:
        raise DataValidationError(
            f"unknown cleaning op kind {kind!r} (known: {sorted(_OP_CONSTRUCTORS)})"
        )
    params = dict(payload.get("params", {}))
    try:
        return _OP_CONSTRUCTORS[kind](params)
    except KeyError as exc:
        raise DataValidationError(
            f"cleaning op {kind!r} missing required parameter {exc}"
        ) from exc


def cleaning_op_catalog() -> dict[str, Any]:
    """The nine cleaning kinds over the eight required operations.

    Examples
    --------
    >>> from pharmaml.ml.data_cleaning import cleaning_op_catalog
    >>> catalog = cleaning_op_catalog()
    >>> len(catalog["kinds"])
    9
    >>> catalog["kinds"]["scale"]["learning"]
    True
    """
    return {
        "kinds": {
            "rename": {
                "description": "rename columns (mapping old -> new; no collisions)",
                "params": {"mapping": "dict[str, str] (required)"},
                "learning": False,
            },
            "duplicates": {
                "description": (
                    "drop duplicate rows over subset (None = all columns); "
                    "keep in {first, last, none}"
                ),
                "params": {
                    "subset": "list[str] | null", "keep": "first|last|none",
                },
                "learning": False,
            },
            "range": {
                "description": (
                    "enforce a numeric range on one column; action "
                    "drop removes the row, clip clips the value"
                ),
                "params": {
                    "column": "str (required)", "minimum": "float|null",
                    "maximum": "float|null", "action": "drop|clip",
                },
                "learning": False,
            },
            "missing": {
                "description": (
                    "handle nulls: drop_rows, or fill with the FIT-frame "
                    "median/mean (learning), a constant, or nothing"
                ),
                "params": {
                    "columns": "list[str] (required)",
                    "strategy": "drop_rows|fill_median|fill_mean|fill_value",
                    "fill_value": "any (required for fill_value)",
                },
                "learning": True,
            },
            "outliers": {
                "description": (
                    "IQR or z-score fences learned on the fit frame; drop "
                    "rows or flag them with a <column>_outlier boolean"
                ),
                "params": {
                    "columns": "list[str] (required)",
                    "method": "iqr|zscore", "factor": "float > 0",
                    "action": "drop|flag",
                },
                "learning": True,
            },
            "recode": {
                "description": (
                    "recode values through an explicit mapping; unmapped "
                    "values pass through and are listed in the report"
                ),
                "params": {
                    "column": "str (required)",
                    "mapping": "dict[value, value] (required)",
                },
                "learning": False,
            },
            "reverse": {
                "description": (
                    "reverse-code a bounded numeric column: "
                    "new = low + high - old (values must honour the scale)"
                ),
                "params": {
                    "column": "str (required)",
                    "scale_low": "float (required)",
                    "scale_high": "float (required)",
                },
                "learning": False,
            },
            "dummy": {
                "description": (
                    "one-hot encode; categories frozen from the fit frame, "
                    "unseen values encode as all zeros and are reported"
                ),
                "params": {
                    "columns": "list[str] (required)",
                    "drop_first": "bool",
                },
                "learning": True,
            },
            "scale": {
                "description": (
                    "scale one score column: zscore/minmax learn on the fit "
                    "frame; rank is a per-frame ordering (nothing learned)"
                ),
                "params": {
                    "column": "str (required)",
                    "method": "zscore|minmax|rank",
                },
                "learning": True,
            },
        },
        "learning_kinds": sorted(LEARNING_KINDS),
        "fit_frame_rule": (
            "learning operations fit on the fit frame (the training fold); "
            "without one they fit on the provided frame and the provenance "
            "records fit_scope='provided-frame' -- fit on the frame you "
            "transform, never on held-out data"
        ),
        "dry_run_rule": (
            "dry_run computes the full report (changed/dropped rows, "
            "reasons, learned parameters) and withholds the derived frame"
        ),
        "undo_rule": (
            "undo replays the chain minus its tail over the preserved raw "
            "source -- the raw is never mutated, so undo is deterministic"
        ),
    }
