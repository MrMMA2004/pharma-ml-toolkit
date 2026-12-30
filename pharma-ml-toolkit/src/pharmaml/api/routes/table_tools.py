"""Dataset table reshaping API.

The operations are the validated engines in :mod:`pharmaml.utils.reshape`.
Preview never mutates the selected dataset. Registration is a separate,
explicit action so callers can inspect the resulting columns and choose
the correct modelling target before creating a derived dataset.
"""

from __future__ import annotations

import tempfile
from collections import Counter
from pathlib import Path
from typing import Any, Literal

import pandas as pd
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from pharmaml.data import load_dataset
from pharmaml.exceptions import DataValidationError
from pharmaml.utils.reshape import (
    ReshapeReport,
    clean_strings,
    combine_frames,
    filter_frame,
    groupby_summary,
    merge_frames,
    pivot_table,
    resample_timeseries,
    rolling_window,
)

from ..stores import MAX_UPLOAD_BYTES, DatasetStore, json_safe

router = APIRouter(prefix="/datasets", tags=["datasets"])

MAX_TABLE_TOOL_ROWS = 100_000
MAX_TABLE_TOOL_INPUT_CELLS = 5_000_000
MAX_TABLE_TOOL_OUTPUT_CELLS = 10_000_000
MAX_TABLE_TOOL_PREVIEW_ROWS = 40


class TableReshapeRequest(BaseModel):
    """One bounded table operation over registered datasets."""

    operation: Literal[
        "combine",
        "merge",
        "groupby",
        "pivot",
        "clean_strings",
        "resample",
        "rolling",
        "filter",
    ]
    action: Literal["preview", "register"] = "preview"
    second_dataset_id: str | None = None

    # Combine
    axis: Literal[0, 1] = 0
    keys: list[str] | None = Field(default=None, min_length=2, max_length=2)

    # Merge
    on: str | None = Field(default=None, min_length=1, max_length=256)
    how: Literal["inner", "left", "outer"] = "left"

    # GroupBy and pivot
    by: list[str] = Field(default_factory=list, max_length=12)
    aggregations: dict[str, list[str]] | None = None
    index: list[str] = Field(default_factory=list, max_length=12)
    columns: str | None = Field(default=None, max_length=256)
    values: str | None = Field(default=None, max_length=256)
    aggfunc: Literal[
        "mean", "median", "std", "min", "max", "count", "sum", "nunique"
    ] = "mean"

    # String cleaning
    column: str | None = Field(default=None, max_length=256)
    strip: bool = True
    lowercase: bool = False
    uppercase: bool = False
    collapse_whitespace: bool = True
    drop_missing: bool = False

    # Time-series
    time_column: str | None = Field(default=None, max_length=256)
    value_columns: list[str] = Field(default_factory=list, max_length=50)
    rule: str | None = Field(default=None, max_length=32)
    aggregation: Literal[
        "mean", "median", "std", "min", "max", "count", "sum", "nunique"
    ] = "mean"
    window: int = Field(default=3, ge=2, le=MAX_TABLE_TOOL_ROWS)
    min_periods: int = Field(default=1, ge=1, le=MAX_TABLE_TOOL_ROWS)

    # Safe expression language
    expression: str | None = Field(default=None, max_length=4096)

    # Explicit registration contract
    target: str | None = Field(default=None, max_length=256)
    task: Literal["classification", "regression"] | None = None


def _report_payload(report: ReshapeReport) -> dict[str, Any]:
    return {
        "operation": report.operation,
        "rows_in": int(report.rows_in),
        "rows_out": int(report.rows_out),
        "columns_in": int(report.columns_in),
        "columns_out": int(report.columns_out),
        "detail": report.detail,
        "dropped": list(report.dropped),
        "summary": report.summary_line(),
    }


def _check_input_frame(frame: pd.DataFrame, label: str) -> None:
    if frame.empty:
        raise ValueError(f"{label} is empty.")
    if len(frame) > MAX_TABLE_TOOL_ROWS:
        raise ValueError(
            f"{label} has {len(frame):,} rows; table tools are bounded to "
            f"{MAX_TABLE_TOOL_ROWS:,} rows per input."
        )
    if frame.shape[1] > 500:
        raise ValueError(f"{label} has more than 500 columns.")
    if frame.shape[0] * frame.shape[1] > MAX_TABLE_TOOL_INPUT_CELLS:
        raise ValueError(
            f"{label} exceeds the Table Tools input budget of "
            f"{MAX_TABLE_TOOL_INPUT_CELLS:,} cells."
        )


def _estimate_merge_rows(
    left: pd.DataFrame,
    right: pd.DataFrame,
    *,
    on: str,
    how: Literal["inner", "left", "outer"],
) -> int:
    """Estimate join cardinality without materializing a potentially huge join.

    pandas merges matching null keys with other null keys. Series.value_counts
    plus aligned counts follows that behavior while keeping the preflight
    bounded by the number of distinct keys, not the many-to-many output.
    """
    left_counts = left[on].value_counts(dropna=False, sort=False).rename("left")
    right_counts = right[on].value_counts(dropna=False, sort=False).rename("right")
    counts = pd.concat([left_counts, right_counts], axis=1)
    left_n = counts["left"].fillna(0)
    right_n = counts["right"].fillna(0)

    matched_rows = int((left_n * right_n).sum())
    if how == "inner":
        return matched_rows

    unmatched_left = int(left_n[right_n == 0].sum())
    if how == "left":
        return matched_rows + unmatched_left

    unmatched_right = int(right_n[left_n == 0].sum())
    return matched_rows + unmatched_left + unmatched_right


def _guard_estimated_shape(operation: str, rows: int, columns: int) -> None:
    estimated_cells = rows * columns
    if estimated_cells > MAX_TABLE_TOOL_OUTPUT_CELLS:
        raise ValueError(
            f"{operation} is estimated to produce {rows:,} rows × {columns:,} "
            f"columns ({estimated_cells:,} cells), exceeding the Table Tools "
            f"output budget of {MAX_TABLE_TOOL_OUTPUT_CELLS:,} cells."
        )


def _execute_operation(
    source: pd.DataFrame,
    second: pd.DataFrame | None,
    req: TableReshapeRequest,
) -> tuple[pd.DataFrame, ReshapeReport]:
    _check_input_frame(source, "The selected dataset")
    if req.operation in {"combine", "merge"}:
        if second is None:
            raise ValueError(
                f"{req.operation} requires a second registered dataset."
            )
        _check_input_frame(second, "The second dataset")
    elif req.second_dataset_id:
        raise ValueError(
            "second_dataset_id is only valid for Combine or Merge."
        )

    if req.operation == "combine":
        assert second is not None
        if req.axis == 0:
            union_columns = list(dict.fromkeys([*source.columns, *second.columns]))
            if "source_frame" not in union_columns:
                union_columns.append("source_frame")
            estimated_rows = len(source) + len(second)
            estimated_columns = len(union_columns)
        else:
            estimated_rows = len(source)
            estimated_columns = source.shape[1] + second.shape[1]
        _guard_estimated_shape("Combine", estimated_rows, estimated_columns)
        return combine_frames(
            [source, second],
            axis=req.axis,
            keys=req.keys,
        )
    if req.operation == "merge":
        assert second is not None
        if not req.on:
            raise ValueError("Merge requires a shared key column.")
        if req.on not in source.columns:
            raise ValueError(
                f"Merge key {req.on!r} is missing from the selected dataset."
            )
        if req.on not in second.columns:
            raise ValueError(
                f"Merge key {req.on!r} is missing from the second dataset."
            )
        estimated_rows = _estimate_merge_rows(
            source,
            second,
            on=req.on,
            how=req.how,
        )
        estimated_columns = source.shape[1] + second.shape[1] - 1
        estimated_cells = estimated_rows * estimated_columns
        if estimated_cells > MAX_TABLE_TOOL_OUTPUT_CELLS:
            raise ValueError(
                f"Merge is estimated to produce {estimated_rows:,} rows × "
                f"{estimated_columns:,} columns ({estimated_cells:,} cells), "
                f"exceeding the Table Tools output budget of "
                f"{MAX_TABLE_TOOL_OUTPUT_CELLS:,} cells. Check duplicate join "
                "keys or aggregate the inputs before merging."
            )
        return merge_frames(source, second, on=req.on, how=req.how)
    if req.operation == "groupby":
        if not req.by:
            raise ValueError("GroupBy requires at least one grouping column.")
        missing_keys = [column for column in req.by if column not in source.columns]
        if missing_keys:
            raise ValueError(f"GroupBy key column(s) are missing: {missing_keys}")
        group_count = int(source.groupby(req.by, dropna=False, sort=False).ngroups)
        if req.aggregations is None:
            numeric_values = [
                column
                for column in source.select_dtypes(include="number").columns
                if column not in req.by
            ]
            aggregation_count = len(numeric_values) * 5
        else:
            aggregation_count = sum(len(items) for items in req.aggregations.values())
        _guard_estimated_shape(
            "GroupBy",
            group_count,
            len(req.by) + aggregation_count,
        )
        return groupby_summary(
            source,
            by=req.by,
            aggregations=req.aggregations,
        )
    if req.operation == "pivot":
        if not req.index or not req.columns or not req.values:
            raise ValueError(
                "Pivot requires row index, pivot column, and value column."
            )
        missing_columns = [
            column
            for column in [*req.index, req.columns, req.values]
            if column not in source.columns
        ]
        if missing_columns:
            raise ValueError(f"Pivot column(s) are missing: {missing_columns}")
        unique_rows = int(source[req.index].drop_duplicates().shape[0])
        unique_pivot_values = int(source[req.columns].nunique(dropna=True))
        _guard_estimated_shape(
            "Pivot",
            unique_rows,
            len(req.index) + unique_pivot_values,
        )
        return pivot_table(
            source,
            index=req.index,
            columns=req.columns,
            values=req.values,
            aggfunc=req.aggfunc,
        )
    if req.operation == "clean_strings":
        if not req.column:
            raise ValueError("Clean text requires a column.")
        return clean_strings(
            source,
            column=req.column,
            strip=req.strip,
            lowercase=req.lowercase,
            uppercase=req.uppercase,
            collapse_whitespace=req.collapse_whitespace,
            drop_missing=req.drop_missing,
        )
    if req.operation == "resample":
        if not req.time_column or not req.value_columns or not req.rule:
            raise ValueError(
                "Resample requires a time column, value columns, and frequency."
            )
        return resample_timeseries(
            source,
            time_column=req.time_column,
            value_columns=req.value_columns,
            rule=req.rule,
            aggregation=req.aggregation,
        )
    if req.operation == "rolling":
        if not req.time_column or not req.value_columns:
            raise ValueError(
                "Rolling requires a time column and at least one value column."
            )
        return rolling_window(
            source,
            time_column=req.time_column,
            value_columns=req.value_columns,
            window=req.window,
            aggregation=req.aggregation,
            min_periods=req.min_periods,
        )
    if req.operation == "filter":
        if not req.expression:
            raise ValueError("Filter requires an expression.")
        return filter_frame(source, req.expression)

    # Pydantic's Literal field makes this unreachable for validated requests.
    raise ValueError(f"Unsupported table operation: {req.operation!r}")


def _preview_payload(frame: pd.DataFrame) -> dict[str, Any]:
    rows = [
        [json_safe(value) for value in row]
        for row in frame.head(MAX_TABLE_TOOL_PREVIEW_ROWS).itertuples(
            index=False, name=None
        )
    ]
    return {
        "columns": [str(column) for column in frame.columns],
        "rows": rows,
        "n_rows": len(frame),
        "returned": len(rows),
        "truncated": len(frame) > len(rows),
    }


def _register_result(
    result: pd.DataFrame,
    report: ReshapeReport,
    source_record: Any,
    source_dataset_id: str,
    second_dataset_id: str | None,
    req: TableReshapeRequest,
    store: DatasetStore,
) -> dict[str, Any]:
    if result.empty:
        raise DataValidationError(
            "The operation produced no rows; an empty dataset cannot be registered."
        )
    if result.shape[0] * result.shape[1] > MAX_TABLE_TOOL_OUTPUT_CELLS:
        raise DataValidationError(
            "The result exceeds the table-tools output size limit."
        )
    if result.columns.has_duplicates:
        raise DataValidationError(
            "The result contains duplicate column names and cannot be registered safely."
        )
    if not req.target:
        raise DataValidationError(
            "Choose a target column from the preview before registering the result."
        )
    if req.target not in result.columns:
        raise DataValidationError(
            f"Target column {req.target!r} is not present in the result. "
            f"Available columns: {[str(column) for column in result.columns[:30]]}"
        )
    missing_target = int(result[req.target].isna().sum())
    if missing_target:
        raise DataValidationError(
            f"Target column {req.target!r} has {missing_target:,} missing value(s). "
            "Choose a complete target or clean the missing rows before registering."
        )

    task = req.task
    if task is None and req.target == source_record.target:
        task = source_record.task

    with tempfile.TemporaryDirectory(prefix="pharmaml-reshape-") as tmp:
        path = Path(tmp) / "reshaped.csv"
        result.to_csv(path, index=False, encoding="utf-8")
        raw_bytes = path.read_bytes()
        if len(raw_bytes) > MAX_UPLOAD_BYTES:
            raise DataValidationError(
                f"The result is {len(raw_bytes):,} bytes; the session upload limit "
                f"is {MAX_UPLOAD_BYTES:,} bytes."
            )
        dataset = load_dataset(
            path,
            target=req.target,
            task=task,
        )

    provenance = {
        "workflow": "datasets",
        "kind": "table-reshape",
        "operation": req.operation,
        "source_dataset_id": source_dataset_id,
        "second_dataset_id": second_dataset_id,
        "target": req.target,
        "task": dataset.task,
        "parameters": {
            "axis": req.axis if req.operation == "combine" else None,
            "keys": req.keys if req.operation == "combine" else None,
            "on": req.on if req.operation == "merge" else None,
            "how": req.how if req.operation == "merge" else None,
            "by": req.by if req.operation == "groupby" else None,
            "aggregations": req.aggregations if req.operation == "groupby" else None,
            "index": req.index if req.operation == "pivot" else None,
            "pivot_columns": req.columns if req.operation == "pivot" else None,
            "values": req.values if req.operation == "pivot" else None,
            "aggfunc": req.aggfunc if req.operation == "pivot" else None,
            "column": req.column if req.operation == "clean_strings" else None,
            "strip": req.strip if req.operation == "clean_strings" else None,
            "lowercase": req.lowercase if req.operation == "clean_strings" else None,
            "uppercase": req.uppercase if req.operation == "clean_strings" else None,
            "collapse_whitespace": (
                req.collapse_whitespace if req.operation == "clean_strings" else None
            ),
            "drop_missing": req.drop_missing if req.operation == "clean_strings" else None,
            "time_column": (
                req.time_column if req.operation in {"resample", "rolling"} else None
            ),
            "value_columns": (
                req.value_columns if req.operation in {"resample", "rolling"} else None
            ),
            "rule": req.rule if req.operation == "resample" else None,
            "aggregation": (
                req.aggregation if req.operation in {"resample", "rolling"} else None
            ),
            "window": req.window if req.operation == "rolling" else None,
            "min_periods": req.min_periods if req.operation == "rolling" else None,
            "expression": req.expression if req.operation == "filter" else None,
        },
        "report": _report_payload(report),
    }
    filename = (
        f"{Path(source_record.source_filename).stem or 'dataset'}-"
        f"{req.operation}.csv"
    )
    record = store.register(
        dataset,
        name=f"{source_record.name} ({req.operation})",
        source_bytes=len(raw_bytes),
        source_filename=filename,
        raw_bytes=raw_bytes,
        derived=provenance,
    )
    return {
        "source_dataset_id": source_dataset_id,
        "dataset": record.view(preview_rows=10),
        "report": _report_payload(report),
    }


@router.post("/{dataset_id}/reshape")
def reshape_dataset(
    dataset_id: str,
    req: TableReshapeRequest,
    request: Request,
) -> dict[str, Any]:
    """Preview a table operation, then optionally register its derived dataset."""
    store: DatasetStore = request.app.state.dataset_store
    source_record = store.get(dataset_id)
    if source_record is None:
        raise HTTPException(status_code=404, detail="Unknown dataset_id.")

    second_record = None
    if req.second_dataset_id:
        second_record = store.get(req.second_dataset_id)
        if second_record is None:
            raise HTTPException(
                status_code=404, detail="Unknown second_dataset_id."
            )
    try:
        result, report = _execute_operation(
            source_record.frame,
            second_record.frame if second_record is not None else None,
            req,
        )
        if req.operation == "combine" and req.axis == 1 and second_record is not None:
            left_columns = [str(column) for column in source_record.frame.columns]
            right_columns = [str(column) for column in second_record.frame.columns]
            counts = Counter(left_columns + right_columns)
            left_prefix = (
                Path(source_record.source_filename).stem or "source"
            )
            right_prefix = (
                Path(second_record.source_filename).stem or "second"
            )
            if left_prefix == right_prefix:
                left_prefix = f"{left_prefix}_{dataset_id[-6:]}"
                right_prefix = (
                    f"{right_prefix}_{second_record.dataset_id[-6:]}"
                )
            result.columns = [
                *[
                    f"{left_prefix}::{column}" if counts[column] > 1 else column
                    for column in left_columns
                ],
                *[
                    f"{right_prefix}::{column}" if counts[column] > 1 else column
                    for column in right_columns
                ],
            ]
        else:
            # Preview labels and the explicit target field must use the same
            # string representation; pandas may produce integer or tuple
            # column labels for some reshape operations.
            result.columns = [str(column) for column in result.columns]
        if result.shape[0] * result.shape[1] > MAX_TABLE_TOOL_OUTPUT_CELLS:
            raise ValueError("The result exceeds the table-tools output size limit.")
        if req.action == "preview":
            suggested_target = (
                source_record.target
                if source_record.target in result.columns
                else None
            )
            return {
                "mode": "preview",
                "source_dataset_id": dataset_id,
                "second_dataset_id": req.second_dataset_id,
                "shape": [int(result.shape[0]), int(result.shape[1])],
                "preview": _preview_payload(result),
                "suggested_target": suggested_target,
                "report": _report_payload(report),
            }
        return {
            "mode": "registered",
            **_register_result(
                result,
                report,
                source_record,
                dataset_id,
                req.second_dataset_id,
                req,
                store,
            ),
        }
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except (ValueError, TypeError, KeyError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
