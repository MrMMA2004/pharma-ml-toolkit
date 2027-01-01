"""part27 Phase 4 — the architecture metrics measurer (R441).

Re-measures the CURRENT architecture every time it runs — no stale
file-size claims from older rounds are reused:

* largest source files (fresh line counts);
* the internal import graph over ``src/pharmaml`` (AST-based, module
  level, pharmaml-internal edges only);
* strongly-connected components = import cycles (Tarjan);
* layer breakdown (api adapters / application use cases / domain
  engines / cross-cutting) with the forbidden-direction edge counts;
* route complexity: endpoints + lines per route file;
* duplicate-responsibility probe: helper names defined in more than
  one route module.

Usage::

    python tools/architecture_metrics.py [--pretty] OUT.json
"""

from __future__ import annotations

import argparse
import ast
import json
import sys
from collections import defaultdict
from dataclasses import dataclass, field
from pathlib import Path

SRC = Path(__file__).resolve().parent.parent / "src" / "pharmaml"

#: Layer classification for every top-level subpackage of pharmaml.
#: ``api`` = the FastAPI adapter layer; ``application`` = use-case
#: orchestration (the R441 layer); ``runtime`` = the session
#: infrastructure (the R461 extraction: events/jobs/stores/
#: persistence — the bus, the Job Manager, the stores, the SQLite
#: durability); the domain engines own the science; everything else
#: is cross-cutting plumbing (config/logger/exceptions/utils/legacy
#: studio surface).
LAYERS: dict[str, str] = {
    "api": "api",
    "application": "application",
    "runtime": "runtime",
    "chem": "domain",
    "ml": "domain",
    "docking": "domain",
    "md": "domain",
    "amr": "domain",
    "generative": "domain",
    "pkpd": "domain",
    "pharma": "domain",
    "biology": "domain",
    "viz": "domain",
    "workflow": "domain",
}
CROSS_CUTTING = "cross-cutting"


def layer_of(module: str) -> str:
    """Map a ``pharmaml.*`` module name to its architecture layer."""
    if module == "pharmaml":
        return CROSS_CUTTING
    tail = module[len("pharmaml") :].lstrip(".")
    head = tail.split(".")[0] if tail else ""
    if not head:
        return CROSS_CUTTING
    head = head.removesuffix(".py")
    return LAYERS.get(head, CROSS_CUTTING)


def module_name(path: Path) -> str:
    rel = path.relative_to(SRC.parent)
    parts = list(rel.with_suffix("").parts)
    if parts[-1] == "__init__":
        parts = parts[:-1]
    return ".".join(parts)


@dataclass
class ImportGraph:
    edges: dict[str, set[str]] = field(default_factory=lambda: defaultdict(set))

    def add(self, src: str, dst: str) -> None:
        if src != dst:
            self.edges[src].add(dst)


def collect_imports(path: Path, *, top_level_only: bool = False) -> set[str]:
    """AST walk: every ``import pharmaml...`` / ``from pharmaml...``.

    ``top_level_only`` walks just ``tree.body`` (module-scope imports
    = the hard load-time dependency graph used for cycle detection);
    the default walks the whole tree (function-local lazy imports are
    still real dependencies for the *layer direction* rules and are
    measured separately as sanctioned cycle-breakers).
    """
    found: set[str] = set()
    tree = ast.parse(path.read_text(encoding="utf-8"))
    if top_level_only:
        nodes: list[ast.AST] = list(tree.body)
    else:
        nodes = list(ast.walk(tree))
    for node in nodes:
        if isinstance(node, ast.Import):
            for alias in node.names:
                if alias.name == "pharmaml" or alias.name.startswith("pharmaml."):
                    found.add(alias.name)
        elif isinstance(node, ast.ImportFrom):
            mod = node.module or ""
            if node.level and node.module is None:
                # relative import without module: `from . import x`
                continue
            if mod == "pharmaml" or mod.startswith("pharmaml."):
                found.add(mod)
                # `from pharmaml.chem import descriptors` -> also the child
                if node.names:
                    for alias in node.names:
                        cand = f"{mod}.{alias.name}"
                        found.add(cand)
    return found


def resolve(src_module: str, target: str) -> str | None:
    """Resolve an import target to a real module in the graph."""
    if target not in MODULES and "." in target:
        # `from pharmaml.chem import descriptors` may name a symbol OR
        # a submodule; prefer the submodule if it exists, else the
        # nearest existing ancestor.
        while "." in target:
            target = target.rsplit(".", 1)[0]
            if target in MODULES:
                return target
        return None
    return target if target in MODULES else None


MODULES: set[str] = set()


def tarjan_scc(edges: dict[str, set[str]]) -> list[list[str]]:
    """Tarjan's strongly-connected components (iterative)."""
    index: dict[str, int] = {}
    low: dict[str, int] = {}
    on_stack: set[str] = set()
    stack: list[str] = []
    result: list[list[str]] = []
    counter = [0]

    for root in sorted(edges):
        if root in index:
            continue
        work = [(root, iter(sorted(edges.get(root, ()))))]
        index[root] = low[root] = counter[0]
        counter[0] += 1
        stack.append(root)
        on_stack.add(root)
        while work:
            node, it = work[-1]
            advanced = False
            for nxt in it:
                if nxt not in edges and nxt not in index:
                    continue
                if nxt not in index:
                    index[nxt] = low[nxt] = counter[0]
                    counter[0] += 1
                    stack.append(nxt)
                    on_stack.add(nxt)
                    work.append((nxt, iter(sorted(edges.get(nxt, ())))))
                    advanced = True
                    break
                if nxt in on_stack:
                    low[node] = min(low[node], index[nxt])
            if advanced:
                continue
            work.pop()
            if work:
                parent = work[-1][0]
                low[parent] = min(low[parent], low[node])
            if low[node] == index[node]:
                comp: list[str] = []
                while True:
                    w = stack.pop()
                    on_stack.discard(w)
                    comp.append(w)
                    if w == node:
                        break
                if len(comp) > 1:
                    result.append(sorted(comp))
    return sorted(result)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", help="output JSON path")
    parser.add_argument("--pretty", action="store_true")
    args = parser.parse_args()

    py_files = sorted(SRC.rglob("*.py"))
    for p in py_files:
        MODULES.add(module_name(p))

    graph = ImportGraph()
    load_graph = ImportGraph()  # module-scope imports only (cycles)
    lazy_edges: list[dict[str, str]] = []
    for p in py_files:
        src = module_name(p)
        all_imports = collect_imports(p)
        top_imports = collect_imports(p, top_level_only=True)
        for target in all_imports:
            dst = resolve(src, target)
            if dst is not None:
                graph.add(src, dst)
                if target not in top_imports:
                    lazy_edges.append({"from": src, "to": dst})
        for target in top_imports:
            dst = resolve(src, target)
            if dst is not None:
                load_graph.add(src, dst)

    # -- largest files (fresh) ----------------------------------------
    largest = sorted(
        (
            {"file": str(p.relative_to(SRC.parent)), "lines": len(p.read_text(encoding="utf-8").splitlines())}
            for p in py_files
        ),
        key=lambda e: -e["lines"],
    )[:20]

    # -- route complexity ----------------------------------------------
    routes_dir = SRC / "api" / "routes"
    route_files = sorted(routes_dir.glob("*.py"))
    route_complexity = []
    for p in route_files:
        if p.name == "__init__.py":
            continue
        tree = ast.parse(p.read_text(encoding="utf-8"))
        endpoints = 0
        for node in ast.walk(tree):
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                for dec in node.decorator_list:
                    if (
                        isinstance(dec, ast.Call)
                        and isinstance(dec.func, ast.Attribute)
                        and dec.func.attr in {"get", "post", "put", "delete", "patch"}
                        and isinstance(dec.func.value, ast.Name)
                        and dec.func.value.id == "router"
                    ):
                        endpoints += 1
        route_complexity.append(
            {
                "file": f"api/routes/{p.name}",
                "lines": len(p.read_text(encoding="utf-8").splitlines()),
                "endpoints": endpoints,
            }
        )
    route_complexity.sort(key=lambda e: -e["lines"])

    # -- duplicate responsibility probe ---------------------------------
    defined: dict[str, list[str]] = defaultdict(list)
    for p in route_files:
        if p.name == "__init__.py":
            continue
        tree = ast.parse(p.read_text(encoding="utf-8"))
        for node in tree.body:
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                # Python's module protocol hooks (PEP 562 __getattr__,
                # __dir__, ...) are language-mandated names, not copied
                # helpers -- exclude them from the duplicate probe.
                if node.name.startswith("__") and node.name.endswith("__"):
                    continue
                defined[node.name].append(p.name)
    duplicates = {
        name: sorted(files) for name, files in sorted(defined.items()) if len(files) > 1
    }

    # -- layer edges + forbidden directions ------------------------------
    layer_edges: dict[str, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    for src, dsts in graph.edges.items():
        s_layer = layer_of(src)
        for dst in dsts:
            layer_edges[s_layer][layer_of(dst)] += 1

    #: The part27 Phase 4 dependency direction (the R461 runtime
    #: extraction included). application -> api, domain -> outer
    #: layers, and runtime -> api/application are forbidden.
    forbidden = []
    for src, dsts in graph.edges.items():
        s_layer = layer_of(src)
        for dst in dsts:
            d_layer = layer_of(dst)
            bad = (
                (s_layer == "application" and d_layer == "api")
                or (
                    s_layer == "domain"
                    and d_layer in {"api", "application", "runtime"}
                )
                or (
                    s_layer == "runtime"
                    and d_layer in {"api", "application"}
                )
            )
            if bad:
                forbidden.append({"from": src, "to": dst})

    sccs = tarjan_scc({k: set(v) for k, v in load_graph.edges.items()})

    deduped_lazy = sorted(
        {(e["from"], e["to"]) for e in lazy_edges},
        key=lambda t: (t[0], t[1]),
    )

    report = {
        "tool": "tools/architecture_metrics.py",
        "measured_files": len(py_files),
        "internal_modules": len(MODULES),
        "internal_edges": sum(len(v) for v in graph.edges.values()),
        "cycles": sccs,
        "cycle_count": len(sccs),
        "lazy_import_edges": [
            {"from": a, "to": b} for a, b in deduped_lazy
        ],
        "largest_files": largest,
        "route_complexity": route_complexity,
        "duplicate_route_helper_names": duplicates,
        "layer_edge_counts": {
            k: dict(sorted(v.items()))
            for k, v in sorted(layer_edges.items())
        },
        "forbidden_direction_edges": forbidden,
        "layers": sorted(set(LAYERS.values()) | {CROSS_CUTTING}),
    }

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(
        json.dumps(report, indent=2 if args.pretty else None, sort_keys=False) + "\n",
        encoding="utf-8",
    )

    print(f"files={len(py_files)} modules={len(MODULES)} "
          f"edges={report['internal_edges']} cycles={len(sccs)} "
          f"forbidden={len(forbidden)}")
    for scc in sccs[:10]:
        print("  cycle:", " <-> ".join(scc[:6]) + (" ..." if len(scc) > 6 else ""))
    for f in forbidden[:10]:
        print("  forbidden:", f["from"], "->", f["to"])
    print(f"wrote {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
