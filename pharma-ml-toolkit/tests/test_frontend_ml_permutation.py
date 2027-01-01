"""The shared ML/DL model-output sensitivity surface stays connected."""

from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FRONTEND = ROOT / "frontend" / "src"


def _read(relative: str) -> str:
    return (ROOT / relative).read_text(encoding="utf-8")


def test_feature_permutation_endpoint_is_consumed_by_both_workflows() -> None:
    route = _read("src/pharmaml/api/routes/ml.py")
    service = _read("frontend/src/services/ml/client.ts")
    contract = _read("frontend/src/types/api.d.ts")
    ml_lane = _read("frontend/src/features/ml/ExplainabilityMultiresponseLane.tsx")
    dl_page = _read("frontend/src/features/dl/DLPage.tsx")
    shared_lane = _read(
        "frontend/src/features/modelEvaluation/ModelOutputSensitivityLane.tsx"
    )

    assert '@router.post("/feature-permutation")' in route
    assert "class FeaturePermutationRequest(BaseModel):" in route
    for field in (
        "model_id",
        "dataset_id",
        "feature_columns",
        "max_rows",
        "n_repeats",
        "seed",
        "output_index",
    ):
        assert f"{field}:" in route
        assert field in shared_lane or field in service

    assert "/api/v1/ml/feature-permutation" in service
    assert "FeaturePermutationRequest" in service
    assert 'operations["feature_permutation_route_api_v1_ml_feature_permutation_post"]' in contract
    assert 'components["schemas"]["FeaturePermutationRequest"]' in contract
    assert "ModelOutputSensitivityLane" in ml_lane
    assert "ModelOutputSensitivityLane" in dl_page
    assert "mlApi.featurePermutation" in shared_lane
    assert "/api/v1/ml/feature-permutation" in service


def test_sensitivity_ui_preserves_scientific_scope_and_resource_bounds() -> None:
    lane = _read(
        "frontend/src/features/modelEvaluation/ModelOutputSensitivityLane.tsx"
    )
    route = _read("src/pharmaml/api/routes/ml.py")

    assert "predict_proba" in lane
    assert "predict_proba" in route
    assert "MAX_PROBED_FEATURES = 64" in lane
    assert "MAX_VISIBLE_FEATURE_OPTIONS = 100" in lane
    assert "not an accuracy metric" in lane
    assert "not a causal effect" in lane
    assert "correlated features can share or distort permutation effects" in lane
