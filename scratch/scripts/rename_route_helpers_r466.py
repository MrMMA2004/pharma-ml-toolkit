#!/usr/bin/env python3
"""R466 directive-round-two: the 24 duplicate route-helper names (resume-safe).

Body-identity audit classes: identical bodies (`_matrix`, `_uuid12`)
hoisted to api/routes/_helpers.py; family-specific bodies sharing only a
name AST-renamed per-file with the router-family prefix.  Route function
renames change OpenAPI operationIds -> contracts/openapi.json re-export
follows (the documented drift-gate process)."""
from __future__ import annotations

import ast
import io
import sys
import tokenize
from pathlib import Path

ROUTES = Path("/home/z/my-project/pharma-ml-toolkit/src/pharmaml/api/routes")

HOIST = {
    "_matrix": ["applicability_domain.py", "model_evaluation.py"],
    "_uuid12": ["multiresponse.py", "rsm.py"],
}
RENAME = {
    "_finite": ["drugresponse.py", "multiobjective.py", "pharmacogenomics.py", "repurposing.py"],
    "_frame": ["cleaning.py", "sampling.py"],
    "_frame_or_422": ["cleaning.py", "sampling.py"],
    "_model_view_block": ["multiresponse.py", "rsm.py"],
    "_now_iso": ["ml.py", "multiresponse.py", "rsm.py"],
    "_provenance_block": ["admet.py", "drugresponse.py", "dta.py", "multiobjective.py",
                          "pharmacogenomics.py", "repurposing.py"],
    "_report_body": ["ml.py", "visualization.py"],
    "_run": ["algorithms.py", "cleaning.py", "distributions.py", "sampling.py"],
    "_train_body": ["dl.py", "ml.py", "reinforce.py", "semi_supervised.py"],
    "analyze": ["applicability_domain.py", "drugresponse.py", "md.py", "pharmacogenomics.py"],
    "catalog": ["algorithms.py", "applicability_domain.py", "cleaning.py", "distributions.py",
                "md.py", "model_evaluation.py", "pkpd.py", "sampling.py", "visualization.py"],
    "diagnostics": ["distributions.py", "system.py"],
    "evaluate": ["distributions.py", "reinforce.py", "semi_supervised.py"],
    "methods": ["reinforce.py", "unsupervised.py"],
    "models": ["multiresponse.py", "rsm.py"],
    "optimize": ["generative.py", "multiobjective.py", "rsm.py"],
    "pca": ["md.py", "unsupervised.py"],
    "predict": ["ml.py", "multiresponse.py", "rsm.py"],
    "registry": ["drugresponse.py", "dta.py", "multiobjective.py", "multiresponse.py",
                 "pharmacogenomics.py", "repurposing.py", "rsm.py"],
    "report": ["ml.py", "visualization.py"],
    "sample": ["distributions.py", "generative.py"],
    "train": ["dl.py", "multiresponse.py", "reinforce.py", "semi_supervised.py"],
}


def shadowed_spans(tree: ast.AST, old: str):
    """Spans of scopes whose local bindings shadow `old` (params, lambda
    args, comprehension targets, walrus/assignments). Renames must skip
    Name nodes inside these scopes."""
    spans = []
    for node in ast.walk(tree):
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            params = [a.arg for a in node.args.args + node.args.kwonlyargs
                      + node.args.posonlyargs]
            if node.args.vararg:
                params.append(node.args.vararg.arg)
            if node.args.kwarg:
                params.append(node.args.kwarg.arg)
            if old in params:
                spans.append((node.lineno, node.end_lineno))
        elif isinstance(node, ast.Lambda):
            params = [a.arg for a in node.args.args + node.args.kwonlyargs
                      + node.args.posonlyargs]
            if node.args.vararg:
                params.append(node.args.vararg.arg)
            if node.args.kwarg:
                params.append(node.args.kwarg.arg)
            if old in params:
                spans.append((node.lineno, node.end_lineno))
        elif isinstance(node, ast.comprehension):
            targets = []
            for t in ([node.target] if isinstance(node.target, ast.Name) else
                      getattr(node.target, "elts", [])):
                if isinstance(t, ast.Name):
                    targets.append(t.id)
            if old in targets:
                spans.append((node.lineno, node.end_lineno))
    return spans


def in_spans(line: int, spans) -> bool:
    return any(a <= line <= b for a, b in spans)


def name_spans(tree: ast.AST, old: str):
    spans = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Name) and node.id == old:
            spans.append((node.lineno, node.col_offset, node.end_lineno, node.end_col_offset))
    return spans


def token_residue(text: str, old: str) -> bool:
    for tok in tokenize.generate_tokens(io.StringIO(text).readline):
        if tok.type == tokenize.NAME and tok.string == old:
            return True
    return False


def def_span(tree: ast.AST, old: str):
    for node in tree.body:
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)) and node.name == old:
            prefix = len("async def ") if isinstance(node, ast.AsyncFunctionDef) else len("def ")
            return node.lineno, node.col_offset + prefix
    return None


def apply_edits(text: str, edits) -> str:
    lines = text.splitlines(keepends=True)
    for line_no, c0, c1, new in sorted(edits, key=lambda e: (-e[0], -e[1])):
        l = lines[line_no - 1]
        lines[line_no - 1] = l[:c0] + new + l[c1:]
    return "".join(lines)


def rename_in_file(path: Path, old: str, new: str) -> bool:
    text = path.read_text()
    tree = ast.parse(text)
    ds = def_span(tree, old)
    if ds is None:
        return False
    if def_span(tree, new) is not None:
        print(f"  skip {path.name}: {new} already defined")
        return False
    line, col = ds
    shadows = shadowed_spans(tree, old)
    edits = [(line, col, col + len(old), new)]
    for (l0, c0, _l1, _c1) in name_spans(tree, old):
        if (l0, c0) == (line, col):
            continue
        if in_spans(l0, shadows):
            continue  # a local binding of the same name — not our function
        edits.append((l0, c0, c0 + len(old), new))
    new_text = apply_edits(text, edits)
    # residue allowed ONLY inside shadowed scopes (local params/comprehensions)
    # or attribute accesses (estimator.predict -- preceded by a '.')
    import io
    import tokenize as _tz
    prev = None
    for tok in _tz.generate_tokens(io.StringIO(new_text).readline):
        if tok.type == _tz.NAME and tok.string == old:
            if prev is not None and prev.type == _tz.OP and prev.string == ".":
                prev = tok
                continue  # attribute access, not our function
            if not in_spans(tok.start[0], shadows):
                raise SystemExit(f"RESIDUE: {old} at {tok.start} in {path.name}")
        prev = tok
    path.write_text(new_text)
    return True


def _do_hoist(helpers_path: Path) -> None:
    import hashlib
    hoisted: dict[str, str] = {}
    for name, files in HOIST.items():
        bodies = set()
        blocks = {}
        for f in files:
            t = (ROUTES / f).read_text()
            seg = ast.get_source_segment(
                t, next(n for n in ast.parse(t).body
                        if isinstance(n, ast.FunctionDef) and n.name == name))
            bodies.add(hashlib.sha256(seg.encode()).hexdigest())
            blocks[f] = seg
        assert len(bodies) == 1, f"hoist group {name} not identical"
        hoisted[name] = blocks[files[0]]
    doc = '''"""Shared route helpers (the r466 duplicate-name fix).

The 24-group duplicate route-helper probe (tools/architecture_metrics.py)
split into two classes: identical bodies (hoisted here — ``_matrix``,
``_uuid12``) and family-specific bodies that only shared a name (renamed
per-family at their call sites).  This module owns the hoisted pair."""
'''
    helpers_path.write_text(
        doc + "\nfrom __future__ import annotations\n\n"
        + "\n\n".join(hoisted[n] for n in HOIST) + "\n")
    for name, files in HOIST.items():
        for f in files:
            p = ROUTES / f
            t = p.read_text()
            seg = hoisted[name]
            assert seg in t, f"hoist block not found in {f}"
            for variant in (seg + "\n\n\n", seg + "\n\n", seg + "\n", seg):
                if variant in t:
                    t = t.replace(variant, "", 1)
                    break
            t = t.replace(
                "from __future__ import annotations\n",
                "from __future__ import annotations\n\n"
                f"from pharmaml.api.routes._helpers import {name}\n", 1)
            p.write_text(t)
    print(f"hoisted {len(HOIST)} groups ({sum(len(v) for v in HOIST.values())} sites)")


def _do_renames() -> int:
    done = 0
    for name, files in RENAME.items():
        for f in files:
            p = ROUTES / f
            new = f"{p.stem}_{name}"
            if rename_in_file(p, name, new):
                done += 1
    print(f"renamed {done} defs across {sum(len(v) for v in RENAME.values())} sites")
    return 0


def main() -> int:
    helpers_path = ROUTES / "_helpers.py"
    if not helpers_path.exists():
        _do_hoist(helpers_path)
    else:
        # resume: verify the hoist landed (imports present, defs gone)
        for name, files in HOIST.items():
            for f in files:
                t = (ROUTES / f).read_text()
                if f"from pharmaml.api.routes._helpers import {name}" not in t:
                    raise SystemExit(f"hoist incomplete: {f} missing import of {name}")
                if def_span(ast.parse(t), name) is not None:
                    raise SystemExit(f"hoist incomplete: {f} still defines {name}")
        print("hoist already landed")
    return _do_renames()


if __name__ == "__main__":
    sys.exit(main())
