"""part27 Phase 15/16 — the export/lifecycle/ownership lane's
consistency guards (source-level pins over the r680-r688 lanes).

The bulk-preview confirmation surface, the read-back verification, the
Bacteriology real-save wiring, the provenance.run_id writers, and the
datasets ownership migration — each pinned at the exact files that
carry it, so a regression in any lane answers a red test here (the
r562-591 lane-guard pattern; the phase-11 suite's own shape).
"""
from __future__ import annotations

from pathlib import Path

TOOLKIT = Path(__file__).resolve().parents[1]
APP = TOOLKIT / "src" / "pharmaml"
FRONTEND = TOOLKIT / "frontend" / "src"

DATASETS_ROUTE = APP / "api" / "routes" / "datasets.py"
MD_ROUTE = APP / "api" / "routes" / "md.py"
AD_ROUTE = APP / "api" / "routes" / "applicability_domain.py"
DB_ROUTE = APP / "api" / "routes" / "database.py"
DOCKING_ROUTE = APP / "api" / "routes" / "docking.py"
RUST_COMMANDS = TOOLKIT / "src-tauri" / "src" / "commands.rs"

DATASETS_CLIENT = FRONTEND / "services" / "datasets" / "client.ts"
DOWNLOAD_SERVICE = FRONTEND / "services" / "artifacts" / "download.ts"
BULK_BAR = FRONTEND / "components" / "datasets" / "BulkActionBar.tsx"
DATASETS_PAGE = FRONTEND / "features" / "datasets" / "DatasetsPage.tsx"
BACTERIOLOGY_PAGE = FRONTEND / "features" / "bacteriology" / "BacteriologyPage.tsx"
ARTIFACTS_CARD = FRONTEND / "components" / "artifacts" / "WorkflowArtifactsCard.tsx"
DOCKING_CLIENT = FRONTEND / "services" / "docking" / "client.ts"
EN = FRONTEND / "services" / "i18n" / "en.ts"
FA = FRONTEND / "services" / "i18n" / "fa.ts"
CONTRACT = TOOLKIT / "contracts" / "openapi.json"


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def _production_frontend_sources() -> list[Path]:
    sources: list[Path] = []
    for path in sorted(FRONTEND.rglob("*")):
        if not path.is_file() or path.suffix not in {".ts", ".tsx"}:
            continue
        rel = path.relative_to(FRONTEND)
        if "__tests__" in rel.parts or rel.name.endswith(
            (".test.ts", ".test.tsx", ".spec.ts", ".spec.tsx")
        ):
            continue
        sources.append(path)
    return sources


class TestBulkPreviewLane:
    """The pre-execution names + dependencies preview (REQ-37)."""

    def test_the_preview_route_and_its_bound(self) -> None:
        route = _read(DATASETS_ROUTE)
        assert '@router.post("/bulk-preview")' in route
        assert "BulkPreviewRequest" in route
        assert "reversibility" in route
        assert "n_actionable" in route
        assert "_dataset_dependencies(request, dataset_id)" in route

    def test_the_typed_client_carries_the_preview(self) -> None:
        client = _read(DATASETS_CLIENT)
        assert "async bulkPreview(" in client
        assert '"/api/v1/datasets/bulk-preview"' in client
        assert "parseBulkPreviewResponse" in client

    def test_the_confirm_panels_render_the_preview(self) -> None:
        bar = _read(BULK_BAR)
        page = _read(DATASETS_PAGE)
        assert "onPreview?: () => Promise<BulkPreviewData | null>" in bar
        assert "previewTitle" in bar
        assert "previewDepsTemplate" in bar
        assert 'onPreview={liveBulkPreview}' in page
        assert 'onPreview={trashMode === "purge" ? trashBulkPreview : undefined}' in page

    def test_the_preview_keys_exist_in_both_locales(self) -> None:
        en = _read(EN)
        fa = _read(FA)
        for key in (
            "previewTitle", "previewBusy", "previewLoadFailed",
            "previewUnknown", "previewDepsTemplate", "previewSoftVerdict",
            "previewPurgeVerdict",
        ):
            assert f"{key}:" in en, key
            assert f"{key}:" in fa, key


class TestReadBackVerification:
    """The post-write read-back verification (REQ-36)."""

    def test_the_rust_broker_re_reads_its_own_write(self) -> None:
        commands = _read(RUST_COMMANDS)
        assert "read_back_bytes" in commands
        assert "std::fs::read(&path)" in commands
        # the honest absent answer rides the cancelled dialog too
        assert "read_back_bytes: None" in commands

    def test_the_saved_artifact_carries_the_read_back_verdict(self) -> None:
        service = _read(DOWNLOAD_SERVICE)
        assert "read_back_verified: boolean | null" in service
        assert "read_back_verified: null" in service
        assert 'read_back_bytes === outcome.bytes_written' in service

    def test_the_cards_render_the_verdict(self) -> None:
        card = _read(ARTIFACTS_CARD)
        assert "readBackVerified" in card
        assert "readBackVerifiedNote" in card
        bacteriology = _read(BACTERIOLOGY_PAGE)
        assert "read_back_verified" in bacteriology
        assert "saveReadBackVerifiedNote" in bacteriology


class TestBacteriologyRealSaveLane:
    """The AMR figure families' download rides the REAL save lane."""

    def test_the_figure_download_calls_save_artifact(self) -> None:
        page = _read(BACTERIOLOGY_PAGE)
        assert "saveArtifact({" in page
        # the ad-hoc anchor-click lane is retired
        assert "URL.createObjectURL" not in page
        assert 'import { saveArtifact } from "@/services/artifacts/download"' in page

    def test_the_save_status_keys_exist_in_both_locales(self) -> None:
        en = _read(EN)
        fa = _read(FA)
        for key in (
            "saveSavedTauriTemplate", "saveSavedBrowserTemplate",
            "saveDigestVerifiedTemplate", "saveReadBackVerifiedNote",
            "saveReadBackMismatchNote",
        ):
            assert f"{key}:" in en, key
            assert f"{key}:" in fa, key


class TestSharedExportSaveLane:
    """The r710 export fix: one Blob save lane, no ad-hoc anchors."""

    def test_only_the_download_service_writes_object_urls(self) -> None:
        offenders = [
            path.relative_to(FRONTEND).as_posix()
            for path in _production_frontend_sources()
            if "URL.createObjectURL" in _read(path)
            or "URL.revokeObjectURL" in _read(path)
        ]
        assert offenders == ["services/artifacts/download.ts"]

    def test_export_pages_do_not_build_their_own_download_anchors(self) -> None:
        service = _read(DOWNLOAD_SERVICE)
        assert "export async function saveDownloadedBlob(" in service
        assert "setTimeout(() => URL.revokeObjectURL(url), 0)" in service
        offenders = []
        for path in _production_frontend_sources():
            rel = path.relative_to(FRONTEND).as_posix()
            if rel == "services/artifacts/download.ts":
                continue
            text = _read(path)
            if (
                'document.createElement("a")' in text
                or "document.createElement('a')" in text
                or "anchor.download =" in text
            ):
                offenders.append(rel)
        assert offenders == []


class TestProvenanceRunIdWriters:
    """The run context AT HAND rides the owned artifacts' provenance."""

    def test_the_md_study_figures_carry_the_job_context(self) -> None:
        route = _read(MD_ROUTE)
        assert '**({"job_id": job_id} if job_id else {})' in route

    def test_the_ad_figures_carry_the_job_context(self) -> None:
        route = _read(AD_ROUTE)
        assert route.count('**({"job_id": job_id} if job_id else {})') == 2
        # the normalizer's approved shape: the lane rides as its own
        # key (never the hand-rolled double nesting)
        assert '"lane": "applicability-domain"' in route
        assert '"lane": "williams-plot"' in route
        assert '"context": {"lane"' not in route

    def test_the_database_backup_lane_uses_the_approved_shape(self) -> None:
        route = _read(DB_ROUTE)
        assert '"lane": "backup"' in route
        assert '"context": {"lane"' not in route

    def test_the_docking_figure_route_accepts_the_callers_context(self) -> None:
        route = _read(DOCKING_ROUTE)
        assert "job_id: str | None = Field(default=None, max_length=64)" in route
        client = _read(DOCKING_CLIENT)
        assert "readonly jobId?: string | null;" in client
        assert "job_id: options.jobId ?? undefined," in client

    def test_the_contract_carries_the_new_surface(self) -> None:
        contract = _read(CONTRACT)
        assert "/api/v1/datasets/bulk-preview" in contract
        assert '"job_id"' in contract


class TestDatasetsOwnershipMigration:
    """The derived datasets carry the owning workflow."""

    def test_the_endpoint_preparation_owns_its_derived_dataset(self) -> None:
        route = _read(DATASETS_ROUTE)
        assert '"workflow": "datasets",' in route
        assert '"kind": "endpoint-prepared"' in route

    def test_the_molecule_ingestion_blocks_carry_the_workflow(self) -> None:
        route = _read(DATASETS_ROUTE)
        # both ingestion variants (the smi lane + the sdf lane)
        assert route.count('"kind": "molecule-ingestion"') == 2
        assert route.count('"workflow": "datasets",') >= 3
