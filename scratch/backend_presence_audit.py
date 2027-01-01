#!/usr/bin/env python3
import ast
import json
from pathlib import Path

TOOLKIT = Path("/workspace/chats/4d84bb936bdeaa6589b591bf/pharma-ml-toolkit")
SRC = TOOLKIT / "src"
PKG = "pharmaml"

modules = set()
for p in (SRC / PKG).rglob("*.py"):
    rel = p.relative_to(SRC).with_suffix("")
    mod = ".".join(rel.parts)
    modules.add(mod)

def mod_path(m):
    parts = m.split(".")
    base = SRC.joinpath(*parts)
    if (base.with_suffix(".py")).is_file():
        return base.with_suffix(".py")
    if (base / "__init__.py").is_file():
        return base / "__init__.py"
    return None

def package_parts(cur_mod):
    p = mod_path(cur_mod)
    cur = cur_mod.split(".")
    if p is not None and p.name == "__init__.py":
        return cur
    return cur[:-1] if len(cur) > 1 else []

def parse_imports(path, cur_mod):
    try:
        tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    except SyntaxError:
        return []
    out = []
    pkg = package_parts(cur_mod)
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            for a in node.names:
                out.append(a.name)
        elif isinstance(node, ast.ImportFrom):
            if node.level and node.level > 0:
                if node.level == 1:
                    base = list(pkg)
                else:
                    base = list(pkg[:-(node.level-1)]) if node.level-1 <= len(pkg) else []
                if node.module:
                    base = base + node.module.split(".")
                modname = ".".join(base)
                out.append(modname)
                for a in node.names:
                    if a.name and not a.name.startswith("_"):
                        out.append(modname + "." + a.name)
            elif node.module:
                out.append(node.module)
                for a in node.names:
                    if a.name and not a.name.startswith("_"):
                        out.append(node.module + "." + a.name)
    return out

def resolve_local(name):
    if name == PKG or name.startswith(PKG + "."):
        parts = name.split(".")
        for i in range(len(parts), 0, -1):
            cand = ".".join(parts[:i])
            if cand in modules:
                return cand
    return None

start = {"pharmaml.api.server", "pharmaml.api", "pharmaml.api.routes"}
spec_hidden = [
 "pharmaml.viz.generative_plots",
 "pharmaml.viz.multiobjective_plots",
 "pharmaml.viz.diagnostics",
]
for h in spec_hidden:
    if h in modules:
        start.add(h)
for extra in ("pharmaml.__main__", "pharmaml.api.__main__"):
    if extra in modules:
        start.add(extra)

visited = set(start)
stack = list(start)
while stack:
    m = stack.pop()
    p = mod_path(m)
    if p is None:
        continue
    for imp in parse_imports(p, m):
        cand = resolve_local(imp)
        if cand is not None and cand not in visited:
            visited.add(cand)
            stack.append(cand)

reachable = visited & modules
unreachable = modules - visited

print("TOTAL modules:", len(modules))
print("REACHABLE (static closure):", len(reachable))
print("UNREACHABLE:", len(unreachable))
print()
print("=== UNREACHABLE ===")
for m in sorted(unreachable):
    print(m)
report = {
    "total": len(modules),
    "reachable": len(reachable),
    "unreachable": sorted(unreachable),
    "reachable_list": sorted(reachable),
}
(TOOLKIT / "scratch" / "backend_presence_audit.json").write_text(__import__("json").dumps(report, indent=2))
print()
print("saved")
