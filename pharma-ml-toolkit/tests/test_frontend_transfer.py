"""Part 35 Phase 4 -- the transfer / domain-adaptation vertical slice's source pins."""

from __future__ import annotations

from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
FRONTEND = REPO / "frontend" / "src"
CLIENT = FRONTEND / "services" / "ml" / "client.ts"
PANEL = FRONTEND / "features" / "datasets" / "TransferPanel.tsx"
PAGE = FRONTEND / "features" / "datasets" / "DatasetsPage.tsx"
TYPES = FRONTEND / "types" / "api.d.ts"


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


class TestTransferFrontendPins:
    def test_client_mirrors_the_route(self) -> None:
        client = _read(CLIENT)
        assert "/api/v1/ml/transfer/evaluate" in client
        assert 'type TransferEvaluateRequestDto =' in client
        assert 'components["schemas"]["TransferEvaluateRequest"]' in client
        assert "async transferEvaluate(" in client
        assert "export function parseTransferEvaluateResult(" in client

    def test_panel_calls_the_verb(self) -> None:
        panel = _read(PANEL)
        assert "mlApi.transferEvaluate(" in panel
        assert "describeError" in panel
        assert "useTranslation" in panel or "useState" in panel

    def test_panel_is_mounted_in_the_datasets_workflow(self) -> None:
        page = _read(PAGE)
        assert 'import { TransferPanel } from "./TransferPanel";' in page
        assert "<TransferPanel datasets={datasets} selectedId={selectedId} />" in page

    def test_generated_types_carry_the_route(self) -> None:
        types = _read(TYPES)
        assert "transfer_evaluate_api_v1_ml_transfer_evaluate_post" in types
        assert '"TransferEvaluateRequest"' in types