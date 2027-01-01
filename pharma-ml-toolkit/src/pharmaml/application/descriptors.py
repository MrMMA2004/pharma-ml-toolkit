"""The SMILES featurization use case — descriptors & fingerprints
(part27 Phase 4, the representative Modular-Monolith migration).

The orchestration below moved verbatim from
``pharmaml/api/routes/chemistry.py`` (R441): the job bodies that used
to live inside the route module are now Application-layer use cases
with two small **ports** replacing the direct Job-Manager dependency:

``cancel_event``
    A duck-typed ``threading.Event``-like object (``.is_set()``); the
    use case checks it cooperatively before and between stages.

``report_progress``
    A ``ProgressReport`` port (``(percent, message) -> None``) or
    ``None``.  The API adapter constructs it from the Job Manager so
    this module needs no ``pharmaml.api`` import — the dependency
    direction stays api → application → domain (enforced by
    ``tests/test_architecture_boundaries_r441.py``).

Cancellation raises :class:`UseCaseCancelled` — an
application-neutral signal the API adapter translates into the Job
Manager's ``CancelledJob`` so the managed-job contract is unchanged.

The science is 100% the existing domain engines
(:mod:`pharmaml.chem.descriptors`,
:mod:`pharmaml.chem.descriptor_catalog`); nothing here reimplements
an algorithm.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Literal, cast

import numpy as np
import pandas as pd

from pharmaml.chem import descriptors as chem_descriptors
from pharmaml.chem.descriptor_catalog import rdkit_descriptor_names

#: The progress port — the adapter supplies this; ``None`` means
#: "no listener" (the synchronous path).
ProgressReport = Callable[[int, str], None]


class UseCaseCancelled(Exception):
    """Cancellation signal with an optional JSON-safe partial result.

    The API adapter translates this into runtime CancelledJob, preserving
    any completed work that the operation's contract permits.
    """

    def __init__(
        self, message: str = "Use case cancelled.", *,
        partial_results: object | None = None,
    ) -> None:
        super().__init__(message)
        self.partial_results = partial_results


def frame_to_payload(df: pd.DataFrame) -> dict:
    """JSON-safe projection of the backend's DataFrame result."""
    return {
        "shape": list(df.shape),
        "columns": [str(c) for c in df.columns.tolist()],
        "rows": [
            [None if (isinstance(v, float) and np.isnan(v)) else v
             for v in row]
            for row in df.itertuples(index=False)
        ],
        "index": [str(i) for i in df.index.tolist()],
    }


def reject_accounting(
    values: list[str], kept: list[int]
) -> list[dict]:
    """part23 §2.1 — the honest per-row reject list for the compute
    lane (the register lane's own contract): every dropped row carries
    its original position, its input, and its reason — unparseable by
    the engine's own parser (the only reject class the compute
    endpoints produce; the register lane additionally separates
    per-molecule computation failures)."""
    kept_set = set(kept)
    return [
        {"row": i, "input": str(values[i]), "reason": "unparseable"}
        for i in range(len(values))
        if i not in kept_set
    ]


def fingerprint_payload(
    arr: np.ndarray, invalid: list[int], rejected: list[dict] | None = None
) -> dict:
    payload = {
        "shape": list(arr.shape),
        "dtype": str(arr.dtype),
        "invalid_indices": invalid,
        "matrix": arr.astype(int).tolist() if arr.size else [],
    }
    if rejected is not None:
        payload["rejected"] = rejected
    return payload


def generate_descriptors(
    smiles: list[str],
    descriptor_set: str,
    columns: list[str] | None = None,
    *,
    cancel_event=None,
    report_progress: ProgressReport | None = None,
) -> dict:
    """The descriptor-generation use case (moved from the route's
    ``_descriptors_body``; behavior-identical).

    ``report_progress`` replaces the old ``manager``/``job_id`` pair:
    the adapter passes the port only when both were present, so the
    historical "report at 50% for batches larger than 25" policy is
    preserved exactly.
    """
    if cancel_event is not None and cancel_event.is_set():
        raise UseCaseCancelled("Cancelled before descriptor stage.")
    if report_progress is not None and len(smiles) > 25:
        report_progress(50, "computing descriptors")
    if cancel_event is not None and cancel_event.is_set():
        raise UseCaseCancelled("Cancelled between descriptor stages.")
    # part25 Phase 3 item 18 — catalog ids -> engine names at the
    # boundary (unknown / non-rdkit ids are typed 422s at the API
    # layer, before this use case runs)
    engine_columns = rdkit_descriptor_names(columns) if columns else None
    df = chem_descriptors.compute_descriptors(
        smiles,
        descriptor_set=cast(
            "Literal['rdkit_all', 'morgan', 'mordred']", descriptor_set
        ),
        progress=False,
        columns=engine_columns,
    )
    payload = frame_to_payload(df)
    # part23 §2.1 — the compute lane's own reject accounting (the
    # frame's index carries the kept positions; the dropped rows ride
    # as row/input/reason, the register lane's contract)
    payload["rejected"] = reject_accounting(
        smiles, [int(i) for i in df.index.tolist()]
    )
    return payload


def generate_fingerprints(
    smiles: list[str],
    kind: str,
    radius: int,
    n_bits: int,
    as_counts: bool,
    include_chirality: bool = False,
    *,
    cancel_event=None,
) -> dict:
    """The fingerprint-generation use case (moved from the route's
    ``_fingerprints_body``; behavior-identical)."""
    if cancel_event is not None and cancel_event.is_set():
        raise UseCaseCancelled("Cancelled before fingerprint stage.")
    arr, valid = chem_descriptors.compute_fingerprints(
        smiles,
        kind=cast("Literal['morgan', 'rdkit', 'atom_pair', 'avalon']", kind),
        radius=radius,
        n_bits=n_bits,
        as_counts=as_counts,
        include_chirality=include_chirality,
    )
    # part23 §2.1 — the HONEST invalid accounting: the engine returns
    # the VALID indices (a pre-existing misnomer had the payload's
    # "invalid_indices" carrying them); the true invalid list is the
    # complement, and the per-row rejects ride alongside it
    valid_set = {int(i) for i in valid}
    true_invalid = [i for i in range(len(smiles)) if i not in valid_set]
    return fingerprint_payload(
        arr, true_invalid, reject_accounting(smiles, [int(i) for i in valid])
    )
