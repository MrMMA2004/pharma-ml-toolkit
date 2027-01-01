"""Structure conversion is wired into the installable Datasets workflow."""
from __future__ import annotations

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FRONTEND = ROOT / "frontend" / "src"


def _read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def test_structure_converter_is_mounted_in_datasets_clean_stage() -> None:
    page = _read(FRONTEND / "features" / "datasets" / "DatasetsPage.tsx")
    panel = _read(
        FRONTEND / "features" / "datasets" / "StructureConverterPanel.tsx"
    )
    stage = page.index('{stage === "clean" && (')
    next_stage = page.index('{stage === "descriptor-generation" && (', stage)
    clean_source = page[stage:next_stage]

    assert 'import { StructureConverterPanel } from "./StructureConverterPanel";' in page
    assert "<StructureConverterPanel />" in clean_source
    assert "chemistryApi.convertStructures" in panel
    assert "saveArtifact(" in panel
    assert "sha256:" in panel


def test_structure_converter_uses_the_generated_request_contract() -> None:
    client = _read(FRONTEND / "services" / "chemistry" / "client.ts")
    assert 'components["schemas"]["StructureConvertRequest"]' in client
    assert '"/api/v1/chemistry/structures/convert"' in client
    assert "parseStructureConvertResult" in client
    assert "interface StructureConvertRequest" not in client
