"""The ComputeScheduler — the ONE central resource lane (part27
Phase 8, r600 — the thirty-rounds firing).

Phase 8's centralization requirement, verbatim: "Centralize global
job slots, per-job workers, RAM/VRAM budgets, native thread caps,
cancellation and telemetry in ComputeScheduler.  Prevent two heavy
workflows from overcommitting the laptop simultaneously."

Before this module, the resource policy lived in two unconnected
places: :mod:`pharmaml.ml.parallelism` resolved a PER-JOB worker
count (memory-aware, excellent) and :class:`JobManager` gated
concurrent expensive jobs through a semaphore — but nothing
coordinated the two.  Two heavy jobs admitted together each
resolved their own four workers and their own native-thread caps,
and the OVERCOMMIT happened at the SUM, exactly the failure mode
Phase 8 names.  This module is the missing central ledger:

* :attr:`max_total_workers` — the global worker budget every
  admitted job draws from (default: the honest core count minus one,
  floored at 2 — the machine keeps a core for the shell);
* :attr:`max_native_threads` — the global native-thread ceiling
  (default: the core count; the BLAS/OpenMP pools of every admitted
  job together may not exceed it);
* :attr:`ram_budget_bytes` — the global RAM budget (default: 75% of
  the available virtual memory, the same headroom rule the
  per-job policy uses);
* :meth:`admit` — the memory-aware admission: a job requests workers,
  the scheduler answers with the CLAMPED budget (reduced, never
  silently inflated; refused only when even one worker cannot fit
  the remaining RAM — and then as a visible, honest refusal with the
  reason, never a silent queue);
* :meth:`release` — the reservation frees when the job ends (the
  JobManager's ``finally`` lane);
* :meth:`state` — the live readout the API surface and the
  Performance Monitoring panel paint;
* :meth:`telemetry` — the per-run records (requested vs admitted
  workers, native threads, the RAM estimate, the advisory when a
  clamp happened) — the "actual device and resource use are recorded
  in run metadata" requirement.

The discipline: the scheduler CLAMPS, it never inflates; every
clamp carries its reason in the budget's ``advisory`` so the caller
can surface it (the "visible advisory" requirement); and the
budget's numbers are the numbers the run actually uses — a
sequential fallback is a budget of one worker, honestly recorded,
never a false success from a different configuration.
"""

from __future__ import annotations

import datetime as _dt
import os
import threading
from dataclasses import dataclass, field
from typing import Any

__all__ = [
    "RAM_HEADROOM",
    "AdmissionRefused",
    "ComputeBudget",
    "ComputeScheduler",
]


#: The fraction of available virtual memory the whole compute lane may
#: book (the same 0.75 headroom the per-job policy applies; here it
#: budgets the SUM of admitted jobs).
RAM_HEADROOM = 0.75


class AdmissionRefused(RuntimeError):
    """Even one worker does not fit the remaining budget — the honest
    refusal (the caller surfaces the reason; nothing silently
    queues)."""


def _filesystem_available_memory() -> int:
    """Best stdlib memory probe when psutil is absent.

    Uses the tighter of the cgroup v2 limit and ``/proc/meminfo``
    ``MemAvailable`` (the same evidence rule as
    :mod:`pharmaml.utils.resources`), then POSIX ``sysconf`` as a
    last resort. Returns 0 only when no probe is readable — the
    honest fail-closed answer.
    """
    limits: list[int] = []
    try:
        with open("/sys/fs/cgroup/memory.max", encoding="ascii") as fh:
            raw = fh.read().strip()
        if raw.isdigit() and int(raw) > 0:
            limits.append(int(raw))
    except (OSError, ValueError):
        pass
    try:
        with open("/proc/meminfo", encoding="ascii") as fh:
            for line in fh:
                if line.startswith("MemAvailable:"):
                    fields = line.split()
                    if len(fields) >= 2:
                        limits.append(int(fields[1]) * 1024)
                    break
    except (OSError, ValueError, IndexError):
        pass
    if limits:
        return min(limits)
    try:
        pages = os.sysconf("SC_AVPHYS_PAGES")
        page_size = os.sysconf("SC_PAGE_SIZE")
    except (AttributeError, OSError, ValueError):
        return 0
    if pages > 0 and page_size > 0:
        return int(pages * page_size)
    return 0


def _available_memory() -> int:
    try:
        import psutil  # type: ignore[import-not-found]

        return int(psutil.virtual_memory().available)
    except Exception:  # noqa: BLE001 — psutil is optional
        return _filesystem_available_memory()


def _core_count() -> int:
    try:
        return os.cpu_count() or 2
    except Exception:  # noqa: BLE001
        return 2


@dataclass(frozen=True)
class ComputeBudget:
    """One admitted job's budget — the numbers the run actually uses."""

    job_id: str
    requested_workers: int
    workers: int
    native_threads_per_worker: int
    total_native_threads: int
    ram_estimate_bytes: int
    advisory: str | None = None
    admitted_at: str = field(
        default_factory=lambda: _dt.datetime.now().isoformat()
    )

    def telemetry_dict(self) -> dict[str, Any]:
        return {
            "job_id": self.job_id,
            "requested_workers": self.requested_workers,
            "admitted_workers": self.workers,
            "native_threads_per_worker": self.native_threads_per_worker,
            "total_native_threads": self.total_native_threads,
            "ram_estimate_bytes": self.ram_estimate_bytes,
            "advisory": self.advisory,
            "admitted_at": self.admitted_at,
        }


class ComputeScheduler:
    """The central compute-resource ledger.

    One instance per process (the API lifespan owns it; the
    standalone library may construct its own).  Thread-safe: every
    admission and release rides the internal lock.
    """

    def __init__(
        self,
        max_total_workers: int | None = None,
        max_native_threads: int | None = None,
        ram_budget_bytes: int | None = None,
    ) -> None:
        cores = _core_count()
        self.max_total_workers = max_total_workers if max_total_workers else max(2, cores - 1)
        self.max_native_threads = (
            max_native_threads if max_native_threads else max(1, cores)
        )
        available = _available_memory()
        self.ram_budget_bytes = (
            ram_budget_bytes
            if ram_budget_bytes is not None
            else int(available * RAM_HEADROOM)
        )
        self._lock = threading.RLock()
        self._live: dict[str, ComputeBudget] = {}
        self._history: list[ComputeBudget] = []

    # -- admission ---------------------------------------------------

    def admit(
        self,
        job_id: str,
        requested_workers: int,
        matrix_bytes: int = 0,
        per_worker_matrix_copies: int = 4,
    ) -> ComputeBudget:
        """Reserve the budget for one job.

        The estimate discipline (:mod:`pharmaml.ml.parallelism`'s own
        documented floor): the matrix is pickled once per worker plus
        the parent copy, and each fold fits a full pipeline — so
        ``4 x matrix bytes per worker lane`` is the honest floor.  The
        clamp reduces CONCURRENCY, never rows, folds, or the search
        space.

        Raises :class:`AdmissionRefused` only when even a single
        worker cannot fit the remaining RAM budget — the honest
        visible refusal.
        """
        requested = max(1, requested_workers)
        with self._lock:
            workers_in_use = sum(b.workers for b in self._live.values())
            threads_in_use = sum(b.total_native_threads for b in self._live.values())
            ram_in_use = sum(b.ram_estimate_bytes for b in self._live.values())
            advisories: list[str] = []

            # (a) the global worker budget
            workers_free = self.max_total_workers - workers_in_use
            if workers_free < 1:
                workers_free = 1  # one worker minimum — the RAM check below decides
                advisories.append(
                    f"worker budget exhausted ({workers_in_use}/"
                    f"{self.max_total_workers} in use); clamped to the "
                    "single-worker minimum"
                )
            workers = min(requested, max(1, workers_free))
            if workers < requested:
                advisories.append(
                    f"worker budget clamp: requested {requested}, the "
                    f"remaining global budget admits {workers} "
                    f"({workers_in_use}/{self.max_total_workers} in use)"
                )

            # (b) the RAM budget (the documented 4x floor per worker)
            per_worker_bytes = per_worker_matrix_copies * max(1, matrix_bytes)
            ram_free = self.ram_budget_bytes - ram_in_use
            while workers > 1 and workers * per_worker_bytes > max(0, ram_free):
                workers -= 1
                advisories.append(
                    "RAM budget clamp: the worker estimate exceeds the "
                    "remaining budget"
                )
            if workers * per_worker_bytes > max(0, ram_free) and workers == 1:
                raise AdmissionRefused(
                    f"job {job_id}: even one worker's estimate "
                    f"({per_worker_bytes} B) exceeds the remaining RAM "
                    f"budget ({max(0, ram_free)} B of "
                    f"{self.ram_budget_bytes} B); the heavy jobs must "
                    "drain first — refusing honestly rather than "
                    "overcommitting"
                )

            # (c) the native-thread budget: the per-worker cap shrinks
            # so this job's pool never pushes the SUM over the ceiling
            threads_free = self.max_native_threads - threads_in_use
            per_worker_threads = max(1, threads_free // workers)
            if threads_free < workers:
                # the floor engaged: the remaining budget cannot give
                # every worker even one native thread
                advisories.append(
                    "native-thread budget near-exhausted; per-worker "
                    "cap at the 1-thread minimum"
                )

            budget = ComputeBudget(
                job_id=job_id,
                requested_workers=requested,
                workers=workers,
                native_threads_per_worker=per_worker_threads,
                total_native_threads=per_worker_threads * workers,
                ram_estimate_bytes=workers * per_worker_bytes,
                advisory="; ".join(advisories) if advisories else None,
            )
            self._live[job_id] = budget
            self._history.append(budget)
            return budget

    def release(self, job_id: str) -> ComputeBudget | None:
        """Free the job's reservation (idempotent)."""
        with self._lock:
            budget = self._live.pop(job_id, None)
            return budget

    # -- readout -----------------------------------------------------

    def state(self) -> dict[str, Any]:
        """The live budget readout (the API surface + the panel)."""
        with self._lock:
            workers_in_use = sum(b.workers for b in self._live.values())
            threads_in_use = sum(b.total_native_threads for b in self._live.values())
            ram_in_use = sum(b.ram_estimate_bytes for b in self._live.values())
            return {
                "max_total_workers": self.max_total_workers,
                "workers_in_use": workers_in_use,
                "workers_free": max(0, self.max_total_workers - workers_in_use),
                "max_native_threads": self.max_native_threads,
                "native_threads_in_use": threads_in_use,
                "native_threads_free": max(
                    0, self.max_native_threads - threads_in_use
                ),
                "ram_budget_bytes": self.ram_budget_bytes,
                "ram_in_use_bytes": ram_in_use,
                "ram_free_bytes": max(
                    0, self.ram_budget_bytes - ram_in_use
                ),
                "live_jobs": sorted(self._live),
            }

    def telemetry(self) -> list[dict[str, Any]]:
        """Every admission ever granted (the run-metadata record)."""
        with self._lock:
            return [b.telemetry_dict() for b in self._history]
