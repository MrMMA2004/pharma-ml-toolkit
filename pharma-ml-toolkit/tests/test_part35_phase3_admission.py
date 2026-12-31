"""Part 35 Phase 3 — workload-aware admission and cross-platform resource probes.

Pins the submit-site classification audit (every JobManager operation has a
workload profile), the automatic admission of unconfigured heavy jobs, the
profile-specific worker/RAM reservation, honest GPU limitations, and the
shared memory-provider chain (including sysconf/Windows fallbacks).
"""

from __future__ import annotations

import ast
import time
from pathlib import Path

import pytest

from pharmaml.runtime.compute_scheduler import (
    AdmissionRefused,
    ComputeScheduler,
)
from pharmaml.runtime.events import EventBus
from pharmaml.runtime.jobs import JobManager, JobState
from pharmaml.runtime.workloads import (
    WORKLOAD_PROFILES,
    WorkloadClass,
    profile_for_operation,
)
from pharmaml.utils import resources

ROOT = Path(__file__).resolve().parents[1]
ROUTES = ROOT / "src" / "pharmaml" / "api" / "routes"


def _submitted_operation_sites() -> list[str]:
    operations: list[str] = []
    for path in sorted(ROUTES.glob("*.py")):
        tree = ast.parse(path.read_text(encoding="utf-8"))
        for node in ast.walk(tree):
            if not (
                isinstance(node, ast.Call)
                and isinstance(node.func, ast.Attribute)
                and node.func.attr == "submit"
                and isinstance(node.func.value, ast.Name)
                and node.func.value.id == "manager"
            ):
                continue
            first = node.args[0] if node.args else None
            if first is None:
                first = next(
                    (kw.value for kw in node.keywords if kw.arg == "operation"),
                    None,
                )
            if isinstance(first, ast.Constant) and isinstance(first.value, str):
                operations.append(first.value)
    return operations


class TestSubmitSiteAudit:
    def test_every_route_submit_operation_has_a_workload_profile(self) -> None:
        sites = _submitted_operation_sites()
        assert len(sites) >= 43, sites
        operations = set(sites)
        missing = sorted(operations - set(WORKLOAD_PROFILES))
        assert missing == [], f"unclassified manager.submit operations: {missing}"

    def test_profiles_are_varied_not_one_global_worker_count(self) -> None:
        workers = {p.default_workers for p in WORKLOAD_PROFILES.values()}
        kinds = {p.kind for p in WORKLOAD_PROFILES.values()}
        reserves = {p.reserve_bytes for p in WORKLOAD_PROFILES.values()}
        assert len(workers) >= 2
        assert len(kinds) >= 6
        assert len(reserves) >= 4
        assert WorkloadClass.GPU_COMPUTE in kinds
        assert WorkloadClass.EXTERNAL_PROCESS in kinds
        assert WorkloadClass.LONG_SIMULATION in kinds

    def test_heavy_workload_classes_are_assigned_honestly(self) -> None:
        assert profile_for_operation("dl.train").gpu_capable is True
        assert profile_for_operation("md.study").kind is WorkloadClass.LONG_SIMULATION
        assert (
            profile_for_operation("docking.campaign").kind
            is WorkloadClass.EXTERNAL_PROCESS
        )
        assert (
            profile_for_operation("datasets.load").kind
            is WorkloadClass.MEMORY_INTENSIVE
        )
        nested = profile_for_operation("ml.nested-validation")
        assert nested.kind is WorkloadClass.CPU_NUMERIC
        assert nested.default_workers == 1
        assert nested.reserve_bytes == 64 * 1024 * 1024
        unknown = profile_for_operation("some.future-operation")
        assert unknown.default_workers == 1
        assert unknown.reserve_bytes == 0


class TestAutomaticAdmission:
    def test_unconfigured_job_gets_its_profile_budget_and_releases(self) -> None:
        bus = EventBus()
        scheduler = ComputeScheduler(
            max_total_workers=4,
            max_native_threads=8,
            ram_budget_bytes=100 * 1024 * 1024,
        )
        manager = JobManager(bus, compute_scheduler=scheduler)

        record = manager.submit(
            "docking.dock",
            "docking",
            lambda: "done",
        )
        # r774: the JobManager releases the completed Future by design
        # (the bounded-registry fix), so the handle's future is already
        # None here. Wait on the live record's state machine.
        deadline = time.monotonic() + 10.0
        while record.state is not JobState.COMPLETED and time.monotonic() < deadline:
            time.sleep(0.01)
        assert record.state is JobState.COMPLETED

        # JobRecord exposes COMPLETED just before the worker's finally
        # releases its scheduler reservation. Observe both completion and
        # resource release rather than racing that final cleanup on Windows.
        release_deadline = time.monotonic() + 10.0
        while time.monotonic() < release_deadline:
            state = scheduler.state()
            if state["workers_in_use"] == 0 and state["live_jobs"] == []:
                break
            time.sleep(0.01)

        rows = scheduler.telemetry()
        assert len(rows) == 1
        row = rows[0]
        assert row["workload"] == "external_process"
        assert row["requested_workers"] == 1
        assert row["admitted_workers"] == 1
        assert row["base_memory_bytes"] == profile_for_operation("docking.dock").reserve_bytes
        assert row["ram_estimate_bytes"] >= row["base_memory_bytes"]
        assert row["gpu_note"] is None
        assert scheduler.state()["workers_in_use"] == 0
        assert scheduler.state()["live_jobs"] == []

    def test_explicit_worker_hint_stays_the_request(self) -> None:
        scheduler = ComputeScheduler(
            max_total_workers=4,
            max_native_threads=8,
            ram_budget_bytes=100 * 1024 * 1024,
        )
        manager = JobManager(EventBus(), compute_scheduler=scheduler)
        record = manager.submit(
            "ml.train",
            "ml",
            lambda: "ok",
            requested_workers=3,
            matrix_bytes=10_000,
        )
        # r774: the bounded registry frees the Future on completion;
        # poll the record's state instead of the released handle.
        deadline = time.monotonic() + 10.0
        while record.state is not JobState.COMPLETED and time.monotonic() < deadline:
            time.sleep(0.01)
        assert record.state is JobState.COMPLETED
        row = scheduler.telemetry()[0]
        assert row["requested_workers"] == 3
        assert row["admitted_workers"] == 3
        assert row["workload"] == "cpu_parallel"
        assert row["base_memory_bytes"] == profile_for_operation("ml.train").reserve_bytes

    def test_gpu_profile_reports_the_unprobed_gpu_limit(self) -> None:
        scheduler = ComputeScheduler(
            max_total_workers=4,
            max_native_threads=8,
            ram_budget_bytes=512 * 1024 * 1024,
        )
        manager = JobManager(EventBus(), compute_scheduler=scheduler)
        record = manager.submit(
            "dl.gnn-train",
            "deep-learning",
            lambda: "ok",
        )
        # r774: the bounded registry frees the Future on completion;
        # poll the record's state instead of the released handle.
        deadline = time.monotonic() + 10.0
        while record.state is not JobState.COMPLETED and time.monotonic() < deadline:
            time.sleep(0.01)
        assert record.state is JobState.COMPLETED
        row = scheduler.telemetry()[0]
        assert row["workload"] == "gpu_compute"
        assert row["gpu_capable"] is True
        assert "GPU memory is not probed" in (row["gpu_note"] or "")
        assert not any("vram" in key.lower() for key in row)


class TestSchedulerReservations:
    def test_base_memory_reservation_clamps_workers(self) -> None:
        scheduler = ComputeScheduler(
            max_total_workers=8,
            max_native_threads=16,
            ram_budget_bytes=100 * 1024 * 1024,
        )
        # base 90 MiB + 4 workers x 4 x 1 MB = 106 MiB > 100 MiB → clamp
        budget = scheduler.admit(
            "job-base",
            4,
            matrix_bytes=1_000_000,
            base_memory_bytes=90 * 1024 * 1024,
            workload="memory_intensive",
        )
        assert budget.workers == 2
        assert budget.ram_estimate_bytes == 90 * 1024 * 1024 + 2 * 4_000_000
        assert "RAM budget clamp" in (budget.advisory or "")
        assert budget.workload == "memory_intensive"

    def test_base_memory_reservation_refuses_when_even_one_worker_cannot_fit(
        self,
    ) -> None:
        scheduler = ComputeScheduler(
            max_total_workers=4,
            max_native_threads=8,
            ram_budget_bytes=100 * 1024 * 1024,
        )
        with pytest.raises(AdmissionRefused, match="even one worker"):
            scheduler.admit(
                "job-too-big",
                1,
                matrix_bytes=1_000,
                base_memory_bytes=100 * 1024 * 1024,
            )

    def test_scheduler_uses_the_shared_resource_probe(self, monkeypatch) -> None:
        monkeypatch.setattr(
            resources, "available_memory_bytes", lambda: 3_000_000_000
        )
        scheduler = ComputeScheduler()
        assert scheduler.ram_budget_bytes == int(3_000_000_000 * 0.75)


class TestCrossPlatformMemoryProviders:
    def test_sysconf_fallback_reports_its_source(self, monkeypatch) -> None:
        monkeypatch.setattr(resources, "_cgroup_limit", lambda: None)
        monkeypatch.setattr(resources, "_mem_available", lambda: None)
        monkeypatch.setattr(resources, "_sysconf_memory", lambda: 3 << 30)
        monkeypatch.setattr(resources, "_windows_available_memory", lambda: None)
        assert resources.available_memory_bytes() == 3 << 30
        snap = resources.snapshot()
        assert snap.memory_bytes == 3 << 30
        assert snap.memory_source == "sysconf"

    def test_windows_fallback_reports_its_source(self, monkeypatch) -> None:
        monkeypatch.setattr(resources, "_cgroup_limit", lambda: None)
        monkeypatch.setattr(resources, "_mem_available", lambda: None)
        monkeypatch.setattr(resources, "_sysconf_memory", lambda: None)
        monkeypatch.setattr(resources, "_windows_available_memory", lambda: 2 << 30)
        assert resources.available_memory_bytes() == 2 << 30
        snap = resources.snapshot()
        assert snap.memory_bytes == 2 << 30
        assert snap.memory_source == "windows"

    def test_partial_provider_failure_is_unknown_not_a_guess(self, monkeypatch) -> None:
        monkeypatch.setattr(resources, "_cgroup_limit", lambda: None)
        monkeypatch.setattr(resources, "_mem_available", lambda: None)
        monkeypatch.setattr(resources, "_sysconf_memory", lambda: None)
        monkeypatch.setattr(resources, "_windows_available_memory", lambda: None)
        assert resources.available_memory_bytes() is None
        snap = resources.snapshot()
        assert snap.memory_bytes is None
        assert snap.memory_source == "unknown"
        assert snap.memory_gib() == "unknown"

    def test_tighter_cgroup_bound_still_wins(self, monkeypatch) -> None:
        monkeypatch.setattr(resources, "_cgroup_limit", lambda: 512 << 20)
        monkeypatch.setattr(resources, "_mem_available", lambda: 64 << 30)
        assert resources.available_memory_bytes() == 512 << 20
        snap = resources.snapshot()
        assert snap.memory_source == "cgroup+meminfo"
