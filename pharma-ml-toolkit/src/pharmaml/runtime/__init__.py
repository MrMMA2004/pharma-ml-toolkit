"""The session runtime infrastructure (part27 Phase 4, R461 — the
infrastructure extraction the ADR queued: ``jobs``/``stores`` (and
``events``/``persistence``/``runs``) out of ``pharmaml.api``).

The five modules here moved **verbatim** from the API package (git
history preserved):

* :mod:`pharmaml.runtime.events` — the typed event vocabulary + the
  per-session bus (part10 §9.3: real ids, monotonic sequencing,
  duplicate-event replay protection, heartbeats, bounded backpressure,
  thread-to-loop safety);
* :mod:`pharmaml.runtime.jobs` — the Job Manager (managed jobs with
  cooperative cancellation, progress/stage events, the persisted job
  history under the persistence backend);
* :mod:`pharmaml.runtime.compute_scheduler` — the central compute
  lane (part27 Phase 8, r600): the global worker / native-thread /
  RAM budgets the JobManager's expensive jobs draw through, the
  visible clamps, and the admission telemetry (the overcommit
  prevention);
* :mod:`pharmaml.runtime.stores` — the session-scoped stores
  (datasets / trained models / priors / artifacts, the honest caps
  with oldest-first eviction);
* :mod:`pharmaml.runtime.persistence` — the SQLite + file-vault
  durability layer (part11 Phase Eleven: write-through stores, job
  history across restarts, registry recovery on startup);
* :mod:`pharmaml.runtime.runs` — the experiment-run registry (the
  §15.2 record builders, the bounded run history, the compare
  lane) — moved with them because the persistence layer's registry
  rehydration constructs ``ExperimentRunRecord`` directly (the
  sibling-module dependency the R461 extraction surfaced).

**Why the move (the ADR's own rationale)**: these are session
*services*, not HTTP adapters — none of them imports FastAPI.  Under
``pharmaml.api`` every use-case migration that ends in a store
registration or a managed job had to duck-type the whole surface and
pass ports for types it could not even name (the DL train bodies
constructing ``TrainedModelRecord`` being the queued example).  As the
runtime layer they are directly importable by the Application layer:
the direction stays ``api → application → runtime → domain`` (the
domain engines never import the runtime; the runtime never imports
the api or application layers — enforced by
``tests/test_architecture_boundaries_r441.py``).

**The compatibility facades**: ``pharmaml.api.events`` /
``pharmaml.api.jobs`` / ``pharmaml.api.stores`` /
``pharmaml.api.persistence`` remain importable shims re-exporting
every historical name (public ``__all__`` members plus the
non-``__all__`` names consumers actually import —
``CancelledJob``, ``frame_payload``, ``MDTrajectoryStore``,
``MIGRATIONS``, ``SCHEMA_VERSION``, ``recover_registry``), so no
route file, test or tool changes; the OpenAPI contract is
byte-identical.

The science is untouched: nothing here reimplements an algorithm;
``stores`` still owns only session bookkeeping over
:class:`pharmaml.data.Dataset`.
"""

from __future__ import annotations

from pharmaml.runtime.compute_scheduler import (
    RAM_HEADROOM,
    AdmissionRefused,
    ComputeBudget,
    ComputeScheduler,
)
from pharmaml.runtime.events import (
    EventBus,
    EventEnvelope,
    EventType,
)
from pharmaml.runtime.jobs import (
    CancelledJob,
    JobManager,
    JobRecord,
    JobState,
)
from pharmaml.runtime.persistence import (
    APP_DIR_NAME,
    MIGRATIONS,
    SCHEMA_VERSION,
    FileVault,
    Persistence,
    default_data_dir,
    recover_registry,
    resolve_data_dir,
)
from pharmaml.runtime.runs import (
    MAX_COMPARE_RUNS,
    MAX_RUNS,
    ExperimentRunRecord,
    RunStore,
    build_ml_train_failed_run,
    build_ml_train_run,
    compare_run_records,
    training_result_config,
    training_result_primary_metric,
    uuid_hex12,
)
from pharmaml.runtime.stores import (
    MAX_ARTIFACT_TOTAL_BYTES,
    MAX_ARTIFACTS,
    MAX_DATASETS,
    MAX_PRIORS,
    MAX_TRAINED_MODELS,
    MAX_UPLOAD_BYTES,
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
    "APP_DIR_NAME",
    "MAX_ARTIFACTS",
    "MAX_ARTIFACT_TOTAL_BYTES",
    "MAX_COMPARE_RUNS",
    "MAX_DATASETS",
    "MAX_PRIORS",
    "MAX_RUNS",
    "MAX_TRAINED_MODELS",
    "MAX_UPLOAD_BYTES",
    "MIGRATIONS",
    "RAM_HEADROOM",
    "SCHEMA_VERSION",
    "AdmissionRefused",
    "ArtifactRecord",
    "ArtifactStore",
    "CancelledJob",
    "ComputeBudget",
    "ComputeScheduler",
    "DatasetRecord",
    "DatasetStore",
    "EventBus",
    "EventEnvelope",
    "EventType",
    "ExperimentRunRecord",
    "FeaturePriorRecord",
    "FileVault",
    "JobManager",
    "JobRecord",
    "JobState",
    "MDTrajectoryStore",
    "ModelStore",
    "Persistence",
    "PriorRecord",
    "PriorStore",
    "RunStore",
    "TrainedModelRecord",
    "build_ml_train_failed_run",
    "build_ml_train_run",
    "compare_run_records",
    "default_data_dir",
    "frame_payload",
    "json_safe",
    "recover_registry",
    "resolve_data_dir",
    "training_result_config",
    "training_result_primary_metric",
    "uuid_hex12",
]
