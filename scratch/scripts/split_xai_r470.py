#!/usr/bin/env python3
"""R470 splitter: ml/xai.py 2,491 -> hub + _xai_core + _xai_methods.

House template (r465 catalog / r468 features / r469 tuner precedent):
sha-asserted verbatim region extraction, __all__-pinned compat surface,
caller imports unchanged.  The seam at the Round-187 banner (line 1317):
the core half (XaiError, the ATTRIBUTION_METHODS registry, the result
dataclasses, the LayerStack machinery, the four base gradient/occlusion
methods, the color hexes, the activation traces, the anchors, the
Quantus-style metrics, the attention demo) is standalone; the methods
zoo (the banner + every captum-extension algorithm from
_SHAP_ENDPOINT_WEIGHT to attribution_effectiveness) imports core names
one-directionally.  Privates externally probed via the hub
(_demo_network, _stack_score -- the test census) re-export with
noqa F401.  Doctest-only core names imported by the methods module ride
the resource_bounds precedent (imported bare so the doctests resolve,
with their own noqa).
"""
from __future__ import annotations

import ast
import hashlib
import re
import sys
from pathlib import Path

ROOT = Path("/home/z/my-project/pharma-ml-toolkit")
SRC = ROOT / "src" / "pharmaml" / "ml"
XAI = SRC / "xai.py"
CORE = SRC / "_xai_core.py"
METHODS = SRC / "_xai_methods.py"
EV = Path("/home/z/my-project/scratch/logs/p27_r470_split_evidence.txt")

orig_lines = XAI.read_text().splitlines()
N = len(orig_lines)
assert N == 2491, f"expected 2491 lines, got {N}"


def L(n: int) -> str:
    return orig_lines[n - 1]


# ---- pin boundaries by content assertion --------------------------------
assert L(30) == '"""', repr(L(30))
assert L(32) == "from __future__ import annotations"
assert L(43) == "__all__ = ["
assert L(89) == "]"
assert L(92) == "class XaiError(PharmaMLError):"
assert L(1314).startswith("    return NumpyMLPRegressor"), repr(L(1314))
assert L(1315) == "" and L(1316) == ""
assert L(1317).startswith("# ---"), repr(L(1317))
assert "Round 187" in L(1318), repr(L(1318))
assert L(1326).startswith("# ---"), repr(L(1326))
assert L(1331).startswith("_SHAP_ENDPOINT_WEIGHT"), repr(L(1331))

DOC = orig_lines[:30]                          # module docstring (1-30)
ALLBLK = orig_lines[42:89]                     # __all__ block (43-89)
CORE_REGION = orig_lines[91:1314]              # core half (92-1314)
ZOO_FULL = orig_lines[1316:2491]               # banner + zoo (1317-2491)

ALL_LIST = [l.strip().strip('",') for l in ALLBLK
            if l.strip().startswith('"')]
assert len(ALL_LIST) == 45, ALL_LIST


# ---- per-half module-level defs and refs (the r469 helpers) --------------
def tgt_names(node):
    return [t.id for t in ast.walk(node) if isinstance(t, ast.Name)]


def module_names(stmts):
    """Module-level bound names ONLY (top-level statements; function
    bodies bind locals -- the r467 phantom-class lesson)."""
    defs = set()
    for node in stmts:
        if isinstance(node, (ast.FunctionDef, ast.ClassDef, ast.AsyncFunctionDef)):
            defs.add(node.name)
        elif isinstance(node, ast.Assign):
            for t in node.targets:
                defs.update(tgt_names(t))
        elif isinstance(node, ast.AnnAssign):
            defs.update(tgt_names(node.target))
    return defs


def refs(stmts):
    r = set()
    for node in stmts:
        for n in ast.walk(node):
            if isinstance(n, ast.Name) and isinstance(n.ctx, ast.Load):
                r.add(n.id)
    return r


def parse_region(lines):
    text = "from __future__ import annotations\n" + "\n".join(lines)
    tree = ast.parse(text)
    return tree.body


core_tree = parse_region(CORE_REGION)
zoo_tree = parse_region(ZOO_FULL)
core_defs = module_names(core_tree)
zoo_defs = module_names(zoo_tree)
core_refs = refs(core_tree)
zoo_refs = refs(zoo_tree)

# back-dependency must be empty: core never references the zoo
back = sorted(r for r in core_refs if r in zoo_defs)
assert not back, f"core references methods half: {back}"

# ---- doctest-name scan (the resource_bounds precedent) ------------------
IDENT = re.compile(r"[A-Za-z_][A-Za-z0-9_]*")


def doctest_names(lines):
    names = set()
    for l in lines:
        s = l.lstrip()
        if s.startswith(">>>") or s.startswith("..."):
            names.update(IDENT.findall(s))
    return names


core_doc_names = doctest_names(CORE_REGION)
zoo_doc_names = doctest_names(ZOO_FULL)

zoo_doctest_core_refs = sorted(
    n for n in zoo_doc_names if n in core_defs and n not in zoo_defs)
core_doctest_zoo_refs = sorted(
    n for n in core_doc_names if n in zoo_defs)
assert not core_doctest_zoo_refs, (
    f"core doctests reference zoo names: {core_doctest_zoo_refs}")

# core names the methods half needs at module level (runtime refs)
RUNTIME_EXPORTS = sorted(set(zoo_refs) & core_defs)
# doctest-only names ride the import block too (so the doctests resolve)
DOCTEST_ONLY = sorted(set(zoo_doctest_core_refs) - set(RUNTIME_EXPORTS))
CORE_EXPORT_TO_METHODS = RUNTIME_EXPORTS + DOCTEST_ONLY

# ---- import needs per half ----------------------------------------------
STD_CAND = ["math"]
ABC_CAND = ["Callable"]
TYP_CAND = ["Any"]
THIRD_CAND = ["np"]
PHARMA_CAND = ["PharmaMLError"]
core_needs = [n for n in STD_CAND + ABC_CAND + TYP_CAND + THIRD_CAND
              + PHARMA_CAND if n in core_refs]
methods_needs = [n for n in STD_CAND + ABC_CAND + TYP_CAND + THIRD_CAND
                 + PHARMA_CAND if n in zoo_refs]
assert "PharmaMLError" not in methods_needs, "methods must use XaiError only"


# ---- write _xai_core.py -------------------------------------------------
CORE_DOC = '''"""The offline attribution core -- stacks, gradients, metrics (the r470 split).

The core half of :mod:`pharmaml.ml.xai` -- ``XaiError``, the
``ATTRIBUTION_METHODS`` registry, ``AttributionResult``/``LayerStack``,
the numpy layer-stack machinery, the four base attribution methods
(InputXGradient, IntegratedGradients, SmoothGrad, Occlusion), the
sign-split color hexes, the activation traces, the tabular anchors,
the Quantus-style complexity/faithfulness/sensitivity metrics and the
attention demo -- moved VERBATIM when ``xai`` split along its
core/methods seam (the r468 features / r469 tuner precedent); the hub
re-exports the public surface so every caller and the module ``__all__``
keep resolving identically.
"""
'''
core_imports = ["from __future__ import annotations", ""]
if "math" in core_needs:
    core_imports.append("import math")
abc = [n for n in ABC_CAND if n in core_needs]
if abc:
    core_imports.append("from collections.abc import " + ", ".join(abc))
if core_needs and "dataclass" in core_refs:
    core_imports.append("from dataclasses import dataclass")
if "Any" in core_needs:
    core_imports.append("from typing import Any")
core_imports += [""]
if "np" in core_needs:
    core_imports.append("import numpy as np")
core_imports += ["", "from pharmaml.exceptions import PharmaMLError"]
CORE.write_text(CORE_DOC + "\n".join(core_imports) + "\n\n\n" +
                "\n".join(CORE_REGION) + "\n")


# ---- write _xai_methods.py ----------------------------------------------
METHODS_DOC = '''"""The captum-extension attribution methods (the r470 split).

The methods half of :mod:`pharmaml.ml.xai` -- the Round-187 pure-numpy
teaching-scale ports of the captum surfaces round 185 left out: gradient
SHAP, DeepLIFT's rescale rule, the SHAP-kernel and LIME-kernel
regressions, Shapley sampling, feature permutation, the noise tunnel,
LRP's epsilon rule, per-neuron conductance, TCAV's CAV probes, the
FGSM/PGD attackers and the attribution validators
(``attribution_effectiveness``) -- moved VERBATIM when ``xai`` split
along its core/methods seam (the r468 features / r469 tuner precedent);
the hub re-exports the public surface so every caller and the module
``__all__`` keep resolving identically.  The core names
(``XaiError``/``AttributionResult``/``_as_row``/...) import from
:mod:`pharmaml.ml._xai_core` -- the single methods-to-core dependency,
one-directional (the core never imports this module), no cycle.
"""
'''
methods_imports = ["from __future__ import annotations", ""]
if "math" in methods_needs:
    methods_imports.append("import math")
abc = [n for n in ABC_CAND if n in methods_needs]
if abc:
    methods_imports.append("from collections.abc import " + ", ".join(abc))
if "Any" in methods_needs:
    methods_imports.append("from typing import Any")
methods_imports += [""]
if "np" in methods_needs:
    methods_imports.append("import numpy as np")
methods_imports += ["", "from pharmaml.ml._xai_core import ("]
for n in RUNTIME_EXPORTS:
    methods_imports.append(f"    {n},")
for n in DOCTEST_ONLY:
    methods_imports.append(
        f"    {n},  # noqa: F401 -- doctest-referenced (the resource_bounds precedent)")
methods_imports.append(")")
METHODS.write_text(METHODS_DOC + "\n".join(methods_imports) + "\n\n\n" +
                    "\n".join(ZOO_FULL) + "\n")


# ---- rewrite the xai.py hub ---------------------------------------------
PROV = [
    "",
    "(The r470 split: the core half -- the registry, the LayerStack",
    "machinery, the four base methods, the metrics, the anchors, the",
    "attention demo -- now lives in :mod:`pharmaml.ml._xai_core`, the",
    "captum-extension methods zoo -- gradient SHAP, DeepLIFT, kernel/LIME",
    "regressions, Shapley, permutation, the noise tunnel, LRP,",
    "conductance, CAV, the attackers, the validators -- in",
    ":mod:`pharmaml.ml._xai_methods`; this hub re-exports both so the",
    "public surface above is unchanged, the r468 features / r469 tuner",
    "precedent.)",
]
head = orig_lines[:29] + PROV + [orig_lines[29]]     # PROV inside the docstring

CORE_PUB = sorted(n for n in ALL_LIST if n in core_defs)
ZOO_PUB = sorted(n for n in ALL_LIST if n in zoo_defs)
assert CORE_PUB + ZOO_PUB and set(CORE_PUB) | set(ZOO_PUB) == set(ALL_LIST)
CORE_PRIV_PROBED = ["_demo_network", "_stack_score"]   # the test census (test_explain.py)
for p in CORE_PRIV_PROBED:
    assert p in core_defs, p
ZOO_PRIV_PROBED = sorted(set(zoo_defs) & set(zoo_doctest_core_refs) - set(ZOO_PUB))
# (no external private probe of the zoo half exists today; keep the
# computed set honest and assert it is empty)
assert not ZOO_PRIV_PROBED, ZOO_PRIV_PROBED


def fmt(mod, names, note=""):
    if len(", ".join(names)) + len(mod) + 6 <= 84:
        return [f"from {mod} import {', '.join(names)}{note}"]
    out = [f"from {mod} import ("]
    out += [f"    {n}," for n in names]
    out.append(")" + note)
    return out


hub = list(head)
hub += ["", "from __future__ import annotations", ""]
hub += fmt("pharmaml.ml._xai_core", sorted(CORE_PUB + CORE_PRIV_PROBED),
           "  # noqa: F401 -- pure re-export (the r469 tuner precedent)")
hub += fmt("pharmaml.ml._xai_methods", ZOO_PUB,
           "  # noqa: F401 -- pure re-export (the r469 tuner precedent)")
hub += ["", ""]
hub += ALLBLK
XAI.write_text("\n".join(hub) + "\n")


# ---- evidence: sha-assert verbatim regions ------------------------------
def sha(lines):
    return hashlib.sha256(("\n".join(lines) + "\n").encode()).hexdigest()[:16]


def region_in(hay, needle):
    return ("\n".join(needle) + "\n") in ("\n".join(hay) + "\n")


le = CORE.read_text().splitlines()
lm = METHODS.read_text().splitlines()
lx = XAI.read_text().splitlines()
checks = [
    ("core half verbatim", CORE_REGION, le),
    ("methods half (banner+zoo) verbatim", ZOO_FULL, lm),
    ("__all__ verbatim in hub", ALLBLK, lx),
]
ok_all = True
with EV.open("w") as ev:
    ev.write("R470 xai.py split evidence\norig lines={}\n".format(N))
    ev.write("boundaries: doc_close=30 future=32 all=43-89 core=92-1314 "
             "banner=1317 zoo=1317-2491\n")
    ev.write(f"CORE_EXPORT_TO_METHODS={CORE_EXPORT_TO_METHODS}\n")
    ev.write(f"runtime={RUNTIME_EXPORTS} doctest_only={DOCTEST_ONLY}\n")
    ev.write(f"core_needs={core_needs} methods_needs={methods_needs}\n")
    ev.write(f"core_public={len(CORE_PUB)} zoo_public={len(ZOO_PUB)} "
             f"probed_privates={CORE_PRIV_PROBED}\n")
    for name, needle, hay in checks:
        ok = region_in(hay, needle)
        ok_all = ok_all and ok
        ev.write(f"{name}: {'VERBATIM-OK' if ok else 'FAIL'} sha={sha(needle)}\n")
        print(f"{name}: {'OK' if ok else 'FAIL'}")
    ev.write(f"hub={len(lx)} core={len(le)} methods={len(lm)} __all__={len(ALL_LIST)}\n")
    old_doc = sum(1 for l in orig_lines if l.strip().startswith(">>>"))
    new_doc = (sum(1 for l in lx if l.strip().startswith(">>>"))
               + sum(1 for l in le if l.strip().startswith(">>>"))
               + sum(1 for l in lm if l.strip().startswith(">>>")))
    ev.write(f"doctest lines old={old_doc} new={new_doc}\n")
    if old_doc != new_doc:
        ok_all = False
        print(f"DOCTEST PARITY FAIL: {old_doc} -> {new_doc}")
print("splitter done, all-verbatim" if ok_all else "SPLITTER FAILED")
sys.exit(0 if ok_all else 1)
