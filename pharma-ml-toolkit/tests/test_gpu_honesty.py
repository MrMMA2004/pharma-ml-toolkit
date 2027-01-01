"""The GPU honesty pins (part25 Phase 18 item 114, r424).

Item 114: real GPU execution belongs to a self-hosted GPU runner; a
runner WITHOUT a GPU validates the honest unavailable path only. This
host has no CUDA device, so these pins exercise exactly that lane:

* ``device='auto'`` resolves to CPU (never a fabricated GPU claim);
* ``device='cuda'`` raises the actionable ModelError naming the truth;
* the resource presets never claim a GPU estimate at all (the §17 E
  honesty rule: GPUs report as "not probed").
"""

from __future__ import annotations

import pytest

torch = pytest.importorskip("torch")


def test_auto_resolves_cpu_without_cuda() -> None:
    if torch.cuda.is_available():
        pytest.skip("this host HAS a GPU — the honest-unavailable lane is not exercisable")
    from pharmaml.ml.neural import DeepMLPClassifier

    model = DeepMLPClassifier(device="auto")
    assert model._resolve_device() == "cpu"


def test_explicit_cuda_raises_actionable_error_without_cuda() -> None:
    if torch.cuda.is_available():
        pytest.skip("this host HAS a GPU — the honest-unavailable lane is not exercisable")
    from pharmaml.exceptions import ModelError
    from pharmaml.ml.neural import DeepMLPClassifier

    model = DeepMLPClassifier(device="cuda")
    # trued r785: the phase-4 device-pinning lane names the probed
    # index in the honest refusal (the explicit-request contract)
    with pytest.raises(ModelError, match="CUDA device 0 is not visible"):
        model._resolve_device()


def test_resource_presets_never_claim_a_gpu() -> None:
    """The §17 E rule: no preset or snapshot claims a GPU estimate."""
    from pharmaml.utils import resources

    snap = resources.snapshot()
    assert "gpu" not in snap.__dataclass_fields__
    for preset in resources.PRESETS:
        assert "gpu" not in preset.trades.lower()
    for preset in resources.PRESETS:
        assert preset.n_jobs != 0
