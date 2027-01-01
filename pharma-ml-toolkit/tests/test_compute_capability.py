"""Part37 Phase 4 — capability matrix, VRAM guidance, DL fit cleanup."""

from __future__ import annotations

import numpy as np
import pytest

from pharmaml.exceptions import ModelError
from pharmaml.ml.compute_capability import (
    admit_cuda_workload,
    capability_matrix,
    estimate_tabular_vram_bytes,
    suggest_batch_size,
)
from pharmaml.ml.neural import DeepMLPClassifier, DeepMLPRegressor


def _rows(family: str, probes=None) -> dict:
    return next(
        row for row in capability_matrix(probes) if row["family"] == family
    )


class TestCapabilityMatrix:
    def test_cpu_only_families_list_no_cuda_device_and_give_a_refusal(self):
        for family in (
            "tabular-classical",
            "tabular-boosting",
            "docking",
            "md",
            "chemistry",
        ):
            row = _rows(family)
            assert row["tested_device_families"] == ["cpu"]
            assert row["refusal_reason"]
            assert row["precision_evidence"]
            assert row["runtime_requirements"]

    def test_tabular_dl_lists_cuda_only_for_passing_probes(self):
        row = _rows(
            "tabular-dl",
            [
                {"index": 0, "available": False},
                {"index": 1, "available": True},
                {"index": 1, "available": True},
                {"index": True, "available": True},
                {"index": -1, "available": True},
            ],
        )
        assert row["tested_device_families"] == ["cpu", "cuda:1"]
        assert "float16/bfloat16" in row["precision_evidence"]
        assert "explicit cuda:<index> fails" in row["refusal_reason"]

    def test_tabular_dl_without_probes_offers_cpu_only(self):
        assert _rows("tabular-dl")["tested_device_families"] == ["cpu"]


class TestVramGuidance:
    def test_estimate_components_add_up_and_grow_with_the_network(self):
        small = estimate_tabular_vram_bytes(100, 8, (16, 8), 1, 16)
        large = estimate_tabular_vram_bytes(100, 8, (64, 32), 1, 16)
        assert small["total_bytes"] == sum(small["components"].values())
        assert large["total_bytes"] > small["total_bytes"]
        assert small["assumptions"]
        assert all(value > 0 for value in small["components"].values())

    def test_estimate_rejects_invalid_inputs(self):
        with pytest.raises(ValueError, match="positive integer"):
            estimate_tabular_vram_bytes(0, 8, (16,), 1, 16)
        with pytest.raises(ValueError, match="positive layer widths"):
            estimate_tabular_vram_bytes(10, 8, (0,), 1, 16)
        with pytest.raises(ValueError, match="positive integer"):
            estimate_tabular_vram_bytes(10, 8, (16,), 1, 0)

    def test_admission_requires_a_measured_free_vram_value(self):
        result = admit_cuda_workload(1024, None)
        assert result["allowed"] is False
        assert "no measured free-VRAM" in result["reason"]

    def test_admission_uses_the_safety_fraction(self):
        allowed = admit_cuda_workload(800, 1000)
        assert allowed["allowed"] is True
        assert allowed["budget_bytes"] == 800
        refused = admit_cuda_workload(801, 1000)
        assert refused["allowed"] is False
        assert "exceeds" in refused["reason"]

    def test_suggest_batch_size_halves_until_the_estimate_fits(self):
        base = estimate_tabular_vram_bytes(500, 16, (64, 64), 1, 64)
        budget = base["components"]["parameters_and_optimizer"] + (
            base["components"]["input_tensors"]
        ) + base["components"]["target_tensors"] + 10_000
        result = suggest_batch_size(
            500, 16, (64, 64), 1, 64, int(budget / 0.8) + 1
        )
        assert result["batch_size"] < 64
        assert result["batch_size"] in (32, 16, 8, 4, 2, 1)
        assert result["admitted"] is True
        assert result["estimate"]["total_bytes"] <= result["admission"][
            "budget_bytes"
        ]

    def test_suggest_batch_size_reports_refusal_when_even_one_does_not_fit(self):
        result = suggest_batch_size(10_000, 200, (128, 128), 10, 64, 1024)
        assert result["batch_size"] == 1
        assert result["admitted"] is False


class TestDeepLearningFitReliability:
    def _data(self) -> tuple[np.ndarray, np.ndarray]:
        rng = np.random.default_rng(3)
        X = rng.normal(size=(48, 4))
        y = X[:, 0] * 2.0 - X[:, 1] + 0.1 * rng.normal(size=48)
        return X, y

    def test_cpu_same_seed_parity_within_declared_tolerance(self):
        pytest.importorskip("torch")
        X, y = self._data()
        first = DeepMLPRegressor(
            hidden_layers=(8, 4), epochs=5, patience=2, random_state=5
        ).fit(X, y)
        second = DeepMLPRegressor(
            hidden_layers=(8, 4), epochs=5, patience=2, random_state=5
        ).fit(X, y)
        assert first.execution_["device_used"] == "cpu"
        assert first.execution_["precision_used"] == "float32"
        np.testing.assert_allclose(
            first.predict(X), second.predict(X), rtol=0.0, atol=1e-6
        )

    def test_out_of_memory_clears_cache_and_leaves_estimator_unfitted(
        self, monkeypatch: pytest.MonkeyPatch
    ):
        pytest.importorskip("torch")
        import torch

        X, y = self._data()
        model = DeepMLPRegressor(
            hidden_layers=(8,), epochs=2, patience=2, random_state=5,
            device="cpu",
        )
        cleared = []
        monkeypatch.setattr(torch.cuda, "is_available", lambda: True)
        monkeypatch.setattr(
            torch.cuda, "empty_cache", lambda: cleared.append(True)
        )

        def _oom(*_args, **_kwargs):
            raise RuntimeError("CUDA out of memory. Tried to allocate 2.00 GiB")

        monkeypatch.setattr(model, "_train_torch", _oom)
        with pytest.raises(ModelError, match="out of memory"):
            model.fit(X, y)
        assert cleared == [True]
        assert not hasattr(model, "_weights")
        assert not hasattr(model, "n_features_in_")
        with pytest.raises(ModelError, match="not been fitted"):
            model.predict(X)

    def test_generic_training_failure_also_leaves_estimator_unfitted(
        self, monkeypatch: pytest.MonkeyPatch
    ):
        pytest.importorskip("torch")
        X, y = self._data()
        model = DeepMLPClassifier(
            hidden_layers=(8,), epochs=2, patience=2, random_state=5,
            device="cpu",
        )
        good = y.copy()
        good[good >= np.median(good)] = 1
        good[good < 1] = 0
        model.fit(X, good)
        assert hasattr(model, "_weights")

        def _boom(*_args, **_kwargs):
            raise ValueError("simulated training failure")

        monkeypatch.setattr(model, "_train_torch", _boom)
        with pytest.raises(ValueError, match="simulated training failure"):
            model.fit(X, good)
        assert not hasattr(model, "_weights")
        assert not hasattr(model, "classes_")
        with pytest.raises(ModelError, match="not been fitted"):
            model.predict(X)
