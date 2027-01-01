"""Validated table reshaping for the Datasets workspace (part8 r9).

The data-handbook audit (``docs/COVERAGE.md`` rows 26-33) documented
seven pandas-reshaping surfaces as STRETCH -- combine, merge, groupby
summary, pivot, string cleaning, resample/rolling and filter
expressions.  This module is their backend: every operation takes
loaded frames, validates its contract up front, returns the new frame
plus a small report so the GUI can show exactly what happened without
re-deriving it.

Design rules (part8 §1):
* No silent behaviour: every operation reports counts, key columns and
  drop/keep decisions; mismatches raise ``ValueError`` with the exact
  problem named rather than producing an empty frame.
* Index identity is preserved: ``concat``/``merge`` keep a stable
  ``source_row``-style integer index unless the user asks for a key
  index; ``groupby``/``pivot`` report their key structure explicitly.
* Filter expressions use a deliberately small AST interpreter:
  only column references, scalar literals, comparisons, membership,
  boolean operators and parentheses are accepted; no Python evaluation
  or pandas query engine is used.
* Time series (``resample``/``rolling``) are pharma-honest: a
  datetime column is required, the rule string is validated against
  pandas' own offset aliases, and the result carries the window
  description so the GUI can label it.

The functions are deliberately small and composable -- the GUI card
binds one function per button, and the tests pin each contract
independently (``tests/test_reshape.py``).
"""

from __future__ import annotations

import ast
import io
import keyword
import tokenize
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Literal

import pandas as pd

__all__ = [
    "SUPPORTED_AGGREGATIONS",
    "ReshapeReport",
    "clean_strings",
    "combine_frames",
    "filter_frame",
    "groupby_summary",
    "merge_frames",
    "pivot_table",
    "resample_timeseries",
    "rolling_window",
]


#: The groupby/pivot aggregations the GUI offers -- exactly the ones
#: tested below; anything else raises at the contract check.
SUPPORTED_AGGREGATIONS: tuple[str, ...] = (
    "mean", "median", "std", "min", "max", "count", "sum", "nunique",
)


@dataclass(frozen=True)
class ReshapeReport:
    """What one reshaping operation did, for the GUI status line.

    Every field is filled by the operation itself -- the GUI never
    guesses counts from the output frame's shape (a merge that drops
    everything and a filter that keeps everything would otherwise look
    identical to a lazy caller).
    """

    operation: str
    rows_in: int
    rows_out: int
    columns_in: int
    columns_out: int
    detail: str = ""
    dropped: tuple[str, ...] = field(default_factory=tuple)

    def summary_line(self) -> str:
        """One-line human summary (the card's status text)."""
        base = (
            f"{self.operation}: {self.rows_in:,}×{self.columns_in} → "
            f"{self.rows_out:,}×{self.columns_out}"
        )
        if self.detail:
            base += f" — {self.detail}"
        return base


def _require_frame(frame: pd.DataFrame, name: str) -> None:
    if not isinstance(frame, pd.DataFrame):
        raise TypeError(f"{name} must be a pandas DataFrame, got {type(frame).__name__}")
    if frame.empty:
        raise ValueError(f"{name} is empty — load a dataset first")


def _require_columns(frame: pd.DataFrame, columns: list[str], name: str) -> None:
    missing = [c for c in columns if c not in frame.columns]
    if missing:
        raise ValueError(
            f"{name} is missing column(s): {', '.join(missing)} — "
            f"available: {', '.join(map(str, frame.columns[:12]))}"
            + (" …" if len(frame.columns) > 12 else "")
        )


# -- 03.06 concat ----------------------------------------------------------


def combine_frames(
    frames: list[pd.DataFrame],
    *,
    axis: Literal[0, 1] = 0,
    keys: list[str] | None = None,
) -> tuple[pd.DataFrame, ReshapeReport]:
    """Stack (``axis=0``) or side-by-side (``axis=1``) loaded frames.

    Rows keep their source identity: stacking adds a ``source_frame``
    column naming which input each row came from (the replicate-assay
    CSV use case), unless ``keys`` is given -- then it carries the
    user's per-frame labels instead.  Side-by-side concatenation
    requires equal row counts (the mismatch is named per frame, never
    silently padded).
    """
    if not frames:
        raise ValueError("no frames to combine — load at least one dataset")
    for i, f in enumerate(frames):
        _require_frame(f, f"frame {i + 1}")
    if axis not in (0, 1):
        raise ValueError(f"axis must be 0 (stack rows) or 1 (side-by-side), got {axis!r}")
    labels = list(keys) if keys is not None else [f"frame_{i + 1}" for i in range(len(frames))]
    if len(labels) != len(frames):
        raise ValueError(
            f"{len(labels)} key labels given for {len(frames)} frames — one per frame"
        )

    rows_in = sum(len(f) for f in frames)
    columns_in = frames[0].shape[1]

    if axis == 0:
        out = pd.concat(
            [f.assign(source_frame=label) for f, label in zip(frames, labels)],
            ignore_index=True,
        )
        detail = (
            f"stacked {len(frames)} frames "
            f"({', '.join(f'{l}: {len(f):,}' for l, f in zip(labels, frames))})"
        )
    else:
        lengths = {label: len(f) for label, f in zip(labels, frames)}
        if len(set(lengths.values())) > 1:
            raise ValueError(
                "side-by-side combine needs equal row counts — "
                + ", ".join(f"{k}: {v:,}" for k, v in lengths.items())
            )
        out = pd.concat(frames, axis=1, ignore_index=True)
        detail = f"joined {len(frames)} frames side-by-side ({rows_in:,} rows)"

    report = ReshapeReport(
        operation="combine",
        rows_in=rows_in,
        rows_out=len(out),
        columns_in=columns_in,
        columns_out=out.shape[1],
        detail=detail,
    )
    return out, report


# -- 03.07 merge -----------------------------------------------------------


def merge_frames(
    left: pd.DataFrame,
    right: pd.DataFrame,
    *,
    on: str,
    how: Literal["inner", "left", "outer"] = "left",
) -> tuple[pd.DataFrame, ReshapeReport]:
    """Merge two loaded tables on one key column.

    ``how`` is deliberately restricted to inner/left/outer -- the three
    joins with unambiguous pharma meaning (shared compounds / keep-A /
    keep-everything).  Duplicate key values are reported, not silently
    multiplied: a many-to-many merge names the fan-out factor.
    """
    _require_frame(left, "left frame")
    _require_frame(right, "right frame")
    _require_columns(left, [on], "left frame")
    _require_columns(right, [on], "right frame")
    if how not in ("inner", "left", "outer"):
        raise ValueError(f"how must be inner, left or outer, got {how!r}")

    left_dups = int(left[on].duplicated().sum())
    right_dups = int(right[on].duplicated().sum())
    indicator = "__pharmaml_merge_origin__"
    while indicator in left.columns or indicator in right.columns:
        indicator += "_"
    merged = pd.merge(
        left, right, on=on, how=how, sort=False, indicator=indicator
    )
    matched = int(merged[indicator].eq("both").sum())
    out = merged.drop(columns=[indicator])

    parts = [f"{how} merge on '{on}'"]
    parts.append(f"{matched:,} matched output rows")
    parts.append(f"{len(out):,} output rows")
    if left_dups or right_dups:
        parts.append(
            f"warning: many-to-many fan-out (left dups {left_dups:,}, "
            f"right dups {right_dups:,}) — verify the key is unique per table"
        )
    overlap = set(left[on].dropna()) & set(right[on].dropna())
    parts.append(f"{len(overlap):,} shared key values")

    report = ReshapeReport(
        operation="merge",
        rows_in=len(left) + len(right),
        rows_out=len(out),
        columns_in=left.shape[1] + right.shape[1],
        columns_out=out.shape[1],
        detail="; ".join(parts),
    )
    return out, report


# -- 03.08 groupby ---------------------------------------------------------


def groupby_summary(
    frame: pd.DataFrame,
    *,
    by: list[str],
    aggregations: dict[str, list[str]] | None = None,
) -> tuple[pd.DataFrame, ReshapeReport]:
    """Per-group aggregate statistics (split-apply-combine).

    ``aggregations`` maps column → list of supported aggregation
    names (see :data:`SUPPORTED_AGGREGATIONS`); the default summarizes
    every numeric column with mean/std/min/max/count.  The result's
    index is reset so the GUI table renders key columns as ordinary
    columns, and the report names the group count and columns touched.
    """
    _require_frame(frame, "frame")
    _require_columns(frame, by, "frame")
    if not by:
        raise ValueError("groupby needs at least one key column")

    if aggregations is None:
        numeric = [
            column
            for column in frame.select_dtypes("number").columns
            if column not in by
        ]
        aggregations = {
            column: ["mean", "std", "min", "max", "count"]
            for column in numeric
        }
    if not aggregations:
        raise ValueError(
            "no numeric value columns remain after excluding the grouping keys"
        )
    grouping_aggregations = [column for column in aggregations if column in by]
    if grouping_aggregations:
        raise ValueError(
            "grouping columns cannot also be aggregated: "
            + ", ".join(map(str, grouping_aggregations))
        )
    for column, aggs in aggregations.items():
        _require_columns(frame, [column], "frame")
        bad = [a for a in aggs if a not in SUPPORTED_AGGREGATIONS]
        if bad:
            raise ValueError(
                f"unsupported aggregation(s) for '{column}': {', '.join(bad)} — "
                f"supported: {', '.join(SUPPORTED_AGGREGATIONS)}"
            )

    grouped = frame.groupby(by, dropna=False).agg(aggregations)
    grouped.columns = [f"{col}_{agg}" for col, agg in grouped.columns]
    out = grouped.reset_index()

    report = ReshapeReport(
        operation="groupby",
        rows_in=len(frame),
        rows_out=len(out),
        columns_in=frame.shape[1],
        columns_out=out.shape[1],
        detail=f"{len(out):,} groups over {', '.join(by)}; "
        f"{sum(len(a) for a in aggregations.values())} statistics",
    )
    return out, report


# -- 03.09 pivot -----------------------------------------------------------


def pivot_table(
    frame: pd.DataFrame,
    *,
    index: list[str],
    columns: str,
    values: str,
    aggfunc: str = "mean",
) -> tuple[pd.DataFrame, ReshapeReport]:
    """Reshape long → wide with a validated aggregation.

    The pivot card's engine: rows are ``index`` keys, one column per
    ``columns`` value, cells aggregate ``values``.  Missing
    combinations stay NaN (reported), never zero-filled -- a zero
    would fabricate a measurement.
    """
    _require_frame(frame, "frame")
    _require_columns(frame, [*index, columns, values], "frame")
    if not index:
        raise ValueError("pivot needs at least one index (row) column")
    if aggfunc not in SUPPORTED_AGGREGATIONS:
        raise ValueError(
            f"unsupported aggregation {aggfunc!r} — "
            f"supported: {', '.join(SUPPORTED_AGGREGATIONS)}"
        )

    out = pd.pivot_table(
        frame, index=index, columns=columns, values=values, aggfunc=aggfunc,
        dropna=False,
    )
    out.columns = [f"{values}_{c}" for c in out.columns]
    out = out.reset_index()
    n_missing = int(out.isna().sum().sum())

    report = ReshapeReport(
        operation="pivot",
        rows_in=len(frame),
        rows_out=len(out),
        columns_in=frame.shape[1],
        columns_out=out.shape[1],
        detail=(
            f"{len(out):,} rows × {out.shape[1] - len(index)} value columns "
            f"({aggfunc} of '{values}' by '{columns}')"
            + (f"; {n_missing:,} empty combinations left NaN" if n_missing else "")
        ),
    )
    return out, report


# -- 03.10 string cleaning ---------------------------------------------------


def clean_strings(
    frame: pd.DataFrame,
    *,
    column: str,
    strip: bool = True,
    lowercase: bool = False,
    uppercase: bool = False,
    collapse_whitespace: bool = True,
    drop_missing: bool = False,
) -> tuple[pd.DataFrame, ReshapeReport]:
    """Vectorized cleaning of one text column (SMILES/categoricals).

    A copy is returned -- the input frame is never mutated (the
    workspace's shared frame stays pristine for other cards).  Reports
    how many values actually changed and how many were missing
    before ``drop_missing`` acted.
    """
    _require_frame(frame, "frame")
    _require_columns(frame, [column], "frame")
    if lowercase and uppercase:
        raise ValueError("lowercase and uppercase cannot both be requested")
    series = frame[column]
    if not (strip or lowercase or uppercase or collapse_whitespace or drop_missing):
        raise ValueError("nothing to do — enable at least one cleaning option")

    n_missing_in = int(series.isna().sum())
    original = series.astype("string")
    cleaned = original
    if strip or collapse_whitespace:
        cleaned = cleaned.str.strip()
        if collapse_whitespace:
            cleaned = cleaned.str.replace(r"\s+", " ", regex=True)
    if lowercase:
        cleaned = cleaned.str.lower()
    if uppercase:
        cleaned = cleaned.str.upper()
    # Count the complete transformation, including case-only changes.
    # Missing values compare as unchanged rather than being conflated with "".
    changed = int(cleaned.ne(original).fillna(False).sum())

    out = frame.copy()
    out[column] = cleaned.astype(object).where(cleaned.notna(), None)
    if drop_missing:
        out = out[out[column].notna()]

    options = [
        name for name, on in [
            ("strip", strip), ("collapse whitespace", collapse_whitespace),
            ("lowercase", lowercase), ("uppercase", uppercase),
        ] if on
    ]
    detail = f"'{column}': {', '.join(options) or 'no transform'}"
    if changed:
        detail += f"; {changed:,} values changed"
    if n_missing_in:
        detail += (
            f"; {n_missing_in:,} missing dropped" if drop_missing
            else f"; {n_missing_in:,} missing values left untouched"
        )

    report = ReshapeReport(
        operation="string-clean",
        rows_in=len(frame),
        rows_out=len(out),
        columns_in=frame.shape[1],
        columns_out=out.shape[1],
        detail=detail,
    )
    return out, report


# -- 03.11 resample / rolling ------------------------------------------------


def resample_timeseries(
    frame: pd.DataFrame,
    *,
    time_column: str,
    value_columns: list[str],
    rule: str,
    aggregation: str = "mean",
) -> tuple[pd.DataFrame, ReshapeReport]:
    """Aggregate a time series onto a fixed frequency grid.

    The time column must be datetime-convertible (the parse failure
    names the offending rows).  The rule is validated through pandas'
    own offset alias machinery -- a typo like ``"5 minn"`` raises
    before any data is touched.
    """
    _require_frame(frame, "frame")
    _require_columns(frame, [time_column, *value_columns], "frame")
    if not value_columns:
        raise ValueError("resample needs at least one value column")
    if aggregation not in SUPPORTED_AGGREGATIONS:
        raise ValueError(
            f"unsupported aggregation {aggregation!r} — "
            f"supported: {', '.join(SUPPORTED_AGGREGATIONS)}"
        )
    try:
        pd.tseries.frequencies.to_offset(rule)
    except ValueError as exc:
        raise ValueError(f"invalid resample rule {rule!r}: {exc}") from exc

    times = pd.to_datetime(frame[time_column], errors="coerce")
    bad = frame.index[times.isna()].tolist()
    if bad:
        preview = ", ".join(str(b) for b in bad[:5])
        raise ValueError(
            f"'{time_column}' has non-datetime values at row(s) {preview}"
            + (" …" if len(bad) > 5 else "")
        )

    # Avoid clobbering a user column named "__time__" when it is
    # included among value_columns.
    temporary_time_column = "__pharmaml_resample_time__"
    while temporary_time_column in frame.columns:
        temporary_time_column += "_"
    indexed = frame.assign(**{temporary_time_column: times}).set_index(
        temporary_time_column
    )
    resampled = indexed[value_columns].resample(rule).agg(aggregation)
    out = resampled.reset_index().rename(
        columns={temporary_time_column: time_column}
    )
    n_empty = int(out[value_columns].isna().all(axis=1).sum())

    report = ReshapeReport(
        operation="resample",
        rows_in=len(frame),
        rows_out=len(out),
        columns_in=frame.shape[1],
        columns_out=out.shape[1],
        detail=(
            f"'{value_columns[0]}'{' …' if len(value_columns) > 1 else ''} "
            f"→ {aggregation} per {rule}"
            + (f"; {n_empty:,} empty windows (no data in period)" if n_empty else "")
        ),
    )
    return out, report


def rolling_window(
    frame: pd.DataFrame,
    *,
    time_column: str,
    value_columns: list[str],
    window: int,
    aggregation: str = "mean",
    min_periods: int = 1,
) -> tuple[pd.DataFrame, ReshapeReport]:
    """Rolling (moving) window statistics, time-sorted first.

    The frame is sorted by the time column before the window slides --
    an unsorted upload must not produce a scrambled smooth.  The
    output carries the original columns plus one ``{col}_rolling_{agg}``
    column per value column; rows are never dropped.
    """
    _require_frame(frame, "frame")
    _require_columns(frame, [time_column, *value_columns], "frame")
    if not value_columns:
        raise ValueError("rolling needs at least one value column")
    if aggregation not in ("mean", "median", "std", "min", "max", "sum"):
        raise ValueError(
            f"unsupported rolling aggregation {aggregation!r} — "
            "supported: mean, median, std, min, max, sum"
        )
    if window < 2:
        raise ValueError(f"window must be ≥ 2, got {window}")
    if min_periods < 1:
        raise ValueError(f"min_periods must be ≥ 1, got {min_periods}")

    times = pd.to_datetime(frame[time_column], errors="coerce")
    bad = frame.index[times.isna()].tolist()
    if bad:
        preview = ", ".join(str(b) for b in bad[:5])
        raise ValueError(
            f"'{time_column}' has non-datetime values at row(s) {preview}"
            + (" …" if len(bad) > 5 else "")
        )

    out = frame.assign(**{time_column: times}).sort_values(time_column).reset_index(drop=True)
    for column in value_columns:
        out[f"{column}_rolling_{aggregation}"] = (
            out[column].rolling(window=window, min_periods=min_periods).agg(aggregation)
        )

    report = ReshapeReport(
        operation="rolling",
        rows_in=len(frame),
        rows_out=len(out),
        columns_in=frame.shape[1],
        columns_out=out.shape[1],
        detail=(
            f"{window}-point {aggregation} window over "
            f"'{value_columns[0]}'{' …' if len(value_columns) > 1 else ''} "
            "(time-sorted, no rows dropped)"
        ),
    )
    return out, report


# -- 03.12 filter -------------------------------------------------------------


def _replace_backtick_column_refs(
    expression: str, alias_for: Callable[[str], str]
) -> str:
    """Replace backtick column refs without rewriting strings or comments."""
    parts: list[str] = []
    index = 0
    while index < len(expression):
        char = expression[index]
        if char in {"'", '"'}:
            delimiter = char * 3 if expression.startswith(char * 3, index) else char
            start = index
            index += len(delimiter)
            while index < len(expression):
                if expression[index] == "\\":
                    index += 2
                elif expression.startswith(delimiter, index):
                    index += len(delimiter)
                    break
                else:
                    index += 1
            parts.append(expression[start:index])
        elif char == "#":
            end = expression.find("\n", index + 1)
            if end < 0:
                parts.append(expression[index:])
                break
            parts.append(expression[index:end])
            index = end
        elif char == "\x60":
            end = expression.find("\x60", index + 1)
            if end < 0:
                raise ValueError("unterminated backtick column reference")
            parts.append(alias_for(expression[index + 1 : end].strip()))
            index = end + 1
        else:
            parts.append(char)
            index += 1
    return "".join(parts)


def _filter_column_aliases(
    expression: str, frame: pd.DataFrame
) -> tuple[str, dict[str, str], dict[str, object]]:
    """Replace backtick/keyword column names with safe AST identifiers."""
    columns: dict[str, object] = {}
    ambiguous: set[str] = set()
    for original in frame.columns:
        name = str(original)
        if name in columns:
            ambiguous.add(name)
        else:
            columns[name] = original

    aliases: dict[str, str] = {}
    used = set(columns)

    def alias_for(name: str) -> str:
        if name not in columns:
            raise ValueError(f"unknown column {name!r}")
        if name in ambiguous:
            raise ValueError(f"ambiguous duplicate column name {name!r}")
        for index in range(len(aliases) + 1):
            alias = f"__pharmaml_filter_column_{index}__"
            if alias not in used and alias not in aliases:
                aliases[alias] = name
                return alias
        raise ValueError("could not allocate a safe filter-column alias")

    # The \x60 delimiter supports names with spaces and punctuation.
    # It is recognized only outside Python string literals and comments.
    prepared = _replace_backtick_column_refs(expression, alias_for)

    # Python keywords that are actual columns (pharma tables commonly use
    # "yield") cannot appear as bare ast.Name nodes. Tokenization avoids
    # rewriting matching text inside string literals.
    reserved_operators = {"and", "or", "not", "in", "is"}
    tokens = []
    try:
        for token in tokenize.generate_tokens(io.StringIO(prepared).readline):
            if (
                token.type == tokenize.NAME
                and keyword.iskeyword(token.string)
                and token.string not in reserved_operators
                and token.string in columns
            ):
                token = token._replace(string=alias_for(token.string))
            tokens.append(token)
    except (tokenize.TokenError, IndentationError) as exc:
        raise ValueError(f"invalid filter expression: {exc}") from exc
    return tokenize.untokenize(tokens), aliases, columns


def _filter_boolean_pair(left: object, right: object, *, conjunction: bool) -> object:
    """Combine boolean scalars/Series without Python truthiness on a Series."""
    if isinstance(left, pd.Series):
        if not pd.api.types.is_bool_dtype(left.dtype):
            raise TypeError("boolean operators require boolean comparisons")
        if isinstance(right, pd.Series):
            if not pd.api.types.is_bool_dtype(right.dtype):
                raise TypeError("boolean operators require boolean comparisons")
            return left & right if conjunction else left | right
        if isinstance(right, bool):
            return left & right if conjunction else left | right
        raise TypeError("boolean operators require boolean comparisons")
    if isinstance(right, pd.Series):
        if not pd.api.types.is_bool_dtype(right.dtype) or not isinstance(left, bool):
            raise TypeError("boolean operators require boolean comparisons")
        return left & right if conjunction else left | right
    if not isinstance(left, bool) or not isinstance(right, bool):
        raise TypeError("boolean operators require boolean comparisons")
    return (left and right) if conjunction else (left or right)


def _evaluate_filter_node(
    node: ast.AST,
    frame: pd.DataFrame,
    aliases: dict[str, str],
    columns: dict[str, object],
) -> object:
    """Evaluate the allowlisted filter AST; never call eval/exec or pandas.query."""
    if isinstance(node, ast.Name):
        name = aliases.get(node.id, node.id)
        if name not in columns:
            raise ValueError(f"unknown column {name!r}")
        return frame[columns[name]]

    if isinstance(node, ast.Constant):
        if isinstance(node.value, (str, int, float, bool)) or node.value is None:
            return node.value
        raise ValueError(f"unsupported literal {node.value!r}")

    if isinstance(node, (ast.List, ast.Tuple, ast.Set)):
        values = []
        for element in node.elts:
            value = _evaluate_filter_node(element, frame, aliases, columns)
            if isinstance(value, (pd.Series, list, tuple, set)):
                raise TypeError("membership lists may contain scalar literals only")
            values.append(value)
        return values

    if isinstance(node, ast.UnaryOp):
        value = _evaluate_filter_node(node.operand, frame, aliases, columns)
        if isinstance(node.op, ast.Not):
            if isinstance(value, pd.Series):
                if not pd.api.types.is_bool_dtype(value.dtype):
                    raise ValueError("'not' requires a boolean comparison")
                return ~value
            if isinstance(value, bool):
                return not value
            raise ValueError("'not' requires a boolean comparison")
        if isinstance(node.op, ast.USub) and isinstance(value, (int, float)):
            return -value
        if isinstance(node.op, ast.UAdd) and isinstance(value, (int, float)):
            return +value
        raise ValueError("unsupported unary operator")

    if isinstance(node, ast.BoolOp):
        if not isinstance(node.op, (ast.And, ast.Or)):
            raise TypeError("unsupported boolean operator")
        if not node.values:
            raise ValueError("empty boolean expression")
        result = _evaluate_filter_node(node.values[0], frame, aliases, columns)
        for child in node.values[1:]:
            right = _evaluate_filter_node(child, frame, aliases, columns)
            result = _filter_boolean_pair(
                result, right, conjunction=isinstance(node.op, ast.And)
            )
        return result

    if isinstance(node, ast.Compare):
        left = _evaluate_filter_node(node.left, frame, aliases, columns)
        combined: object | None = None
        for operator, comparator in zip(node.ops, node.comparators):
            right = _evaluate_filter_node(comparator, frame, aliases, columns)
            if isinstance(operator, (ast.In, ast.NotIn)):
                if not isinstance(right, (list, tuple, set)):
                    raise TypeError("'in' requires a literal list, tuple, or set")
                current = left.isin(list(right)) if isinstance(left, pd.Series) else left in right
                if isinstance(operator, ast.NotIn):
                    current = ~current if isinstance(current, pd.Series) else not current
            elif isinstance(operator, (ast.Is, ast.IsNot)) and right is None:
                if isinstance(left, pd.Series):
                    current = left.isna() if isinstance(operator, ast.Is) else left.notna()
                else:
                    current = left is None
                    if isinstance(operator, ast.IsNot):
                        current = not current
            else:
                comparisons = {
                    ast.Eq: lambda a, b: a == b,
                    ast.NotEq: lambda a, b: a != b,
                    ast.Lt: lambda a, b: a < b,
                    ast.LtE: lambda a, b: a <= b,
                    ast.Gt: lambda a, b: a > b,
                    ast.GtE: lambda a, b: a >= b,
                }
                operation = comparisons.get(type(operator))
                if operation is None:
                    raise ValueError(
                        f"unsupported comparison operator {type(operator).__name__}"
                    )
                current = operation(left, right)
            if combined is not None:
                combined = _filter_boolean_pair(combined, current, conjunction=True)
            else:
                combined = current
            left = right
        return combined

    raise ValueError(f"unsupported expression element: {type(node).__name__}")


def filter_frame(
    frame: pd.DataFrame,
    expression: str,
    *,
    _sentinel: None = None,
) -> tuple[pd.DataFrame, ReshapeReport]:
    """Filter rows using a safe, allowlisted expression language.

    Supported syntax: column comparisons, membership against literal
    collections, boolean and/or/not, parentheses, numeric unary signs,
    and scalar string/numeric/boolean/None literals. Column names with
    spaces or Python keywords may be wrapped in backticks. Attribute
    access, function calls, subscripting, comprehensions, arithmetic
    expressions and arbitrary Python are rejected before execution.
    """
    _require_frame(frame, "frame")
    if not isinstance(expression, str) or not expression.strip():
        raise ValueError("empty filter expression")
    if len(expression) > 4096:
        raise ValueError("filter expression exceeds the 4096-character limit")

    try:
        prepared, aliases, columns = _filter_column_aliases(expression, frame)
        tree = ast.parse(prepared, mode="eval")
        if sum(1 for _ in ast.walk(tree)) > 128:
            raise ValueError("filter expression exceeds the 128-node limit")
        mask = _evaluate_filter_node(tree.body, frame, aliases, columns)
        if isinstance(mask, bool):
            mask = pd.Series(mask, index=frame.index)
        if not isinstance(mask, pd.Series) or not pd.api.types.is_bool_dtype(mask.dtype):
            raise ValueError("filter expression must produce a boolean row mask")
        out = frame.loc[mask.fillna(False)].reset_index(drop=True)
    except Exception as exc:
        raise ValueError(f"invalid filter expression {expression!r}: {exc}") from exc

    if len(out) == len(frame):
        detail = "expression matched every row (no rows removed)"
    elif len(out) == 0:
        detail = "expression matched no rows — the output frame is empty"
    else:
        detail = f"kept {len(out):,} of {len(frame):,} rows"

    report = ReshapeReport(
        operation="filter",
        rows_in=len(frame),
        rows_out=len(out),
        columns_in=frame.shape[1],
        columns_out=out.shape[1],
        detail=detail + f"; expression: {expression}",
    )
    return out, report
