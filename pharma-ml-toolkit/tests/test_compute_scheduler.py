"""part27 Phase 8 (r606 — the thirty-rounds firing) — the
ComputeScheduler guards.

The Phase-8 centralization requirement, guarded end-to-end at the
library layer:

* the admission CLAMPS, never inflates — the worker-budget clamp, the
  RAM-budget clamp (the documented 4x matrix floor), and the
  native-thread cap that keeps the SUM under the global ceiling;
* every clamp carries its visible advisory (the Phase-8 "visible
  advisory" rule — a silent clamp is a defect);
* the honest refusal: even one worker over the remaining RAM budget
  refuses loudly, never silently queues;
* the release frees (the overcommit prevention runs on RESERVATIONS,
  not observations);
* the state/telemetry readouts (the run-metadata record);
* the JobManager integration: a submitted expensive job with the
  worker hint draws the budget at job START and frees it in the same
  ``finally`` that frees the expensive slot — on completion, on
  cancellation, AND on failure (the leak-proof lanes);
* the architecture boundary: the runtime lane imports neither the
  api nor the application layer (the R441 direction rule).
"""

from __future__ import annotations

import sys
import time
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))

from pharmaml.runtime.compute_scheduler import (
    RAM_HEADROOM,
    AdmissionRefused,
    ComputeScheduler,
)
from pharmaml.runtime.events import EventBus
from pharmaml.runtime.jobs import JobManager, JobState


def test_the_worker_budget_clamp_is_visible() -> None:
    scheduler = ComputeScheduler(
        max_total_workers=4, max_native_threads=8, ram_budget_bytes=10_000_000
    )
    first = scheduler.admit("job-1", 3, matrix_bytes=50_000)
    assert first.workers == 3
    assert first.advisory is None
    # the second job's 3-worker request cannot fit the 1 remaining
    # slot — clamped with the visible advisory
    second = scheduler.admit("job-2", 3, matrix_bytes=50_000)
    assert second.workers == 1
    assert second.advisory is not None
    assert "worker budget clamp" in second.advisory
    assert "admits 1" in second.advisory
    assert scheduler.state()["workers_in_use"] == 4
    with pytest.raises(AdmissionRefused, match="global worker budget exhausted"):
        scheduler.admit("job-3", 1, matrix_bytes=50_000)


def test_the_ram_budget_clamp_reduces_concurrency() -> None:
    scheduler = ComputeScheduler(
        max_total_workers=8, max_native_threads=16, ram_budget_bytes=1_000_000
    )
    # 4 workers x 4x-floor x 100_000 = 1_600_000 > 1_000_000 — the
    # clamp walks down to 2 workers (800_000 fits)
    budget = scheduler.admit("job-ram", 4, matrix_bytes=100_000)
    assert budget.workers == 2
    assert budget.advisory is not None
    assert "RAM budget clamp" in budget.advisory


def test_the_honest_refusal_when_even_one_worker_does_not_fit() -> None:
    scheduler = ComputeScheduler(
        max_total_workers=4, max_native_threads=8, ram_budget_bytes=100_000
    )
    try:
        scheduler.admit("job-big", 2, matrix_bytes=600_000)
        raise AssertionError("the admission should have refused")
    except AdmissionRefused as exc:
        assert "even one worker" in str(exc)
        assert "refusing honestly" in str(exc)


def test_the_native_thread_cap_keeps_the_global_sum() -> None:
    scheduler = ComputeScheduler(
        max_total_workers=8, max_native_threads=8, ram_budget_bytes=10_000_000
    )
    first = scheduler.admit("job-t1", 2, matrix_bytes=1_000)
    # 8 threads free of 8; 2 workers x 4 = 8 threads, none left
    assert first.total_native_threads == 8
    # zero threads free: the honest refusal (the overcommit floor the
    # overcommit-refusal fix removed -- the sum must never exceed the
    # process-wide ceiling)
    with pytest.raises(
        AdmissionRefused, match="global native-thread budget exhausted"
    ):
        scheduler.admit("job-t2", 2, matrix_bytes=1_000)
    assert scheduler.state()["native_threads_in_use"] == 8


def test_native_thread_budget_clamps_worker_count_to_remaining_slots() -> None:
    scheduler = ComputeScheduler(
        max_total_workers=8, max_native_threads=7, ram_budget_bytes=10_000_000
    )
    first = scheduler.admit("job-native-first", 2, matrix_bytes=1_000)
    # 7 threads free; 2 workers x 3 = 6 threads, exactly one left
    assert first.total_native_threads == 6

    # One native thread remains: the second job's 4-worker request is
    # clamped to the single remaining thread-slot so every worker
    # receives at least one thread within the global ceiling.
    second = scheduler.admit("job-native-second", 4, matrix_bytes=1_000)
    assert second.workers == 1
    assert second.total_native_threads == 1
    assert "native-thread budget clamp" in (second.advisory or "")
    assert scheduler.state()["native_threads_in_use"] == 7


def test_telemetry_history_is_bounded_for_long_lived_studio_processes() -> None:
    scheduler = ComputeScheduler(
        max_total_workers=1,
        max_native_threads=1,
        ram_budget_bytes=10_000,
    )
    for index in range(2_005):
        job_id = f"job-{index}"
        scheduler.admit(job_id, 1, matrix_bytes=1)
        scheduler.release(job_id)

    records = scheduler.telemetry()
    assert len(records) == 2_000
    assert records[0]["job_id"] == "job-5"
    assert records[-1]["job_id"] == "job-2004"


def test_the_release_frees_the_reservation() -> None:
    scheduler = ComputeScheduler(
        max_total_workers=2, max_native_threads=4, ram_budget_bytes=1_000_000
    )
    scheduler.admit("job-a", 2, matrix_bytes=10_000)
    assert scheduler.state()["workers_in_use"] == 2
    assert scheduler.state()["workers_free"] == 0
    released = scheduler.release("job-a")
    assert released is not None and released.job_id == "job-a"
    assert scheduler.state()["workers_free"] == 2
    # idempotent
    assert scheduler.release("job-a") is None


def test_the_telemetry_records_every_admission() -> None:
    scheduler = ComputeScheduler(
        max_total_workers=8, max_native_threads=7, ram_budget_bytes=10_000_000
    )
    scheduler.admit("job-x", 2, matrix_bytes=10_000)
    scheduler.admit("job-y", 4, matrix_bytes=10_000)
    rows = scheduler.telemetry()
    assert [row["job_id"] for row in rows] == ["job-x", "job-y"]
    assert rows[0]["requested_workers"] == 2
    assert rows[0]["admitted_workers"] == 2
    # the second job's 4-worker request clamps at the single remaining
    # native-thread slot -- the clamped admission still records its row
    assert rows[1]["admitted_workers"] == 1
    assert rows[1]["advisory"] is not None


def test_the_headroom_constant_is_the_documented_075() -> None:
    assert RAM_HEADROOM == 0.75


def test_the_jobmanager_integration_draws_and_frees() -> None:
    bus = EventBus()
    scheduler = ComputeScheduler(
        max_total_workers=4, max_native_threads=8, ram_budget_bytes=10_000_000
    )
    manager = JobManager(bus, compute_scheduler=scheduler)

    def work(job_id: str) -> str:
        state = scheduler.state()
        assert state["workers_in_use"] == 2, "the budget must be live"
        assert state["live_jobs"] == [job_id]
        return "done"

    record = manager.submit(
        "ml-train",
        "ml",
        work,
        requested_workers=2,
        matrix_bytes=50_000,
    )
    # r774: the JobManager releases the completed Future by design
    # (the bounded-registry fix), so a fast job's handle.future is
    # already None by the time an outside observer looks. Wait on the
    # live record's state machine instead of reaching into the handle.
    deadline = time.monotonic() + 10.0
    while record.state is not JobState.COMPLETED and time.monotonic() < deadline:
        time.sleep(0.01)
    assert record.state is JobState.COMPLETED
    # the finally lane freed the reservation (poll: the state flip
    # precedes the finally's release by a hair)
    deadline = time.monotonic() + 10.0
    while scheduler.state()["workers_in_use"] != 0 and time.monotonic() < deadline:
        time.sleep(0.01)
    assert scheduler.state()["workers_in_use"] == 0
    assert scheduler.state()["live_jobs"] == []


def test_the_jobmanager_failure_lane_still_frees() -> None:
    bus = EventBus()
    scheduler = ComputeScheduler(
        max_total_workers=4, max_native_threads=8, ram_budget_bytes=10_000_000
    )
    manager = JobManager(bus, compute_scheduler=scheduler)

    def boom() -> int:
        raise RuntimeError("worker died (the honest failure)")

    record = manager.submit(
        "ml-train",
        "ml",
        boom,
        requested_workers=2,
    )
    # r774: same release-futures contract as the success lane -- the
    # failure Future is released on completion; the live record's
    # state machine is the observable.
    deadline = time.monotonic() + 10.0
    while record.state is not JobState.FAILED and time.monotonic() < deadline:
        time.sleep(0.01)
    assert record.state is JobState.FAILED
    # the failure's finally still freed the budget (no leak; poll for
    # the same release-ordering reason as the success lane)
    deadline = time.monotonic() + 10.0
    while scheduler.state()["workers_in_use"] != 0 and time.monotonic() < deadline:
        time.sleep(0.01)
    assert scheduler.state()["workers_in_use"] == 0


def test_the_runtime_lane_respects_the_architecture_boundary() -> None:
    source = (ROOT / "src" / "pharmaml" / "runtime" / "compute_scheduler.py").read_text(
        encoding="utf-8"
    )
    assert "from pharmaml.api" not in source
    assert "import pharmaml.api" not in source
    assert "from pharmaml.application" not in source
    assert "fastapi" not in source.lower()
