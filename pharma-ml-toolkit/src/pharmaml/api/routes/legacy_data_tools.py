"""Dataset utilities migrated from the retired desktop utilities page.

All operations use registered datasets and the maintained chemistry engines.
Name comparison is deliberately distinct from molecular identity matching.
"""
from __future__ import annotations

import re
import tempfile
from pathlib import Path
from typing import Any

import pandas as pd
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from pharmaml.chem.tables import annotate_with_smiles, compare_tables
from pharmaml.exceptions import DataValidationError, DependencyError
from pharmaml.pharma.approvals import filter_approved_drugs
from pharmaml.viz.report import export_docx

router = APIRouter(prefix="/datasets", tags=["datasets"])


class CompareTablesRequest(BaseModel):
    second_dataset_id: str = Field(min_length=1, max_length=128)
    column: str = Field(min_length=1, max_length=256)
    second_column: str | None = Field(default=None, max_length=256)
    normalize: bool = True
    strip_extension: bool = True
    lowercase: bool = True


class AnnotateSmilesRequest(BaseModel):
    reference_dataset_id: str = Field(min_length=1, max_length=128)
    name_columns: list[str] = Field(min_length=1, max_length=50)
    reference_name_column: str = Field(default="Ligand", min_length=1, max_length=256)
    reference_smiles_column: str = Field(default="SMILES", min_length=1, max_length=256)
    suffix: str = Field(default="_SMILES", min_length=1, max_length=64)


class ApprovedDrugsRequest(BaseModel):
    drug_column: str = Field(default="drug", min_length=1, max_length=256)
    approval_column: str = Field(
        default="regulatory approval", min_length=1, max_length=256
    )
    approval_status: str = Field(default="approved", min_length=1, max_length=128)


def _dataset_or_404(request: Request, dataset_id: str):
    record = request.app.state.dataset_store.get(dataset_id)
    if record is None:
        raise HTTPException(status_code=404, detail=f"Unknown dataset_id: {dataset_id}")
    return record


def _legacy_safe_stem(value: str, fallback: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "-", value).strip(" .-_")
    return (cleaned or fallback)[:72]


def _register_frame_artifact(
    request: Request,
    frame: pd.DataFrame,
    *,
    filename: str,
    kind: str,
    dataset_ids: list[str],
    metadata: dict[str, Any],
) -> dict[str, Any]:
    if frame.shape[0] * frame.shape[1] > 10_000_000:
        raise DataValidationError("The generated table exceeds the 10-million-cell export limit.")
    with tempfile.TemporaryDirectory(prefix="pharmaml-legacy-table-") as tmp:
        path = Path(tmp) / filename
        frame.to_csv(path, index=False, encoding="utf-8")
        data = path.read_bytes()
    try:
        record = request.app.state.artifact_store.register(
            kind=kind,
            filename=filename,
            content_type="text/csv",
            data=data,
            meta={
                "rows": len(frame),
                "columns": int(frame.shape[1]),
                "column_names": [str(column) for column in frame.columns],
                **metadata,
            },
            provenance={
                "workflow": "datasets",
                "dataset_id": dataset_ids[0],
                "utility": kind,
                "source_dataset_ids": dataset_ids,
                **metadata,
            },
        )
    except ValueError as exc:
        raise HTTPException(status_code=413, detail=str(exc)) from exc
    return record.view()


def _register_docx_artifact(
    request: Request,
    frame: pd.DataFrame,
    *,
    filename: str,
    dataset_id: str,
    metadata: dict[str, Any],
) -> dict[str, Any]:
    with tempfile.TemporaryDirectory(prefix="pharmaml-approved-report-") as tmp:
        path = Path(tmp) / filename
        export_docx(frame, path)
        data = path.read_bytes()
    try:
        record = request.app.state.artifact_store.register(
            kind="report",
            filename=filename,
            content_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            data=data,
            meta={
                "rows": len(frame),
                "columns": int(frame.shape[1]),
                "format": "docx",
                **metadata,
            },
            provenance={
                "workflow": "datasets",
                "dataset_id": dataset_id,
                "utility": "approved-drugs-report",
                **metadata,
            },
        )
    except ValueError as exc:
        raise HTTPException(status_code=413, detail=str(exc)) from exc
    return record.view()


@router.post("/{dataset_id}/compare")
def compare_registered_tables(
    dataset_id: str, req: CompareTablesRequest, request: Request
) -> dict[str, Any]:
    """Compare two registered name columns using the maintained table engine."""
    first = _dataset_or_404(request, dataset_id)
    second = _dataset_or_404(request, req.second_dataset_id)
    second_column = req.second_column or req.column
    if req.column not in first.frame.columns:
        raise HTTPException(
            status_code=422,
            detail=f"Column {req.column!r} is not in the first dataset.",
        )
    if second_column not in second.frame.columns:
        raise HTTPException(
            status_code=422,
            detail=f"Column {second_column!r} is not in the second dataset.",
        )
    left = first.frame[[req.column]].rename(columns={req.column: "_comparison_name"})
    right = second.frame[[second_column]].rename(
        columns={second_column: "_comparison_name"}
    )
    try:
        result = compare_tables(
            left,
            right,
            column="_comparison_name",
            normalize=req.normalize,
            strip_extension=req.strip_extension,
            lowercase=req.lowercase,
        )
        rows = [
            {"category": category, "name": name}
            for category, values in (
                ("common", result.common),
                ("only_in_first", result.only_in_a),
                ("only_in_second", result.only_in_b),
            )
            for name in values
        ]
        output = pd.DataFrame(rows, columns=["category", "name"])
        metadata = {
            "first_dataset_id": dataset_id,
            "second_dataset_id": req.second_dataset_id,
            "first_column": req.column,
            "second_column": second_column,
            "normalization": {
                "enabled": req.normalize,
                "strip_extension": req.strip_extension,
                "lowercase": req.lowercase,
            },
            "identity_semantics": "normalized-name-set comparison; not chemical identity",
        }
        artifact = _register_frame_artifact(
            request,
            output,
            filename=f"{_legacy_safe_stem(first.name, 'first')}-vs-{_legacy_safe_stem(second.name, 'second')}-comparison.csv",
            kind="table",
            dataset_ids=[dataset_id, req.second_dataset_id],
            metadata=metadata,
        )
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {
        "summary": result.summary(),
        "rows": {"common": result.common[:50], "only_in_first": result.only_in_a[:50], "only_in_second": result.only_in_b[:50]},
        "truncated": {
            "common": len(result.common) > 50,
            "only_in_first": len(result.only_in_a) > 50,
            "only_in_second": len(result.only_in_b) > 50,
        },
        "identity_semantics": "normalized-name-set comparison; not chemical identity",
        "artifact": artifact,
    }


@router.post("/{dataset_id}/annotate-smiles")
def annotate_registered_table(
    dataset_id: str, req: AnnotateSmilesRequest, request: Request
) -> dict[str, Any]:
    """Add reference SMILES columns by normalized ligand-name lookup."""
    source = _dataset_or_404(request, dataset_id)
    reference = _dataset_or_404(request, req.reference_dataset_id)
    try:
        annotated = annotate_with_smiles(
            source.frame,
            reference.frame,
            name_columns=req.name_columns,
            reference_name_column=req.reference_name_column,
            reference_smiles_column=req.reference_smiles_column,
            suffix=req.suffix,
        )
        metadata = {
            "reference_dataset_id": req.reference_dataset_id,
            "name_columns": req.name_columns,
            "reference_name_column": req.reference_name_column,
            "reference_smiles_column": req.reference_smiles_column,
            "suffix": req.suffix,
        }
        artifact = _register_frame_artifact(
            request,
            annotated,
            filename=f"{_legacy_safe_stem(source.name, 'dataset')}-smiles-annotated.csv",
            kind="table",
            dataset_ids=[dataset_id, req.reference_dataset_id],
            metadata=metadata,
        )
    except DataValidationError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    added_columns = [f"{column}{req.suffix}" for column in req.name_columns]
    mapped = sum(
        len(
            annotated.loc[
                annotated[column].fillna("").astype(str).str.strip().ne("")
            ]
        )
        for column in added_columns
    )
    return {
        "rows": len(annotated),
        "added_columns": added_columns,
        "mapped_cells": mapped,
        "unmatched_cells": max(0, len(annotated) * len(added_columns) - mapped),
        "source_dataset_id": dataset_id,
        "reference_dataset_id": req.reference_dataset_id,
        "artifact": artifact,
    }


@router.post("/{dataset_id}/approved-drugs")
def create_approved_drugs_report(
    dataset_id: str, req: ApprovedDrugsRequest, request: Request
) -> dict[str, Any]:
    """Build CSV and DOCX approved-drug reports from a registered table."""
    source = _dataset_or_404(request, dataset_id)
    try:
        names = filter_approved_drugs(
            source.frame,
            drug_column=req.drug_column,
            approval_column=req.approval_column,
            approval_status=req.approval_status,
        )
        frame = pd.DataFrame({"drug": names})
        metadata = {
            "drug_column": req.drug_column,
            "approval_column": req.approval_column,
            "approval_status": req.approval_status.strip(),
            "approved_unique_count": len(names),
        }
        stem = _legacy_safe_stem(source.name, "approved-drugs")
        csv_artifact = _register_frame_artifact(
            request,
            frame,
            filename=f"{stem}-approved-drugs.csv",
            kind="table",
            dataset_ids=[dataset_id],
            metadata=metadata,
        )
        docx_artifact = _register_docx_artifact(
            request,
            frame,
            filename=f"{stem}-approved-drugs.docx",
            dataset_id=dataset_id,
            metadata=metadata,
        )
    except (DataValidationError, DependencyError) as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return {
        "count": len(names),
        "drug_names": names[:100],
        "truncated": len(names) > 100,
        "csv_artifact": csv_artifact,
        "docx_artifact": docx_artifact,
    }
