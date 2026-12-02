"""part25 §6 Phase 2 — the ML worker-termination lanes (items 11-17).

The user-reported ``TerminatedWorkerError`` class: a packaged-app
training run at ``n_jobs=14`` died mid-fit when the nested worker
pools (outer CV, estimator-internal, native BLAS/OpenMP) stacked.
part23 Stage A closed the source (the shared
``pharmaml.ml.parallelism`` policy, sequential-by-default factories);
part25 Phase 2 adds the reproduction lane and the telemetry the
directive demands.

Item 11's honest limitation: the user's original dataset and exact
model/CV/HPO configuration are NOT in the repository — this module
builds a seeded fixture and reproduces the *settings class* the
report names (``n_jobs=14``, forest/boosting families, CV, HPO on).
That limitation is recorded here and in the round doc.

Telemetry contract (item 13): every training run's ``parallelism``
report carries the CPU core count, the feature-matrix footprint
(bytes), kind (dense/sparse) and primary dtype, the fold count the
estimate used, and the memory high-water marks accessible on the
platform (main-process peak via ``resource.ru_maxrss`` where the
platform provides it; a post-fit RSS sample of the process plus its
live children where psutil provides it — loky worker pools are
separate processes, so ``RUSAGE_CHILDREN``-style accounting does NOT
see them; the sample is honestly labeled a sample, not a peak).

Worker-death forensics (item 16): the translated error separates the
two mechanisms by EVIDENCE — an available-memory probe at
translation time classifies the death as memory-pressure-likely or
native-crash/external-kill-likely, and the classification rides the
message (a hint, never a verdict).  No automatic retry exists: a
sequential retry stays the user's explicit lever (identical
``random_state``/params by construction — the caller resubmits the
same configuration).
"""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from pharmaml.exceptions import ModelError
from pharmaml.ml.parallelism import (
    apply_internal_parallelism,
    native_thread_limit,
    resolve_training_parallelism,
)
from pharmaml.ml.training import train_model


def _fixture(rows: int = 300, features: int = 12, seed: int = 42):
    """The seeded stand-in for the user's absent original dataset."""
    rng = np.random.default_rng(seed)
    X = pd.DataFrame(
        rng.normal(size=(rows, features)),
        columns=[f"descriptor_{i}" for i in range(features)],
    )
    y = pd.Series(rng.integers(0, 3, size=rows), name="activity_class")
    return X, y


class TestParallelismTelemetry:
    """Item 13 — the resource facts every run must carry."""

    def test_dense_matrix_telemetry_fields(self):
        X, _ = _fixture()
        effective, advisory = resolve_training_parallelism(14, X, cv=3)
        assert effective >= 1
        assert advisory["cpu_cores"] >= 1
        assert advisory["matrix_bytes"] > 0
        assert advisory["matrix_kind"] == "dense"
        assert advisory["matrix_dtype"] == "float64"
        assert advisory["folds"] == 3

    def test_sparse_matrix_telemetry_kind(self):
        scipy_sparse = pytest.importorskip("scipy.sparse")
        X = scipy_sparse.csr_matrix(np.ones((40, 8)))
        _, advisory = resolve_training_parallelism(1, X, cv=2)
        assert advisory["matrix_kind"] == "sparse"
        assert advisory["matrix_bytes"] > 0

    def test_native_thread_budget_at_14_workers(self):
        # 14 workers on any core count: the per-worker native budget
        # never drops below 1 and never exceeds the core count.
        limit = native_thread_limit(14)
        import os

        cores = os.cpu_count() or 1
        assert 1 <= limit <= max(1, cores // 14) or limit == 1

    def test_internal_param_applied_for_all_five_families(self):
        # Item 12/14 — the five families with internal pools all take
        # the resolved count through their OWN parameter, and an
        # explicit user pin still wins untouched.
        for name, param in (
            ("random_forest", "n_jobs"),
            ("extra_trees", "n_jobs"),
            ("xgboost", "n_jobs"),
            ("lightgbm", "n_jobs"),
            ("catboost", "thread_count"),
        ):
            merged, applied = apply_internal_parallelism(name, None, 14)
            assert applied == param, name
            assert merged[param] == 14, name
            pinned, applied_pin = apply_internal_parallelism(
                name, {param: 2}, 14
            )
            assert pinned[param] == 2, name  # the pin wins untouched
            assert applied_pin == param


class TestTrainingReportTelemetry:
    """Item 13 — the report the fitted result actually carries."""

    def test_report_carries_telemetry_and_memory_marks(self):
        X, y = _fixture()
        result = train_model(
            "random_forest", "classification", X, y,
            cv=3, n_jobs=1, tune=False, random_state=42,
        )
        report = result.parallelism
        assert report is not None
        for key in (
            "cpu_cores", "matrix_bytes", "matrix_kind", "matrix_dtype",
            "folds", "peak_rss_bytes", "sampled_rss_bytes",
        ):
            assert key in report, key
        assert report["matrix_kind"] == "dense"
        assert report["folds"] == 1  # no tune -> single-fit estimate
        # POSIX provides ru_maxrss; psutil provides the live sample.
        # A platform providing neither must report None (honest), so
        # the assertion is: int when the instrument exists.
        if report["peak_rss_bytes"] is not None:
            assert report["peak_rss_bytes"] > 0
        if report["sampled_rss_bytes"] is not None:
            assert report["sampled_rss_bytes"] > 0


class TestWorkerDeathForensics:
    """Item 16 — OOM vs native-crash separation by evidence."""

    def _translate(self, available_bytes):
        from pharmaml.ml import training

        class _FakeVM:
            total = 8 * 2**30

            def __init__(self, available):
                self.available = available

        class _FakePsutil:
            @staticmethod
            def virtual_memory():
                return _FakeVM(available_bytes)

        real_probe = training._available_memory_probe
        training._available_memory_probe = lambda: (
            available_bytes, 8 * 2**30
        )
        try:
            exc = RuntimeError("simulated worker termination")
            return training._translate_worker_death(exc, 14)
        finally:
            training._available_memory_probe = real_probe

    def test_low_memory_classifies_memory_pressure(self):
        # 100 MiB available of 8 GiB -> the OOM hint must ride the
        # message and the native-crash branch must not be asserted.
        err = self._translate(100 * 2**20)
        assert isinstance(err, ModelError)
        assert "memory-pressure" in str(err)
        assert "native-library crash is the less likely branch" in str(
            err
        )

    def test_ample_memory_classifies_native_or_external(self):
        # 6 GiB available of 8 GiB -> memory pressure is not the
        # evidenced branch; the message says so honestly.
        err = self._translate(6 * 2**30)
        assert isinstance(err, ModelError)
        assert "memory pressure at translation time: low" in str(err)
        assert "native-library crash or an external kill" in str(err)

    def test_probe_unavailable_keeps_both_branches_live(self):
        from pharmaml.ml import training

        real_probe = training._available_memory_probe
        training._available_memory_probe = lambda: None
        try:
            err = training._translate_worker_death(
                RuntimeError("x"), 14
            )
        finally:
            training._available_memory_probe = real_probe
        assert isinstance(err, ModelError)
        assert "memory probe unavailable" in str(err)


class TestUserSettingsReproduction:
    """Item 11 — the reported settings class reproduced on a fixture."""

    def test_n_jobs_14_cv3_hpo_random_forest(self):
        X, y = _fixture()
        result = train_model(
            "random_forest", "classification", X, y,
            cv=3, n_jobs=14, tune=True,
            model_params={"n_estimators": 10},  # bounds the fixture grid
            random_state=42,
        )
        report = result.parallelism
        assert report is not None
        assert report["requested"] == 14
        # the clamp reduces concurrency, never silently: either the
        # full 14 executed, or a smaller count WITH a stated reason
        assert 1 <= report["executed"] <= 14
        if report["executed"] < 14:
            assert report["reason"]
        assert report["internal_param"] == "n_jobs"
        assert report["internal_value"] == report["executed"]
        assert report["native_thread_limit"] >= 1
        assert report["folds"] == 3
        # the science landed: real per-fold scores, a fitted model
        assert result.cv_scores is not None and len(result.cv_scores) == 3
        assert hasattr(result.model, "predict")

    @pytest.mark.parametrize(
        "name,grid",
        [
            ("extra_trees", {"n_estimators": [10]}),
            ("xgboost", {"n_estimators": [10]}),
            ("lightgbm", {"n_estimators": [10]}),
            ("catboost", {"iterations": [10]}),
        ],
    )
    def test_n_jobs_14_cv3_hpo_boosting_and_forest_families(
        self, name, grid
    ):
        # Item 17 — the family stress lane at the reported parallelism
        # (small explicit fixture grids — the HPO structure stays
        # engaged through tune=True; catboost's sklearn get_params only
        # exposes constructor-set keys, so the fixture rides param_grid
        # rather than a model_params pin).
        X, y = _fixture(rows=240, features=10, seed=7)
        result = train_model(
            name, "classification", X, y,
            cv=3, n_jobs=14, tune=True, param_grid=grid, random_state=7,
        )
        report = result.parallelism
        assert report is not None
        assert report["requested"] == 14
        assert 1 <= report["executed"] <= 14
        assert result.cv_scores is not None and len(result.cv_scores) == 3
