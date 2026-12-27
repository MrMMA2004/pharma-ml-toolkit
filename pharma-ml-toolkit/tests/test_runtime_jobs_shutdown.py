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
