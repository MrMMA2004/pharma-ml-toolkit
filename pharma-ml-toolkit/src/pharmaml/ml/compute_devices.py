"""Measured, bounded PyTorch CUDA device probes.

The probe deliberately executes a tiny FP32 operation on each visible
CUDA device. torch.cuda.is_available() alone is not sufficient evidence
that a particular device can allocate memory and execute a kernel.
Optional precision probes are empirical and never inferred from GPU names.
"""
from __future__ import annotations

from typing import Any

from pharmaml.logger import get_logger

_LOG = get_logger(__name__)


def probe_torch_cuda_device(torch_module: Any, index: int) -> dict[str, Any]:
    """Probe one visible CUDA device without retaining tensors or contexts.

    The result is JSON-safe. Provider exceptions are reduced to their type
    name so host paths and native error payloads do not leak publicly.
    """
    if isinstance(index, bool) or not isinstance(index, int) or index < 0:
        raise ValueError("CUDA device index must be a non-negative integer")

    device = f"cuda:{index}"
    name: str | None = None
    compute_capability: str | None = None
    total_memory: int | None = None
    free_memory: int | None = None
    properties_error: str | None = None

    try:
        properties = torch_module.cuda.get_device_properties(index)
        raw_name = getattr(properties, "name", None)
        if raw_name:
            name = str(raw_name)
        major = getattr(properties, "major", None)
        minor = getattr(properties, "minor", None)
        if isinstance(major, int) and isinstance(minor, int):
            compute_capability = f"{major}.{minor}"
        raw_total = getattr(properties, "total_memory", None)
        if isinstance(raw_total, int) and raw_total > 0:
            total_memory = raw_total
    except Exception as exc:  # noqa: BLE001 - capability probes are optional
        properties_error = type(exc).__name__

    if name is None:
        try:
            name = str(torch_module.cuda.get_device_name(index))
        except Exception as exc:  # noqa: BLE001 - remain an honest null
            _LOG.debug("CUDA device-name fallback unavailable for %s: %s", device, type(exc).__name__)
            name = None

    try:
        memory = torch_module.cuda.mem_get_info(index)
        if isinstance(memory, (tuple, list)) and len(memory) == 2:
            free_candidate, total_candidate = memory
            if isinstance(free_candidate, int) and free_candidate >= 0:
                free_memory = free_candidate
            if total_memory is None and isinstance(total_candidate, int) and total_candidate > 0:
                total_memory = total_candidate
    except Exception as exc:  # noqa: BLE001 - memory telemetry is optional
        _LOG.debug("CUDA memory telemetry unavailable for %s: %s", device, type(exc).__name__)

    left = right = result = None
    try:
        left = torch_module.tensor([1.0, 2.0], dtype=torch_module.float32, device=device)
        right = torch_module.tensor([1.0, 1.0], dtype=torch_module.float32, device=device)
        result = left + right
        torch_module.cuda.synchronize(index)
        total = float(result.sum().item())
        if abs(total - 5.0) > 1e-6:
            raise ArithmeticError("CUDA FP32 probe returned an unexpected result")
    except Exception as exc:  # noqa: BLE001 - runtime execution is the evidence
        return {
            "index": index,
            "name": name,
            "available": False,
            "errorCode": "cuda-execution-failed",
            "reason": (
                f"the per-device CUDA FP32 allocation/kernel probe failed "
                f"({type(exc).__name__})"
            ),
            "computeCapability": compute_capability,
            "vramBytes": total_memory,
            "freeVramBytes": free_memory,
            "testedPrecisions": [],
            "propertiesError": properties_error,
        }
    finally:
        del result, right, left

    precisions = ["float32"]
    for precision_name in ("float16", "bfloat16"):
        dtype = getattr(torch_module, precision_name, None)
        if dtype is None:
            continue
        left = right = result = None
        try:
            left = torch_module.tensor([1.0, 2.0], dtype=dtype, device=device)
            right = torch_module.tensor([1.0, 1.0], dtype=dtype, device=device)
            result = left + right
            torch_module.cuda.synchronize(index)
            total = float(result.float().sum().item())
            if abs(total - 5.0) <= 1e-2:
                precisions.append(precision_name)
        except Exception as exc:  # noqa: BLE001 - precision support is independently optional
            _LOG.debug("CUDA %s probe unavailable for %s: %s", precision_name, device, type(exc).__name__)
            continue
        finally:
            del result, right, left

    reason = (
        f"device {index} passed a real CUDA FP32 allocation, addition, "
        "synchronization and result check"
    )
    if properties_error:
        reason += f"; device properties unavailable ({properties_error})"
    return {
        "index": index,
        "name": name,
        "available": True,
        "errorCode": None,
        "reason": reason,
        "computeCapability": compute_capability,
        "vramBytes": total_memory,
        "freeVramBytes": free_memory,
        "testedPrecisions": precisions,
        "propertiesError": properties_error,
    }
