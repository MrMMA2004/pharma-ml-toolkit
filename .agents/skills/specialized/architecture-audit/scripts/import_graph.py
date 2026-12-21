#!/usr/bin/env python3
"""Build a deterministic internal import graph for the PharmaML package.

Usage: python3 .../scripts/import_graph.py [--json]
Stdlib only; parses `src/pharmaml` with ast (no imports of the package).
"""
from __future__ import annotations

import argparse
import ast
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[5]
SRC = ROOT / "pharma-ml-toolkit" / "src" / "pharmaml"


def module_name(path: Path) -> str:
    rel = path.relative_to(SRC.parent).with_suffix("")
    parts = list(rel.parts)
    if parts[-1] == "__init__":
        parts = parts[:-1]
    return ".".join(parts)


def imports_for(path: Path, current: str) -> set[str]:
    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    found: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for alias in node.names:
                if alias.name.startswith("pharmaml"):
                    found.add(alias.name)
        elif isinstance(node, ast.ImportFrom):
            if node.level:
                base_parts = current.split(".")
                if path.name != "__init__.py":
                    base_parts = base_parts[:-1]
                drop = max(0, node.level - 1)
                base_parts = base_parts[: len(base_parts) - drop] if drop else base_parts
                mod = ".".join(base_parts + ([node.module] if node.module else []))
            else:
                mod = node.module or ""
            if mod.startswith("pharmaml"):
                found.add(mod)
                for alias in node.names:
                    if alias.name != "*":
                        candidate = f"{mod}.{alias.name}"
                        if (SRC.parent / Path(*candidate.split("."))).with_suffix(".py").is_file() or (
                            SRC.parent / Path(*candidate.split(".")) / "__init__.py"
                        ).is_file():
                            found.add(candidate)
    return found


def build_graph() -> dict[str, list[str]]:
    modules = {module_name(p): p for p in sorted(SRC.rglob("*.py"))}
    graph: dict[str, list[str]] = {}
    for name, path in modules.items():
        deps = sorted(d for d in imports_for(path, name) if d in modules and d != name)
        graph[name] = deps
    return graph


def find_cycles(graph: dict[str, list[str]]) -> list[list[str]]:
    cycles: set[tuple[str, ...]] = set()
    visiting: list[str] = []
    seen: set[str] = set()

    def visit(node: str) -> None:
        if node in visiting:
            cycle = visiting[visiting.index(node):] + [node]
            cycles.add(tuple(cycle))
            return
        if node in seen:
            return
        visiting.append(node)
        for dep in graph.get(node, []):
            visit(dep)
        visiting.pop()
        seen.add(node)

    for node in graph:
        visit(node)
    return [list(c) for c in sorted(cycles)]


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()
    if not SRC.is_dir():
        print(f"source tree not found: {SRC}")
        return 1
    graph = build_graph()
    cycles = find_cycles(graph)
    if args.json:
        print(json.dumps({"modules": len(graph), "cycles": cycles, "graph": graph}, indent=2))
    else:
        edge_count = sum(len(v) for v in graph.values())
        print(f"modules: {len(graph)}  internal edges: {edge_count}  cycles: {len(cycles)}")
        for cycle in cycles[:20]:
            print("cycle:", " -> ".join(cycle))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
