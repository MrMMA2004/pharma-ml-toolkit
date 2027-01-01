"""Compatibility facade → :mod:`pharmaml.runtime.runs` (part27
Phase 4, R461 — the infrastructure extraction: ``jobs``/``stores``
out of ``pharmaml.api``, and the run-history store with them).

``RunStore`` / ``ExperimentRunRecord`` and the §15.2 record
builders moved **verbatim** to the runtime layer (git history
preserved); every historical import of ``pharmaml.api.runs`` keeps
working through this facade — including the non-``__all__`` names
consumers actually import (``training_result_config``; the identity
is checked by ``tests/test_architecture_boundaries_r441.py``).
The recovery path that made the move necessary:
``pharmaml.runtime.persistence``'s registry rehydration re-imports
``ExperimentRunRecord`` from its own sibling module now.  New code
imports from :mod:`pharmaml.runtime.runs` (or the
:mod:`pharmaml.runtime` package surface).
"""

from __future__ import annotations

from pharmaml.runtime.runs import (
    MAX_COMPARE_RUNS,
    MAX_RUNS,
    ExperimentRunRecord,
    RunStore,
    build_dl_cross_validation_run,
    build_dl_hpo_run,
    build_ml_cross_validation_run,
    build_ml_train_failed_run,
    build_ml_train_run,
    compare_run_records,
    training_result_config,
    training_result_primary_metric,
    uuid_hex12,
)

__all__ = [
    "MAX_COMPARE_RUNS",
    "MAX_RUNS",
    "ExperimentRunRecord",
    "RunStore",
    "build_dl_cross_validation_run",
    "build_dl_hpo_run",
    "build_ml_cross_validation_run",
    "build_ml_train_failed_run",
    "build_ml_train_run",
    "compare_run_records",
    "training_result_config",
    "training_result_primary_metric",
    "uuid_hex12",
]
