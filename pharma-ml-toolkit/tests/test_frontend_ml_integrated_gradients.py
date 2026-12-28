"""The Torch tabular Integrated Gradients route stays typed and mounted in DL."""

from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def _read(relative: str) -> str:
    return (ROOT / relative).read_text(encoding="utf-8")


def _request_fields(source: str) -> set[str]:
    match = re.search(
        r"^class IntegratedGradientsRequest\(BaseModel\):(.*?)(?=^class |^@router\.|\Z)",
        source,
        re.MULTILINE | re.DOTALL,
    )
    assert match is not None, "IntegratedGradientsRequest disappeared"
    return set(re.findall(r"^\s+(\w+)\s*:", match.group(1), re.MULTILINE))


def test_integrated_gradients_route_matches_the_openapi_and_typescript_contract():
    route = _read("src/pharmaml/api/routes/ml.py")
    contract = json.loads(_read("contracts/openapi.json"))
    types = _read("frontend/src/types/api.d.ts")
    service = _read("frontend/src/services/ml/client.ts")

    fields = {
        "model_id",
        "dataset_id",
        "row_index",
        "steps",
        "baseline",
        "max_baseline_rows",
        "seed",
        "output_index",
    }
    assert fields <= _request_fields(route)
    assert '@router.post("/integrated-gradients")' in route
    assert "def integrated_gradients_route(" in route
    assert 'components["schemas"]["IntegratedGradientsRequest"]' in service
    assert "/api/v1/ml/integrated-gradients" in service

    operation = contract["paths"]["/api/v1/ml/integrated-gradients"]["post"]
    assert operation["operationId"] == (
        "integrated_gradients_route_api_v1_ml_integrated_gradients_post"
    )
    request_schema = contract["components"]["schemas"]["IntegratedGradientsRequest"]
    assert set(request_schema["properties"]) == fields - {"model_id", "row_index"} | {
        "model_id",
        "row_index",
    }
    assert set(request_schema["required"]) == {"model_id", "row_index"}
    assert '"IntegratedGradientsRequest"' in types
    assert "integrated_gradients_route_api_v1_ml_integrated_gradients_post:" in types
    assert '"/api/v1/ml/integrated-gradients"' in types


def test_integrated_gradients_is_mounted_only_in_the_dl_evaluate_stage_and_exported():
    route = _read("src/pharmaml/api/routes/ml.py")
    torch_engine = _read("src/pharmaml/ml/_xai_torch.py")
    core = _read("src/pharmaml/ml/_xai_core.py")
    lane = _read(
        "frontend/src/features/modelEvaluation/IntegratedGradientsLane.tsx"
    )
    dl_page = _read("frontend/src/features/dl/DLPage.tsx")
    service = _read("frontend/src/services/ml/client.ts")

    for model in (
        "DeepMLPClassifier",
        "DeepMLPRegressor",
        "ResidualMLPClassifier",
        "ResidualMLPRegressor",
        "TabularTransformerClassifier",
        "TabularTransformerRegressor",
    ):
        assert model in torch_engine
    assert "integrated_gradients" in core
    assert "torch_integrated_gradients" in route
    assert "async integratedGradients(" in service
    assert "mlApi.integratedGradients" in lane
    assert "IntegratedGradientsLane" in dl_page
    assert "integratedGradientsStageResult" in dl_page
    assert "baseline_rows_complete" in route
    assert "not a causal effect" in route
    assert "graph, sequence" in torch_engine
    assert "integrated_gradient_feature" in lane


def test_torch_inference_respects_the_fitted_network_device():
    neural = _read("src/pharmaml/ml/neural.py")
    transformer = _read("src/pharmaml/ml/transformer.py")
    for source in (neural, transformer):
        assert "device=first_parameter.device" in source
        assert "out.detach().cpu().numpy()" in source
