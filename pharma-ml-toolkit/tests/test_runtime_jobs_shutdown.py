"""Queued cancellation and shutdown regressions for the runtime JobManager."""

from __future__ import annotations

import threading
import time

from pharmaml.runtime.events import EventBus, EventType
from pharmaml.runtime.jobs import CancelledJob, JobManager, JobState


def _wait_for(predicate, timeout: float = 3.0) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if predicate():
            return True
        time.sleep(0.01)
    return bool(predicate())


def test_queued_job_cancel_while_waiting_for_expensive_slot_is_not_failed() -> None:
    bus = EventBus()
    manager = JobManager(
        bus,
        max_concurrent_expensive_jobs=1,
        worker_threads=2,
    )
    holder_started = threading.Event()
    release_holder = threading.Event()
    queued_callable_started = threading.Event()

    def hold_slot() -> str:
        holder_started.set()
        if not release_holder.wait(5.0):
            raise TimeoutError("test did not release the expensive slot")
        return "released"

    def should_not_start(cancel_event=None) -> str:
        queued_callable_started.set()
        if cancel_event is not None and cancel_event.is_set():
            raise CancelledJob("cancelled before scientific work")
        return "unexpected"

    try:
        holder = manager.submit("test.hold", "datasets", hold_slot)
        assert holder_started.wait(2.0)

        queued = manager.submit("test.queued", "datasets", should_not_start)
        assert _wait_for(
            lambda: queued.job_id in {
                event.job_id
                for event in bus.replay(0)
                if event.event_type is EventType.JOB_QUEUED
            }
        )

        cancelled = manager.cancel(queued.job_id)
        assert cancelled is queued
        assert queued.state is JobState.CANCELLED

        assert _wait_for(
            lambda: any(
                event.job_id == queued.job_id
                and event.event_type is EventType.JOB_CANCELLED
                for event in bus.replay(0)
            )
        )
        assert not any(
            event.job_id == queued.job_id
            and event.event_type is EventType.JOB_FAILED
            for event in bus.replay(0)
        )
        assert not queued_callable_started.is_set()

        release_holder.set()
        assert _wait_for(lambda: holder.state is JobState.COMPLETED)
        assert queued.state is JobState.CANCELLED
    finally:
        release_holder.set()
        manager.shutdown(drain_timeout=3.0)


def test_shutdown_cancels_running_and_slot_queued_jobs_without_stuck_queue() -> None:
    bus = EventBus()
    manager = JobManager(
        bus,
        max_concurrent_expensive_jobs=1,
        worker_threads=2,
    )
    first_started = threading.Event()
    second_callable_started = threading.Event()

    def cooperative_until_shutdown(cancel_event=None) -> str:
        first_started.set()
        assert cancel_event is not None
        cancel_event.wait(5.0)
        raise CancelledJob("observed shutdown cancellation")

    def queued_until_slot(cancel_event=None) -> str:
        second_callable_started.set()
        return "should not execute"

    first = manager.submit(
        "test.shutdown.first", "datasets", cooperative_until_shutdown
    )
    assert first_started.wait(2.0)
    second = manager.submit(
        "test.shutdown.second", "datasets", queued_until_slot
    )

    report = manager.shutdown(drain_timeout=3.0)

    assert report["remaining"] == []
    assert report["drained"] == 2
    assert first.state is JobState.CANCELLED
    assert second.state is JobState.CANCELLED
    assert not second_callable_started.is_set()
    cancelled_ids = {
        event.job_id
        for event in bus.replay(0)
        if event.event_type is EventType.JOB_CANCELLED
    }
    assert {first.job_id, second.job_id} <= cancelled_ids
    assert manager.is_shutdown


def test_job_registry_and_completed_future_references_are_bounded() -> None:
    manager = JobManager(EventBus(), worker_threads=8)
    records = []
    try:
        for index in range(505):
            records.append(
                manager.submit(
                    "test.registry.retention",
                    "datasets",
                    lambda value=index: value,
                    expensive=False,
                )
            )
        assert _wait_for(
            lambda: all(record.state is JobState.COMPLETED for record in records),
            timeout=10.0,
        )
        assert _wait_for(
            lambda: manager._jobs[records[-1].job_id].future is None,
            timeout=3.0,
        )

        live = manager.list_jobs()
        assert len(live) == 500
        assert manager.get(records[0].job_id) is None
        newest = manager.get(records[-1].job_id)
        assert newest is records[-1]
        assert newest.result == 504
        assert manager._jobs[records[-1].job_id].future is None
    finally:
        manager.shutdown(drain_timeout=3.0)


def test_job_registry_never_evicts_queued_or_running_jobs() -> None:
    manager = JobManager(EventBus(), worker_threads=1)
    started = threading.Event()
    release = threading.Event()
    records = []

    def hold_worker() -> str:
        started.set()
        if not release.wait(5.0):
            raise TimeoutError("test did not release queued jobs")
        return "released"

    try:
        for _ in range(505):
            records.append(
                manager.submit(
                    "test.registry.active-retention",
                    "datasets",
                    hold_worker,
                    expensive=False,
                )
            )
        assert started.wait(2.0)
        assert len(manager.list_jobs()) == 505
        assert all(
            record.state in {JobState.QUEUED, JobState.RUNNING}
            for record in records
        )

        release.set()
        assert _wait_for(
            lambda: all(record.state is JobState.COMPLETED for record in records),
            timeout=10.0,
        )
        assert _wait_for(lambda: len(manager.list_jobs()) == 500, timeout=3.0)
    finally:
        release.set()
        manager.shutdown(drain_timeout=3.0)
def test_failed_future_is_drained_not_reported_as_still_running() -> None:
    manager = JobManager(EventBus(), worker_threads=1)

    def fail_job() -> None:
        raise RuntimeError("expected worker failure")

    record = manager.submit(
        "test.expected-failure",
        "datasets",
        fail_job,
        expensive=False,
    )
    assert _wait_for(lambda: record.state is JobState.FAILED)

    report = manager.shutdown(drain_timeout=3.0)

    assert report["remaining"] == []
    assert report["drained"] == 1
    assert record.state is JobState.FAILED


def test_shutdown_reports_only_jobs_that_miss_the_drain_deadline() -> None:
    manager = JobManager(EventBus(), worker_threads=1)
    started = threading.Event()
    release = threading.Event()

    def uncooperative_job() -> str:
        started.set()
        if not release.wait(5.0):
            raise TimeoutError("test did not release uncooperative job")
        return "finished"

    record = manager.submit(
        "test.shutdown.deadline",
        "datasets",
        uncooperative_job,
        expensive=False,
    )
    assert started.wait(2.0)

    report = manager.shutdown(drain_timeout=0.01)

    assert report["remaining"] == [record.job_id]
    assert report["drained"] == 0
    release.set()
    assert _wait_for(lambda: record.state is JobState.COMPLETED)
    assert manager.is_shutdown


def test_job_configuration_is_a_nested_submission_snapshot() -> None:
    manager = JobManager(EventBus())
    started = threading.Event()
    release = threading.Event()

    def wait_for_release() -> str:
        started.set()
        if not release.wait(5.0):
            raise TimeoutError("test did not release the job")
        return "done"

    original = {"split": {"ratios": [0.7, 0.15, 0.15]}}
    try:
        record = manager.submit(
            "test.snapshot",
            "datasets",
            wait_for_release,
            configuration=original,
            expensive=False,
        )
        assert started.wait(2.0)
        original["split"]["ratios"][0] = 0.99
        original["split"]["ratios"].append(0.01)
        assert record.configuration["split"]["ratios"] == [0.7, 0.15, 0.15]
        release.set()
        assert _wait_for(lambda: record.state is JobState.COMPLETED)
    finally:
        release.set()
        manager.shutdown(drain_timeout=3.0)


def test_persistence_writes_cannot_overwrite_a_newer_job_state() -> None:
    from pharmaml.runtime.jobs import JobRecord

    first_write_started = threading.Event()
    allow_first_write = threading.Event()
    second_call_started = threading.Event()
    second_write_started = threading.Event()
    recorded_states: list[str] = []
    recorded_lock = threading.Lock()

    class DelayedPersistence:
        def record_job(self, view: dict) -> None:
            state = view["state"]
            if state == JobState.CANCELLATION_REQUESTED.value:
                first_write_started.set()
                if not allow_first_write.wait(3.0):
                    raise TimeoutError(
                        "test did not release the first persistence write"
                    )
            else:
                second_write_started.set()
            with recorded_lock:
                recorded_states.append(state)

    manager = JobManager(EventBus(), persistence=DelayedPersistence())
    record = JobRecord(
        job_id="job-persist-race",
        operation="test.persist",
        workspace="datasets",
        created_at="2026-12-28T00:00:00Z",
        configuration={},
        state=JobState.CANCELLATION_REQUESTED,
    )

    def persist_initial_state() -> None:
        manager._persist(record)

    def persist_terminal_state() -> None:
        second_call_started.set()
        manager._persist(record)

    first = threading.Thread(target=persist_initial_state, daemon=True)
    second = threading.Thread(target=persist_terminal_state, daemon=True)
    try:
        first.start()
        assert first_write_started.wait(2.0)

        with manager._lock:
            record.state = JobState.COMPLETED
            record.completed_at = "2026-12-28T00:00:01Z"
            record.stage = "completed"

        second.start()
        assert second_call_started.wait(2.0)
        # With serialized persistence, the second write cannot reach the
        # storage adapter until the first write is released.
        assert not second_write_started.wait(0.1)

        allow_first_write.set()
        first.join(timeout=2.0)
        second.join(timeout=2.0)
        assert not first.is_alive()
        assert not second.is_alive()
        assert second_write_started.is_set()
        assert recorded_states == [
            JobState.CANCELLATION_REQUESTED.value,
            JobState.COMPLETED.value,
        ]
    finally:
        allow_first_write.set()
        first.join(timeout=2.0)
        second.join(timeout=2.0)
        manager.shutdown(drain_timeout=1.0)


def test_worker_system_exit_does_not_abort_manager_shutdown() -> None:
    manager = JobManager(EventBus(), worker_threads=1)

    def exit_from_worker() -> None:
        raise SystemExit("worker requested process exit")

    record = manager.submit(
        "test.worker.system-exit",
        "datasets",
        exit_from_worker,
        expensive=False,
    )
    assert _wait_for(lambda: record.state is JobState.FAILED)

    report = manager.shutdown(drain_timeout=3.0)

    assert report["remaining"] == []
    assert report["drained"] == 1
    assert record.state is JobState.FAILED
    assert manager.is_shutdown



def test_completed_result_payloads_are_evicted_by_memory_budget() -> None:
    """Phase 1: the 500-job metadata cap alone leaves result payloads unbounded."""
    manager = JobManager(EventBus(), worker_threads=2, max_result_bytes=250_000)
    records = []
    try:
        for index in range(4):
            records.append(
                manager.submit(
                    "test.result-budget",
                    "ml",
                    lambda value=index: {"index": value, "blob": "x" * 100_000},
                    expensive=False,
                )
            )
        assert _wait_for(
            lambda: all(record.state is JobState.COMPLETED for record in records),
            timeout=10.0,
        )
        assert manager._retained_result_bytes <= 250_000
        assert records[0].result is None
        assert records[0].result_evicted is True
        assert manager.get(records[-1].job_id) is records[-1]
        assert records[-1].result is not None
        assert records[-1].result["index"] == 3
        assert records[-1].result_evicted is False
    finally:
        manager.shutdown(drain_timeout=3.0)
