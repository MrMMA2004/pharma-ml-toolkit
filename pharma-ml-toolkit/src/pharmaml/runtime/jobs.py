"""The centralized backend Job Manager (part10 Phase Nine).

Every substantial operation runs as a managed job, never inside a
FastAPI endpoint function.  A job is:

* submitted with a **callable + kwargs** (the real backend function —
  no algorithm is reimplemented here);
* given a unique id, operation name, workspace, creation timestamp,
  and its configuration snapshot;
* executed on a ``ThreadPoolExecutor`` sized to the CPU budget (the
  scientifically thread-hostile workloads stay GIL-bound inside one
  thread at a time — see ``max_concurrent_expensive_jobs``);
* driven through the honest state machine::

      QUEUED -> RUNNING -> COMPLETED | FAILED
                    -> CANCELLATION_REQUESTED -> CANCELLED

**Cancellation is real and cooperative**: each job carries a
``threading.Event`` cancel flag; the job's callable receives it
via the ``cancel_event`` kwarg (injected automatically when the
callable accepts it) and MUST check it between processing stages.
Callables that never accept ``cancel_event`` are recorded
``cancellation="unsupported"`` — the spec's requirement to *explain*
the limitation rather than pretend.

Progress flows through the bus as ``job.progress`` /
``descriptor.progress`` events; results are stored in the job record
and retrievable via REST (the authoritative recovery path).

**Resource admission is automatic**: every job submitted with a
ComputeScheduler wired draws its budget through the central lane at job
START.  An explicit ``requested_workers`` hint wins; without a hint the
operation's workload profile (:mod:`pharmaml.runtime.workloads`) supplies
the default worker request and conservative base-memory reserve.  The
admitted budget is shaped by the shared memory probe, records workload
and GPU-limitation telemetry, and frees in the same ``finally`` block as
the expensive slot on every outcome.
"""

from __future__ import annotations

import inspect
import logging
import threading
import time
import uuid
from collections.abc import Callable
from concurrent.futures import Future as _Future
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import Enum
from typing import Any

from .events import EventBus, EventType
from .workloads import profile_for_operation

__all__ = ["JobManager", "JobRecord", "JobState"]


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


class JobState(str, Enum):
    QUEUED = "QUEUED"
    RUNNING = "RUNNING"
    CANCELLATION_REQUESTED = "CANCELLATION_REQUESTED"
    CANCELLED = "CANCELLED"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"


@dataclass
class JobRecord:
    """One managed job (part10: every job carries the full ledger)."""

    job_id: str
    operation: str
    workspace: str
    created_at: str
    configuration: dict
    cancellation: str = "cooperative"
    started_at: str | None = None
    completed_at: str | None = None
    state: JobState = JobState.QUEUED
    progress: int = 0
    stage: str = "queued"
    result: Any = None
    error: str | None = None
    attempts: int = 0

    def public(self) -> dict:
        """The REST-facing view (result serialised by the route layer)."""
        return {
            "job_id": self.job_id,
            "operation": self.operation,
            "workspace": self.workspace,
            "state": self.state.value,
            "created_at": self.created_at,
            "started_at": self.started_at,
            "completed_at": self.completed_at,
            "progress": self.progress,
            "stage": self.stage,
            "configuration": self.configuration,
            "cancellation": self.cancellation,
            "error": self.error,
        }


class CancelledJob(Exception):
    """Raised inside a job body after it observes the cancel flag."""


@dataclass
class _JobHandle:
    record: JobRecord
    future: _Future | None = None
    cancel_event: threading.Event = field(default_factory=threading.Event)


_logger = logging.getLogger(__name__)


class JobManager:
    """Session-wide job manager: submit / poll / cancel / list.

    When constructed with a :class:`~pharmaml.runtime.persistence.Persistence`
    backend, every state transition also upserts the job row into
    SQLite — the part11 Phase Eleven job-history-across-restarts
    contract (the audit trail survives the process).

    When constructed with a :class:`ComputeScheduler` (part27
    Phase 8, r601), every submitted job draws its budget through the
    central lane at job START — the overcommit prevention (two heavy
    jobs admitted together now share the global worker/thread/RAM
    budgets instead of each resolving their own).  An explicit
    ``requested_workers`` hint overrides the operation's workload
    profile (:mod:`pharmaml.runtime.workloads`); without a hint the
    profile supplies the default workers and a conservative
    base-memory reserve.  The budget records workload/GPU-limitation
    telemetry and frees in the same ``finally`` that frees the
    expensive slot, on every outcome.
    """

    def __init__(
        self,
        bus: EventBus,
        max_concurrent_expensive_jobs: int = 2,
        worker_threads: int = 4,
        persistence: Any = None,
        compute_scheduler: Any = None,
    ) -> None:
        self._bus = bus
        self._jobs: dict[str, _JobHandle] = {}
        self._lock = threading.RLock()
        self._persistence = persistence
        self._compute_scheduler = compute_scheduler
        self._executor = ThreadPoolExecutor(
            max_workers=worker_threads,
            thread_name_prefix="pharmaml-job",
        )
        # unbounded concurrent *cheap* ops are allowed; expensive ones
        # gate through this semaphore (no CPU oversubscription).
        self._expensive_slots = threading.Semaphore(
            max_concurrent_expensive_jobs
        )
        self._shutdown = False

    # -- persistence -------------------------------------------------

    def _persist(self, record: JobRecord) -> None:
        if self._persistence is None:
            return
        try:
            self._persistence.record_job(record.public())
        except Exception:
            # break the live job path; a failed history write is a
            # degraded audit trail, not a failed job (logged, not raised)
            _logger.debug("job-history write failed for %s",
                          record.job_id, exc_info=True)

    # -- submission ---------------------------------------------------

    def submit(
        self,
        operation: str,
        workspace: str,
        fn: Callable[..., Any],
        *,
        configuration: dict | None = None,
        expensive: bool = True,
        requested_workers: int | None = None,
        matrix_bytes: int = 0,
        **kwargs: Any,
    ) -> JobRecord:
        """Queue a callable as a managed job and return its record.

        ``cancel_event`` is injected automatically when ``fn`` accepts
        such a parameter; otherwise cancellation is honestly recorded
        as unsupported for this operation.

        With the scheduler wired (part27 Phase 8, r601), admission is
        automatic at job START: an explicit ``requested_workers`` hint
        wins, otherwise the workload profile for ``operation`` supplies
        the default worker request plus its conservative base-memory
        reserve.  ``compute_budget`` is injected when ``fn`` accepts
        such a parameter (the cooperative-injection pattern); the
        admission is visible — a clamped budget carries its advisory,
        and GPU-capable work records that GPU memory is not probed —
        and the reservation frees in the same ``finally`` that frees the
        expensive slot, on every outcome.
        """
        if self._shutdown:
            raise RuntimeError("JobManager is shut down; new jobs rejected.")
        job_id = f"job-{uuid.uuid4().hex[:12]}"
        params = inspect.signature(fn).parameters
        cooperative = "cancel_event" in params
        self_aware = "job_id" in params
        budget_aware = "compute_budget" in params
        record = JobRecord(
            job_id=job_id,
            operation=operation,
            workspace=workspace,
            created_at=_now_iso(),
            configuration=dict(configuration or {}),
            cancellation="cooperative" if cooperative else "unsupported",
        )
        handle = _JobHandle(record=record)
        with self._lock:
            self._jobs[job_id] = handle
        self._persist(record)
        self._bus.publish(
            EventType.JOB_QUEUED,
            {"operation": operation, "workspace": workspace},
            job_id=job_id,
        )
        run_kwargs = dict(kwargs)
        if cooperative:
            run_kwargs["cancel_event"] = handle.cancel_event
        if self_aware:
            run_kwargs["job_id"] = job_id
        # the central-lane resolution: the admission itself happens at
        # job START (inside _run, after the expensive slot) so the
        # budget measures only what is actually running
        scheduler_budget: dict[str, Any] = {}
        profile = profile_for_operation(operation)
        if self._compute_scheduler is not None:
            resolved_workers = (
                requested_workers
                if requested_workers is not None
                else profile.default_workers
            )
            scheduler_budget = {
                "requested_workers": resolved_workers,
                "matrix_bytes": matrix_bytes,
                "base_memory_bytes": profile.reserve_bytes,
                "workload": profile.kind.value,
                "gpu_capable": profile.gpu_capable,
            }

        def _run() -> Any:
            if expensive:
                self._expensive_slots.acquire()
            budget = None
            try:
                # the central admission (r601): the budget draws at job
                # START, never at submit — a queued job reserves nothing
                if scheduler_budget:
                    budget = self._compute_scheduler.admit(
                        job_id,
                        scheduler_budget["requested_workers"],
                        matrix_bytes=scheduler_budget.get("matrix_bytes", 0),
                        base_memory_bytes=scheduler_budget.get(
                            "base_memory_bytes", 0
                        ),
                        workload=scheduler_budget.get("workload", "unspecified"),
                        gpu_capable=scheduler_budget.get("gpu_capable", False),
                    )
                    if budget_aware:
                        run_kwargs["compute_budget"] = budget
                if handle.cancel_event.is_set():
                    raise CancelledJob("Cancelled before start.")
                with self._lock:
                    record.state = JobState.RUNNING
                    record.started_at = _now_iso()
                    record.stage = "running"
                self._persist(record)
                self._bus.publish(
                    EventType.JOB_STARTED, {"operation": operation}, job_id=job_id
                )
                try:
                    result = fn(**run_kwargs)
                except CancelledJob as exc:
                    with self._lock:
                        record.state = JobState.CANCELLED
                        record.completed_at = _now_iso()
                        record.stage = "cancelled"
                        record.error = str(exc) or "Cancelled."
                    self._persist(record)
                    self._bus.publish(
                        EventType.JOB_CANCELLED, {}, job_id=job_id
                    )
                    return None
                with self._lock:
                    record.state = JobState.COMPLETED
                    record.completed_at = _now_iso()
                    record.stage = "completed"
                    record.progress = 100
                    record.result = result
                self._persist(record)
                self._bus.publish(
                    EventType.JOB_COMPLETED,
                    {"progress": 100},
                    job_id=job_id,
                )
                self._bus.publish(
                    EventType.RESULT_READY, {}, job_id=job_id
                )
                return result
            except BaseException as exc:  # real failure path
                with self._lock:
                    record.state = JobState.FAILED
                    record.completed_at = _now_iso()
                    record.stage = "failed"
                    record.error = f"{type(exc).__name__}: {exc}"
                self._persist(record)
                self._bus.publish(
                    EventType.JOB_FAILED,
                    {"error": record.error},
                    job_id=job_id,
                )
                raise
            finally:
                if expensive:
                    self._expensive_slots.release()
                if budget is not None:
                    self._compute_scheduler.release(job_id)

        handle.future = self._executor.submit(_run)
        return record

    # -- queries ------------------------------------------------------

    def get(self, job_id: str) -> JobRecord | None:
        with self._lock:
            handle = self._jobs.get(job_id)
            return handle.record if handle else None

    def list_jobs(self, workspace: str | None = None) -> list[dict]:
        with self._lock:
            records = [
                h.record for h in self._jobs.values()
                if workspace is None or h.record.workspace == workspace
            ]
        return [r.public() for r in sorted(records, key=lambda r: r.created_at)]

    # -- control ------------------------------------------------------

    def cancel(self, job_id: str) -> JobRecord | None:
        """Cooperative cancel: set the flag, publish the request."""
        with self._lock:
            handle = self._jobs.get(job_id)
            if handle is None:
                return None
            record = handle.record
            if record.state in (JobState.RUNNING, JobState.QUEUED):
                handle.cancel_event.set()  # the real cooperative flag
            if record.state is JobState.RUNNING:
                record.state = JobState.CANCELLATION_REQUESTED
            elif record.state is JobState.QUEUED:
                record.state = JobState.CANCELLED
                record.completed_at = _now_iso()
                record.stage = "cancelled"
                record.error = "Cancelled before start."
        self._persist(record)
        self._bus.publish(
            EventType.JOB_CANCEL_REQUESTED, {}, job_id=job_id
        )
        return record

    def report_progress(
        self,
        job_id: str,
        progress: int,
        stage: str | None = None,
        event: EventType = EventType.JOB_PROGRESS,
    ) -> None:
        """Job bodies call this between stages (cooperative pattern)."""
        with self._lock:
            handle = self._jobs.get(job_id)
            if handle is None:
                return
            handle.record.progress = int(progress)
            if stage:
                handle.record.stage = stage
        self._bus.publish(event, {"progress": int(progress),
                                  "stage": stage or ""}, job_id=job_id)

    # -- shutdown -----------------------------------------------------

    @property
    def is_shutdown(self) -> bool:
        """True once :meth:`shutdown` has run.

        The r438 revival lane's probe: an ASGI host that restarts the
        lifespan on an already-built app (the zap_target seeding
        pattern, part27 Phase 2's decode of the r437b ride-23 500s)
        reads this to decide whether a fresh manager must replace the
        shut-down one before the socket serves again.
        """
        return self._shutdown

    def shutdown(self, drain_timeout: float = 5.0) -> dict:
        """Graceful stop (part10 §10.3): no new jobs, drain, cancel."""
        self._shutdown = True
        deadline = time.monotonic() + drain_timeout
        with self._lock:
            handles = list(self._jobs.values())
        for handle in handles:
            if handle.record.state in (
                JobState.QUEUED, JobState.RUNNING,
                JobState.CANCELLATION_REQUESTED,
            ):
                handle.cancel_event.set()
        self._bus.publish(EventType.SHUTDOWN, {})
        remaining: list[str] = []
        for handle in handles:
            if handle.future is not None:
                try:
                    handle.future.result(
                        timeout=max(0.0, deadline - time.monotonic())
                    )
                except Exception:  # noqa: BLE001 — the drain must
                    # not raise: an already-dead job is recorded as
                    # remaining, nothing more (§10.3's declared policy)
                    remaining.append(handle.record.job_id)
        self._executor.shutdown(wait=False, cancel_futures=True)
        return {"drained": len(handles) - len(remaining),
                "remaining": remaining}
