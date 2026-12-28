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


def test_template_and_variable_api_paths_are_resolved_to_frontend_callers(audit_report):
    expected_callers = {
        ("GET", "/api/v1/amr/antibiotics"): "services/amr/client.ts",
        ("GET", "/api/v1/amr/organisms"): "services/amr/client.ts",
        ("GET", "/api/v1/artifacts"): "services/artifacts/client.ts",
        ("GET", "/api/v1/audit"): "services/audit/client.ts",
        ("GET", "/api/v1/chemistry/descriptor-catalog"): "services/chemistry/client.ts",
        ("GET", "/api/v1/glossary"): "services/glossary/client.ts",
        ("GET", "/api/v1/jobs"): "services/jobs/client.ts",
        ("GET", "/api/v1/runs"): "services/runs/client.ts",
        ("GET", "/api/v1/samples"): "services/samples/client.ts",
    }
    by_operation = {
        (item["method"], item["path"]): item
        for item in audit_report["api_operations"]
    }
    for key, caller in expected_callers.items():
        operation = by_operation[key]
        assert operation["frontend_covered"], f"frontend caller missing for {key}"
        assert caller in operation["frontend_callers"], (
            f"{key} was not attributed to the expected API client: "
            f"{operation['frontend_callers']}"
        )


def test_only_host_owned_or_non_spa_operations_remain_unmapped(audit_report):
    uncovered = {
        (item["method"], item["path"])
        for item in audit_report["uncovered_api_operations"]
    }
    assert uncovered == {
        ("HEAD", "/api/v1/artifacts/{artifact_id}/download"),
        ("POST", "/api/v1/system/shutdown"),
    }


def test_api_call_scanner_ignores_comments_and_string_examples():
    import sys

    sys.path.insert(0, str(ROOT / "tools"))
    from backend_gui_installability_audit import _mask_js_comments_and_strings

    source = '''
// api.get("/api/v1/not-a-real-route")
const example = "api.post('/api/v1/not-a-real-route')";
/* api.delete("/api/v1/not-a-real-route") */
api.get("/api/v1/real-route");
'''
    masked = _mask_js_comments_and_strings(source)
    assert "api.get" not in masked.splitlines()[1]
    assert "api.post" not in masked.splitlines()[2]
    assert "api.delete" not in masked.splitlines()[3]
    assert "api.get(" in masked.splitlines()[4]
    assert "/api/v1/real-route" not in masked.splitlines()[4]


def test_api_call_scanner_resolves_nested_template_route_variables():
    import sys

    sys.path.insert(0, str(ROOT / "tools"))
    from backend_gui_installability_audit import (
        API_METHOD_CALL,
        _mask_js_comments_and_strings,
        _read_api_path_argument,
    )

    source = """
const route = `/api/v1/datasets/${`${datasetId}`}/columns`;
api.get(route);
const samplePath = `/api/v1/samples${querySuffix}`;
api.get(samplePath);
"""
    searchable = _mask_js_comments_and_strings(source)
    matches = list(API_METHOD_CALL.finditer(searchable))
    assert len(matches) == 2
    assert _read_api_path_argument(source, matches[0].end(), matches[0].start()) == [
        "/api/v1/datasets/{dynamic}/columns"
    ]
    assert _read_api_path_argument(source, matches[1].end(), matches[1].start()) == [
        "/api/v1/samples"
    ]


def test_openapi_api_operations_include_request_and_response_contract_shapes(audit_report):
    operations = {
        (item["method"], item["path"]): item
        for item in audit_report["api_operations"]
    }
    fingerprints = operations[("POST", "/api/v1/chemistry/fingerprints")]
    assert fingerprints["request_contract"]["body"]["required"] is True
    body_schema = fingerprints["request_contract"]["body"]["content"]["application/json"]
    assert body_schema["ref"] == "FingerprintsRequest"
    assert body_schema["resolved"] is True
    assert "smiles" in body_schema["schema"]["properties"]
    assert "radius" in body_schema["schema"]["properties"]
    assert "n_bits" in body_schema["schema"]["properties"]
    assert any(response["status"] == "200" for response in fingerprints["success_responses"])
    assert "422" in fingerprints["declared_error_responses"]

    imported_columns = operations[("POST", "/api/v1/datasets/{dataset_id}/columns")]
    assert any(
        parameter["name"] == "dataset_id"
        and parameter["in"] == "path"
        and parameter["required"]
        for parameter in imported_columns["request_contract"]["parameters"]
    )
    columns_body = imported_columns["request_contract"]["body"]["content"]["application/json"]
    assert columns_body["ref"] == "DatasetColumnsRequest"
    assert columns_body["resolved"] is True

    samples = operations[("GET", "/api/v1/samples")]
    assert any(
        parameter["name"] == "workflow" and parameter["in"] == "query"
        for parameter in samples["request_contract"]["parameters"]
    )
    assert samples["success_responses"]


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




def test_pull_request_ci_builds_installs_and_audits_the_real_windows_gui():
    workflow = (ROOT.parent / ".github" / "workflows" / "ci.yml").read_text(
        encoding="utf-8"
    )
    assert "cargo tauri build --target x86_64-pc-windows-msvc" in workflow
    assert "Start-Process -FilePath $msiexec" in workflow
    assert "-PassThru -Wait -WindowStyle Hidden" in workflow
    assert "$installExit = [int]$terminalRecord.Matches[-1].Groups[1].Value" in workflow
    assert "MainEngineThread is returning (\\d+)" in workflow
    assert "MSI transaction log (process ExitCode unavailable)" in workflow
    assert "$null -ne $processExit" in workflow
    assert "msiexec.exe /i $msi /qn /norestart /l*v $installLog" not in workflow
    assert "$msi = (Resolve-Path $msiRelative).Path" in workflow
    assert "HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall" in workflow
    assert "tools/backend_gui_installability_audit.py --source --installed" in workflow
    assert "packaging/windows/verify_sidecar.py" in workflow
    assert "frozen_feature_probe.py --dist \"$($sidecar.DirectoryName)\"" in workflow
    assert "Get-Process -Name \"pharmaml-backend\"" in workflow
    assert "Upload installed Windows GUI audit evidence" in workflow
    assert "pharma-ml-toolkit/logs/pharmaml-msi-install.log" in workflow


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


def test_every_backend_router_module_is_mounted_by_the_studio_api():
    import ast

    route_dir = ROOT / "src" / "pharmaml" / "api" / "routes"
    router_modules = set()
    for path in route_dir.glob("*.py"):
        if path.name == "__init__.py" or path.name.startswith("_"):
            continue
        tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
        declares_router = any(
            isinstance(node, ast.Assign)
            and any(isinstance(target, ast.Name) and target.id == "router" for target in node.targets)
            and isinstance(node.value, ast.Call)
            and isinstance(node.value.func, ast.Name)
            and node.value.func.id == "APIRouter"
            for node in ast.walk(tree)
        )
        if declares_router:
            router_modules.add(path.stem)

    init_path = route_dir / "__init__.py"
    init_tree = ast.parse(init_path.read_text(encoding="utf-8"), filename=str(init_path))
    imported = {
        alias.name
        for node in init_tree.body
        if isinstance(node, ast.ImportFrom) and node.level == 1 and node.module is None
        for alias in node.names
    }
    mounted = {
        node.args[0].value.id
        for node in ast.walk(init_tree)
        if isinstance(node, ast.Call)
        and isinstance(node.func, ast.Attribute)
        and node.func.attr == "include_router"
        and node.args
        and isinstance(node.args[0], ast.Attribute)
        and node.args[0].attr == "router"
        and isinstance(node.args[0].value, ast.Name)
    }
    assert router_modules == mounted, (
        f"unmounted API router modules: {sorted(router_modules - mounted)}; "
        f"unknown mounted routers: {sorted(mounted - router_modules)}"
    )
    assert router_modules <= imported



def test_capability_registry_sources_resolve_to_real_backend_or_frontend_files(audit_report):
    import sys

    sys.path.insert(0, str(ROOT / "src"))
    from pharmaml.studio.capability_registry import CAPABILITIES

    modules = set(audit_report["python_modules"])
    api_reachable = set(audit_report["studio_import_reachable_modules"])
    from backend_gui_installability_audit import (
        _frontend_import_graph,
        _frontend_reachable_from,
    )

    graph, pages = _frontend_import_graph()
    page_reachability = {
        page: _frontend_reachable_from(page, graph)
        for page in pages
    }
    reachable_by_any_page = set().union(*page_reachability.values()) if page_reachability else set()
    app_shell = ROOT / "frontend" / "src" / "app" / "App.tsx"
    assert app_shell.is_file(), "the installable Studio App shell is missing"
    reachable_by_any_page.update(_frontend_reachable_from(app_shell.resolve(), graph))
    api_unreachable: list[tuple[str, str]] = []
    frontend_unreachable: list[tuple[str, str]] = []

    for capability in CAPABILITIES:
        assert capability.backend_module or capability.frontend_module, capability.capability_id
        if capability.backend_module is not None:
            assert capability.backend_module in modules, (
                capability.capability_id,
                capability.backend_module,
            )
        if capability.status == "integrated":
            assert capability.frontend_module, (
                capability.capability_id,
                "integrated capability has no Studio frontend source",
            )
            if (
                capability.status == "integrated"
                and capability.backend_module is not None
                and capability.backend_module not in api_reachable
            ):
                api_unreachable.append((capability.capability_id, capability.backend_module))
        else:
            assert capability.frontend_module is None, (
                capability.capability_id,
                "a non-integrated capability must not claim a Studio frontend source",
            )
        if capability.frontend_module is not None:
            frontend_path = (ROOT / capability.frontend_module).resolve()
            assert frontend_path.is_file(), (
                capability.capability_id,
                capability.frontend_module,
            )
            if frontend_path not in reachable_by_any_page:
                frontend_unreachable.append((capability.capability_id, capability.frontend_module))
        if capability.status in {"api", "cli", "blocked"}:
            assert capability.status_detail, (
                capability.capability_id,
                "non-integrated status needs an explicit limitation",
            )

    assert not api_unreachable, (
        "integrated backend modules are not reachable from any FastAPI route: "
        f"{api_unreachable}"
    )
    assert not frontend_unreachable, (
        "integrated frontend sources are not reachable from any Studio page: "
        f"{frontend_unreachable}"
    )


def test_frozen_inventory_performs_real_module_imports_not_only_spec_lookup():
    entry = (
        ROOT / "packaging" / "windows" / "backend_entry.py"
    ).read_text(encoding="utf-8")
    probe = entry.split("def _run_module_inventory_probe", 1)[1].split(
        "def _run_feature_probe", 1
    )[0]
    assert "importlib.import_module(name)" in probe
    assert "find_spec(name)" not in probe


def test_frontend_api_callers_are_traced_through_component_imports():
    import sys

    sys.path.insert(0, str(ROOT / "tools"))
    from backend_gui_installability_audit import (
        _frontend_import_graph,
        _frontend_reachable_from,
    )

    graph, pages = _frontend_import_graph()
    expected = {
        "DatasetsPage.tsx": "services/datasets/client.ts",
        "DLPage.tsx": "services/dl/client.ts",
        "DockingPage.tsx": "services/docking/client.ts",
        "GenerativePage.tsx": "services/generative/client.ts",
        "MDPage.tsx": "services/md/client.ts",
        "MLPage.tsx": "services/ml/client.ts",
        "PKPDPage.tsx": "services/pkpd/client.ts",
        "VisualizationPage.tsx": "services/visualization/client.ts",
    }
    for page_name, service_path in expected.items():
        page = next((path for path in pages if path.name == page_name), None)
        assert page is not None, f"missing installed Studio page: {page_name}"
        reachable = _frontend_reachable_from(page, graph)
        target = ROOT / "frontend" / "src" / service_path
        assert target.resolve() in reachable, (
            f"{page_name} does not reach {service_path} through source imports"
        )
