#!/usr/bin/env python
"""Audit the complete PharmaML backend against the installed Studio sidecar.

The source pass parses every pharmaml Python file, records line counts and
SHA-256 hashes, builds a static internal-import graph, inventories package
resources, and maps OpenAPI operations to typed frontend API call sites and
workspace pages. The frozen pass asks the real PyInstaller executable to
resolve every inventoried module and package resource from its own runtime.

Examples (run from the toolkit root):
    python tools/backend_gui_installability_audit.py --source
    python tools/backend_gui_installability_audit.py --dist build/windows-backend/pharmaml-backend
    python tools/backend_gui_installability_audit.py --installed "C:/Program Files/PharmaML Studio/resources/backend/pharmaml-backend"
"""
from __future__ import annotations

import argparse
import ast
import hashlib
import json
import re
import subprocess
import sys
import tempfile
import tokenize
from collections import defaultdict, deque
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
SOURCE_ROOT = ROOT / "src"
PACKAGE_ROOT = SOURCE_ROOT / "pharmaml"
FRONTEND_ROOT = ROOT / "frontend" / "src"
OPENAPI_PATH = ROOT / "contracts" / "openapi.json"
SPEC_PATH = ROOT / "packaging" / "windows" / "pharmaml_backend.spec"
ENTRY_PATH = ROOT / "packaging" / "windows" / "backend_entry.py"

sys.path.insert(0, str(ROOT / "packaging" / "windows"))
from backend_inventory import (  # noqa: E402
    discover_backend_assets,
    discover_backend_modules,
    discover_studio_bundle_assets,
)

HTTP_METHODS = {"get", "post", "put", "delete", "patch", "head", "options"}
API_METHOD_CALL = re.compile(
    r"\bapi\.(?P<method>get|post|put|delete|patch|head|options|postForm|raw)\b"
    r"\s*(?:<[^;()]*>)?\s*\(",
    re.IGNORECASE | re.S,
)
JS_IDENTIFIER = re.compile(r"[A-Za-z_$][A-Za-z0-9_$]*")
PAGE_NAME = re.compile(r"Page\.tsx$")


def _module_for_path(path: Path) -> str:
    relative = path.relative_to(SOURCE_ROOT).with_suffix("")
    parts = list(relative.parts)
    if parts[-1] == "__init__":
        parts.pop()
    return ".".join(parts)


def _line_metrics(source: str) -> dict[str, int]:
    physical = len(source.splitlines())
    non_empty = sum(1 for line in source.splitlines() if line.strip())
    comment_lines: set[int] = set()
    try:
        for token in tokenize.generate_tokens(iter(source.splitlines(keepends=True)).__next__):
            if token.type == tokenize.COMMENT:
                comment_lines.update(range(token.start[0], token.end[0] + 1))
    except (tokenize.TokenError, IndentationError):
        pass
    return {
        "physical": physical,
        "non_empty": non_empty,
        "comment": len(comment_lines),
        "code_or_docstring": max(0, non_empty - len(comment_lines)),
    }


def _static_internal_imports(tree: ast.AST, module: str, is_package: bool, known: set[str]) -> set[str]:
    imports: set[str] = set()
    package_parts = module.split(".") if is_package else module.split(".")[:-1]
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                if alias.name in known:
                    imports.add(alias.name)
        elif isinstance(node, ast.ImportFrom):
            if node.level:
                base = package_parts[: max(0, len(package_parts) - node.level + 1)]
                if node.module:
                    base.extend(node.module.split("."))
                prefix = ".".join(base)
            else:
                prefix = node.module or ""
            if prefix in known:
                imports.add(prefix)
            for alias in node.names:
                candidate = f"{prefix}.{alias.name}" if prefix else alias.name
                if candidate in known:
                    imports.add(candidate)
        elif isinstance(node, ast.Call):
            func = node.func
            is_import_module = (
                isinstance(func, ast.Attribute) and func.attr == "import_module"
            ) or (isinstance(func, ast.Name) and func.id == "__import__")
            if is_import_module and node.args and isinstance(node.args[0], ast.Constant):
                target = node.args[0].value
                if isinstance(target, str) and target in known:
                    imports.add(target)
    return imports


def _skip_js_string(source: str, start: int) -> int:
    quote = source[start]
    index = start + 1
    while index < len(source):
        if source[index] == "\\":
            index += 2
        elif source[index] == quote:
            return index + 1
        else:
            index += 1
    return len(source)


def _skip_template_expression(source: str, start: int) -> int:
    depth = 1
    index = start
    while index < len(source) and depth:
        char = source[index]
        if char in {"'", '"', chr(96)}:
            index = _skip_js_string(source, index)
        elif char == "{":
            depth += 1
            index += 1
        elif char == "}":
            depth -= 1
            index += 1
        else:
            index += 1
    return index


def _read_js_path_literal(source: str, start: int) -> tuple[str | None, int]:
    """Read a JS string/template and retain dynamic path segments only."""
    quote = source[start]
    if quote != chr(96):
        end = _skip_js_string(source, start)
        value = source[start + 1 : max(start + 1, end - 1)]
        return (value if value.startswith("/api/v1/") else None), end

    parts: list[str] = []
    index = start + 1
    while index < len(source):
        char = source[index]
        if char == "\\":
            if index + 1 < len(source):
                parts.append(source[index + 1])
            index += 2
        elif char == chr(96):
            value = "".join(parts)
            return (value if value.startswith("/api/v1/") else None), index + 1
        elif source.startswith("$" + "{", index):
            expression_end = _skip_template_expression(source, index + 2)
            # API route parameters follow a slash. Interpolations appended
            # to a resource path without a slash are query-string builders.
            if "".join(parts).endswith("/"):
                parts.append("{dynamic}")
            index = expression_end
        else:
            parts.append(char)
            index += 1
    value = "".join(parts)
    return (value if value.startswith("/api/v1/") else None), len(source)


def _paths_in_expression(expression: str) -> list[str]:
    paths: list[str] = []
    index = 0
    while index < len(expression):
        if expression[index] in {"'", '"', chr(96)}:
            value, end = _read_js_path_literal(expression, index)
            if value:
                normalized = _normalise_frontend_path(value)
                if normalized not in paths:
                    paths.append(normalized)
            index = max(end, index + 1)
        else:
            index += 1
    return paths


def _resolve_path_variable(source: str, name: str, before: int) -> list[str]:
    assignment = re.compile(
        rf"\b(?:const|let|var)\s+{re.escape(name)}\s*="
    )
    matches = list(assignment.finditer(source, 0, before))
    if not matches:
        return []
    start = matches[-1].end()
    end = source.find(";", start, before)
    expression = source[start : end if end >= 0 else before]
    return _paths_in_expression(expression)


def _read_api_path_argument(source: str, start: int, call_start: int) -> list[str]:
    index = start
    while index < len(source) and source[index].isspace():
        index += 1
    if index >= len(source):
        return []
    if source[index] in {"'", '"', chr(96)}:
        value, _ = _read_js_path_literal(source, index)
        return [_normalise_frontend_path(value)] if value else []
    identifier = JS_IDENTIFIER.match(source, index)
    if identifier:
        return _resolve_path_variable(source, identifier.group(0), call_start)
    return []


def _normalise_frontend_path(path: str) -> str:
    # Replace template expressions without depending on the identifier name.
    path = re.sub(re.escape("$") + r"\{[^{}]*\}", "{dynamic}", path)
    path = path.split("?", 1)[0].split("#", 1)[0]
    return path.rstrip("/") or "/"


def _path_regex(openapi_path: str) -> re.Pattern[str]:
    pieces = re.split(r"(\{[^}]+\})", openapi_path.rstrip("/") or "/")
    expression = "".join("[^/?]+" if piece.startswith("{") and piece.endswith("}") else re.escape(piece) for piece in pieces)
    return re.compile("^" + expression + "$")


FRONTEND_IMPORT = re.compile(
    r"(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)['\"]([^'\"]+)['\"]"
)


def _resolve_frontend_import(source_path: Path, specifier: str) -> Path | None:
    if specifier.startswith("@/"):
        base = FRONTEND_ROOT / specifier[2:]
    elif specifier.startswith("."):
        base = source_path.parent / specifier
    else:
        return None

    base = base.resolve()
    candidates = [base]
    if not base.suffix:
        candidates.extend(base.with_suffix(ext) for ext in (".ts", ".tsx", ".js", ".jsx"))
        candidates.extend(
            base / f"index{ext}" for ext in (".ts", ".tsx", ".js", ".jsx")
        )
    for candidate in candidates:
        resolved = candidate.resolve()
        if resolved.is_file() and resolved.is_relative_to(FRONTEND_ROOT):
            return resolved
    return None


def _frontend_import_graph() -> tuple[dict[Path, set[Path]], list[Path]]:
    files = [
        path.resolve()
        for path in sorted(FRONTEND_ROOT.rglob("*"))
        if path.is_file() and path.suffix in {".ts", ".tsx", ".js", ".jsx"}
        and "__tests__" not in path.parts
    ]
    graph: dict[Path, set[Path]] = defaultdict(set)
    for path in files:
        source = path.read_text(encoding="utf-8", errors="replace")
        for specifier in FRONTEND_IMPORT.findall(source):
            target = _resolve_frontend_import(path, specifier)
            if target is not None:
                graph[path].add(target)
    pages = [
        path for path in files
        if PAGE_NAME.search(path.name)
    ]
    return graph, pages


def _frontend_reachable_from(page: Path, graph: dict[Path, set[Path]]) -> set[Path]:
    reachable = {page}
    queue = deque([page])
    while queue:
        current = queue.popleft()
        for target in graph.get(current, set()):
            if target not in reachable:
                reachable.add(target)
                queue.append(target)
    return reachable


def _workspace_pages_for_file(
    path: Path,
    pages: list[Path],
    page_reachability: dict[Path, set[Path]],
) -> list[str]:
    resolved = path.resolve()
    return sorted(
        page.relative_to(FRONTEND_ROOT).as_posix()
        for page in pages
        if resolved in page_reachability.get(page, set())
    )


def _scan_frontend_calls() -> list[dict[str, Any]]:
    graph, pages = _frontend_import_graph()
    app_shell = FRONTEND_ROOT / "app" / "App.tsx"
    page_reachability = {
        page: _frontend_reachable_from(page, graph)
        for page in pages
    }
    app_shell_reachability = (
        _frontend_reachable_from(app_shell.resolve(), graph)
        if app_shell.is_file()
        else set()
    )
    calls: list[dict[str, Any]] = []
    for path in sorted(FRONTEND_ROOT.rglob("*")):
        if path.suffix not in {".ts", ".tsx"} or "__tests__" in path.parts:
            continue
        source = path.read_text(encoding="utf-8", errors="replace")
        for match in API_METHOD_CALL.finditer(source):
            raw_method = match.group("method").lower()
            method = {"postform": "post", "raw": "get"}.get(raw_method, raw_method)
            frontend_paths = _read_api_path_argument(source, match.end(), match.start())
            for frontend_path in frontend_paths:
                calls.append(
                    {
                        "method": method,
                        "path": frontend_path,
                        "source": path.relative_to(FRONTEND_ROOT).as_posix(),
                        "line": source.count("\n", 0, match.start()) + 1,
                        "pages": _workspace_pages_for_file(path, pages, page_reachability)
                        + (["app/App.tsx"] if path.resolve() in app_shell_reachability else []),
                    }
                )
    return calls


def _api_operations(calls: list[dict[str, Any]]) -> list[dict[str, Any]]:
    if not OPENAPI_PATH.is_file():
        return []
    schema = json.loads(OPENAPI_PATH.read_text(encoding="utf-8"))
    operations: list[dict[str, Any]] = []
    for route, methods in sorted(schema.get("paths", {}).items()):
        path_matcher = _path_regex(route)
        for method, operation in sorted(methods.items()):
            if method.lower() not in HTTP_METHODS or not isinstance(operation, dict):
                continue
            hits = [
                call
                for call in calls
                if call["method"] == method.lower() and path_matcher.match(call["path"])
            ]
            callers = sorted({hit["source"] for hit in hits})
            pages = sorted({page for hit in hits for page in hit["pages"]})
            operations.append(
                {
                    "method": method.upper(),
                    "path": route,
                    "operation_id": operation.get("operationId"),
                    "frontend_covered": bool(hits),
                    "frontend_callers": callers,
                    "workspace_pages": pages,
                }
            )
    return operations


def build_report() -> dict[str, Any]:
    module_names = discover_backend_modules(PACKAGE_ROOT)
    assets = discover_backend_assets(PACKAGE_ROOT)
    bundle_assets = discover_studio_bundle_assets(ROOT)
    known = set(module_names)
    file_by_module: dict[str, Path] = {}
    rows: list[dict[str, Any]] = []
    parse_errors: list[dict[str, str]] = []
    graph: dict[str, set[str]] = defaultdict(set)
    totals = {"physical": 0, "non_empty": 0, "comment": 0, "code_or_docstring": 0}

    for path in sorted(PACKAGE_ROOT.rglob("*.py")):
        if "__pycache__" in path.parts:
            continue
        module = _module_for_path(path)
        raw = path.read_bytes()
        source = raw.decode("utf-8")
        metrics = _line_metrics(source)
        for key, value in metrics.items():
            totals[key] += value
        try:
            tree = ast.parse(source, filename=str(path), type_comments=True)
        except SyntaxError as exc:
            parse_errors.append(
                {"path": path.relative_to(ROOT).as_posix(), "error": f"{exc.msg} at line {exc.lineno}"}
            )
            tree = ast.Module(body=[], type_ignores=[])
        file_by_module[module] = path
        graph[module] = _static_internal_imports(
            tree, module, path.name == "__init__.py", known
        )
        rows.append(
            {
                "module": module,
                "path": path.relative_to(ROOT).as_posix(),
                "sha256": hashlib.sha256(raw).hexdigest(),
                "bytes": len(raw),
                "lines": metrics,
                "classes": sum(isinstance(node, ast.ClassDef) for node in ast.walk(tree)),
                "functions": sum(isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) for node in ast.walk(tree)),
                "imports": sum(isinstance(node, (ast.Import, ast.ImportFrom)) for node in ast.walk(tree)),
            }
        )

    # The API package is the runtime entry point for the desktop sidecar.
    seeds = {name for name in module_names if name == "pharmaml.api" or name.startswith("pharmaml.api.")}
    reachable: set[str] = set(seeds)
    queue = deque(sorted(seeds))
    while queue:
        current = queue.popleft()
        for target in sorted(graph.get(current, set())):
            if target not in reachable:
                reachable.add(target)
                queue.append(target)

    calls = _scan_frontend_calls()
    operations = _api_operations(calls)
    pages = [
        path.relative_to(FRONTEND_ROOT).as_posix()
        for path in sorted(FRONTEND_ROOT.rglob("*.tsx"))
        if PAGE_NAME.search(path.name)
    ]
    unmatched = [op for op in operations if not op["frontend_covered"]]

    return {
        "schema": "pharmaml-backend-gui-installability/1",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "repository_root": str(ROOT),
        "summary": {
            "python_files": len(rows),
            "python_modules": len(module_names),
            "package_assets": len(assets),
            "studio_bundle_assets": len(bundle_assets),
            "studio_bundle_asset_bytes": sum(int(asset["bytes"]) for asset in bundle_assets),
            "physical_python_lines": totals["physical"],
            "non_empty_python_lines": totals["non_empty"],
            "comment_lines": totals["comment"],
            "code_or_docstring_lines": totals["code_or_docstring"],
            "parse_errors": len(parse_errors),
            "studio_import_reachable_modules": len(reachable),
            "not_statically_reachable_from_api": len(known - reachable),
            "openapi_operations": len(operations),
            "frontend_covered_operations": len(operations) - len(unmatched),
            "frontend_uncovered_operations": len(unmatched),
            "workspace_pages": len(pages),
        },
        "python_files": rows,
        "python_modules": module_names,
        "studio_import_reachable_modules": sorted(reachable),
        "not_statically_reachable_from_api": sorted(known - reachable),
        "package_assets": assets,
        "studio_bundle_assets": bundle_assets,
        "api_operations": operations,
        "frontend_api_calls": calls,
        "workspace_pages": pages,
        "parse_errors": parse_errors,
        "uncovered_api_operations": unmatched,
    }


def _resolve_executable(sidecar: Path) -> Path:
    sidecar = sidecar.resolve()
    if sidecar.is_file() and sidecar.name.lower() == "pharmaml-backend.exe":
        return sidecar
    if not sidecar.is_dir():
        raise FileNotFoundError(f"sidecar directory not found: {sidecar}")
    direct = sidecar / "pharmaml-backend.exe"
    if direct.is_file():
        return direct
    matches = sorted(sidecar.rglob("pharmaml-backend.exe"))
    if not matches:
        raise FileNotFoundError(f"pharmaml-backend.exe not found below: {sidecar}")
    return matches[0]


def probe_frozen_sidecar(sidecar: Path, report: dict[str, Any]) -> int:
    executable = _resolve_executable(sidecar)
    inventory = {
        "schema": "pharmaml-frozen-module-inventory/2",
        "modules": report["python_modules"],
        "assets": report["package_assets"],
        "bundle_assets": report["studio_bundle_assets"],
    }
    with tempfile.TemporaryDirectory(prefix="pharmaml-installability-") as tmp:
        inventory_path = Path(tmp) / "backend-module-inventory.json"
        inventory_path.write_text(json.dumps(inventory, indent=2), encoding="utf-8")
        completed = subprocess.run(
            [str(executable), "--module-inventory-probe", str(inventory_path)],
            cwd=str(executable.parent),
            capture_output=True,
            text=True,
            timeout=3600,
            check=False,
        )
    output = completed.stdout or ""
    if output:
        print(output, end="" if output.endswith("\n") else "\n")
    if completed.stderr:
        print(completed.stderr[-12000:], file=sys.stderr)
    print(
        f"FROZEN MODULE INVENTORY: returncode={completed.returncode}; "
        f"source modules={len(report['python_modules'])}; "
        f"package assets={len(report['package_assets'])}; "
        f"external Studio bundle assets={len(report['studio_bundle_assets'])}"
    )
    return completed.returncode


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", action="store_true", help="run the complete source/static audit")
    parser.add_argument("--dist", type=Path, help="probe a freshly frozen PyInstaller sidecar")
    parser.add_argument("--installed", type=Path, help="probe the sidecar extracted from an installed Windows GUI")
    parser.add_argument("--report", type=Path, help="write the JSON evidence report")
    parser.add_argument(
        "--strict-ui-coverage",
        action="store_true",
        help="fail when an OpenAPI operation has no frontend API caller",
    )
    args = parser.parse_args()
    if not (args.source or args.dist or args.installed):
        parser.error("choose --source, --dist, and/or --installed")

    report = build_report()
    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(json.dumps(report, indent=2), encoding="utf-8")
        print(f"JSON evidence written: {args.report}")
    summary = report["summary"]
    print(
        "SOURCE INVENTORY: "
        f"{summary['python_files']} Python files / {summary['python_modules']} modules; "
        f"{summary['physical_python_lines']} physical lines; "
        f"{summary['package_assets']} package assets; "
        f"{summary['studio_bundle_assets']} external Studio bundle assets "
        f"({summary['studio_bundle_asset_bytes']} bytes)"
    )
    print(
        "API/UI CROSS-REFERENCE: "
        f"{summary['frontend_covered_operations']}/{summary['openapi_operations']} "
        f"operations have a detected frontend caller; "
        f"{summary['frontend_uncovered_operations']} are not mapped"
    )
    print(
        "STATIC IMPORT GRAPH: "
        f"{summary['studio_import_reachable_modules']} modules reachable from the API package; "
        f"{summary['not_statically_reachable_from_api']} are outside that static graph"
    )
    if report["parse_errors"]:
        for error in report["parse_errors"]:
            print(f"PYTHON PARSE ERROR: {error['path']}: {error['error']}")
        return 1
    if args.strict_ui_coverage and report["uncovered_api_operations"]:
        for item in report["uncovered_api_operations"]:
            print(f"UNMAPPED API OPERATION: {item['method']} {item['path']}")
        return 1

    frozen_results = []
    for sidecar in (args.dist, args.installed):
        if sidecar is not None:
            code = probe_frozen_sidecar(sidecar, report)
            frozen_results.append(code)
    return max(frozen_results, default=0)


if __name__ == "__main__":
    raise SystemExit(main())
