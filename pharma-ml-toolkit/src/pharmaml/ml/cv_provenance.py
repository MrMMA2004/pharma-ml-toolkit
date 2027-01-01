"""Canonical hashes for cross-validation membership and model inputs."""

from __future__ import annotations

import hashlib
import json
from collections.abc import Sequence
from typing import Any

import numpy as np

from pharmaml.exceptions import DataValidationError

__all__ = ["build_cv_provenance"]


def _index_sha256(values: np.ndarray) -> str:
    """Hash ordered source-row indices as portable little-endian int64."""
    return hashlib.sha256(
        np.asarray(values, dtype="<i8").tobytes(order="C")
    ).hexdigest()


def _ordered_json_sha256(value: Any) -> str:
    """Hash a canonical JSON value without platform-dependent spacing."""
    payload = json.dumps(
        value,
        ensure_ascii=False,
        sort_keys=True,
        separators=(",", ":"),
        default=str,
    ).encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def build_cv_provenance(
    fold_splits: Sequence[tuple[np.ndarray, np.ndarray]],
    *,
    row_indices: Sequence[int] | np.ndarray,
    source_rows: int,
    feature_names: Sequence[str],
    target: Sequence[Any] | np.ndarray,
) -> dict[str, Any]:
    """Build the same immutable provenance block for ML and DL CV.

    fold_splits contain local positions within the matrix passed to
    the estimator. row_indices maps those local positions back to
    positional rows in the registered source dataset. Raw row-index
    arrays are not persisted; each fold and the complete split receive
    SHA-256 digests.
    """
    if isinstance(source_rows, bool) or not isinstance(source_rows, int) or source_rows < 1:
        raise DataValidationError("CV source_rows must be a positive integer")
    mapped = np.asarray(row_indices)
    if mapped.ndim != 1 or not np.issubdtype(mapped.dtype, np.integer):
        raise DataValidationError(
            "CV row_indices must be a one-dimensional integer sequence"
        )
    if mapped.size == 0:
        raise DataValidationError("CV row_indices cannot be empty")
    mapped = np.asarray(mapped, dtype=np.int64)
    if np.any(mapped < 0) or np.any(mapped >= source_rows):
        raise DataValidationError(
            "CV row_indices fall outside the source dataset"
        )
    if np.unique(mapped).size != mapped.size:
        raise DataValidationError("CV row_indices must be unique")
    if len(fold_splits) < 2:
        raise DataValidationError("CV provenance requires at least two folds")

    target_values = np.asarray(target).reshape(-1)
    if target_values.size != mapped.size:
        raise DataValidationError(
            "CV target and row_indices are not row-aligned"
        )

    fold_rows: list[dict[str, Any]] = []
    validation_positions: list[np.ndarray] = []
    for fold_number, (train_local, validation_local) in enumerate(
        fold_splits,
        start=1,
    ):
        train_positions = np.asarray(train_local)
        validation_positions_local = np.asarray(validation_local)
        for label, positions in (
            ("training", train_positions),
            ("validation", validation_positions_local),
        ):
            if positions.ndim != 1 or not np.issubdtype(
                positions.dtype, np.integer
            ):
                raise DataValidationError(
                    f"fold {fold_number} {label} indices must be one-dimensional integers"
                )
            if positions.size == 0 or np.any(positions < 0) or np.any(
                positions >= mapped.size
            ):
                raise DataValidationError(
                    f"fold {fold_number} {label} indices are empty or out of bounds"
                )
            if np.unique(positions).size != positions.size:
                raise DataValidationError(
                    f"fold {fold_number} {label} indices contain duplicates"
                )
        train_positions = np.asarray(train_positions, dtype=np.int64)
        validation_positions_local = np.asarray(
            validation_positions_local, dtype=np.int64
        )
        if np.intersect1d(train_positions, validation_positions_local).size:
            raise DataValidationError(
                f"fold {fold_number} training and validation rows overlap"
            )
        validation_positions.append(validation_positions_local)
        train_source = mapped[train_positions]
        validation_source = mapped[validation_positions_local]
        fold_rows.append({
            "fold": fold_number,
            "train_rows": int(train_source.size),
            "validation_rows": int(validation_source.size),
            "train_indices_sha256": _index_sha256(train_source),
            "validation_indices_sha256": _index_sha256(validation_source),
        })

    all_validation = np.concatenate(validation_positions)
    if (
        all_validation.size != mapped.size
        or np.unique(all_validation).size != mapped.size
    ):
        raise DataValidationError(
            "CV validation folds must partition every training row exactly once"
        )

    training_rows_sha256 = _index_sha256(mapped)
    feature_list = [str(name) for name in feature_names]
    feature_order_sha256 = _ordered_json_sha256(feature_list)
    target_order_sha256 = _ordered_json_sha256({
        "dtype": str(target_values.dtype),
        "values": target_values.tolist(),
    })
    split_payload = {
        "source_rows": source_rows,
        "training_rows": int(mapped.size),
        "training_row_indices_sha256": training_rows_sha256,
        "folds": fold_rows,
    }
    return {
        "provenance_version": "pharmaml-cv-provenance/1",
        "fold_index_semantics": (
            "zero_based_positional_indices_over_registered_dataset_row_order"
        ),
        "source_rows": source_rows,
        "training_rows": int(mapped.size),
        "training_row_indices_sha256": training_rows_sha256,
        "fold_index_fingerprints": fold_rows,
        "split_fingerprint": _ordered_json_sha256(split_payload),
        "feature_order_sha256": feature_order_sha256,
        "target_order_sha256": target_order_sha256,
    }
