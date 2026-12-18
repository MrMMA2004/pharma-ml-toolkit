#!/usr/bin/env python3
"""R473 splitter: ml/rsm.py 2,037 -> hub + _rsm_core + _rsm_desirability.

House template (r465 catalog / r469 tuner / r470 xai / r471 explain / r472
molgraph precedent): sha-asserted verbatim region extraction, __all__-pinned
compat surface, caller imports unchanged.  The seam at the file's own
``# 6.5 the contour / surface grids`` banner (line 1175): the core half (the
bounds, FactorSpec, the design generators, the term registry / model matrix,
the ANOVA fit machinery, the ResponseSurfaceBundle carrier, environment
metadata, the prediction zone vocabulary) moves to _rsm_core.py; the
desirability half (the contour grids, the Derringer-Suich desirability
machinery + optimiser, the synthetic demo, the registry payload) moves to
_rsm_desirability.py, importing the core names one-directionally (the core
never imports the family).  The hub re-exports BOTH halves so every caller
and the module ``__all__`` keep resolving identically; the privately-probed
_DEMO_COEFS / _d_value / _validate_goals / _individual_desirability
(tests/api/test_rsm.py's in-body imports) ride the family re-export with
noqa on the OPENING import line (the r472 lesson).
"""
from __future__ import annotations

import ast
import hashlib
import re
import sys
from pathlib import Path

ROOT = Path("/home/z/my-project/pharma-ml-toolkit")
SRC = ROOT / "src" / "pharmaml" / "ml"
RSM = SRC / "rsm.py"
CORE = SRC / "_rsm_core.py"
DESC = SRC / "_rsm_desirability.py"
EV = Path("/home/z/my-project/scratch/logs/p27_r473_split_evidence.txt")

orig_lines = RSM.read_text().splitlines()
N = len(orig_lines)
assert N == 2037, f"expected 2037 lines, got {N}"


def L(n: int) -> str:
    return orig_lines[n - 1]


# ---- pin boundaries by content assertion --------------------------------
assert L(86) == '"""', repr(L(86))
assert L(88) == "from __future__ import annotations"
assert L(90) == "import platform"
assert L(101) == "from scipy.optimize import minimize"
assert L(103) == "__all__ = ["
assert L(128) == "]"
assert L(130).startswith("# ---"), repr(L(130))
assert "bounds -- stated once" in L(131), repr(L(131))
assert L(1172) == "    return sse / df", repr(L(1172))
assert L(1175).startswith("# ---"), repr(L(1175))
assert "the contour / surface grids" in L(1176), repr(L(1176))

DOC = orig_lines[:86]                           # module docstring (1-86)
ALLBLK = orig_lines[102:128]                     # __all__ (103-128)
CORE_REGION = orig_lines[129:1172]              # core half (130-1172)
DESC_REGION = orig_lines[1174:2037]             # desirability half (1175-2037)

ALL_LIST = [l.strip().strip('",') for l in ALLBLK
            if l.strip().startswith('"')]
assert len(ALL_LIST) == 24, ALL_LIST


# ---- per-half module-level defs and refs (the r469-r472 helpers) ---------
def tgt_names(node):
    return [t.id for t in ast.walk(node) if isinstance(t, ast.Name)]


def module_names(stmts):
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
    return ast.parse(text).body


core_tree = parse_region(CORE_REGION)
desc_tree = parse_region(DESC_REGION)
core_defs = module_names(core_tree)
desc_defs = module_names(desc_tree)
core_refs = refs(core_tree)
desc_refs = refs(desc_tree)

# back-dependency must be empty: the core never references the family
back = sorted(r for r in core_refs if r in desc_defs)
assert not back, f"core references desirability half: {back}"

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
desc_doc_names = doctest_names(DESC_REGION)
core_doc_desc = sorted(n for n in core_doc_names if n in desc_defs)
desc_doc_core = sorted(n for n in desc_doc_names if n in core_defs)
assert not core_doc_desc, f"core doctests reference family names: {core_doc_desc}"

# core names the desirability half needs at module level (runtime refs)
RUNTIME_EXPORTS = sorted(set(desc_refs) & core_defs)
DOCTEST_ONLY = sorted(set(desc_doc_core) - set(RUNTIME_EXPORTS))
CORE_EXPORT_TO_DESC = RUNTIME_EXPORTS + DOCTEST_ONLY

# ---- import needs per half ----------------------------------------------
STD_CAND = ["platform", "time"]
DC_CAND = ["dataclass", "field"]
TYP_CAND = ["Any", "Literal"]
THIRD_CAND = ["np", "pd", "scipy", "matrix_rank", "sps", "_qr_pivot",
              "minimize"]
core_needs = [n for n in STD_CAND + DC_CAND + TYP_CAND + THIRD_CAND
              if n in core_refs]
desc_needs = [n for n in STD_CAND + DC_CAND + TYP_CAND + THIRD_CAND
              if n in desc_refs]
core_dataclass = "dataclass" in core_refs
desc_dataclass = "dataclass" in desc_refs
assert "minimize" not in core_needs, "core grew a minimize use -- re-check"
assert "platform" not in desc_needs, "family grew a platform use -- re-check"


# ---- write _rsm_core.py --------------------------------------------------
CORE_DOC = '''"""The rsm core -- the bounds, the factors, the designs, the terms, the
fit machinery, the bundle, the prediction (the r473 split).

The core half of :mod:`pharmaml.ml.rsm` -- the stated bounds (enforced
everywhere, never silently clamped), ``FactorSpec`` with the factor
validation and the coded/alpha helpers, the design generators (central
composite with the rotatable/faced/custom alpha, Box-Behnken, the full
2^k factorial), the second-order term registry with its coded model
matrix, the honest least-squares fit (the ANOVA partition, the alias
disclosure, the full diagnostics block), the
``ResponseSurfaceBundle`` persistence carrier with the environment
metadata, and the prediction lane with its zone vocabulary -- moved
VERBATIM when ``rsm`` split along its own ``# 6.5 the contour / surface
grids`` banner (the r469 tuner / r470 xai / r471 explain / r472 molgraph
precedent); the hub re-exports both halves so every caller and the module
``__all__`` keep resolving identically.  This module never imports the
desirability family -- the dependency is one-directional, no cycle.
"""
'''
core_imports = ["from __future__ import annotations", ""]
if "platform" in core_needs:
    core_imports.append("import platform")
if "time" in core_needs:
    core_imports.append("import time")
if core_dataclass:
    dc = ["dataclass"] + (["field"] if "field" in core_needs else [])
    core_imports.append("from dataclasses import " + ", ".join(dc))
typing = [n for n in TYP_CAND if n in core_needs]
if typing:
    core_imports.append("from typing import " + ", ".join(typing))
core_imports += [""]
if "np" in core_needs:
    core_imports.append("import numpy as np")
if "pd" in core_needs:
    core_imports.append("import pandas as pd")
if "scipy" in core_needs:
    core_imports.append("import scipy")
if "matrix_rank" in core_needs:
    core_imports.append("from numpy.linalg import matrix_rank")
if "sps" in core_needs:
    core_imports.append("from scipy import stats as sps")
if "_qr_pivot" in core_needs:
    core_imports.append("from scipy.linalg import qr as _qr_pivot")
CORE.write_text(CORE_DOC + "\n".join(core_imports) + "\n\n\n" +
                "\n".join(CORE_REGION) + "\n")


# ---- write _rsm_desirability.py -------------------------------------------
DESC_DOC = '''"""The rsm desirability half -- the contour grids, the Derringer-Suich
optimiser, the synthetic demo, the registry payload (the r473 split).

The desirability half of :mod:`pharmaml.ml.rsm` -- the two-factor contour
grids with the combined desirability grid, the goal validation, the
individual/combined desirability machinery with the multi-start SLSQP
optimiser (the per-factor sensitivity sweep, the curated Pareto
alternatives, the feasible-region mask), the seeded synthetic 17-run CCD
demo with its known noise-free responses, and the registry payload --
moved VERBATIM when ``rsm`` split along its own ``# 6.5 the contour /
surface grids`` banner (the r469 tuner / r470 xai / r471 explain / r472
molgraph precedent); the hub re-exports both halves so every caller and
the module ``__all__`` keep resolving identically.  The core names
(``FactorSpec``/``build_design``/``model_matrix``/``ResponseSurfaceBundle``
/ the bounds) import from :mod:`pharmaml.ml._rsm_core` -- the single
family-to-core dependency, one-directional (the core never imports this
module), no cycle.
"""
'''
desc_imports = ["from __future__ import annotations", ""]
if desc_dataclass:
    desc_imports.append("from dataclasses import dataclass")
typing = [n for n in TYP_CAND if n in desc_needs]
if typing:
    desc_imports.append("from typing import " + ", ".join(typing))
desc_imports += [""]
if "np" in desc_needs:
    desc_imports.append("import numpy as np")
if "pd" in desc_needs:
    desc_imports.append("import pandas as pd")
if "minimize" in desc_needs:
    desc_imports.append("from scipy.optimize import minimize")
desc_imports += ["", "from pharmaml.ml._rsm_core import ("]
for n in CORE_EXPORT_TO_DESC:
    desc_imports.append(f"    {n},")
desc_imports.append(")")
DESC.write_text(DESC_DOC + "\n".join(desc_imports) + "\n\n\n" +
                "\n".join(DESC_REGION) + "\n")


# ---- rewrite the rsm.py hub ----------------------------------------------
PROV = [
    "",
    "(The r473 split: the core half -- the bounds, the factors, the design",
    "generators, the term registry, the fit machinery, the bundle, the",
    "prediction lane -- now lives in :mod:`pharmaml.ml._rsm_core`, the",
    "desirability half -- the contour grids, the Derringer-Suich optimiser,",
    "the synthetic demo, the registry payload -- in",
    ":mod:`pharmaml.ml._rsm_desirability`; this hub re-exports both so the",
    "public surface above is unchanged, the r469 tuner / r470 xai / r471",
    "explain / r472 molgraph precedent.)",
]
head = orig_lines[:85] + PROV + [orig_lines[85]]   # inside the docstring

CORE_PUB = sorted(n for n in ALL_LIST if n in core_defs)
DESC_PUB = sorted(n for n in ALL_LIST if n in desc_defs)
assert set(CORE_PUB) | set(DESC_PUB) == set(ALL_LIST), (
    sorted(set(ALL_LIST) - set(CORE_PUB) - set(DESC_PUB)))
DESC_PRIV_PROBED = ["_DEMO_COEFS", "_d_value", "_individual_desirability",
                    "_validate_goals"]        # tests/api/test_rsm.py's probes
for p in DESC_PRIV_PROBED:
    assert p in desc_defs, p


def fmt(mod, names, note=""):
    if len(", ".join(names)) + len(mod) + 6 <= 84:
        return [f"from {mod} import {', '.join(names)}{note}"]
    out = [f"from {mod} import ({note}"]
    out += [f"    {n}," for n in names]
    out.append(")")
    return out


hub = list(head)
hub += ["", "from __future__ import annotations", ""]
hub += fmt("pharmaml.ml._rsm_core", CORE_PUB,
           "  # every name rides __all__ -- no F401 fires")
hub += fmt("pharmaml.ml._rsm_desirability",
           DESC_PUB + DESC_PRIV_PROBED,
           "  # noqa: F401 -- the four probed privates; the rest ride __all__")
hub += ["", ""]
hub += ALLBLK
RSM.write_text("\n".join(hub) + "\n")


# ---- evidence: sha-assert verbatim regions ------------------------------
def sha(lines):
    return hashlib.sha256(("\n".join(lines) + "\n").encode()).hexdigest()[:16]


def region_in(hay, needle):
    return ("\n".join(needle) + "\n") in ("\n".join(hay) + "\n")


lc = CORE.read_text().splitlines()
ld = DESC.read_text().splitlines()
lm = RSM.read_text().splitlines()
checks = [
    ("core half verbatim", CORE_REGION, lc),
    ("desirability half verbatim", DESC_REGION, ld),
    ("__all__ verbatim in hub", ALLBLK, lm),
]
ok_all = True
with EV.open("w") as ev:
    ev.write("R473 rsm.py split evidence\norig lines={}\n".format(N))
    ev.write("boundaries: doc_close=86 imports=88-101 all=103-128 "
             "core=130-1172 desc_banner=1175-1177 desc=1175-2037\n")
    ev.write(f"CORE_EXPORT_TO_DESC={CORE_EXPORT_TO_DESC}\n")
    ev.write(f"runtime={RUNTIME_EXPORTS} doctest_only={DOCTEST_ONLY}\n")
    ev.write(f"core_needs={core_needs} desc_needs={desc_needs} "
             f"core_dataclass={core_dataclass} desc_dataclass={desc_dataclass}\n")
    ev.write(f"core_public={len(CORE_PUB)} desc_public={len(DESC_PUB)} "
             f"probed_privates={DESC_PRIV_PROBED}\n")
    for name, needle, hay in checks:
        ok = region_in(hay, needle)
        ok_all = ok_all and ok
        ev.write(f"{name}: {'VERBATIM-OK' if ok else 'FAIL'} sha={sha(needle)}\n")
        print(f"{name}: {'OK' if ok else 'FAIL'}")
    ev.write(f"hub={len(lm)} core={len(lc)} desc={len(ld)} "
             f"__all__={len(ALL_LIST)}\n")
    old_doc = sum(1 for l in orig_lines if l.strip().startswith(">>>"))
    new_doc = (sum(1 for l in lm if l.strip().startswith(">>>"))
               + sum(1 for l in lc if l.strip().startswith(">>>"))
               + sum(1 for l in ld if l.strip().startswith(">>>")))
    ev.write(f"doctest lines old={old_doc} new={new_doc}\n")
    if old_doc != new_doc:
        ok_all = False
        print(f"DOCTEST PARITY FAIL: {old_doc} -> {new_doc}")
print("splitter done, all-verbatim" if ok_all else "SPLITTER FAILED")
sys.exit(0 if ok_all else 1)
