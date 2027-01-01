"""Workload-aware resource profiles for managed jobs (Part 35 Phase 3).

The JobManager used to rely on whatever worker hint each route happened to
pass: ML and DL training drew a central ComputeScheduler budget, while the
other asynchronous workloads silently took the default expensive-job slot
with no workload-specific worker or memory request.  This module is the
single classification table for every API job operation, so the admission
is based on the workload's real profile instead of one global worker count.

Profiles reserve a conservative RAM floor (a policy reservation, not a
measured RSS number) on top of the matrix-bytes estimate.  GPU memory is
not probed: profiles that are GPU-capable carry an honest note, and the
admission records only the CPU/RAM reservation it can actually enforce.
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import Enum

__all__ = [
    "DEFAULT_PROFILE",
    "WORKLOAD_KINDS",
    "WORKLOAD_PROFILES",
    "WorkloadClass",
    "WorkloadProfile",
    "profile_for_operation",
]


class WorkloadClass(str, Enum):
    """The resource-profile vocabulary used by the admission lane."""

    LIGHT_IO = "light_io"
    CPU_NUMERIC = "cpu_numeric"
    CPU_PARALLEL = "cpu_parallel"
    MEMORY_INTENSIVE = "memory_intensive"
    EXTERNAL_PROCESS = "external_process"
    LONG_SIMULATION = "long_simulation"
    GPU_COMPUTE = "gpu_compute"


@dataclass(frozen=True)
class WorkloadProfile:
    """One operations's resource policy: worker hint + conservative reserve."""

    operation: str
    kind: WorkloadClass
    default_workers: int
    reserve_bytes: int
    gpu_capable: bool = False
    note: str = ""

    def __post_init__(self) -> None:
        if self.default_workers < 1:
            raise ValueError("default_workers must be >= 1")
        if self.reserve_bytes < 0:
            raise ValueError("reserve_bytes must be >= 0")

    def telemetry(self) -> dict:
        return {
            "operation": self.operation,
            "workload": self.kind.value,
            "default_workers": self.default_workers,
            "reserve_bytes": self.reserve_bytes,
            "gpu_capable": self.gpu_capable,
            "gpu_note": (
                "GPU memory is not probed by the admission lane; only "
                "CPU workers and RAM are reserved."
                if self.gpu_capable
                else None
            ),
        }


_MIB = 1024 * 1024

#: Operation -> workload profile.  Keep this table complete: the API route
#: submit-site audit test fails when a manager.submit operation is missing.
WORKLOAD_PROFILES: dict[str, WorkloadProfile] = {
    # -- dataset ingestion / inspection ------------------------------------
    "datasets.load": WorkloadProfile(
        "datasets.load", WorkloadClass.MEMORY_INTENSIVE, 1, 64 * _MIB,
        note="File import can materialise the full table in memory.",
    ),
    "datasets.profile": WorkloadProfile(
        "datasets.profile", WorkloadClass.CPU_NUMERIC, 1, 16 * _MIB,
    ),
    "datasets.quality": WorkloadProfile(
        "datasets.quality", WorkloadClass.CPU_NUMERIC, 1, 16 * _MIB,
    ),
    "datasets.split": WorkloadProfile(
        "datasets.split", WorkloadClass.LIGHT_IO, 1, 0,
    ),
    "datasets.endpoint": WorkloadProfile(
        "datasets.endpoint", WorkloadClass.LIGHT_IO, 1, 0,
    ),
    # -- chemistry / applicability -----------------------------------------
    "chemistry.descriptors": WorkloadProfile(
        "chemistry.descriptors", WorkloadClass.CPU_NUMERIC, 2, 32 * _MIB,
    ),
    "chemistry.fingerprints": WorkloadProfile(
        "chemistry.fingerprints", WorkloadClass.CPU_NUMERIC, 2, 32 * _MIB,
    ),
    # trued this absorb (the image-lab parity tranche): the similarity
    # BENCHMARK lane materialises the n×n Tanimoto matrix — the route
    # carries estimated_peak_matrix_bytes in its submit configuration,
    # so the profile is honest about the memory envelope instead of
    # riding a light default (the submit-site audit caught the gap).
    "chemistry.similarity-benchmark": WorkloadProfile(
        "chemistry.similarity-benchmark", WorkloadClass.MEMORY_INTENSIVE, 2,
        256 * _MIB,
        note="The n×n Tanimoto matrix dominates; the route reports its estimated peak bytes.",
    ),
    "chemistry.standardize": WorkloadProfile(
        "chemistry.standardize", WorkloadClass.LIGHT_IO, 1, 0,
    ),
    "chemistry.frames.register": WorkloadProfile(
        "chemistry.frames.register", WorkloadClass.LIGHT_IO, 1, 0,
    ),
    "chemistry.feature-frames.register": WorkloadProfile(
        "chemistry.feature-frames.register", WorkloadClass.LIGHT_IO, 1, 0,
    ),
    "ad.analyze": WorkloadProfile(
        "ad.analyze", WorkloadClass.CPU_NUMERIC, 2, 32 * _MIB,
    ),
    "ad.williams": WorkloadProfile(
        "ad.williams", WorkloadClass.CPU_NUMERIC, 2, 32 * _MIB,
    ),
    # -- ML / DL / generative / unsupervised --------------------------------
    "ml.train": WorkloadProfile(
        "ml.train", WorkloadClass.CPU_PARALLEL, 2, 64 * _MIB,
        note="User n_jobs remains the explicit worker hint; the scheduler clamps it.",
    ),
    "ml.predict": WorkloadProfile(
        "ml.predict", WorkloadClass.CPU_NUMERIC, 2, 32 * _MIB,
    ),
    "ml.report": WorkloadProfile(
        "ml.report", WorkloadClass.CPU_NUMERIC, 1, 16 * _MIB,
    ),
    "ml.nested-validation": WorkloadProfile(
        "ml.nested-validation", WorkloadClass.CPU_NUMERIC, 1, 64 * _MIB,
        note="Nested inner searches run sequentially; one worker and a conservative memory reserve avoid fold-level oversubscription.",
    ),
    "ml.explain": WorkloadProfile(
        "ml.explain", WorkloadClass.MEMORY_INTENSIVE, 1, 64 * _MIB,
    ),
    "ml.feature_selection": WorkloadProfile(
        "ml.feature_selection", WorkloadClass.CPU_PARALLEL, 2, 32 * _MIB,
    ),
    "ml.feature-family-benchmark": WorkloadProfile(
        "ml.feature-family-benchmark", WorkloadClass.CPU_PARALLEL, 2, 32 * _MIB,
        note="The managed feature-family benchmark (r785 absorption): cross-validated scoring over the frozen families; user n_jobs rides the request.",
    ),
    "ml.cross-validation": WorkloadProfile(
        "ml.cross-validation", WorkloadClass.CPU_PARALLEL, 2, 32 * _MIB,
        note="The fold-isolated CV body (r776 dl-sync absorption): folds fit independently, the fold-isolated budgets add per worker.",
    ),
    "dl.cross-validation": WorkloadProfile(
        "dl.cross-validation", WorkloadClass.GPU_COMPUTE, 1, 256 * _MIB,
        gpu_capable=True,
        note="The fold-isolated CV body (r776 dl-sync absorption): one job-level budget covers every fold's fit+score pass.",
    ),
    "dl.train": WorkloadProfile(
        "dl.train", WorkloadClass.GPU_COMPUTE, 1, 256 * _MIB, gpu_capable=True,
    ),
    "dl.gnn-train": WorkloadProfile(
        "dl.gnn-train", WorkloadClass.GPU_COMPUTE, 1, 256 * _MIB, gpu_capable=True,
    ),
    "dl.cnn-train": WorkloadProfile(
        "dl.cnn-train", WorkloadClass.GPU_COMPUTE, 1, 256 * _MIB, gpu_capable=True,
    ),
    "dl.autoencoder-train": WorkloadProfile(
        "dl.autoencoder-train", WorkloadClass.GPU_COMPUTE, 1, 256 * _MIB,
        gpu_capable=True,
    ),
    "dl.mpnn-train": WorkloadProfile(
        "dl.mpnn-train", WorkloadClass.GPU_COMPUTE, 1, 256 * _MIB, gpu_capable=True,
    ),
    "generative.prior_train": WorkloadProfile(
        "generative.prior_train", WorkloadClass.GPU_COMPUTE, 1, 128 * _MIB,
        gpu_capable=True,
    ),
    "generative.gan_train": WorkloadProfile(
        "generative.gan_train", WorkloadClass.GPU_COMPUTE, 1, 128 * _MIB,
        gpu_capable=True,
    ),
    "generative.diffusion_train": WorkloadProfile(
        "generative.diffusion_train", WorkloadClass.GPU_COMPUTE, 1, 128 * _MIB,
        gpu_capable=True,
    ),
    "generative.optimize": WorkloadProfile(
        "generative.optimize", WorkloadClass.CPU_PARALLEL, 2, 64 * _MIB,
    ),
    "generative.rl-optimize": WorkloadProfile(
        "generative.rl-optimize", WorkloadClass.CPU_PARALLEL, 2, 64 * _MIB,
    ),
    "generative.mcts-optimize": WorkloadProfile(
        "generative.mcts-optimize", WorkloadClass.CPU_PARALLEL, 2, 64 * _MIB,
    ),
    "unsupervised.cluster": WorkloadProfile(
        "unsupervised.cluster", WorkloadClass.CPU_NUMERIC, 2, 32 * _MIB,
    ),
    "unsupervised.anomaly": WorkloadProfile(
        "unsupervised.anomaly", WorkloadClass.CPU_NUMERIC, 2, 32 * _MIB,
    ),
    "unsupervised.pca": WorkloadProfile(
        "unsupervised.pca", WorkloadClass.CPU_NUMERIC, 2, 32 * _MIB,
    ),
    "semi_supervised.train": WorkloadProfile(
        "semi_supervised.train", WorkloadClass.CPU_NUMERIC, 1, 32 * _MIB,
    ),
    "semi_supervised.evaluate": WorkloadProfile(
        "semi_supervised.evaluate", WorkloadClass.CPU_NUMERIC, 1, 16 * _MIB,
    ),
    "reinforce.train": WorkloadProfile(
        "reinforce.train", WorkloadClass.CPU_PARALLEL, 1, 64 * _MIB,
    ),
    # -- docking / MD / PK / workflow / visualization -----------------------
    "docking.dock": WorkloadProfile(
        "docking.dock", WorkloadClass.EXTERNAL_PROCESS, 1, 64 * _MIB,
        note="Docking engine subprocesses are sequential per job; RAM reserve covers output parsing.",
    ),
    "docking.campaign": WorkloadProfile(
        "docking.campaign", WorkloadClass.EXTERNAL_PROCESS, 1, 128 * _MIB,
        note="Batch campaign runs one engine process per ligand; the job-level reservation covers parsing and reports.",
    ),
    "md.study": WorkloadProfile(
        "md.study", WorkloadClass.LONG_SIMULATION, 1, 128 * _MIB,
    ),
    "pkpd.population": WorkloadProfile(
        "pkpd.population", WorkloadClass.CPU_NUMERIC, 1, 32 * _MIB,
    ),
    "pkpd.nlme_fit": WorkloadProfile(
        "pkpd.nlme_fit", WorkloadClass.CPU_NUMERIC, 1, 32 * _MIB,
    ),
    "workflow.run": WorkloadProfile(
        "workflow.run", WorkloadClass.LONG_SIMULATION, 1, 128 * _MIB,
        note="A workflow may contain scientific and external-process nodes; one job-level budget covers the whole run.",
    ),
    "visualization.report": WorkloadProfile(
        "visualization.report", WorkloadClass.LIGHT_IO, 1, 0,
    ),
}

WORKLOAD_KINDS = tuple(kind.value for kind in WorkloadClass)
DEFAULT_PROFILE = WorkloadProfile(
    "<unclassified>",
    WorkloadClass.CPU_NUMERIC,
    1,
    0,
    note=(
        "Unclassified operation uses a conservative single-worker budget "
        "with no fabricated base-memory reservation."
    ),
)


def profile_for_operation(operation: str) -> WorkloadProfile:
    """Return the declared profile for an API job operation.

    Unknown operations fall back to the conservative one-worker profile
    instead of crashing a running job; the submit-site audit test ensures
    every shipped route operation is explicitly classified.
    """
    return WORKLOAD_PROFILES.get(operation, DEFAULT_PROFILE)
