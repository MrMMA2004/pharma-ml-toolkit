"""Unit tests for measured, device-specific CUDA capability probes."""

from __future__ import annotations

from types import SimpleNamespace

import pytest

from pharmaml.runtime.compute_devices import probe_torch_cuda_device


class _Tensor:
    def __init__(self, values):
        self.values = list(values)

    def __add__(self, other):
        return _Tensor([a + b for a, b in zip(self.values, other.values)])

    def sum(self):
        return _Scalar(sum(self.values))

    def float(self):
        return self


class _Scalar:
    def __init__(self, value):
        self.value = value

    def item(self):
        return self.value


class _Cuda:
    def __init__(self):
        self.synchronized = []

    def get_device_properties(self, index):
        return SimpleNamespace(
            name=f"GPU {index}",
            major=8,
            minor=6,
            total_memory=8 * 1024**3,
        )

    def get_device_name(self, index):
        return f"GPU {index}"

    def mem_get_info(self, index):
        return 6 * 1024**3, 8 * 1024**3

    def synchronize(self, index):
        self.synchronized.append(index)


class _Torch:
    float32 = object()
    float16 = object()
    bfloat16 = object()

    def __init__(self, *, fail_device=None):
        self.cuda = _Cuda()
        self.fail_device = fail_device

    def tensor(self, values, *, dtype, device):
        if device == self.fail_device:
            raise RuntimeError("private host detail")
        return _Tensor(values)


def test_cuda_probe_requires_a_real_fp32_device_operation():
    torch = _Torch()
    result = probe_torch_cuda_device(torch, 0)

    assert result["available"] is True
    assert result["errorCode"] is None
    assert result["name"] == "GPU 0"
    assert result["computeCapability"] == "8.6"
    assert result["vramBytes"] == 8 * 1024**3
    assert result["freeVramBytes"] == 6 * 1024**3
    assert result["testedPrecisions"] == ["float32", "float16", "bfloat16"]
    assert torch.cuda.synchronized == [0, 0, 0]


def test_cuda_probe_rejects_a_device_that_cannot_allocate_and_execute():
    torch = _Torch(fail_device="cuda:1")
    result = probe_torch_cuda_device(torch, 1)

    assert result["available"] is False
    assert result["errorCode"] == "cuda-execution-failed"
    assert "RuntimeError" in result["reason"]
    assert "private host detail" not in result["reason"]
    assert result["testedPrecisions"] == []


@pytest.mark.parametrize("index", [-1, True, 1.5])
def test_cuda_probe_rejects_invalid_device_indices(index):
    with pytest.raises(ValueError, match="non-negative integer"):
        probe_torch_cuda_device(_Torch(), index)



def test_runtime_compatibility_path_reexports_the_shared_probe():
    from pharmaml.utils.resources import probe_torch_cuda_device as shared_probe

    assert probe_torch_cuda_device is shared_probe
