"""Dataset-backed cell-line response and biomarker analysis for Studio.

The route deliberately consumes session-registered datasets. It does not
synthesize screens, read arbitrary paths, or mutate source datasets.
"""

from __future__ import annotations

from typing import Any, Literal

import pandas as pd
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from pharmaml.biology import (
    audit_response_table,
    call_sensitive_resistant,
    collapse_replicates,
    direction_of_association,
    impute_expression,
    load_response_table,
    most_variable_genes,
    normalize_expression,
    replicate_variability,
    response_matrix,
    sensitivity_associations,
    summarize_compounds,
    top_biomarkers,
)
from pharmaml.exceptions import DataValidationError

from ..stores import DatasetStore, json_safe

router = APIRouter(prefix="/biology", tags=["biology"])

_MAX_SCREEN_ROWS = 100_000
_MAX_SCREEN_COLUMNS = 500
_MAX_EXPRESSION_ROWS = 2_000
_MAX_EXPRESSION_COLUMNS = 5_000
_MAX_EXPRESSION_CELLS = 5_000_000
_MAX_TABLE_ROWS = 500
_MAX_MATRIX_ROWS = 200
_MAX_MATRIX_COLUMNS = 100


class CellLineAnalysisRequest(BaseModel):
    """One bounded operation over registered cell-line datasets."""

    operation: Literal["screen-audit", "sensitivity-matrix", "variable-genes", "biomarkers"]
    screen_dataset_id: str | None = Field(default=None, min_length=1, max_length=128)
    expression_dataset_id: str | None = Field(default=None, min_length=1, max_length=128)
    cell_column: str = Field(default="cell_line", min_length=1, max_length=256)
    compound_column: str = Field(default="compound", min_length=1, max_length=256)
    tissue_column: str | None = Field(default=None, min_length=1, max_length=256)
    metrics: list[str] | None = Field(default=None, max_length=50)
    metric: str | None = Field(default=None, min_length=1, max_length=256)
    compound: str | None = Field(default=None, min_length=1, max_length=256)
    sensitive_quantile: float = Field(default=0.25, gt=0.0, lt=1.0)
    resistant_quantile: float = Field(default=0.75, gt=0.0, lt=1.0)
    lower_is_sensitive: bool = True
    expression_cell_column: str = Field(default="cell_line", min_length=1, max_length=256)
    top_n: int = Field(default=20, ge=1, le=500)
    method: Literal["spearman", "pearson"] = "spearman"
    log_transform: bool = True
    z_score: bool = True
    impute_strategy: Literal["none", "median", "mean"] = "median"
    fdr_alpha: float = Field(default=0.05, gt=0.0, lt=1.0)
    min_cell_lines: int = Field(default=3, ge=2, le=100)


def _dataset_frame(request: Request, dataset_id: str | None, label: str) -> pd.DataFrame:
    if not dataset_id:
        raise HTTPException(status_code=422, detail=f"{label} dataset is required.")
    store: DatasetStore = request.app.state.dataset_store
    record = store.get(dataset_id)
    if record is None:
        raise HTTPException(status_code=404, detail=f"Unknown or trashed {label} dataset_id.")
    return record.frame.copy(deep=True)


def _bounded_frame(frame: pd.DataFrame, label: str, *, rows: int, columns: int, cells: int) -> None:
    if frame.empty:
        raise HTTPException(status_code=422, detail=f"{label} dataset is empty.")
    if frame.shape[0] > rows:
        raise HTTPException(status_code=413, detail=f"{label} exceeds the {rows:,}-row analysis limit.")
    if frame.shape[1] > columns:
        raise HTTPException(status_code=413, detail=f"{label} exceeds the {columns:,}-column analysis limit.")
    if frame.shape[0] * frame.shape[1] > cells:
        raise HTTPException(status_code=413, detail=f"{label} exceeds the {cells:,}-cell analysis budget.")


def _records(frame: pd.DataFrame, limit: int = _MAX_TABLE_ROWS) -> dict[str, Any]:
    return {
        "columns": [str(column) for column in frame.columns],
        "rows": json_safe(frame.head(limit).to_dict(orient="records")),
        "total_rows": int(len(frame)),
        "truncated": len(frame) > limit,
    }


def _load_screen(request: Request, req: CellLineAnalysisRequest):
    frame = _dataset_frame(request, req.screen_dataset_id, "screen")
    _bounded_frame(
        frame,
        "Screen",
        rows=_MAX_SCREEN_ROWS,
        columns=_MAX_SCREEN_COLUMNS,
        cells=5_000_000,
    )
    for identifier_column in (req.cell_column, req.compound_column):
        if identifier_column not in frame.columns:
            raise HTTPException(
                status_code=422,
                detail=f"Required identifier column {identifier_column!r} is not present in the screen.",
            )
        # Identifiers are keys, not measurements. StringDtype gives exact,
        # stable joins to the expression matrix while preserving missing IDs.
        frame[identifier_column] = frame[identifier_column].astype("string")
    if req.tissue_column is not None and req.tissue_column in frame.columns:
        frame[req.tissue_column] = frame[req.tissue_column].astype("string")
    try:
        screen = load_response_table(
            frame.reset_index(drop=True),
            cell_column=req.cell_column,
            compound_column=req.compound_column,
            tissue_column=req.tissue_column,
            metrics=req.metrics,
        )
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return screen


def _load_expression(request: Request, req: CellLineAnalysisRequest) -> pd.DataFrame:
    frame = _dataset_frame(request, req.expression_dataset_id, "expression")
    _bounded_frame(
        frame,
        "Expression",
        rows=_MAX_EXPRESSION_ROWS,
        columns=_MAX_EXPRESSION_COLUMNS,
        cells=_MAX_EXPRESSION_CELLS,
    )
    if req.expression_cell_column not in frame.columns:
        raise HTTPException(
            status_code=422,
            detail=f"Expression cell-line column {req.expression_cell_column!r} is not present.",
        )
    identifiers = frame[req.expression_cell_column]
    if identifiers.isna().any():
        raise HTTPException(status_code=422, detail="Expression cell-line identifiers contain missing values.")
    expression = frame.drop(columns=[req.expression_cell_column]).copy()
    expression.index = identifiers.astype(str)
    expression.index.name = req.expression_cell_column
    if expression.index.has_duplicates:
        raise HTTPException(status_code=422, detail="Expression cell-line identifiers must be unique.")
    if expression.shape[1] < 1:
        raise HTTPException(status_code=422, detail="Expression dataset has no gene columns.")
    return expression


@router.post("/analyze")
def analyze_cell_line_data(req: CellLineAnalysisRequest, request: Request) -> dict[str, Any]:
    """Run a real-data cell-line analysis over session-registered datasets."""
    try:
        if req.operation in {"screen-audit", "sensitivity-matrix", "biomarkers"}:
            screen = _load_screen(request, req)
        else:
            screen = None

        if req.operation == "screen-audit":
            assert screen is not None
            audit = audit_response_table(screen, n_min=req.min_cell_lines)
            variability = replicate_variability(screen)
            collapsed = collapse_replicates(screen, add_cv=True)
            metric = req.metric
            summary = summarize_compounds(collapsed, metric) if metric else None
            return {
                "operation": req.operation,
                "screen": {
                    "n_rows": int(len(screen.frame)),
                    "n_cell_lines": len(screen.cell_lines),
                    "n_compounds": len(screen.compounds),
                    "n_pairs": int(screen.n_pairs),
                    "metrics": list(screen.metrics),
                    "compounds": list(screen.compounds),
                    "summary": screen.summary(),
                },
                "audit": _records(audit),
                "replicate_variability": _records(variability),
                "compound_summary": _records(summary) if summary is not None else None,
                "note": "Read-only audit. Duplicate pairs are reported before the median-collapse step; the registered source dataset is unchanged.",
            }

        if req.operation == "sensitivity-matrix":
            assert screen is not None
            if not req.metric:
                raise HTTPException(status_code=422, detail="A response metric is required for the sensitivity matrix.")
            if req.compound and req.compound not in screen.compounds:
                raise HTTPException(status_code=422, detail=f"Compound {req.compound!r} is not present in the screen.")
            collapsed = collapse_replicates(screen, add_cv=True)
            matrix = response_matrix(collapsed, req.metric)
            calls = None
            if req.compound:
                calls = call_sensitive_resistant(
                    matrix[req.compound],
                    sensitive_quantile=req.sensitive_quantile,
                    resistant_quantile=req.resistant_quantile,
                    lower_is_sensitive=req.lower_is_sensitive,
                )
            shown = matrix.iloc[:_MAX_MATRIX_ROWS, :_MAX_MATRIX_COLUMNS]
            return {
                "operation": req.operation,
                "metric": req.metric,
                "n_cell_lines": int(matrix.shape[0]),
                "n_compounds": int(matrix.shape[1]),
                "matrix": {
                    "index_name": str(matrix.index.name or req.cell_column),
                    "columns": [str(column) for column in shown.columns],
                    "rows": json_safe(shown.reset_index().to_dict(orient="records")),
                    "truncated_rows": matrix.shape[0] > _MAX_MATRIX_ROWS,
                    "truncated_columns": matrix.shape[1] > _MAX_MATRIX_COLUMNS,
                },
                "sensitivity_calls": (
                    json_safe(
                        [
                            {"cell_line": str(index), "call": str(value)}
                            for index, value in calls.items()
                        ]
                    )
                    if calls is not None
                    else None
                ),
                "direction": "lower values indicate greater sensitivity" if req.lower_is_sensitive else "higher values indicate greater sensitivity",
                "note": "Replicate pairs are collapsed by the engine's median rule before pivoting; untested pairs remain missing.",
            }

        expression = _load_expression(request, req)
        if req.operation == "variable-genes":
            try:
                ranked_names = most_variable_genes(expression, n=req.top_n)
            except DataValidationError as exc:
                raise HTTPException(status_code=422, detail=str(exc)) from exc
            numeric = expression.apply(pd.to_numeric, errors="coerce")
            medians = numeric.median(axis=0)
            mads = (numeric - medians).abs().median(axis=0)
            ranked = pd.DataFrame(
                [{"gene": name, "mad": float(mads[name]) if pd.notna(mads[name]) else None}
                 for name in ranked_names]
            )
            return {
                "operation": req.operation,
                "n_cell_lines": int(expression.shape[0]),
                "n_genes": int(expression.shape[1]),
                "ranked_genes": _records(ranked, limit=req.top_n),
                "method": "median absolute deviation (MAD), descending; ties are resolved by gene name",
            }

        assert screen is not None
        if not req.metric:
            raise HTTPException(status_code=422, detail="A response metric is required for biomarker discovery.")
        if not req.compound:
            raise HTTPException(status_code=422, detail="A compound is required for biomarker discovery.")
        collapsed = collapse_replicates(screen)
        matrix = response_matrix(collapsed, req.metric)
        if req.compound not in matrix.columns:
            raise HTTPException(status_code=422, detail=f"Compound {req.compound!r} is not present in the response matrix.")
        overlap = sorted(set(expression.index).intersection(set(matrix.index)))
        if len(overlap) < req.min_cell_lines:
            raise HTTPException(
                status_code=422,
                detail=f"Only {len(overlap)} cell line(s) overlap between response and expression datasets; at least {req.min_cell_lines} are required.",
            )
        aligned_expression = expression.loc[overlap]
        response_values = matrix.loc[overlap, req.compound]
        valid = response_values.notna()
        aligned_expression = aligned_expression.loc[valid]
        response_values = response_values.loc[valid]
        if len(response_values) < req.min_cell_lines:
            raise HTTPException(
                status_code=422,
                detail=f"Only {len(response_values)} cell line(s) have both expression and response values; at least {req.min_cell_lines} are required.",
            )
        normalized = normalize_expression(
            aligned_expression,
            log_transform=req.log_transform,
            z_score=req.z_score,
        )
        if req.impute_strategy != "none":
            normalized = impute_expression(normalized, strategy=req.impute_strategy)
        associations = sensitivity_associations(
            normalized,
            response_values,
            method=req.method,
            fdr_alpha=req.fdr_alpha,
        )
        top = top_biomarkers(associations, n=req.top_n, only_significant=False).copy()
        top["direction"] = top["rho"].map(
            lambda rho: direction_of_association(
                rho, lower_is_sensitive=req.lower_is_sensitive
            )
        )
        return {
            "operation": req.operation,
            "compound": req.compound,
            "metric": req.metric,
            "method": req.method,
            "n_cell_lines_overlap": int(len(response_values)),
            "n_genes_tested": int(len(associations)),
            "n_significant": int(associations["significant"].sum()),
            "top_biomarkers": _records(top, limit=req.top_n),
            "normalization": {
                "log_transform": req.log_transform,
                "z_score": req.z_score,
                "impute_strategy": req.impute_strategy,
                "fdr_alpha": req.fdr_alpha,
            },
            "direction": "lower values indicate greater sensitivity" if req.lower_is_sensitive else "higher values indicate greater sensitivity",
            "note": "Associations are exploratory correlations with Benjamini-Hochberg FDR correction; they are not causal evidence or clinical recommendations.",
        }
    except HTTPException:
        raise
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except (KeyError, ValueError, TypeError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
