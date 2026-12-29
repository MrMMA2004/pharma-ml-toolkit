"""Source pins for the part35 follow-up frontend wiring."""

from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CLIENT = (ROOT / "frontend" / "src" / "services" / "ml" / "client.ts").read_text(
    encoding="utf-8"
)
LANE = (
    ROOT / "frontend" / "src" / "features" / "ml"
    / "WorkflowSemiSupervisedLane.tsx"
).read_text(encoding="utf-8")
PAGE = (
    ROOT / "frontend" / "src" / "features" / "ml" / "MLPage.tsx"
).read_text(encoding="utf-8")
EN = (
    ROOT / "frontend" / "src" / "services" / "i18n" / "en.ts"
).read_text(encoding="utf-8")
FA = (
    ROOT / "frontend" / "src" / "services" / "i18n" / "fa.ts"
).read_text(encoding="utf-8")
DATASETS_CLIENT = (
    ROOT / "frontend" / "src" / "services" / "datasets" / "client.ts"
).read_text(encoding="utf-8")
DATASETS_PAGE = (
    ROOT / "frontend" / "src" / "features" / "datasets"
    / "DatasetsPage.tsx"
).read_text(encoding="utf-8")
REGISTRY = (
    ROOT / "frontend" / "src" / "components" / "registry"
    / "ModelRegistry.tsx"
).read_text(encoding="utf-8")


def test_client_methods_hit_the_new_workflow_and_ml_routes():
    for needle in (
        "/api/v1/workflow/preflight",
        "/api/v1/workflow/assets",
        "/api/v1/workflow/specs",
        "/api/v1/ml/multitask/train",
        "async workflowPreflight(",
        "async workflowUploadAsset(",
        "async workflowSaveSpec(",
        "async workflowListSpecs(",
        "async workflowGetSpec(",
        "async workflowDeleteSpec(",
        "async multitaskTrain(",
    ):
        assert needle in CLIENT, f"ml client lost {needle!r}"


def test_workflow_builder_lane_exposes_preflight_upload_and_saved_specs():
    for needle in (
        "handleWorkflowPreflight",
        "handleWorkflowAssetUpload",
        "handleWorkflowSpecSave",
        "handleWorkflowSpecLoad",
        "builderStrings.preflightButton",
        "builderStrings.specSaveButton",
    ):
        assert needle in LANE, f"workflow lane lost {needle!r}"
    for needle in (
        "handleWorkflowPreflight={handleWorkflowPreflight}",
        "handleWorkflowAssetUpload={handleWorkflowAssetUpload}",
        "handleWorkflowSpecSave={handleWorkflowSpecSave}",
        "handleWorkflowSpecLoad={handleWorkflowSpecLoad}",
    ):
        assert needle in PAGE, f"MLPage lost {needle!r}"


def test_card_export_is_wired_into_both_ui_surfaces():
    assert "/api/v1/ml/trained/${encodeURIComponent(modelId)}/model-card" in CLIENT
    assert "async modelCard(" in CLIENT
    assert "/api/v1/datasets/${encodeURIComponent(datasetId)}/dataset-card" in DATASETS_CLIENT
    assert "async datasetCard(" in DATASETS_CLIENT
    for needle in (
        "const exportCard = useCallback(",
        "mlApi.modelCard(model.model_id",
        "strings.cardAriaTemplate",
        "strings.cardStatusTemplate",
        "strings.cardFormatLabel",
        "fmt: cardFormat",
        "void exportCard(model)",
    ):
        assert needle in REGISTRY, f"ModelRegistry lost {needle!r}"
    for needle in (
        "const exportDatasetCard = useCallback(",
        "datasetsApi.datasetCard(entry.dataset_id, fmt)",
        "inspectStrings.rowCardTemplate",
        "inspectStrings.cardNoticeTemplate",
        "inspectStrings.cardFormatLabel",
        "void exportDatasetCard(entry, cardFormat)",
    ):
        assert needle in DATASETS_PAGE, f"DatasetsPage lost {needle!r}"


def test_new_i18n_keys_exist_in_both_locales():
    for key in (
        "cardAriaTemplate:",
        "cardStatusTemplate:",
        "cardFormatLabel:",
        "cardFormatMd:",
        "cardFormatHtml:",
        "cardFormatJson:",
        "rowCardTemplate:",
        "cardButton:",
        "cardNoticeTemplate:",
        "cardErrorPrefix:",
        "preflightButton:",
        "preflightBusyLabel:",
        "preflightReadyLine:",
        "preflightNotReadyLine:",
        "assetLabel:",
        "assetAria:",
        "assetReadyTemplate:",
        "specNameLabel:",
        "specNameAria:",
        "specSaveButton:",
        "specsRefreshButton:",
        "specLoadButton:",
    ):
        assert key in EN, f"en.ts lost {key!r}"
        assert key in FA, f"fa.ts lost {key!r}"
