"""Autograd attribution for fitted tabular Torch estimators.

The module is deliberately separate from the numpy LayerStack engine:
Torch MLPs and the tabular Transformer expose fitted preprocessing
statistics and a rebuildable torch network, but their weights are not
the numpy engine's linears representation. This adapter explains the
estimator's PUBLIC prediction function (class probability or
original-scale regression output), not raw logits or z-scaled targets.

Only the six supervised tabular Torch estimators are accepted. Graph,
sequence, image and unsupervised representations must use their own
input-aware explanation methods.
"""
from __future__ import annotations

from typing import Any

import numpy as np

from pharmaml.exceptions import DependencyError
from pharmaml.ml._xai_core import AttributionResult, XaiError, _as_row


def _supported_types() -> tuple[type, ...]:
    """Resolve the supported estimator classes without importing torch."""
    from pharmaml.ml.neural import (
        DeepMLPClassifier,
        DeepMLPRegressor,
        ResidualMLPClassifier,
        ResidualMLPRegressor,
    )
    from pharmaml.ml.transformer import (
        TabularTransformerClassifier,
        TabularTransformerRegressor,
    )

    return (
        DeepMLPClassifier,
        DeepMLPRegressor,
        ResidualMLPClassifier,
        ResidualMLPRegressor,
        TabularTransformerClassifier,
        TabularTransformerRegressor,
    )


def supports_torch_tabular_attribution(estimator: Any) -> bool:
    """Whether an estimator belongs to the supported supervised Torch family."""
    return isinstance(estimator, _supported_types())


def torch_integrated_gradients(
    estimator: Any,
    row: Any,
    steps: int = 50,
    baseline: Any = None,
    output_index: int = 0,
) -> AttributionResult:
    """Integrated gradients over the estimator's public output scale.

    row and baseline are expressed in the original model input feature
    space, before the fitted feature standardiser. A classifier is
    explained through predict_proba (columns in classes_ order); a
    regressor is explained through predict (the original target units,
    after inverse target standardisation).

    The midpoint Riemann sum uses steps path points. The returned
    completeness residual is f(row) - f(baseline) - sum(attributions).

    No training labels, refitting, model mutation or Captum dependency
    is involved. The model is placed in eval mode for attribution and
    its prior train/eval flag is restored before returning.
    """
    if not supports_torch_tabular_attribution(estimator):
        raise XaiError(
            "integrated gradients supports fitted DeepMLP, ResidualMLP and "
            "TabularTransformer classifiers/regressors only; graph, sequence, "
            "autoencoder and non-Torch models require their own explanation lane"
        )
    if isinstance(steps, (bool, np.bool_)) or not isinstance(
        steps, (int, np.integer)
    ) or int(steps) < 2:
        raise XaiError("integrated gradients needs an integer steps value >= 2")
    if isinstance(output_index, (bool, np.bool_)) or not isinstance(
        output_index, (int, np.integer)
    ) or int(output_index) < 0:
        raise XaiError("output_index must be a non-negative integer")

    x = _as_row(row)
    if baseline is None:
        base = np.zeros_like(x)
        baseline_note = "zero baseline in original feature units"
    else:
        base = _as_row(baseline)
        if base.size != x.size:
            raise XaiError(
                f"the baseline has {base.size} features, the row has {x.size}"
            )
        baseline_note = "caller-supplied baseline in original feature units"

    check_fitted = getattr(estimator, "_check_fitted", None)
    if callable(check_fitted):
        check_fitted()
    expected = getattr(estimator, "n_features_in_", None)
    if expected is not None and int(expected) != x.size:
        raise XaiError(
            f"the row has {x.size} features, but the fitted model expects {expected}"
        )

    try:
        import torch
    except ImportError as exc:  # pragma: no cover - optional extra
        raise DependencyError(
            "Torch tabular attribution requires the optional deep-learning "
            "dependency; install with python -m pip install -e '.[deep]'"
        ) from exc

    ensure_network = getattr(estimator, "_ensure_network", None)
    if not callable(ensure_network):
        raise XaiError("the fitted Torch estimator cannot rebuild its network")
    network = ensure_network()
    parameters = iter(network.parameters())
    first_parameter = next(parameters, None)
    if first_parameter is None:
        raise XaiError("the fitted Torch network has no parameters")
    device = first_parameter.device
    was_training = bool(network.training)

    mean_np = np.asarray(getattr(estimator, "_mean_", None), dtype=float).reshape(-1)
    std_np = np.asarray(getattr(estimator, "_std_", None), dtype=float).reshape(-1)
    if (
        mean_np.size != x.size
        or std_np.size != x.size
        or not np.isfinite(mean_np).all()
        or not np.isfinite(std_np).all()
        or np.any(std_np <= 0.0)
    ):
        raise XaiError(
            "the fitted model's input standardisation does not match the row"
        )
    # Match the estimator inference path exactly: preprocessing is
    # computed in NumPy float64 and only the standardized tensor is
    # cast to float32 for the fitted network. Keeping the path inputs
    # and scalers in float64 also reduces attribution round-off.
    mean = torch.as_tensor(mean_np, dtype=torch.float64, device=device)
    std = torch.as_tensor(std_np, dtype=torch.float64, device=device)
    x_tensor = torch.as_tensor(x, dtype=torch.float64, device=device)
    base_tensor = torch.as_tensor(base, dtype=torch.float64, device=device)

    is_classifier = bool(getattr(estimator, "_is_classifier", False))
    selected_output = int(output_index)
    if is_classifier:
        classes = getattr(estimator, "classes_", None)
        if classes is None:
            raise XaiError("the fitted classifier has no classes_ output order")
        if selected_output >= len(classes):
            raise XaiError(
                f"output_index {selected_output} is out of range; the fitted "
                f"classifier exposes {len(classes)} probability columns"
            )
    elif selected_output != 0:
        raise XaiError("a regression estimator has one output; output_index must be 0")
    else:
        y_mean = getattr(estimator, "_y_mean_", None)
        y_std = getattr(estimator, "_y_std_", None)
        if (
            y_mean is None
            or y_std is None
            or not np.isfinite(float(y_mean))
            or not np.isfinite(float(y_std))
            or float(y_std) <= 0.0
        ):
            raise XaiError(
                "the fitted regressor's target inverse-scaling is unavailable"
            )
        target_mean = float(y_mean)
        target_std = float(y_std)

    def score(raw_features):
        scaled = ((raw_features - mean) / std).to(dtype=torch.float32)
        output = network(scaled.unsqueeze(0))
        if output.ndim != 2 or output.shape[0] != 1:
            raise XaiError("the fitted model returned an invalid output tensor")
        if is_classifier:
            if selected_output >= output.shape[1]:
                raise XaiError(
                    "the network output width does not match the fitted class order"
                )
            return torch.softmax(output, dim=1)[0, selected_output]
        if output.numel() != 1:
            raise XaiError("the fitted regressor returned more than one output")
        return output.reshape(-1)[0] * target_std + target_mean

    try:
        network.eval()
        total = torch.zeros_like(x_tensor)
        n_steps = int(steps)
        for step in range(n_steps):
            alpha = (step + 0.5) / n_steps
            point = (base_tensor + (x_tensor - base_tensor) * alpha).detach()
            point.requires_grad_(True)
            value = score(point)
            gradient = torch.autograd.grad(
                value,
                point,
                retain_graph=False,
                create_graph=False,
                allow_unused=False,
            )[0]
            total = total + gradient.detach()

        attributions_tensor = (x_tensor - base_tensor) * total / n_steps
        with torch.no_grad():
            row_output = float(score(x_tensor).detach().cpu().item())
            baseline_output = float(score(base_tensor).detach().cpu().item())
        attributions = attributions_tensor.detach().cpu().numpy().astype(float)
        delta = row_output - baseline_output - float(attributions.sum())
        if not np.isfinite(attributions).all() or not np.isfinite(delta):
            raise XaiError("integrated gradients produced non-finite attribution values")
    finally:
        network.train(was_training)

    return AttributionResult(
        attributions=attributions,
        method="integrated_gradients",
        kind="gradient",
        convergence_delta=float(delta),
        note=(
            f"torch autograd; {n_steps} midpoint steps; {baseline_note}; "
            + (
                f"predicted probability for class index {selected_output}"
                if is_classifier
                else "prediction in original target units"
            )
        ),
    )
