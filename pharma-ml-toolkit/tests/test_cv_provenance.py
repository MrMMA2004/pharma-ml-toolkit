"""Shared ML/DL cross-validation provenance fingerprints."""

from __future__ import annotations

import numpy as np
import pytest
from sklearn.model_selection import KFold

from pharmaml.exceptions import DataValidationError
from pharmaml.ml.cv_provenance import build_cv_provenance


def _example(*, row_indices=None, feature_names=("x1", "x2"), target=None):
    rows = 12
    splits = list(KFold(n_splits=3, shuffle=False).split(np.arange(rows)))
    return build_cv_provenance(
        splits,
        row_indices=(
            np.arange(rows, dtype=np.int64)
            if row_indices is None
            else row_indices
        ),
        source_rows=24 if row_indices is not None else rows,
        feature_names=feature_names,
        target=(
            np.arange(rows, dtype=float)
            if target is None
            else target
        ),
    )


def test_fingerprint_is_deterministic_and_contains_exact_fold_counts():
    first = _example()
    second = _example()
    assert first == second
    assert len(first["split_fingerprint"]) == 64
    assert len(first["feature_order_sha256"]) == 64
    assert len(first["target_order_sha256"]) == 64
    assert first["source_rows"] == first["training_rows"] == 12
    assert len(first["fold_index_fingerprints"]) == 3
    assert [
        (fold["train_rows"], fold["validation_rows"])
        for fold in first["fold_index_fingerprints"]
    ] == [(8, 4), (8, 4), (8, 4)]


def test_source_row_mapping_is_used_in_fold_digests():
    source_rows = np.asarray([1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 21, 23])
    provenance = _example(row_indices=source_rows)
    expected = source_rows[np.asarray([4, 5, 6, 7, 8, 9, 10, 11])]
    digest = __import__("hashlib").sha256(
        np.asarray(expected, dtype="<i8").tobytes(order="C")
    ).hexdigest()
    assert provenance["fold_index_fingerprints"][0]["train_indices_sha256"] == digest
    assert provenance["source_rows"] == 24


def test_feature_order_and_target_values_change_their_fingerprints():
    base = _example()
    swapped_features = _example(feature_names=("x2", "x1"))
    changed_target = _example(target=np.arange(12, dtype=float) + 1)
    assert base["feature_order_sha256"] != swapped_features["feature_order_sha256"]
    assert base["target_order_sha256"] != changed_target["target_order_sha256"]
    assert base["split_fingerprint"] == swapped_features["split_fingerprint"]


def test_different_fold_membership_changes_the_split_fingerprint():
    rows = 12
    first_splits = list(KFold(3, shuffle=False).split(np.arange(rows)))
    second_splits = list(KFold(3, shuffle=True, random_state=7).split(np.arange(rows)))
    kwargs = {
        "row_indices": np.arange(rows),
        "source_rows": rows,
        "feature_names": ("x1", "x2"),
        "target": np.arange(rows),
    }
    first = build_cv_provenance(first_splits, **kwargs)
    second = build_cv_provenance(second_splits, **kwargs)
    assert first["split_fingerprint"] != second["split_fingerprint"]


@pytest.mark.parametrize(
    "row_indices,source_rows,fold_splits,target",
    [
        ([0, 0, 2, 3], 4, [(np.array([2, 3]), np.array([0, 1]))], [0, 1, 2, 3]),
        ([0, 1, 2, 3], 4, [(np.array([0, 1]), np.array([1, 2, 3]))], [0, 1, 2, 3]),
        ([0, 1, 2, 4], 4, [(np.array([0, 1]), np.array([2, 3]))], [0, 1, 2, 3]),
        ([0, 1, 2, 3], 4, [(np.array([0, 1]), np.array([2, 3]))], [0, 1]),
    ],
)
def test_invalid_provenance_inputs_are_rejected(
    row_indices, source_rows, fold_splits, target
):
    with pytest.raises(DataValidationError):
        build_cv_provenance(
            fold_splits,
            row_indices=row_indices,
            source_rows=source_rows,
            feature_names=("x",),
            target=target,
        )
