"""The derived-dataset registration use cases -- standardize,
frames/register and feature-frames/register (part27 Phase 4, the
register-lane migrations; R460, the R441 facade pattern).

The orchestration below moved verbatim from
``pharmaml/api/routes/chemistry.py``: the job bodies that used to live
inside the route module are now Application-layer use cases with the
same two **ports** the representative migration introduced:

``cancel_event``
    A duck-typed ``threading.Event``-like object (``.is_set()``); the
    use case checks it cooperatively before and between stages.

``report_progress``
    A ``ProgressReport`` port (``(percent, message) -> None``) or
    ``None``.  The API adapter constructs it from the Job Manager so
    this module needs no ``pharmaml.api`` import.

Cancellation raises :class:`UseCaseCancelled` (the single
application-wide signal, re-imported from
:mod:`pharmaml.application.descriptors`); the API adapter translates
it into the Job Manager's ``CancelledJob`` so the managed-job
contract is unchanged.

The **store port**: every use case here ends in a derived-dataset
registration.  The ``store`` argument is a duck-typed ``DatasetStore``
port (``.register(...) -> record`` whose ``.view(preview_rows=10)``
projects the response) supplied by the adapter — this module performs
no ``pharmaml.api`` import, keeping the dependency direction
api → application → domain (enforced by
``tests/test_architecture_boundaries_r441.py``).

The science is 100% the existing domain engines
(:mod:`pharmaml.chem.standardize`,
:mod:`pharmaml.chem.descriptors`,
:func:`pharmaml.chem.features.compute_feature_frame`,
:func:`pharmaml.data.load_dataset`); nothing here reimplements an
algorithm.
"""

from __future__ import annotations

import hashlib
import tempfile
from collections.abc import Sequence
from pathlib import Path
from typing import Literal, cast

import pandas as pd

from pharmaml.application.descriptors import (
    ProgressReport,
    UseCaseCancelled,
)
from pharmaml.chem import descriptors as chem_descriptors
from pharmaml.chem.standardize import (
    canonicalize_tautomer,
    reinvent_standardize_smiles,
    require_rdkit_standardize,
)
from pharmaml.data import load_dataset
from pharmaml.exceptions import DataValidationError, DependencyError

__all__ = [
    "register_family_feature_frame",
    "register_feature_frame",
    "standardize_dataset",
]


def _standardize_one(
    smiles: str, ops: Sequence[str], neutralize: bool
) -> tuple[str | None, str]:
    """One row through the ordered passes -> (output, rejection reason)."""
    Chem = require_rdkit_standardize()
    current = smiles
    for op in ops:
        if op == "canonical_tautomer":
            try:
                current = canonicalize_tautomer(current)
            except DataValidationError:
                return None, "unparseable"
        else:  # "reinvent" -- the REINVENT4 default chain
            out = reinvent_standardize_smiles(current, neutralize=neutralize)
            if out is None:
                parses = (
                    isinstance(current, str)
                    and Chem.MolFromSmiles(current) is not None
                )
                return (
                    None,
                    "rejected-by-standardization-chain"
                    if parses
                    else "unparseable",
                )
            current = out
    return current, ""


def standardize_dataset(
    frame: pd.DataFrame,
    dataset_id: str,
    name: str,
    target: str,
    task: str,
    column: str,
    ops: Sequence[str],
    neutralize: bool,
    store,
    cancel_event=None,
) -> dict:
    """The DS-2 standardization use case (moved verbatim from the
    route's ``_standardize_body``; behavior-identical).

    Job/sync body: the real engine per row + the derived registration.
    Reads ``frame`` (the source record's frame) -- never writes it: the
    standardized rows are staged into ``out_frame`` (a positional
    ``.copy()``), serialized through the same temp-CSV path every
    upload takes, and registered by the REAL ``load_dataset`` +
    ``store.register`` with the DS-2 provenance block.

    ``store`` is the duck-typed DatasetStore port (see the module
    docstring); the adapter supplies the live store.
    """
    if cancel_event is not None and cancel_event.is_set():
        raise UseCaseCancelled("Cancelled before the standardization stage.")
    raw_values = frame[column].tolist()
    outputs: list[str | None] = []
    reasons: list[str] = []
    for value in raw_values:
        if not isinstance(value, str) or not value.strip():
            outputs.append(None)
            reasons.append("blank")
            continue
        out, reason = _standardize_one(value, ops, neutralize)
        outputs.append(out)
        reasons.append(reason)
    if cancel_event is not None and cancel_event.is_set():
        raise UseCaseCancelled("Cancelled after the standardization stage.")
    keep = [i for i, out in enumerate(outputs) if out is not None]
    if not keep:
        raise DataValidationError(
            "every SMILES row was rejected by the standardization "
            "chain -- no derived dataset to register"
        )
    out_frame = frame.iloc[keep].copy()
    out_frame[column] = [outputs[i] for i in keep]
    with tempfile.TemporaryDirectory(prefix="pharmaml-std-") as tmp:
        path = Path(tmp) / "standardized.csv"
        out_frame.to_csv(path, index=False)
        data = path.read_bytes()
        dataset = load_dataset(path, target=target, task=task)
    provenance = {
        "kind": "standardized",
        "source_dataset_id": dataset_id,
        "column": column,
        "ops": list(ops),
        "neutralize": neutralize,
    }
    record = store.register(
        dataset,
        name=f"{name} (standardized)",
        source_bytes=len(data),
        source_filename=f"{name}-standardized.csv",
        raw_bytes=data,  # the durable write-through, same as uploads
        derived=provenance,
    )
    rejected = [
        {"row": i, "input": str(raw_values[i]), "reason": reasons[i]}
        for i in range(len(raw_values))
        if outputs[i] is None
    ]
    changed = sum(
        1 for i in keep if outputs[i] != raw_values[i]
    )
    return {
        "source_dataset_id": dataset_id,
        "column": column,
        "ops": list(ops),
        "counts": {
            "n_rows": len(raw_values),
            "changed": changed,
            "unchanged": len(keep) - changed,
            "rejected": len(rejected),
        },
        "rejected": rejected,
        "provenance": provenance,
        "dataset": record.view(preview_rows=10),
    }


def register_feature_frame(
    frame: pd.DataFrame,
    dataset_id: str,
    name: str,
    column: str,
    featurization: str,
    descriptor_set: str,
    kind: str,
    radius: int,
    n_bits: int,
    as_counts: bool,
    include_chirality: bool,
    target: str | None,
    task: str | None,
    store,
    cancel_event=None,
    catalog_selection: list[dict] | None = None,
) -> dict:
    """The DS-3 featurization use case (moved verbatim from the route's
    ``_frames_register_body``; behavior-identical).

    Job/sync body: the real featurization engines + the derived
    registration (DS-3, the mirror of DS-2's standardization body).

    Reads ``frame`` (the source record's frame) -- never writes it: the
    surviving source rows are staged into a positional ``.copy()`` (the
    engine's own kept-index accounting aligns them), the feature
    columns are appended through ``pd.concat`` axis=1, the derived
    frame is serialized through the same temp-CSV path every upload
    takes, and registered by the REAL ``load_dataset`` +
    ``store.register`` with the DS-3 provenance block
    (``derived-descriptors`` / ``derived-fingerprints``).

    ``store`` is the duck-typed DatasetStore port (see the module
    docstring); the adapter supplies the live store.
    """
    if cancel_event is not None and cancel_event.is_set():
        raise UseCaseCancelled("Cancelled before the featurization stage.")
    values = frame[column].tolist()
    n_rows = len(values)
    if featurization == "descriptors":
        # the engine's own honest refusals (e.g. "No valid SMILES
        # found" on an all-invalid column) propagate to the route's
        # 422 lane verbatim -- never swallowed
        df = chem_descriptors.compute_descriptors(
            values,
            descriptor_set=cast(
                "Literal['rdkit_all', 'morgan', 'mordred']", descriptor_set
            ),
            progress=False,
        )
        kept = [int(i) for i in df.index.tolist()]
        feature_names = [str(c) for c in df.columns if str(c) != "SMILES"]
        # the honest rejected accounting: a dropped row is unparseable
        # (the engine's own parser) or a per-molecule descriptor failure
        Chem = require_rdkit_standardize()
        rejects: list[dict] = []
        for i in range(n_rows):
            if i in kept:
                continue
            value = values[i]
            parses = (
                isinstance(value, str)
                and value.strip()
                and Chem.MolFromSmiles(value) is not None
            )
            rejects.append({
                "row": i,
                "input": str(value),
                "reason": "unparseable" if not parses
                else "descriptor-computation-failure",
            })
        features_frame = df[feature_names].reset_index(drop=True)
        provenance: dict = {
            "kind": "derived-descriptors",
            "source_dataset_id": dataset_id,
            "column": column,
            "descriptor_set": descriptor_set,
            "n_features": len(feature_names),
            "target": target,
        }
        suffix = "descriptors"
    else:
        arr, valid = chem_descriptors.compute_fingerprints(
            values,
            kind=cast("Literal['morgan', 'rdkit', 'atom_pair', 'avalon']", kind),
            radius=radius,
            n_bits=n_bits,
            as_counts=as_counts,
            include_chirality=include_chirality,
        )
        kept = [int(i) for i in valid]
        feature_names = [f"fp_{i}" for i in range(int(arr.shape[1]))]
        # the engine's own invalid list is the unparseable accounting
        rejects = [
            {"row": i, "input": str(values[i]), "reason": "unparseable"}
            for i in range(n_rows)
            if i not in kept
        ]
        features_frame = pd.DataFrame(
            arr.astype(int), columns=feature_names
        )
        provenance = {
            "kind": "derived-fingerprints",
            "source_dataset_id": dataset_id,
            "column": column,
            "fingerprint_kind": kind,
            "radius": radius,
            "n_bits": int(arr.shape[1]),
            "as_counts": as_counts,
            "include_chirality": include_chirality,
            "target": target,
        }
        suffix = "fingerprints"
    if catalog_selection is not None:
        provenance["catalog_selection"] = list(catalog_selection)
    if cancel_event is not None and cancel_event.is_set():
        raise UseCaseCancelled("Cancelled after the featurization stage.")
    if not kept:
        raise DataValidationError(
            "every SMILES row failed the featurization -- no derived "
            "dataset to register"
        )
    collisions = [c for c in feature_names if c in frame.columns]
    if collisions:
        raise DataValidationError(
            f"feature column {collisions[0]!r} collides with an existing "
            f"source column -- rename the source column first"
        )
    out_frame = pd.concat(
        [frame.iloc[kept].copy().reset_index(drop=True), features_frame],
        axis=1,
    )
    with tempfile.TemporaryDirectory(prefix="pharmaml-frames-") as tmp:
        path = Path(tmp) / "featurized.csv"
        out_frame.to_csv(path, index=False)
        data = path.read_bytes()
        dataset = load_dataset(path, target=target, task=task)
    record = store.register(
        dataset,
        name=f"{name} ({suffix})",
        source_bytes=len(data),
        source_filename=f"{name}-{suffix}.csv",
        raw_bytes=data,  # the durable write-through, same as uploads
        derived=provenance,
    )
    return {
        "source_dataset_id": dataset_id,
        "column": column,
        "featurization": featurization,
        "counts": {
            "n_rows": n_rows,
            "kept": len(kept),
            "rejected": len(rejects),
            "features_appended": len(feature_names),
        },
        "rejected": rejects,
        "provenance": provenance,
        "dataset": record.view(preview_rows=10),
    }


def register_family_feature_frame(
    frame: pd.DataFrame,
    dataset_id: str,
    name: str,
    column: str,
    families: list[str],
    morgan_radius: int,
    morgan_bits: int,
    as_counts: bool,
    include_chirality: bool,
    n_conformers: int,
    n_jobs: int,
    target: str | None,
    task: str | None,
    store,
    cancel_event=None,
    report_progress: ProgressReport | None = None,
    catalog_selection: list[dict] | None = None,
) -> dict:
    """The R433 family-catalog use case (moved verbatim from the route's
    ``_feature_frames_body``; behavior-identical) -- the 20-family
    engine over one dataset SMILES column plus the derived
    registration (the DS-3 mirror over ``compute_feature_frame``).

    The source record is re-read server-side and never written; the
    surviving rows are staged into a positional ``.copy()``, the
    family-prefixed feature columns appended through ``pd.concat``
    axis=1, and the derived frame registered through the same
    temp-CSV ``load_dataset`` + ``store.register`` path with the
    ``derived-feature-frame`` provenance.

    ``report_progress`` replaces the old ``manager``/``job_id`` pair:
    the adapter passes the port (built from the Job Manager) so this
    module needs no ``pharmaml.api`` import.  ``store`` is the
    duck-typed DatasetStore port (see the module docstring).
    """
    if cancel_event is not None and cancel_event.is_set():
        raise UseCaseCancelled("Cancelled before the feature-frame stage.")
    from pharmaml.chem.features import FeatureConfig, compute_feature_frame
    from pharmaml.exceptions import JobCancelled as BackendJobCancelled

    try:
        config = FeatureConfig(
            families=tuple(families),
            morgan_radius=morgan_radius,
            morgan_bits=morgan_bits,
            as_counts=as_counts,
            include_chirality=include_chirality,
            n_conformers=n_conformers,
            n_jobs=n_jobs,
        )
    except ValueError as exc:
        raise DataValidationError(str(exc)) from exc
    values = [str(v) for v in frame[column].tolist()]
    n_rows = len(values)

    def _progress(done: int, total: int, note: str) -> bool:
        # the engine's cooperative channel: forward the batch progress
        # through the report port; returning False on a requested
        # cancel stops the batch at the next boundary (the engine
        # raises its own JobCancelled, translated below)
        if report_progress is not None and total:
            report_progress(
                int(100 * done / total),
                f"{note} ({done}/{total})",
            )
        return not (cancel_event is not None and cancel_event.is_set())

    try:
        feature_frame, report = compute_feature_frame(
            values, config=config, progress=_progress,
        )
    except BackendJobCancelled as exc:  # the engine's own signal
        # translate to the application layer's cancellation; the API
        # adapter re-translates into the Job Manager's state machine
        raise UseCaseCancelled(str(exc)) from exc
    except DependencyError as exc:
        raise DataValidationError(str(exc)) from exc
    except ValueError as exc:
        raise DataValidationError(str(exc)) from exc
    if cancel_event is not None and cancel_event.is_set():
        raise UseCaseCancelled("Cancelled after the feature-frame stage.")
    kept = [int(i) for i in feature_frame.index.tolist()]
    feature_names = [str(c) for c in feature_frame.columns]
    # the engine's own dropped accounting (row, smiles) — the honest
    # reject list, aligned with the original input positions
    rejects = [
        {"row": int(row), "input": str(smiles), "reason": "unparseable-or-computation-failure"}
        for row, smiles in report.dropped
    ]
    if not kept:
        raise DataValidationError(
            "every SMILES row failed the feature-frame computation -- "
            "no derived dataset to register"
        )
    collisions = [c for c in feature_names if c in frame.columns]
    if collisions:
        raise DataValidationError(
            f"feature column {collisions[0]!r} collides with an existing "
            f"source column -- rename the source column first"
        )
    out_frame = pd.concat(
        [frame.iloc[kept].copy().reset_index(drop=True), feature_frame.reset_index(drop=True)],
        axis=1,
    )
    with tempfile.TemporaryDirectory(prefix="pharmaml-featframes-") as tmp:
        path = Path(tmp) / "featurized.csv"
        out_frame.to_csv(path, index=False)
        data = path.read_bytes()
        dataset = load_dataset(path, target=target, task=task)
    mordred_3d_columns = [
        name for name in feature_names if name.startswith("mordred3d_")
    ]
    mordred_3d_provenance: dict[str, object] = {}
    if "mordred_3d" in report.families:
        from mordred import __version__ as mordred_version
        mordred_3d_provenance = {
            "mordred_version": mordred_version,
            "mordred_3d_columns": len(mordred_3d_columns),
            "mordred_3d_columns_sha256": hashlib.sha256(
                "\n".join(mordred_3d_columns).encode("utf-8")
            ).hexdigest(),
        }
    provenance = {
        "kind": "derived-feature-frame",
        "source_dataset_id": dataset_id,
        "column": column,
        "families": list(report.families.keys()),
        "families_columns": {str(k): int(v) for k, v in report.families.items()},
        "morgan_radius": morgan_radius,
        "morgan_bits": morgan_bits,
        "as_counts": as_counts,
        "include_chirality": include_chirality,
        "n_conformers": n_conformers,
        "n_jobs": n_jobs,
        "n_features": len(feature_names),
        "n_dropped": len(rejects),
        "family_failures": {str(k): int(v) for k, v in report.family_failures.items()},
        **mordred_3d_provenance,
        "target": target,
    }
    if catalog_selection is not None:
        provenance["catalog_selection"] = list(catalog_selection)
    record = store.register(
        dataset,
        name=f"{name} (feature-frame)",
        source_bytes=len(data),
        source_filename=f"{name}-feature-frame.csv",
        raw_bytes=data,  # the durable write-through, same as uploads
        derived=provenance,
    )
    return {
        "source_dataset_id": dataset_id,
        "column": column,
        "families": list(report.families.keys()),
        "counts": {
            "n_rows": n_rows,
            "n_kept": len(kept),
            "n_rejected": len(rejects),
            "n_features": len(feature_names),
        },
        "families_columns": {str(k): int(v) for k, v in report.families.items()},
        "families_failures": {str(k): int(v) for k, v in report.family_failures.items()},
        "rejected": rejects,
        "dataset": record.view(preview_rows=10),
    }
