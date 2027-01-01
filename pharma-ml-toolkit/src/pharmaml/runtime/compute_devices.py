"""Compatibility export for the measured PyTorch CUDA capability probe.

The shared probe lives in pharmaml.utils.resources so domain estimators can
use the optional capability check without depending on outer runtime
infrastructure. This module preserves the historical import path.
"""

from pharmaml.utils.resources import probe_torch_cuda_device

__all__ = ["probe_torch_cuda_device"]
