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


def _mask_js_comments_and_strings(source: str) -> str:
    """Mask comments and literals while preserving offsets and line numbers."""
    chars = list(source)
    index = 0
    while index < len(source):
        if source[index] in {"'", '"', chr(96)}:
            quote = source[index]
            end = (
                _skip_js_template(source, index)
                if source[index] == chr(96)
                else _skip_js_string(source, index)
            )
            for position in range(index, end):
                if chars[position] != "\n":
                    chars[position] = " "
            index = max(end, index + 1)
        elif source.startswith("//", index):
            end = source.find("\n", index + 2)
            end = len(source) if end < 0 else end
            for position in range(index, end):
                chars[position] = " "
            index = end
        elif source.startswith("/*", index):
            close = source.find("*/", index + 2)
            end = len(source) if close < 0 else close + 2
            for position in range(index, end):
                if chars[position] != "\n":
                    chars[position] = " "
            index = end
        else:
            index += 1
    return "".join(chars)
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


def _skip_js_template(source: str, start: int) -> int:
    index = start + 1
    while index < len(source):
        if source[index] == "\\":
            index += 2
        elif source[index] == chr(96):
            return index + 1
        elif source.startswith("$" + "{", index):
            index = _skip_template_expression(source, index + 2)
        else:
            index += 1
    return len(source)


def _skip_template_expression(source: str, start: int) -> int:
    depth = 1
    index = start
    while index < len(source) and depth:
        char = source[index]
        if char in {"'", '"'}:
            index = _skip_js_string(source, index)
        elif char == chr(96):
            index = _skip_js_template(source, index)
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
        searchable_source = _mask_js_comments_and_strings(source)
        for match in API_METHOD_CALL.finditer(searchable_source):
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


def _openapi_schema_shape(
    schema: Any,
    components: dict[str, Any],
    *,
    depth: int,
    seen: set[str],
) -> dict[str, Any] | None:
    """Retain the structural parts of a JSON schema used by API consumers.

    The report intentionally records a bounded shape rather than duplicating
    the entire OpenAPI document. Component refs are named and resolved, and
    recursive/deep schemas fail closed as an explicit truncation marker.
    """
    if not isinstance(schema, dict):
        return None
    if "$ref" in schema:
        reference = schema.get("$ref")
        if not isinstance(reference, str):
            return {"invalid_ref": True}
        prefix = "#/components/schemas/"
        if not reference.startswith(prefix):
            return {"ref": reference, "resolved": False}
        name = reference[len(prefix):]
        schema_components = components.get("schemas", components)
        if not isinstance(schema_components, dict):
            return {"ref": name, "resolved": False}
        if name in seen:
            return {"ref": name, "resolved": name in schema_components, "recursive": True}
        target = schema_components.get(name)
        if not isinstance(target, dict):
            return {"ref": name, "resolved": False}
        nested_seen = set(seen)
        nested_seen.add(name)
        return {
            "ref": name,
            "resolved": True,
            "schema": _openapi_schema_shape(
                target, components, depth=depth + 1, seen=nested_seen
            ) if depth < 4 else {"truncated": True},
        }

    shape: dict[str, Any] = {}
    for key in (
        "title", "type", "format", "description", "default",
        "minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum",
        "minLength", "maxLength", "minItems", "maxItems", "uniqueItems",
        "pattern", "additionalProperties",
    ):
        if key in schema and isinstance(schema[key], (str, int, float, bool, type(None))):
            shape[key] = schema[key]
    if "enum" in schema and isinstance(schema["enum"], list):
        shape["enum"] = schema["enum"][:50]
        if len(schema["enum"]) > 50:
            shape["enum_truncated"] = True
    if "required" in schema and isinstance(schema["required"], list):
        shape["required"] = [name for name in schema["required"] if isinstance(name, str)]
    if depth >= 4:
        if any(key in schema for key in ("properties", "items", "anyOf", "oneOf", "allOf")):
            shape["truncated"] = True
        return shape

    properties = schema.get("properties")
    if isinstance(properties, dict):
        ordered_names = sorted(name for name in properties if isinstance(name, str))
        shape["properties"] = {
            name: _openapi_schema_shape(
                properties[name], components, depth=depth + 1, seen=seen
            )
            for name in ordered_names[:80]
        }
        if len(ordered_names) > 80:
            shape["properties_truncated"] = len(ordered_names) - 80
    if isinstance(schema.get("items"), dict):
        shape["items"] = _openapi_schema_shape(
            schema["items"], components, depth=depth + 1, seen=seen
        )
    for composition in ("anyOf", "oneOf", "allOf"):
        entries = schema.get(composition)
        if isinstance(entries, list):
            shape[composition] = [
                _openapi_schema_shape(item, components, depth=depth + 1, seen=seen)
                for item in entries[:12]
            ]
            if len(entries) > 12:
                shape[f"{composition}_truncated"] = len(entries) - 12
    return shape


def _openapi_request_contract(
    path_item: dict[str, Any],
    operation: dict[str, Any],
    components: dict[str, Any],
) -> dict[str, Any]:
    parameters: list[dict[str, Any]] = []
    for parameter in list(path_item.get("parameters") or []) + list(operation.get("parameters") or []):
        if not isinstance(parameter, dict):
            continue
        if "$ref" in parameter:
            parameters.append({"ref": parameter.get("$ref"), "resolved": False})
            continue
        schema = _openapi_schema_shape(
            parameter.get("schema"), components, depth=0, seen=set()
        )
        parameters.append({
            "name": parameter.get("name"),
            "in": parameter.get("in"),
            "required": bool(parameter.get("required", False)),
            "schema": schema,
        })

    body = operation.get("requestBody")
    if not isinstance(body, dict):
        body_contract = None
    else:
        body_ref = body.get("$ref")
        body_schema = body
        body_ref_name = None
        if isinstance(body_ref, str) and body_ref.startswith("#/components/requestBodies/"):
            body_ref_name = body_ref.rsplit("/", 1)[-1]
            body_schema = components.get("requestBodies", {}).get(body_ref_name, {})
        content: dict[str, Any] = {}
        for media_type, media in (body_schema.get("content") or {}).items():
            if not isinstance(media, dict):
                continue
            content[media_type] = _openapi_schema_shape(
                media.get("schema"), components, depth=0, seen=set()
            )
        body_contract = {
            "ref": body_ref_name,
            "resolved": body_ref_name is None or bool(body_schema),
            "required": bool(body_schema.get("required", False)),
            "content": content,
        }
    return {"parameters": parameters, "body": body_contract}


def _openapi_response_contracts(
    operation: dict[str, Any], components: dict[str, Any]
) -> list[dict[str, Any]]:
    result: list[dict[str, Any]] = []
    responses = operation.get("responses")
    if not isinstance(responses, dict):
        return result
    for status, response in sorted(responses.items(), key=lambda item: str(item[0])):
        if not isinstance(response, dict):
            continue
        if "$ref" in response:
            result.append({"status": str(status), "ref": response.get("$ref"), "resolved": False})
            continue
        content: dict[str, Any] = {}
        for media_type, media in (response.get("content") or {}).items():
            if not isinstance(media, dict):
                continue
            content[media_type] = _openapi_schema_shape(
                media.get("schema"), components, depth=0, seen=set()
            )
        result.append({
            "status": str(status),
            "description": response.get("description"),
            "content": content,
        })
    return result


def _api_operations(calls: list[dict[str, Any]]) -> list[dict[str, Any]]:
    if not OPENAPI_PATH.is_file():
        return []
    document = json.loads(OPENAPI_PATH.read_text(encoding="utf-8"))
    schema = document.get("paths", {})
    components = document.get("components", {})
    schema_components = components.get("schemas", {}) if isinstance(components, dict) else {}
    if not isinstance(schema_components, dict):
        schema_components = {}
    operations: list[dict[str, Any]] = []
    for route, path_item in sorted(schema.items()):
        if not isinstance(path_item, dict):
            continue
        path_matcher = _path_regex(route)
        for method, operation in sorted(path_item.items()):
            if method.lower() not in HTTP_METHODS or not isinstance(operation, dict):
                continue
            hits = [
                call
                for call in calls
                if call["method"] == method.lower() and path_matcher.match(call["path"])
            ]
            callers = sorted({hit["source"] for hit in hits})
            pages = sorted({page for hit in hits for page in hit["pages"]})
            request_contract = _openapi_request_contract(
                path_item, operation, components if isinstance(components, dict) else {}
            )
            responses = _openapi_response_contracts(
                operation, components if isinstance(components, dict) else {}
            )
            success_responses = [
                item for item in responses
                if item["status"].startswith("2")
            ]
            declared_error_responses = [
                item["status"] for item in responses
                if item["status"].startswith(("4", "5"))
            ]
            operations.append(
                {
                    "method": method.upper(),
                    "path": route,
                    "operation_id": operation.get("operationId"),
                    "frontend_covered": bool(hits),
                    "frontend_callers": callers,
                    "workspace_pages": pages,
                    "request_contract": request_contract,
                    "success_responses": success_responses,
                    "declared_error_responses": declared_error_responses,
                    "security": operation.get("security", document.get("security", [])),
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
