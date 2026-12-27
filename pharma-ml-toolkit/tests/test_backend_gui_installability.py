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


def test_all_non_package_studio_bundle_assets_are_inventoried_and_hash_pinned():
    import sys

    sys.path.insert(0, str(ROOT / "packaging" / "windows"))
    from backend_inventory import discover_studio_bundle_assets

    assets = discover_studio_bundle_assets(ROOT)
    by_target = {asset["target_path"]: asset for asset in assets}

    assert len(assets) >= 50, "the external Studio bundle inventory unexpectedly shrank"
    for engine in ("vina.exe", "autodock4.exe", "autogrid4.exe"):
        assert f"pharmaml/engines/{engine}" in by_target
    for required in ("LICENSE", "VERSION", "examples/samples_manifest.json"):
        assert required in by_target

    manifest = json.loads(
        (ROOT / "examples" / "samples_manifest.json").read_text(encoding="utf-8")
    )
    for sample in manifest["entries"]:
        target = f"examples/data/{sample['relative_path']}"
        assert target in by_target, f"sample file is not bundled: {target}"
        asset = by_target[target]
        assert asset["bytes"] == sample["size_bytes"]
        assert asset["sha256"] == sample["sha256"]


def test_bundled_docking_engines_match_the_docking_provenance_hashes():
    import ast
    import sys

    sys.path.insert(0, str(ROOT / "packaging" / "windows"))
    from backend_inventory import discover_studio_bundle_assets

    source = (ROOT / "src" / "pharmaml" / "docking" / "workflow.py").read_text(
        encoding="utf-8"
    )
    module = ast.parse(source, filename="pharmaml/docking/workflow.py")
    pinned = None
    for node in module.body:
        if isinstance(node, ast.Assign) and any(
            isinstance(target, ast.Name) and target.id == "_BUNDLED_ENGINE_SHA256"
            for target in node.targets
        ):
            pinned = ast.literal_eval(node.value)
            break
    assert isinstance(pinned, dict) and len(pinned) == 3

    assets = {
        asset["target_path"]: asset
        for asset in discover_studio_bundle_assets(ROOT)
    }
    for engine_name, expected_sha256 in pinned.items():
        target = f"pharmaml/engines/{engine_name}"
        assert target in assets, f"pinned engine is missing from the Studio bundle: {engine_name}"
        assert assets[target]["sha256"] == expected_sha256, (
            f"the bundled {engine_name} binary differs from its reviewed docking provenance hash"
        )


