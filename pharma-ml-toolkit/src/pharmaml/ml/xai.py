"""The offline attribution engine -- four interpretability repos, absorbed.

Round 185 checked, one by one, the contents of four explainability
repositories and lifted what survives without an engine dependency:

* **pytorch/captum** -- the attribution protocol itself: one ``attribute``
  call per method, optional ``baselines``, the integrated-gradients
  ``convergence_delta`` sanity number, the InputXGradient / Saliency
  (vanilla gradients) / NoiseTunnel (SmoothGrad) / Occlusion /
  FeatureAblation family, and the positive/negative sign split that
  ``visualize_image_attr`` paints with.
* **keisen/tf-keras-vis** -- the "explain ONE trained network on ONE
  input" card shape (score + seed_input) and the averaged-noise Saliency
  reading of SmoothGrad.
* **PAIR-code/saliency** -- the mask API's two visualizers,
  ``VisualizeImageGrayscale`` (percentile-clipped monochrome) and
  ``VisualizeImageDiverging`` (blue negative / red positive), here
  reduced to Tkinter-ready hex colors.
* **jessevig/bertviz** -- the layer x head attention grid and the
  query/key token-pair digest, rebuilt on the toolkit's own
  :mod:`pharmaml.ml.attention` (numpy multi-head attention).

The numpy attribution methods stay dependency-free. Their
gradient methods operate on the numpy engine's LayerStack; occlusion
needs only predict/predict_proba and therefore works on every supported
supervised estimator, torch included. Tabular Torch MLPs and the
Tabular Transformer additionally support autograd Integrated Gradients
through their public output contract (class probabilities or original-
scale regression predictions). Graph, sequence and autoencoder models
retain their dedicated explanation boundaries.

(The r470 split: the core half -- the registry, the LayerStack
machinery, the four base methods, the metrics, the anchors, the
attention demo -- now lives in :mod:`pharmaml.ml._xai_core`, the
captum-extension methods zoo -- gradient SHAP, DeepLIFT, kernel/LIME
regressions, Shapley, permutation, the noise tunnel, LRP,
conductance, CAV, the attackers, the validators -- in
:mod:`pharmaml.ml._xai_methods`; this hub re-exports both so the
public surface above is unchanged, the r468 features / r469 tuner
precedent.)
"""

from __future__ import annotations

from pharmaml.ml._xai_core import (  # noqa: F401 -- pure re-export (the r469 tuner precedent)
    ATTRIBUTION_METHODS,
    ActivationRecord,
    AnchorCondition,
    AnchorResult,
    AttributionResult,
    ComplexityResult,
    FaithfulnessResult,
    LayerStack,
    SensitivityResult,
    XaiError,
    XaiMetrics,
    _demo_network,
    _stack_score,
    attribution_complexity,
    attribution_methods,
    demo_attention_layers,
    diverging_hex,
    evaluate_attribution_metrics,
    faithfulness_estimate,
    grayscale_hex,
    input_x_gradient,
    integrated_gradients,
    layer_activation_summary,
    layer_activation_trace,
    max_sensitivity,
    model_activation_trace,
    numpy_layer_stack,
    occlusion_attributions,
    positive_negative_split,
    smoothgrad_attributions,
    tabular_anchor,
    token_pairs,
)
from pharmaml.ml._xai_methods import (
    attribution_effectiveness,
    cav_directional_derivative,
    deep_lift,
    feature_permutation,
    fgsm_attack,
    gradient_shap,
    infidelity,
    kernel_shap,
    layer_conductance,
    lime_tabular,
    lrp,
    noise_tunnel,
    pgd_attack,
    sensitivity_max,
    shapley_value,
)

from pharmaml.ml._xai_torch import (
    supports_torch_tabular_attribution,
    torch_integrated_gradients,
)

__all__ = [
    "ActivationRecord",
    "AnchorCondition",
    "AnchorResult",
    "attribution_complexity",
    "attribution_effectiveness",
    "attribution_methods",
    "ATTRIBUTION_METHODS",
    "AttributionResult",
    "cav_directional_derivative",
    "ComplexityResult",
    "deep_lift",
    "demo_attention_layers",
    "diverging_hex",
    "evaluate_attribution_metrics",
    "faithfulness_estimate",
    "FaithfulnessResult",
    "feature_permutation",
    "fgsm_attack",
    "gradient_shap",
    "grayscale_hex",
    "infidelity",
    "input_x_gradient",
    "integrated_gradients",
    "kernel_shap",
    "layer_activation_summary",
    "layer_activation_trace",
    "layer_conductance",
    "LayerStack",
    "lime_tabular",
    "lrp",
    "max_sensitivity",
    "model_activation_trace",
    "noise_tunnel",
    "numpy_layer_stack",
    "occlusion_attributions",
    "pgd_attack",
    "positive_negative_split",
    "sensitivity_max",
    "SensitivityResult",
    "shapley_value",
    "smoothgrad_attributions",
    "supports_torch_tabular_attribution",
    "tabular_anchor",
    "token_pairs",
    "torch_integrated_gradients",
    "XaiError",
    "XaiMetrics",
]
