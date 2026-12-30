"""part36 Phase 1 — integrated non-mocked repeated-computation test.

One JobManager session runs 20 consecutive bounded cycles that mix
real chemistry descriptors, real fold-aware Top-K, real chart rendering
with an artifact download/read/delete step, and real ML training / HPO
jobs. A cancellation/retry sequence then cancels a real queued training
job (CANCELLED, not SUCCESS or FAILED) and runs the next training job to
completion.

Asserts lifecycle bounds measured on this process after the 20 cycles:
RSS growth <= 96 MiB, threads <= baseline + 4, no extra child processes,
open file descriptors <= baseline + 8, drained JobManager queue, bounded
result payload bytes, and bounded event-bus history.
"""

from __future__ import annotations

import gc
import multiprocessing
import os
import resource
import threading
import time
from pathlib import Path

import numpy as np
import pandas as pd

from pharmaml.runtime.events import EventBus, EventType
from pharmaml.runtime.jobs import CancelledJob, JobManager, JobState

RSS_GROWTH_LIMIT_BYTES = 96 * 1024 * 1024
THREAD_GROWTH_LIMIT = 4
FD_GROWTH_LIMIT = 8
CYCLE_COUNT = 20


def _wait_for(predicate, timeout: float = 60.0) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if predicate():
            return True
        time.sleep(0.02)
    return bool(predicate())


def _rss_bytes() -> int:
    try:
        with open("/proc/self/statm", encoding="utf-8") as handle:
            pages = int(handle.read().split()[1])
        return pages * os.sysconf("SC_PAGE_SIZE")
    except (OSError, ValueError):
        return int(resource.getrusage(resource.RUSAGE_SELF).ru_maxrss) * 1024


def _fd_count() -> int:
    try:
        return len(os.listdir("/proc/self/fd"))
    except OSError:
        return -1


def _descriptor_job(index: int, cancel_event=None) -> dict:
    from pharmaml.chem.descriptors import compute_descriptors

    if cancel_event is not None and cancel_event.is_set():
        raise CancelledJob("cancelled before descriptors")
    frame = compute_descriptors(
        ["CCO", "c1ccccc1", "CC(=O)O", "CCN"],
        columns=["MolWt", "TPSA"],
        progress=False,
    )
    return {
        "cycle": index,
        "rows": int(len(frame)),
        "mw_sum": float(frame["MolWt"].sum()),
    }


def _topk_job(index: int) -> dict:
    from pharmaml.ml.feature_selection import top_k_report

    rng = np.random.default_rng(index)
    rows = 48
    y = pd.Series(([0] * (rows // 2) + [1] * (rows // 2)), name="target")
    signal_a = y.to_numpy(dtype=float) * 1.5 + rng.normal(scale=0.1, size=rows)
    signal_b = y.to_numpy(dtype=float) * 1.5 + rng.normal(scale=0.1, size=rows)
    X = pd.DataFrame(
        {
            "signal_a": signal_a,
            "signal_b": signal_b,
            "noise_0": rng.normal(size=rows),
            "noise_1": rng.normal(size=rows),
        }
    )
    report = top_k_report(X, y, k=2, method="f_classif", cv=2, random_state=index)
    return {
        "cycle": index,
        "selected": len(report["selected_columns"]),
        "frequency": len(report["frequency"]),
    }


def _chart_job(index: int, workdir: str) -> dict:
    from pharmaml.viz.statplots import plot_histogram

    path = Path(workdir) / f"histogram_{index}.png"
    values = np.linspace(-1.0, 1.0, 60) + (index % 5) * 0.01
    stats = plot_histogram(values, path)
    payload = path.read_bytes()
    path.unlink()
    return {"cycle": index, "bytes": len(payload), "n": int(stats["n"])}


def _train_job(index: int, tune: bool = False) -> dict:
    from pharmaml.ml.training import train_model

    rng = np.random.default_rng(1000 + index)
    rows = 60
    y = (rng.random(rows) > 0.5).astype(int)
    X = pd.DataFrame(
        {
            f"f{i}": rng.normal(size=rows) + (y * 1.2 if i < 2 else 0)
            for i in range(4)
        }
    )
    result = train_model(
        "logistic_regression",
        "classification",
        X,
        pd.Series(y, name="target"),
        tune=tune,
        cv=2,
        n_jobs=1,
        random_state=index,
    )
    return {
        "cycle": index,
        "name": result.name,
        "cv_mean": None if result.cv_mean is None else float(result.cv_mean),
    }


def _run_and_wait(manager: JobManager, *args, **kwargs):
    record = manager.submit(*args, **kwargs)
    assert _wait_for(
        lambda: record.state in {JobState.COMPLETED, JobState.FAILED, JobState.CANCELLED},
        timeout=90.0,
    ), f"job {record.operation} stayed {record.state}"
    return record


def test_twenty_mixed_real_cycles_and_cancel_retry_keep_lifecycle_bounded(tmp_path):
    bus = EventBus(history_size=512)
    manager = JobManager(
        bus,
        worker_threads=2,
        max_concurrent_expensive_jobs=1,
    )
    workdir = str(tmp_path)
    try:
        # Warm imports, font caches and thread pools before the measured
        # window: the 20 cycles that follow are still one continuous
        # manager session and one unreset process.
        warm_descriptors = _run_and_wait(
            manager, "chem.descriptors", "chem", _descriptor_job,
            index=9999, expensive=False
        )
        warm_topk = _run_and_wait(
            manager, "ml.top_k", "ml", _topk_job, index=9999, expensive=False
        )
        warm_chart = _run_and_wait(
            manager, "viz.histogram", "viz", _chart_job,
            index=9999, workdir=workdir, expensive=False
        )
        assert all(
            record.state is JobState.COMPLETED
            for record in (warm_descriptors, warm_topk, warm_chart)
        )

        gc.collect()
        rss_before = _rss_bytes()
        threads_before = threading.active_count()
        children_before = len(multiprocessing.active_children())
        fds_before = _fd_count()

        completed = 0
        for cycle in range(CYCLE_COUNT):
            records = [
                _run_and_wait(
                    manager,
                    "chem.descriptors",
                    "chem",
                    _descriptor_job,
                    index=cycle,
                    expensive=False,
                ),
                _run_and_wait(
                    manager,
                    "ml.top_k",
                    "ml",
                    _topk_job,
                    index=cycle,
                    expensive=False,
                ),
                _run_and_wait(
                    manager,
                    "viz.histogram",
                    "viz",
                    _chart_job,
                    index=cycle,
                    workdir=workdir,
                    expensive=False,
                ),
            ]
            if cycle % 5 == 4:
                records.append(
                    _run_and_wait(
                        manager,
                        "ml.train",
                        "ml",
                        _train_job,
                        index=cycle,
                        tune=(cycle % 10 == 9),
                        expensive=True,
                    )
                )
            for record in records:
                assert record.state is JobState.COMPLETED, f"{record.operation}: {record.error}"
                assert record.result is not None
                assert record.result["cycle"] == cycle
                completed += 1

        assert completed >= CYCLE_COUNT * 3 + 4

        # Cancellation/retry of real training: hold the expensive slot,
        # queue a real train job, cancel it before start (CANCELLED, not
        # SUCCESS/FAILED), release the holder, then retry training.
        holder_started = threading.Event()
        release_holder = threading.Event()
        cancelled_started = threading.Event()

        def holder(cancel_event=None) -> str:
            holder_started.set()
            assert release_holder.wait(20.0)
            return "released"

        holder_record = manager.submit("test.hold-slot", "ml", holder)
        assert holder_started.wait(5.0)

        def should_not_run(cancel_event=None) -> dict:
            cancelled_started.set()
            return _train_job(99, tune=False)

        queued_train = manager.submit(
            "ml.train.cancel", "ml", should_not_run, expensive=True
        )
        time.sleep(0.1)
        assert manager.cancel(queued_train.job_id) is queued_train
        release_holder.set()
        assert _wait_for(
            lambda: holder_record.state is JobState.COMPLETED
            and queued_train.state is JobState.CANCELLED
            and queued_train.state is not JobState.COMPLETED,
            timeout=15.0,
        )
        assert queued_train.state is JobState.CANCELLED
        assert queued_train.result is None
        assert queued_train.error != "FAILED"
        assert not cancelled_started.is_set()

        cancelled_events = [
            event
            for event in bus.replay(0)
            if event.job_id == queued_train.job_id
            and event.event_type is EventType.JOB_CANCELLED
        ]
        failed_events = [
            event
            for event in bus.replay(0)
            if event.job_id == queued_train.job_id
            and event.event_type is EventType.JOB_FAILED
        ]
        assert cancelled_events
        assert not failed_events

        retry_train = _run_and_wait(
            manager,
            "ml.train.retry",
            "ml",
            _train_job,
            index=100,
            tune=True,
            expensive=True,
        )
        assert retry_train.state is JobState.COMPLETED
        assert retry_train.result is not None
        assert retry_train.result["name"] == "logistic_regression"

        # Cooperative running cancellation also ends CANCELLED and leaves
        # the manager able to run the next job.
        cooperative_started = threading.Event()

        def cooperative(cancel_event=None) -> str:
            cooperative_started.set()
            for _ in range(500):
                if cancel_event is not None and cancel_event.is_set():
                    raise CancelledJob("cancelled while running")
                time.sleep(0.01)
            return "late"

        cooperative_record = manager.submit(
            "test.cooperative", "ml", cooperative, expensive=True
        )
        assert cooperative_started.wait(5.0)
        assert manager.cancel(cooperative_record.job_id) is cooperative_record
        assert _wait_for(
            lambda: cooperative_record.state is JobState.CANCELLED,
            timeout=10.0,
        )
        assert cooperative_record.state is JobState.CANCELLED
        assert cooperative_record.result is None
        after_cancel = _run_and_wait(
            manager,
            "chem.descriptors.after-cancel",
            "chem",
            _descriptor_job,
            index=101,
            expensive=False,
        )
        assert after_cancel.state is JobState.COMPLETED

        # Bounded lifecycle assertions for the single session.
        gc.collect()
        rss_after = _rss_bytes()
        threads_after = threading.active_count()
        children_after = len(multiprocessing.active_children())
        fds_after = _fd_count()

        assert rss_after - rss_before <= RSS_GROWTH_LIMIT_BYTES, (
            f"RSS grew {rss_after - rss_before} bytes over {CYCLE_COUNT} cycles"
        )
        assert threads_after <= threads_before + THREAD_GROWTH_LIMIT, (
            f"threads {threads_before} -> {threads_after}"
        )
        assert children_after <= children_before
        assert fds_after <= fds_before + FD_GROWTH_LIMIT, (
            f"file descriptors {fds_before} -> {fds_after}"
        )
        assert manager._retained_result_bytes <= manager._max_result_bytes
        assert len(manager._jobs) <= 500
        assert len(bus._history) <= 512

        accepted_jobs = len(manager._jobs)
        report = manager.shutdown(drain_timeout=5.0)
        assert report["remaining"] == []
        assert report["drained"] == accepted_jobs
    finally:
        manager.shutdown(drain_timeout=5.0)
