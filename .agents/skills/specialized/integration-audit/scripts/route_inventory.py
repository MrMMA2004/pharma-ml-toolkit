#!/usr/bin/env python3
"""Inventory backend FastAPI routes and frontend /api references (stdlib only)."""
from __future__ import annotations

import argparse
import ast
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[5]
API = ROOT / "pharma-ml-toolkit" / "src" / "pharmaml" / "api"
FRONTEND = ROOT / "pharma-ml-toolkit" / "frontend" / "src"


def backend_routes() -> list[dict[str, str]]:
    routes: list[dict[str, str]] = []
    for path in sorted(API.rglob("*.py")):
        tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
        prefix = ""
        for node in ast.walk(tree):
            if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id == "APIRouter":
                for kw in node.keywords:
                    if kw.arg == "prefix" and isinstance(kw.value, ast.Constant):
                        prefix = str(kw.value.value)
        for node in ast.walk(tree):
            if not isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                continue
            for dec in node.decorator_list:
                if not isinstance(dec, ast.Call) or not isinstance(dec.func, ast.Attribute):
                    continue
                if not isinstance(dec.func.value, ast.Name) or dec.func.value.id != "router":
                    continue
                method = dec.func.attr
                if method not in {"get", "post", "put", "patch", "delete", "websocket"}:
                    continue
                if not dec.args or not isinstance(dec.args[0], ast.Constant):
                    continue
                routes.append({
                    "method": method.upper(),
                    "path": "/api/v1" + prefix + str(dec.args[0].value),
                    "handler": node.name,
                    "file": path.relative_to(ROOT).as_posix(),
                })
    return routes


def frontend_references() -> list[dict[str, str]]:
    refs: list[dict[str, str]] = []
    if not FRONTEND.is_dir():
        return refs
    pattern = re.compile(r"""["'`](/api/v1/[^"'`$\s?]*)""")
    for path in sorted(FRONTEND.rglob("*")):
        if path.suffix not in {".ts", ".tsx"} or "__tests__" in path.parts:
            continue
        text = path.read_text(encoding="utf-8", errors="ignore")
        for idx, line in enumerate(text.splitlines(), start=1):
            for match in pattern.finditer(line):
                refs.append({
                    "path": match.group(1),
                    "file": path.relative_to(ROOT).as_posix(),
                    "line": str(idx),
                })
    return refs


def normalize(path: str) -> str:
    return re.sub(r"\{[^}]+\}", "{param}", path.rstrip("/") or "/")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()
    routes = backend_routes()
    refs = frontend_references()
    route_keys = {(r["method"], normalize(r["path"])) for r in routes}
    route_paths = {normalize(r["path"]) for r in routes}
    unmatched = [
        r for r in refs
        if normalize(r["path"]) not in route_paths
        and not r["path"].rstrip("/").endswith("/*")
    ]
    result = {
        "backend_routes": routes,
        "frontend_references": refs,
        "unmatched_frontend_references": unmatched,
        "route_method_keys": sorted(f"{m} {p}" for m, p in route_keys),
    }
    if args.json:
        print(json.dumps(result, indent=2))
    else:
        print(f"backend routes: {len(routes)}  frontend references: {len(refs)}  "
              f"unmatched references: {len(unmatched)}")
        for item in unmatched[:40]:
            print(f"unmatched: {item['path']}  ({item['file']}:{item['line']})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
