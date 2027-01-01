"""Compute capability matrix and conservative VRAM guidance (part37 Phase 4).

The matrix answers one question honestly: which estimator/engine family
is certified to execute on which device family, with what evidence and
what typed refusal.  A visible GPU or an installed CUDA build is not
evidence; CUDA is listed for tabular DL only when the caller supplies
per-device runtime probe results that passed.

The VRAM helpers give a conservative, explicitly assumed estimate and a
bounded batch-size suggestion.  They never claim a universal VRAM
figure: every number comes from the caller's own recorded free-VRAM
measurement and the documented assumptions.
"""

from __future__ import annotations

from typing import Any

__all__ = [
    "admit_cuda_workload",
    "capability_matrix",
    "estimate_tabular_vram_bytes",
    "suggest_batch_size",
]

_DEFAULT_SAFETY_FRACTION = 0.8


def capability_matrix(
    cuda_probes: list[dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    """Declare the tested device family per estimator/engine family.

    ``cuda_probes`` are results from
    :func:`pharmaml.ml.compute_devices.probe_torch_cuda_device`.  Only a
    probe row with ``available is True`` and a non-negative integer
    ``index`` adds a selectable ``cuda:<index>`` device token.
    """
    devices = ["cpu"]
    seen: set[int] = set()
    for probe in cuda_probes or []:
        if not isinstance(probe, dict) or probe.get("available") is not True:
            continue
        index = probe.get("index")
        if isinstance(index, bool) or not isinstance(index, int) or index < 0:
            continue
        if index in seen:
            continue
        seen.add(index)
        devices.append(f"cuda:{index}")
    return [
        {
            "family": "tabular-classical",
            "engines": (
                "scikit-learn linear, tree, ensemble, kernel, naive-Bayes "
                "and nearest-neighbour estimators"
            ),
            "tested_device_families": ["cpu"],
            "runtime_requirements": "numpy; scikit-learn",
            "precision_evidence": "float64 CPU execution (numpy/sklearn)",
            "refusal_reason": (
                "classical scikit-learn estimators are CPU-only in this "
                "release; no CUDA option is offered for them"
            ),
        },
        {
            "family": "tabular-boosting",
            "engines": "xgboost; lightgbm; catboost",
            "tested_device_families": ["cpu"],
            "runtime_requirements": (
                "optional boosting wheels (xgboost, lightgbm, catboost)"
            ),
            "precision_evidence": (
                "the boosting library's own internal precision on CPU; no "
                "GPU training run is certified"
            ),
            "refusal_reason": (
                "GPU boosting training is not certified in this release; "
                "boosting estimators train on CPU and expose no GPU option"
            ),
        },
        {
            "family": "tabular-dl",
            "engines": "pharmaml.ml.neural torch tabular estimators",
            "tested_device_families": devices,
            "runtime_requirements": (
                "torch; for CUDA devices also a working CUDA runtime/driver "
                "and the per-device FP32 runtime probe"
            ),
            "precision_evidence": (
                "training executes float32; float16/bfloat16 appear only in "
                "the probe's tested_precisions evidence and are not "
                "selectable training precisions"
            ),
            "refusal_reason": (
                "explicit cuda:<index> fails when that device's FP32 probe "
                "fails or the index is not visible; auto prefers the first "
                "passing CUDA device and uses CPU only when the CPU probe "
                "passes"
            ),
        },
        {
            "family": "docking",
            "engines": "AutoDock Vina external executable",
            "tested_device_families": ["cpu"],
            "runtime_requirements": "a resolved Vina executable",
            "precision_evidence": "the executable's own CPU scoring",
            "refusal_reason": (
                "no GPU docking engine is bundled or offered; a missing "
                "Vina executable fails the node with a typed refusal"
            ),
        },
        {
            "family": "md",
            "engines": "MDAnalysis trajectory readers and analysis",
            "tested_device_families": ["cpu"],
            "runtime_requirements": "optional MDAnalysis wheel",
            "precision_evidence": "CPU numpy float64 analysis",
            "refusal_reason": (
                "the trajectory analysis lane is CPU-only; a missing "
                "MDAnalysis wheel raises the typed dependency refusal"
            ),
        },
        {
            "family": "chemistry",
            "engines": "RDKit descriptors/fingerprints; Mordred descriptors",
            "tested_device_families": ["cpu"],
            "runtime_requirements": "optional rdkit / mordred wheels",
            "precision_evidence": "the installed chemistry library on CPU",
            "refusal_reason": (
                "chemistry descriptor computation is CPU-only; a missing "
                "optional wheel raises the typed dependency refusal"
            ),
        },
    ]


def _positive_int(name: str, value: Any) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or value < 1:
        raise ValueError(f"{name} must be a positive integer, got {value!r}")
    return value


def estimate_tabular_vram_bytes(
    n_rows: int,
    n_features: int,
    hidden_layers: tuple[int, ...] | list[int],
    n_out: int,
    batch_size: int,
    *,
    bytes_per_value: int = 4,
) -> dict[str, Any]:
    """Conservative CUDA memory estimate for one tabular-DL fit.

    Assumptions (all listed in the returned ``assumptions``):

    - the model holds ``bytes_per_value`` per parameter for weights and
      two more copies for the Adam moments (``3x`` parameters);
    - the full scaled training input and target arrays are resident;
    - one minibatch forward/backward pass holds a conservative ``6x``
      batch activation budget over the widest layer boundary;
    - the estimate excludes allocator fragmentation and library
      workspace, so callers must compare it against a measured free-VRAM
      budget with a safety fraction.
    """
    rows = _positive_int("n_rows", n_rows)
    features = _positive_int("n_features", n_features)
    outputs = _positive_int("n_out", n_out)
    batch = _positive_int("batch_size", batch_size)
    if isinstance(bytes_per_value, bool) or bytes_per_value < 1:
        raise ValueError("bytes_per_value must be a positive integer")
    hidden = [int(width) for width in hidden_layers]
    if not hidden or any(width < 1 for width in hidden):
        raise ValueError("hidden_layers must list positive layer widths")
    widths = [features, *hidden, outputs]
    parameters = sum(
        widths[index] * widths[index + 1] + widths[index + 1]
        for index in range(len(widths) - 1)
    )
    parameter_bytes = parameters * 3 * bytes_per_value
    input_bytes = rows * features * bytes_per_value
    target_bytes = rows * outputs * bytes_per_value
    widest = max(widths)
    activation_bytes = batch * (widest * 2 + outputs) * bytes_per_value * 6
    total = parameter_bytes + input_bytes + target_bytes + activation_bytes
    return {
        "total_bytes": int(total),
        "components": {
            "parameters_and_optimizer": int(parameter_bytes),
            "input_tensors": int(input_bytes),
            "target_tensors": int(target_bytes),
            "batch_activations": int(activation_bytes),
        },
        "assumptions": [
            "Adam keeps two moment copies: 3x parameter bytes",
            "the scaled training input and targets are resident in full",
            "batch activations use a 6x budget over the widest layer boundary",
            "allocator overhead and library workspace are not included",
        ],
    }


def admit_cuda_workload(
    required_bytes: int,
    free_vram_bytes: int | None,
    *,
    safety_fraction: float = _DEFAULT_SAFETY_FRACTION,
) -> dict[str, Any]:
    """Decide whether an estimate fits a measured free-VRAM figure."""
    if isinstance(required_bytes, bool) or required_bytes < 0:
        raise ValueError("required_bytes must be a non-negative integer")
    if not 0 < float(safety_fraction) <= 1:
        raise ValueError("safety_fraction must be in (0, 1]")
    if free_vram_bytes is None:
        return {
            "allowed": False,
            "reason": "no measured free-VRAM value is available; CUDA admission cannot be granted",
            "budget_bytes": None,
        }
    if isinstance(free_vram_bytes, bool) or free_vram_bytes < 0:
        raise ValueError("free_vram_bytes must be a non-negative integer or None")
    budget = int(free_vram_bytes * float(safety_fraction))
    if required_bytes <= budget:
        return {
            "allowed": True,
            "reason": (
                f"the conservative estimate ({required_bytes} B) fits the "
                f"measured {int(float(safety_fraction) * 100)}% free-VRAM "
                f"budget ({budget} B)"
            ),
            "budget_bytes": budget,
        }
    return {
        "allowed": False,
        "reason": (
            f"the conservative estimate ({required_bytes} B) exceeds the "
            f"measured {int(float(safety_fraction) * 100)}% free-VRAM "
            f"budget ({budget} B)"
        ),
        "budget_bytes": budget,
    }


def suggest_batch_size(
    n_rows: int,
    n_features: int,
    hidden_layers: tuple[int, ...] | list[int],
    n_out: int,
    requested_batch_size: int,
    free_vram_bytes: int | None,
) -> dict[str, Any]:
    """Halve the requested batch size until the estimate fits the budget.

    Stops at batch size 1.  When even 1 does not fit, ``admitted`` is
    ``False`` and the caller should move the fit to CPU or reduce the
    network.  The returned estimate is always for the proposed size.
    """
    batch = _positive_int("requested_batch_size", requested_batch_size)
    while True:
        estimate = estimate_tabular_vram_bytes(
            n_rows, n_features, hidden_layers, n_out, batch
        )
        admission = admit_cuda_workload(estimate["total_bytes"], free_vram_bytes)
        if admission["allowed"] or batch == 1:
            return {
                "admitted": bool(admission["allowed"]),
                "batch_size": batch,
                "requested_batch_size": requested_batch_size,
                "estimate": estimate,
                "admission": admission,
            }
        batch = max(1, batch // 2)
