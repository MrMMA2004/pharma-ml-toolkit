"""Compatibility facade → :mod:`pharmaml.runtime.stores` (part27
Phase 4, R461 — the infrastructure extraction: ``jobs``/``stores``
out of ``pharmaml.api``).

The session-scoped stores (datasets / trained models / priors /
artifacts, the honest caps) moved **verbatim** to the runtime layer
(git history preserved); every historical import of
``pharmaml.api.stores`` keeps working through this facade — including
the non-``__all__`` names consumers actually import
(``frame_payload``, ``MDTrajectoryStore``; identities checked by
``tests/test_architecture_boundaries_r441.py``).  New code imports
from :mod:`pharmaml.runtime.stores` (or the
:mod:`pharmaml.runtime` package surface) — notably the Application
layer's use cases, which may now name the record types they
construct (the dependency direction ``api → application → runtime
→ domain`` the ADR records).
"""

from __future__ import annotations

from pharmaml.runtime.stores import (
    MAX_ACTIVE_LEARNING_RUNS,
    MAX_ARTIFACT_TOTAL_BYTES,
    MAX_ARTIFACTS,
    MAX_DATASETS,
    MAX_PRIORS,
    MAX_TRAINED_MODELS,
    MAX_UPLOAD_BYTES,
    ActiveLearningRunRecord,
    ActiveLearningRunStore,
    ArtifactRecord,
    ArtifactStore,
    DatasetRecord,
    DatasetStore,
    FeaturePriorRecord,
    MDTrajectoryStore,
    ModelStore,
    PriorRecord,
    PriorStore,
    TrainedModelRecord,
    frame_payload,
    json_safe,
)

__all__ = [
    "MAX_ACTIVE_LEARNING_RUNS",
    "MAX_ARTIFACTS",
    "MAX_ARTIFACT_TOTAL_BYTES",
    "MAX_DATASETS",
    "MAX_PRIORS",
    "MAX_TRAINED_MODELS",
    "MAX_UPLOAD_BYTES",
    "ActiveLearningRunRecord",
    "ActiveLearningRunStore",
    "ArtifactRecord",
    "ArtifactStore",
    "DatasetRecord",
    "DatasetStore",
    "FeaturePriorRecord",
    "MDTrajectoryStore",
    "ModelStore",
    "PriorRecord",
    "PriorStore",
    "TrainedModelRecord",
    "frame_payload",
    "json_safe",
]
