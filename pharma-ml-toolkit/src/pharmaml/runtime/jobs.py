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

      QUEUED -> CANCELLED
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

import copy
import inspect
import logging
import operator
import sys
import threading
import time
import uuid
from collections.abc import Callable
from concurrent.futures import Future as _Future
from concurrent.futures import ThreadPoolExecutor
from concurrent.futures import TimeoutError as _FutureTimeoutError
from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import Enum
from typing import Any

from .compute_scheduler import AdmissionRefused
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
    result_evicted: bool = False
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
            "result_evicted": self.result_evicted,
            "partial_result_ready": (
                self.state is JobState.CANCELLED
                and self.result is not None
                and not self.result_evicted
            ),
            "error": self.error,
        }


class CancelledJob(Exception):
    """Cooperative job cancellation with optional completed partial work."""

    def __init__(
        self, message: str = "Job cancelled.", *, partial_results: Any = None
    ) -> None:
        super().__init__(message)
        self.partial_results = partial_results


@dataclass
class _JobHandle:
    record: JobRecord
    future: _Future | None = None
    cancel_event: threading.Event = field(default_factory=threading.Event)
    result_bytes: int = 0


_logger = logging.getLogger(__name__)

_MAX_IN_MEMORY_JOBS = 500
#: Total in-memory bytes of completed job result payloads. The 500-job
#: metadata cap alone lets repeated large results accumulate without
#: bound; terminal results are evicted oldest-first when this budget is
#: crossed, while job metadata and the persisted SQLite history remain.
_MAX_IN_MEMORY_RESULT_BYTES = 64 * 1024 * 1024
_TERMINAL_JOB_STATES = {
    JobState.COMPLETED,
    JobState.FAILED,
    JobState.CANCELLED,
}


def _estimate_result_bytes(
    value: Any,
    depth: int = 0,
    seen: set[int] | None = None,
) -> int:
    """Cheap bounded size estimate for one JSON-facing job result.

    The estimate protects the live process without serialising the
    payload a second time. Requests and numpy/pandas payloads expose
    their byte sizes directly; plain containers are walked up to a
    fixed depth with cycle protection.
    """
    if value is None:
        return 0
    if isinstance(value, (str, bytes, bytearray, memoryview)):
        return sys.getsizeof(value)
    if isinstance(value, (bool, int, float)):
        return 28
    nbytes = getattr(value, "nbytes", None)
    if isinstance(nbytes, int):
        return max(0, nbytes)
    if value.__class__.__module__.startswith("pandas"):
        memory_usage = getattr(value, "memory_usage", None)
        if callable(memory_usage):
            try:
                usage = memory_usage(deep=False)
                if hasattr(usage, "sum"):
                    return operator.index(usage.sum())
                if isinstance(usage, (int, float)):
                    return int(usage)
            except (AttributeError, TypeError, ValueError, OverflowError) as exc:
                _logger.debug(
                    "Could not estimate pandas-like result memory usage: %s",
                    exc,
                )
    if depth >= 12:
        return sys.getsizeof(value)
    if seen is None:
        seen = set()
    value_id = id(value)
    if value_id in seen:
        return 0
    seen.add(value_id)
    try:
        if isinstance(value, dict):
            total = 64
            for key, child in value.items():
                total += _estimate_result_bytes(key, depth + 1, seen)
                total += _estimate_result_bytes(child, depth + 1, seen)
            return total
        if isinstance(value, (list, tuple, set, frozenset)):
            total = 56
            for child in value:
                total += _estimate_result_bytes(child, depth + 1, seen)
            return total
        return sys.getsizeof(value)
    finally:
        seen.discard(value_id)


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
        max_result_bytes: int = _MAX_IN_MEMORY_RESULT_BYTES,
    ) -> None:
        self._bus = bus
        self._jobs: dict[str, _JobHandle] = {}
        self._max_result_bytes = max(0, int(max_result_bytes))
        self._retained_result_bytes = 0
        # the deterministic eviction order (the r774 run-130 catch: the
        # wall-clock created_at string collapses on a fast runner where
        # hundreds of tiny submissions share one tick, turning the
        # oldest-first sweep into a random one); the submission sequence
        # is the honest clock for the retention contract
        self._submit_seq: dict[str, int] = {}
        self._submit_counter = 0
        self._lock = threading.RLock()
        # Serializes SQLite history writes and snapshots their state only
        # after entering the queue, so an older transition cannot overwrite
        # a newer terminal state when concurrent writers are delayed.
        self._persistence_lock = threading.Lock()
        # Serializes submit() against shutdown() so the shutdown snapshot
        # cannot miss a job that was accepted but not yet scheduled.
        self._admission_lock = threading.Lock()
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
            with self._persistence_lock:
                # Take the snapshot under the state lock, but serialize
                # writes outside it. A later caller either writes first and
                # causes this caller to snapshot the newer state, or waits
                # until this older snapshot is committed before writing its
                # own newer state. No stale upsert can win last.
                with self._lock:
                    snapshot = record.public()
                self._persistence.record_job(snapshot)
        except Exception:
            # break the live job path; a failed history write is a
            # degraded audit trail, not a failed job (logged, not raised)
            _logger.debug("job-history write failed for %s",
                          record.job_id, exc_info=True)

    def _prune_terminal_jobs_locked(self) -> None:
        """Keep the live registry bounded without evicting active jobs.

        The SQLite history uses the same 500-row retention rule. This
        in-memory mirror may exceed the cap only while more than 500 jobs
        are actively queued/running; terminal entries are evicted oldest
        first as soon as capacity is needed.
        """
        excess = len(self._jobs) - _MAX_IN_MEMORY_JOBS
        if excess > 0:
            terminal = sorted(
                (
                    handle
                    for handle in self._jobs.values()
                    if (
                        handle.record.state in _TERMINAL_JOB_STATES
                    )
                ),
                key=lambda handle: (
                    self._submit_seq.get(handle.record.job_id, 0),
                    handle.record.created_at,
                    handle.record.job_id,
                ),
            )
            for handle in terminal:
                if excess <= 0:
                    break
                job_id = handle.record.job_id
                if self._jobs.get(job_id) is handle:
                    self._release_result_locked(handle)
                    self._jobs.pop(job_id, None)
                    self._submit_seq.pop(job_id, None)
                    excess -= 1

        # Result payloads carry their own byte budget: metadata retention
        # alone cannot bound repeated large results. Evict oldest terminal
        # payloads first; the job row, state and SQLite history stay.
        while self._retained_result_bytes > self._max_result_bytes:
            candidates = [
                handle
                for handle in self._jobs.values()
                if (
                    handle.record.state in _TERMINAL_JOB_STATES
                    and handle.result_bytes > 0
                    and not handle.record.result_evicted
                )
            ]
            if not candidates:
                break
            oldest = min(
                candidates,
                key=lambda handle: (
                    self._submit_seq.get(handle.record.job_id, 0),
                    handle.record.created_at,
                    handle.record.job_id,
                ),
            )
            self._release_result_locked(oldest)

    def _release_result_locked(self, handle: _JobHandle) -> None:
        """Drop one terminal result payload while preserving job metadata."""
        if handle.result_bytes <= 0:
            return
        self._retained_result_bytes = max(
            0, self._retained_result_bytes - handle.result_bytes
        )
        handle.result_bytes = 0
        handle.record.result = None
        handle.record.result_evicted = True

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

        cancel_event is injected when fn accepts it; otherwise
        cancellation is honestly recorded as unsupported. Admission and
        executor submission are serialized against shutdown so no
        accepted job can be omitted from the shutdown drain.
        """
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
            configuration=copy.deepcopy(configuration) if configuration is not None else {},
            cancellation="cooperative" if cooperative else "unsupported",
        )
        handle = _JobHandle(record=record)
        run_kwargs = dict(kwargs)
        if cooperative:
            run_kwargs["cancel_event"] = handle.cancel_event
        if self_aware:
            run_kwargs["job_id"] = job_id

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
            slot_acquired = False
            budget = None
            try:
                # A worker waiting for an expensive slot must remain
                # cancellable; blocking acquire() can strand pool threads.
                if expensive:
                    while not self._expensive_slots.acquire(timeout=0.1):
                        if handle.cancel_event.is_set():
                            raise CancelledJob("Cancelled before start.")
                    slot_acquired = True

                if handle.cancel_event.is_set():
                    raise CancelledJob("Cancelled before start.")

                # Admission happens only when execution can begin: a
                # refused global budget waits cancellably (running jobs
                # free theirs in the same finally lanes that free the
                # expensive slot, so the wait has guaranteed progress --
                # the same cancellable-wait contract the slot acquire
                # above honors) instead of failing a job that submitted
                # against a busy machine.
                if scheduler_budget:
                    while True:
                        try:
                            budget = self._compute_scheduler.admit(
                                job_id,
                                scheduler_budget["requested_workers"],
                                matrix_bytes=scheduler_budget.get(
                                    "matrix_bytes", 0
                                ),
                                base_memory_bytes=scheduler_budget.get(
                                    "base_memory_bytes", 0
                                ),
                                workload=scheduler_budget.get(
                                    "workload", "unspecified"
                                ),
                                gpu_capable=scheduler_budget.get(
                                    "gpu_capable", False
                                ),
                            )
                            break
                        except AdmissionRefused:
                            if handle.cancel_event.is_set():
                                raise CancelledJob(
                                    "Cancelled while waiting for the "
                                    "global compute budget."
                                )
                            time.sleep(0.1)
                    if budget_aware:
                        run_kwargs["compute_budget"] = budget

                with self._lock:
                    # Check and transition atomically with cancel().
                    if handle.cancel_event.is_set():
                        raise CancelledJob("Cancelled before start.")
                    record.state = JobState.RUNNING
                    record.started_at = _now_iso()
                    record.stage = "running"
                self._persist(record)
                self._bus.publish(
                    EventType.JOB_STARTED, {"operation": operation}, job_id=job_id
                )

                result = fn(**run_kwargs)
                result_bytes = _estimate_result_bytes(result)
                with self._lock:
                    record.state = JobState.COMPLETED
                    record.completed_at = _now_iso()
                    record.stage = "completed"
                    record.progress = 100
                    record.result = result
                    handle.result_bytes = result_bytes
                    self._retained_result_bytes += result_bytes
                    self._prune_terminal_jobs_locked()
                self._persist(record)
                self._bus.publish(
                    EventType.JOB_COMPLETED,
                    {"progress": 100},
                    job_id=job_id,
                )
                self._bus.publish(EventType.RESULT_READY, {}, job_id=job_id)
                return result
            except CancelledJob as exc:
                partial_result = exc.partial_results
                partial_bytes = _estimate_result_bytes(partial_result)
                with self._lock:
                    already_cancelled = record.state is JobState.CANCELLED
                    if not already_cancelled:
                        record.state = JobState.CANCELLED
                        record.completed_at = _now_iso()
                        record.stage = "cancelled"
                        record.error = str(exc) or "Cancelled."
                        if partial_result is not None:
                            record.result = partial_result
                            handle.result_bytes = partial_bytes
                            self._retained_result_bytes += partial_bytes
                    self._prune_terminal_jobs_locked()
                if not already_cancelled:
                    self._persist(record)
                self._bus.publish(
                    EventType.JOB_CANCELLED, {}, job_id=job_id
                )
                return None
            except BaseException as exc:  # real failure path
                with self._lock:
                    record.state = JobState.FAILED
                    record.completed_at = _now_iso()
                    record.stage = "failed"
                    record.error = f"{type(exc).__name__}: {exc}"
                    self._prune_terminal_jobs_locked()
                self._persist(record)
                self._bus.publish(
                    EventType.JOB_FAILED,
                    {"error": record.error},
                    job_id=job_id,
                )
                raise
            finally:
                if slot_acquired:
                    self._expensive_slots.release()
                if budget is not None:
                    self._compute_scheduler.release(job_id)

        # Holding the admission lock through executor.submit() means
        # shutdown cannot snapshot the registry between admission and
        # scheduling this callable.
        with self._admission_lock:
            if self._shutdown:
                raise RuntimeError("JobManager is shut down; new jobs rejected.")
            with self._lock:
                self._jobs[job_id] = handle
                self._submit_counter += 1
                self._submit_seq[job_id] = self._submit_counter
                self._prune_terminal_jobs_locked()
            self._persist(record)
            self._bus.publish(
                EventType.JOB_QUEUED,
                {"operation": operation, "workspace": workspace},
                job_id=job_id,
            )
            future = self._executor.submit(_run)
            with self._lock:
                handle.future = future

            def _release_future(completed: _Future) -> None:
                # The record retains the result for REST retrieval. The
                # completed Future does not need to retain a second result
                #/exception reference or its traceback indefinitely.
                with self._lock:
                    if handle.future is completed:
                        handle.future = None
                    self._prune_terminal_jobs_locked()

            future.add_done_callback(_release_future)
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
        """Request cooperative cancellation for an active job."""
        publish_cancelled = False
        with self._lock:
            handle = self._jobs.get(job_id)
            if handle is None:
                return None
            record = handle.record
            if record.state is JobState.QUEUED:
                handle.cancel_event.set()
                record.state = JobState.CANCELLED
                record.completed_at = _now_iso()
                record.stage = "cancelled"
                record.error = "Cancelled before start."
                self._prune_terminal_jobs_locked()
                # If the executor has not started the callable, remove it
                # from the queue. No worker will publish its final event.
                publish_cancelled = (
                    handle.future.cancel() if handle.future is not None else False
                )
            elif record.state is JobState.RUNNING:
                handle.cancel_event.set()
                record.state = JobState.CANCELLATION_REQUESTED
            else:
                # Repeated cancellation and terminal-job cancellation are
                # idempotent and do not emit misleading request events.
                return record

        self._persist(record)
        self._bus.publish(
            EventType.JOB_CANCEL_REQUESTED, {}, job_id=job_id
        )
        if publish_cancelled:
            self._bus.publish(EventType.JOB_CANCELLED, {}, job_id=job_id)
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
        """True once shutdown() has run."""
        with self._admission_lock:
            return self._shutdown

    def shutdown(self, drain_timeout: float = 5.0) -> dict:
        """Stop admission, cancel queued/running jobs, and drain boundedly."""
        deadline = time.monotonic() + max(0.0, drain_timeout)
        # submit() holds this lock through executor.submit(), so the
        # registry snapshot includes every job accepted before shutdown.
        with self._admission_lock:
            self._shutdown = True
            with self._lock:
                handles = list(self._jobs.values())

        cancelled_before_start: list[str] = []
        changed_records: list[JobRecord] = []
        for handle in handles:
            with self._lock:
                record = handle.record
                if record.state is JobState.QUEUED:
                    handle.cancel_event.set()
                    record.state = JobState.CANCELLED
                    record.completed_at = _now_iso()
                    record.stage = "cancelled"
                    record.error = "Cancelled during shutdown before start."
                    future_cancelled = (
                        handle.future.cancel() if handle.future is not None else False
                    )
                    if future_cancelled:
                        cancelled_before_start.append(record.job_id)
                    changed_records.append(record)
                    self._prune_terminal_jobs_locked()
                elif record.state is JobState.RUNNING:
                    handle.cancel_event.set()
                    record.state = JobState.CANCELLATION_REQUESTED
                    changed_records.append(record)
                elif record.state is JobState.CANCELLATION_REQUESTED:
                    handle.cancel_event.set()

        for record in changed_records:
            self._persist(record)
        for job_id in cancelled_before_start:
            self._bus.publish(EventType.JOB_CANCELLED, {}, job_id=job_id)

        self._bus.publish(EventType.SHUTDOWN, {})
        remaining: list[str] = []
        for handle in handles:
            future = handle.future
            if future is None:
                continue
            try:
                future.result(timeout=max(0.0, deadline - time.monotonic()))
            except _FutureTimeoutError:
                # Only a Future that is still running exceeded the drain
                # deadline. A worker callable may itself raise TimeoutError;
                # that Future is done and must not be reported as remaining.
                if (
                    not future.done()
                    and handle.record.state is not JobState.CANCELLED
                ):
                    remaining.append(handle.record.job_id)
            except BaseException:  # worker failures are already recorded
                # _run() records BaseException as FAILED before completing
                # its Future. Do not let worker-originated SystemExit,
                # KeyboardInterrupt, or other BaseException abort host
                # shutdown. A caller interrupt while the Future is pending
                # still propagates.
                if not future.done():
                    raise
        self._executor.shutdown(wait=False, cancel_futures=True)
        return {
            "drained": len(handles) - len(remaining),
            "remaining": remaining,
        }

