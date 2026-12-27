"""Full-backend source inventory and Studio installability regression guards."""
from __future__ import annotations

import json
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]


@pytest.fixture(scope="module")
def audit_report():
    import sys

    sys.path.insert(0, str(ROOT / "tools"))
    from backend_gui_installability_audit import build_report

    return build_report()


def test_every_backend_python_file_is_in_the_inventory_and_parses(audit_report):
    package = ROOT / "src" / "pharmaml"
    source_files = sorted(package.rglob("*.py"))
    assert len(source_files) >= 400, "the inventory unexpectedly shrank"
    assert audit_report["summary"]["python_files"] == len(source_files)
    assert audit_report["summary"]["python_modules"] == len(source_files)
    assert audit_report["parse_errors"] == []


def test_every_backend_module_has_a_unique_import_name(audit_report):
    modules = audit_report["python_modules"]
    assert len(modules) == len(set(modules))
    assert all(name.startswith("pharmaml") for name in modules)
    assert len(modules) == audit_report["summary"]["python_files"]


def test_every_source_module_is_declared_for_the_frozen_backend():
    spec = (ROOT / "packaging" / "windows" / "pharmaml_backend.spec").read_text(
        encoding="utf-8"
    )
    helper = (ROOT / "packaging" / "windows" / "backend_inventory.py").read_text(
        encoding="utf-8"
    )
    assert "discover_backend_modules" in helper
    assert "discover_backend_modules" in spec
    assert "hiddenimports.extend" in spec


def test_package_resources_are_declared_for_the_frozen_backend(audit_report):
    spec = (ROOT / "packaging" / "windows" / "pharmaml_backend.spec").read_text(
        encoding="utf-8"
    )
    assert "collect_data_files" in spec
    assert 'collect_data_files("pharmaml")' in spec
    assert audit_report["package_assets"]


def test_every_openapi_operation_has_an_explicit_ui_mapping_state(audit_report):
    operations = audit_report["api_operations"]
    assert operations, "the OpenAPI contract contains no operations"
    for operation in operations:
        assert "frontend_covered" in operation
        assert "frontend_callers" in operation
        assert "workspace_pages" in operation
        if operation["frontend_covered"]:
            assert operation["frontend_callers"]


def test_frozen_feature_matrix_points_to_real_backend_modules():
    matrix = json.loads(
        (ROOT / "packaging" / "windows" / "frozen_backend_feature_matrix.json").read_text(
            encoding="utf-8"
        )
    )
    import sys

    sys.path.insert(0, str(ROOT / "packaging" / "windows"))
    from backend_inventory import discover_backend_modules

    modules = set(discover_backend_modules(ROOT / "src" / "pharmaml"))
    missing = [
        row["sourceModule"]
        for row in matrix["features"]
        if row.get("status", "required") == "required"
        and row.get("sourceModule") not in modules
    ]
    assert not missing, f"feature matrix points outside source inventory: {missing}"



def test_pull_request_ci_builds_installs_and_audits_the_real_windows_gui():
    workflow = (ROOT.parent / ".github" / "workflows" / "ci.yml").read_text(
        encoding="utf-8"
    )
    assert "cargo tauri build --target x86_64-pc-windows-msvc" in workflow
    assert "msiexec.exe" in workflow
    assert "tools/backend_gui_installability_audit.py --source --installed" in workflow
    assert "packaging/windows/verify_sidecar.py" in workflow
    assert "frozen_feature_probe.py --dist \"$($sidecar.DirectoryName)\"" in workflow
    assert "Get-Process -Name \"pharmaml-backend\"" in workflow
    assert "Upload installed Windows GUI audit evidence" in workflow


def test_published_installer_smoke_audits_the_installed_backend_tree():
    workflow = (
        ROOT.parent / ".github" / "workflows" / "windows-install-smoke.yml"
    ).read_text(encoding="utf-8")
    assert "7b. Audit every backend module and package resource" in workflow
    assert "tools/backend_gui_installability_audit.py --source --installed" in workflow
    assert "MSI_SIDECAR_DIR" in workflow
    assert "frozen_feature_probe.py --dist \"$env:MSI_SIDECAR_DIR\"" in workflow
    assert "backend-gui-installability.json" in workflow


def test_backend_runtime_documentation_names_the_supported_tauri_host():
    package = ROOT / "src" / "pharmaml"
    stale = [
        path.relative_to(ROOT).as_posix()
        for path in sorted(package.rglob("*.py"))
        if "WinUI" in path.read_text(encoding="utf-8")
    ]
    assert not stale, f"backend runtime documentation still describes a retired WinUI host: {stale}"
