#!/usr/bin/env python3
"""Build a deterministic internal import graph for the PharmaML package.

Usage: python3 .../scripts/import_graph.py [--json]
Stdlib only; parses `src/pharmaml` with ast (no imports of the package).

The output separates two scopes, matching the ADR (R441):

* ``hard`` — module-scope imports (``tree.body``), resolved relative
  imports included.  This is the load-time dependency graph and the
  cycle authority: ``hard.cycle_count`` matches
  ``tools/architecture_metrics.py``'s ``cycle_count``.
* ``lazy`` — function-local / other non-module-scope imports, the
  sanctioned cycle-breakers; listed as ``all scope minus hard`` edges.
* ``all_scope`` — union of the two graphs, including lazy seams;
  its cycles are informational only, never ADR violations.

The ``graph`` JSON key keeps the module-scope dependency map.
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


def _resolve_relative(path: Path, current: str, node: ast.ImportFrom) -> str:
    if not node.level:
        return node.module or ""
    base_parts = current.split(".")
    if path.name != "__init__.py":
        base_parts = base_parts[:-1]
    drop = max(0, node.level - 1)
    base_parts = base_parts[: len(base_parts) - drop] if drop else base_parts
    return ".".join(base_parts + ([node.module] if node.module else []))


def imports_for(
    path: Path,
    current: str,
    modules: set[str],
    *,
    top_level_only: bool = False,
) -> set[str]:
    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    nodes = tree.body if top_level_only else ast.walk(tree)
    found: set[str] = set()
    for node in nodes:
        if isinstance(node, ast.Import):
            for alias in node.names:
                if (
                    alias.name == "pharmaml"
                    or alias.name.startswith("pharmaml.")
                ) and alias.name in modules:
                    found.add(alias.name)
        elif isinstance(node, ast.ImportFrom):
            mod = _resolve_relative(path, current, node)
            if not (mod == "pharmaml" or mod.startswith("pharmaml.")):
                continue
            if mod in modules:
                found.add(mod)
            for alias in node.names:
                if alias.name == "*":
                    continue
                candidate = f"{mod}.{alias.name}" if mod else alias.name
                if candidate in modules:
                    found.add(candidate)
    return found


def build_graphs() -> tuple[dict[str, list[str]], dict[str, list[str]]]:
    """Return ``(hard, all_scope)`` adjacency maps with sorted targets."""
    modules = {module_name(p): p for p in sorted(SRC.rglob("*.py"))}
    module_set = set(modules)
    hard: dict[str, list[str]] = {}
    all_scope: dict[str, list[str]] = {}
    for name, path in modules.items():
        hard_deps = {
            dep
            for dep in imports_for(
                path, name, module_set, top_level_only=True
            )
            if dep != name
        }
        all_deps = {
            dep
            for dep in imports_for(
                path, name, module_set, top_level_only=False
            )
            if dep != name
        }
        hard[name] = sorted(hard_deps)
        all_scope[name] = sorted(all_deps)
    return hard, all_scope


def build_graph() -> dict[str, list[str]]:
    """Backward-compatible helper: the module-scope (hard) graph."""
    hard, _ = build_graphs()
    return hard


def _edge_set(graph: dict[str, list[str]]) -> set[tuple[str, str]]:
    return {(src, dst) for src, deps in graph.items() for dst in deps}


def tarjan_scc(graph: dict[str, list[str]]) -> list[list[str]]:
    """Strongly connected components with at least two modules."""
    index: dict[str, int] = {}
    low: dict[str, int] = {}
    on_stack: set[str] = set()
    stack: list[str] = []
    result: list[list[str]] = []
    counter = 0

    def visit(node: str) -> None:
        nonlocal counter
        index[node] = low[node] = counter
        counter += 1
        stack.append(node)
        on_stack.add(node)
        for dep in graph.get(node, []):
            if dep not in index:
                visit(dep)
                low[node] = min(low[node], low[dep])
            elif dep in on_stack:
                low[node] = min(low[node], index[dep])
        if low[node] == index[node]:
            comp: list[str] = []
            while True:
                member = stack.pop()
                on_stack.remove(member)
                comp.append(member)
                if member == node:
                    break
            if len(comp) > 1:
                result.append(sorted(comp))

    for node in sorted(graph):
        if node not in index:
            visit(node)
    return sorted(result)


def find_cycles(graph: dict[str, list[str]]) -> list[list[str]]:
    """Backward-compatible helper: module-scope SCC cycles."""
    return tarjan_scc(graph)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()
    if not SRC.is_dir():
        print(f"source tree not found: {SRC}")
        return 1
    hard_graph, all_scope_graph = build_graphs()
    hard_edges = _edge_set(hard_graph)
    all_edges = _edge_set(all_scope_graph)
    lazy_edges = sorted(all_edges - hard_edges)
    hard_cycles = tarjan_scc(hard_graph)
    all_scope_cycles = tarjan_scc(all_scope_graph)
    if args.json:
        payload = {
            "modules": len(hard_graph),
            "graph": hard_graph,
            "hard": {
                "edge_count": len(hard_edges),
                "cycle_count": len(hard_cycles),
                "cycles": hard_cycles,
            },
            "lazy": {
                "edge_count": len(lazy_edges),
                "edges": [
                    {"from": src, "to": dst} for src, dst in lazy_edges
                ],
            },
            "all_scope": {
                "edge_count": len(all_edges),
                "cycle_count": len(all_scope_cycles),
                "cycles": all_scope_cycles,
            },
        }
        print(json.dumps(payload, indent=2))
    else:
        print(
            f"modules: {len(hard_graph)}  "
            f"hard (module-scope) edges: {len(hard_edges)}  "
            f"hard cycles: {len(hard_cycles)}  "
            f"lazy edges: {len(lazy_edges)}  "
            f"all-scope edges: {len(all_edges)}  "
            "all-scope cycles (informational, lazy seams): "
            f"{len(all_scope_cycles)}"
        )
        for cycle in hard_cycles[:20]:
            print("hard cycle:", " -> ".join(cycle))
        for cycle in all_scope_cycles[:20]:
            print(
                "all-scope cycle (informational):", " -> ".join(cycle)
            )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
