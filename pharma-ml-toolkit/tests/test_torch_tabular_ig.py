"""Numerical and scope tests for Torch tabular Integrated Gradients."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from pharmaml.ml._xai_core import XaiError, integrated_gradients
from pharmaml.ml._xai_torch import (\n    supports_torch_tabular_attribution,\n    torch_integrated_gradients,\n)
from pharmaml.ml.neural import DeepMLPClassifier, DeepMLPRegressor
from pharmaml.ml.transformer import TabularTransformerRegressor

torch = pytest.importorskip("torch")


@pytest.fixture()
def regression_data() -> tuple[pd.DataFrame, np.ndarray]:
    rng = np.random.default_rng(23)
    matrix = rng.normal(size=(48, 3))
    frame = pd.DataFrame(matrix, columns=["x1", "x2", "x3"])
    target = 2.5 * matrix[:, 0] - 0.8 * matrix[:, 1] + 4.0
    return frame, target


def test_linear_deep_regressor_completeness_uses_original_target_scale(
    regression_data,
):
    frame, target = regression_data
    estimator = DeepMLPRegressor(
        hidden_layers=(),
        dropout=0.0,
        epochs=5,
        batch_size=16,
        val_split=0.0,
        random_state=11,
        device="cpu",
    ).fit(frame, target)
    row = frame.iloc[7].to_numpy(dtype=float)
    baseline = np.zeros_like(row)

    result = integrated_gradients(
        estimator,
        row,
        steps=8,
        baseline=baseline,
    )

    public_row = float(estimator.predict(frame.iloc[[7]])[0])
    public_baseline = float(
        estimator.predict(pd.DataFrame([baseline], columns=frame.columns))[0]
    )
    assert result.method == "integrated_gradients"
    assert result.kind == "gradient"
    assert result.attributions.shape == row.shape
    assert np.isfinite(result.attributions).all()
    assert result.convergence_delta == pytest.approx(
        public_row - public_baseline - float(result.attributions.sum()),
        abs=1e-7,
    )
    # A single linear layer has a constant gradient, so midpoint
    # integrated gradients is exact up to float32 round-off.
    assert abs(float(result.convergence_delta)) < 1e-4
    assert "original target units" in result.note


def test_classifier_integrated_gradients_explains_probability_not_logits(
    regression_data,
):
    frame, _target = regression_data
    labels = (frame["x1"] - 0.4 * frame["x2"] > 0).astype(int).to_numpy()
    estimator = DeepMLPClassifier(
        hidden_layers=(8,),
        dropout=0.0,
        epochs=6,
        batch_size=16,
        val_split=0.0,
        random_state=19,
        device="cpu",
    ).fit(frame, labels)
    row = frame.iloc[4].to_numpy(dtype=float)
    baseline = np.zeros_like(row)
    result = integrated_gradients(
        estimator,
        row,
        steps=128,
        baseline=baseline,
        output_index=1,
    )
    row_frame = frame.iloc[[4]]
    baseline_frame = pd.DataFrame([baseline], columns=frame.columns)
    row_probability = float(estimator.predict_proba(row_frame)[0, 1])
    baseline_probability = float(estimator.predict_proba(baseline_frame)[0, 1])

    assert result.attributions.shape == row.shape
    assert result.convergence_delta == pytest.approx(
        row_probability - baseline_probability - float(result.attributions.sum()),
        abs=1e-6,
    )
    assert "predicted probability" in result.note


def test_transformer_regression_supports_autograd_and_restores_module_mode(
    regression_data,
):
    frame, target = regression_data
    estimator = TabularTransformerRegressor(
        d_model=8,
        heads=2,
        n_blocks=1,
        dim_feedforward=16,
        dropout=0.0,
        epochs=3,
        batch_size=16,
        val_split=0.0,
        random_state=29,
        device="cpu",
    ).fit(frame, target)
    network = estimator._network
    network.train()
    result = integrated_gradients(
        estimator,
        frame.iloc[2].to_numpy(dtype=float),
        steps=32,
        baseline=np.zeros(frame.shape[1], dtype=float),
    )
    assert result.attributions.shape == (3,)
    assert np.isfinite(result.attributions).all()
    assert np.isfinite(result.convergence_delta)
    assert network.training is True


def test_only_the_six_supervised_tabular_torch_families_are_accepted():
    class NumpyLikeEstimator:
        pass

    assert supports_torch_tabular_attribution(
        DeepMLPClassifier(hidden_layers=())
    )
    assert supports_torch_tabular_attribution(
        DeepMLPRegressor(hidden_layers=())
    )
    assert supports_torch_tabular_attribution(
        TabularTransformerRegressor()
    )
    assert not supports_torch_tabular_attribution(NumpyLikeEstimator())
    with pytest.raises(XaiError, match="supports fitted DeepMLP"):
        torch_integrated_gradients(
            NumpyLikeEstimator(), [1.0, 2.0], steps=8
        )


def test_integrated_gradients_validates_steps_and_baseline_width(
    regression_data,
):
    frame, target = regression_data
    estimator = DeepMLPRegressor(
        hidden_layers=(),
        epochs=2,
        batch_size=16,
        val_split=0.0,
        device="cpu",
    ).fit(frame, target)
    row = frame.iloc[0].to_numpy(dtype=float)
    with pytest.raises(XaiError, match="steps value >= 2"):
        integrated_gradients(estimator, row, steps=1)
    with pytest.raises(XaiError, match="baseline has 2 features"):
        integrated_gradients(estimator, row, steps=8, baseline=[0.0, 0.0])



def test_cuda_fitted_mlp_and_transformer_predict_on_their_network_device(
    regression_data,
):
    if not torch.cuda.is_available():
        pytest.skip("CUDA is not available in this test runner")
    frame, target = regression_data
    estimators = (
        DeepMLPRegressor(
            hidden_layers=(8,),
            dropout=0.0,
            epochs=3,
            batch_size=16,
            val_split=0.0,
            random_state=31,
            device="cuda",
        ),
        TabularTransformerRegressor(
            d_model=8,
            heads=2,
            n_blocks=1,
            dim_feedforward=16,
            dropout=0.0,
            epochs=3,
            batch_size=16,
            val_split=0.0,
            random_state=37,
            device="cuda",
        ),
    )
    for estimator in estimators:
        estimator.fit(frame, target)
        first_parameter = next(estimator._network.parameters())
        assert first_parameter.device.type == "cuda"
        predictions = estimator.predict(frame.iloc[:5])
        assert isinstance(predictions, np.ndarray)
        assert predictions.shape == (5,)
        assert np.isfinite(predictions).all()
