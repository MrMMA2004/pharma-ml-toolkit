#!/usr/bin/env python3
"""R472 splitter: chem/molgraph.py 2,180 -> hub + _molgraph_core + _molgraph_descriptors.

House template (r465 catalog / r469 tuner / r470 xai / r471 explain
precedent): sha-asserted verbatim region extraction, __all__-pinned compat
surface, caller imports unchanged.  The seam at the file's own
``# Descriptors`` banner (line 1082): the core half (the element data,
MolAtom/MolBond/Molecule, the SMILES parser, aromaticity, the ring
perception) moves to _molgraph_core.py; the descriptors half (molecular
formula through molecule_profile: descriptors, fingerprints, substructure
queries, canonical SMILES, 2D coordinates, the mol block / SDF text) moves
to _molgraph_descriptors.py, importing the core names one-directionally
(the core never imports the family).  The hub re-exports BOTH halves so
every caller and the module ``__all__`` keep resolving identically; the
privately-probed ``_valence_for`` (ml/mpnn.py's in-body import) rides the
core re-export with noqa.
"""
from __future__ import annotations

import ast
import hashlib
import re
import sys
from pathlib import Path

ROOT = Path("/home/z/my-project/pharma-ml-toolkit")
SRC = ROOT / "src" / "pharmaml" / "chem"
MOLGRAPH = SRC / "molgraph.py"
CORE = SRC / "_molgraph_core.py"
DESC = SRC / "_molgraph_descriptors.py"
EV = Path("/home/z/my-project/scratch/logs/p27_r472_split_evidence.txt")

orig_lines = MOLGRAPH.read_text().splitlines()
N = len(orig_lines)
assert N == 2180, f"expected 2180 lines, got {N}"


def L(n: int) -> str:
    return orig_lines[n - 1]


# ---- pin boundaries by content assertion --------------------------------
assert L(180) == '"""', repr(L(180))
assert L(182) == "from __future__ import annotations"
assert L(184) == "import hashlib"
assert L(190) == "import numpy as np"
assert L(192) == "from pharmaml.exceptions import DataValidationError"
assert L(194) == "__all__ = ["
assert L(219) == "]"
assert L(222).startswith("# ---"), repr(L(222))
assert "Element data" in L(223), repr(L(223))
assert L(224).startswith("# ---"), repr(L(224))
assert L(1079).startswith("            return path"), repr(L(1079))
assert L(1082).startswith("# ---"), repr(L(1082))
assert "Descriptors" in L(1083), repr(L(1083))
assert L(1084).startswith("# ---"), repr(L(1084))

DOC = orig_lines[:180]                          # module docstring (1-180)
ALLBLK = orig_lines[193:219]                    # __all__ (194-219)
CORE_REGION = orig_lines[221:1079]              # core half (222-1079)
DESC_REGION = orig_lines[1081:2180]             # descriptors half (1082-2180)

ALL_LIST = [l.strip().strip('",') for l in ALLBLK
            if l.strip().startswith('"')]
assert len(ALL_LIST) == 24, ALL_LIST


# ---- per-half module-level defs and refs (the r469-r471 helpers) --------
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

# back-dependency must be empty: the core never references the descriptors
back = sorted(r for r in core_refs if r in desc_defs)
assert not back, f"core references descriptors half: {back}"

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
assert not core_doc_desc, f"core doctests reference descriptor names: {core_doc_desc}"

# core names the descriptors half needs at module level (runtime refs)
RUNTIME_EXPORTS = sorted(set(desc_refs) & core_defs)
DOCTEST_ONLY = sorted(set(desc_doc_core) - set(RUNTIME_EXPORTS))
CORE_EXPORT_TO_DESC = RUNTIME_EXPORTS + DOCTEST_ONLY

# ---- import needs per half ----------------------------------------------
STD_CAND = ["math", "hashlib"]
COLL_CAND = ["deque"]
ABC_CAND = ["Callable", "Iterable", "Mapping", "Sequence"]
TYP_CAND = ["Any"]
THIRD_CAND = ["np"]
PHARMA_CAND = ["DataValidationError"]
core_needs = [n for n in STD_CAND + COLL_CAND + ABC_CAND + TYP_CAND
              + THIRD_CAND + PHARMA_CAND if n in core_refs]
desc_needs = [n for n in STD_CAND + COLL_CAND + ABC_CAND + TYP_CAND
              + THIRD_CAND + PHARMA_CAND if n in desc_refs]
core_dataclass = "dataclass" in core_refs
desc_dataclass = "dataclass" in desc_refs


# ---- write _molgraph_core.py --------------------------------------------
CORE_DOC = '''"""The molgraph core -- element data, the graph classes, the SMILES
parser, the ring perception (the r472 split).

The core half of :mod:`pharmaml.chem.molgraph` -- ``ElementInfo`` with the
``ELEMENTS`` table, ``MolAtom``/``MolBond``/``Molecule``, the bracket-atom
SMILES parser with aromaticity finalisation and kekulisation, the valence
model and the ring perception -- moved VERBATIM when ``molgraph`` split
along its own ``# Descriptors`` banner (the r469 tuner / r470 xai / r471
explain precedent); the hub re-exports both halves so every caller and the
module ``__all__`` keep resolving identically.  This module never imports
the descriptors family -- the dependency is one-directional, no cycle.
"""
'''
core_imports = ["from __future__ import annotations", ""]
if "hashlib" in core_needs:
    core_imports.append("import hashlib")
if "math" in core_needs:
    core_imports.append("import math")
if "deque" in core_needs:
    core_imports.append("from collections import deque")
abc = [n for n in ABC_CAND if n in core_needs]
if abc:
    core_imports.append("from collections.abc import " + ", ".join(abc))
if core_dataclass:
    core_imports.append("from dataclasses import dataclass, field")
if "Any" in core_needs:
    core_imports.append("from typing import Any")
core_imports += [""]
if "np" in core_needs:
    core_imports.append("import numpy as np")
if "DataValidationError" in core_needs:
    core_imports.append("from pharmaml.exceptions import DataValidationError")
CORE.write_text(CORE_DOC + "\n".join(core_imports) + "\n\n\n" +
                "\n".join(CORE_REGION) + "\n")


# ---- write _molgraph_descriptors.py -------------------------------------
DESC_DOC = '''"""The molgraph descriptors -- formulae, fingerprints, canonical SMILES,
2D coordinates, the mol block (the r472 split).

The descriptors half of :mod:`pharmaml.chem.molgraph` -- the Hill-order
formula, the average molecular weight, the CSP3 fraction, the rotatable
bonds, the Lipinski profile, the TPSA table, the Morgan fingerprints with
their environments, the substructure queries, the canonical SMILES
canonicalisation, the 2D coordinate generator, the mol block / SDF text
and the ``molecule_profile`` aggregate -- moved VERBATIM when ``molgraph``
split along its own ``# Descriptors`` banner (the r469 tuner / r470 xai /
r471 explain precedent); the hub re-exports both halves so every caller
and the module ``__all__`` keep resolving identically.  The core names
(``Molecule``/``ELEMENTS``/``implicit_hydrogens``/...) import from
:mod:`pharmaml.chem._molgraph_core` -- the single family-to-core
dependency, one-directional (the core never imports this module), no
cycle.
"""
'''
desc_imports = ["from __future__ import annotations", ""]
if "hashlib" in desc_needs:
    desc_imports.append("import hashlib")
if "math" in desc_needs:
    desc_imports.append("import math")
if "deque" in desc_needs:
    desc_imports.append("from collections import deque")
abc = [n for n in ABC_CAND if n in desc_needs]
if abc:
    desc_imports.append("from collections.abc import " + ", ".join(abc))
if desc_dataclass:
    desc_imports.append("from dataclasses import dataclass")
if "Any" in desc_needs:
    desc_imports.append("from typing import Any")
desc_imports += [""]
if "np" in desc_needs:
    desc_imports.append("import numpy as np")
if "DataValidationError" in desc_needs:
    desc_imports.append("from pharmaml.exceptions import DataValidationError")
desc_imports += ["", "from pharmaml.chem._molgraph_core import ("]
for n in CORE_EXPORT_TO_DESC:
    desc_imports.append(f"    {n},")
desc_imports.append(")")
DESC.write_text(DESC_DOC + "\n".join(desc_imports) + "\n\n\n" +
                "\n".join(DESC_REGION) + "\n")


# ---- rewrite the molgraph.py hub ----------------------------------------
PROV = [
    "",
    "(The r472 split: the core half -- the element data, the graph classes,",
    "the SMILES parser, the ring perception -- now lives in",
    ":mod:`pharmaml.chem._molgraph_core`, the descriptors half -- formulae",
    "through fingerprints, the substructure queries, canonical SMILES,",
    "the 2D coordinates, the mol block -- in",
    ":mod:`pharmaml.chem._molgraph_descriptors`; this hub re-exports both",
    "so the public surface above is unchanged, the r469 tuner / r470 xai /",
    "r471 explain precedent.)",
]
head = orig_lines[:179] + PROV + [orig_lines[179]]   # inside the docstring

CORE_PUB = sorted(n for n in ALL_LIST if n in core_defs)
DESC_PUB = sorted(n for n in ALL_LIST if n in desc_defs)
assert set(CORE_PUB) | set(DESC_PUB) == set(ALL_LIST)
CORE_PRIV_PROBED = ["_valence_for"]                  # ml/mpnn.py's in-body probe
for p in CORE_PRIV_PROBED:
    assert p in core_defs, p


def fmt(mod, names, note=""):
    if len(", ".join(names)) + len(mod) + 6 <= 84:
        return [f"from {mod} import {', '.join(names)}{note}"]
    out = [f"from {mod} import ("]
    out += [f"    {n}," for n in names]
    out.append(")" + note)
    return out


hub = list(head)
hub += ["", "from __future__ import annotations", ""]
hub += fmt("pharmaml.chem._molgraph_core",
           sorted(CORE_PUB + CORE_PRIV_PROBED),
           "  # noqa: F401 -- pure re-export; _valence_for privately probed (ml/mpnn)")
hub += fmt("pharmaml.chem._molgraph_descriptors", DESC_PUB,
           "  # noqa: F401 -- pure re-export (the r469-r471 precedent)")
hub += ["", ""]
hub += ALLBLK
MOLGRAPH.write_text("\n".join(hub) + "\n")


# ---- evidence: sha-assert verbatim regions ------------------------------
def sha(lines):
    return hashlib.sha256(("\n".join(lines) + "\n").encode()).hexdigest()[:16]


def region_in(hay, needle):
    return ("\n".join(needle) + "\n") in ("\n".join(hay) + "\n")


lc = CORE.read_text().splitlines()
ld = DESC.read_text().splitlines()
lm = MOLGRAPH.read_text().splitlines()
checks = [
    ("core half verbatim", CORE_REGION, lc),
    ("descriptors half verbatim", DESC_REGION, ld),
    ("__all__ verbatim in hub", ALLBLK, lm),
]
ok_all = True
with EV.open("w") as ev:
    ev.write("R472 molgraph.py split evidence\norig lines={}\n".format(N))
    ev.write("boundaries: doc_close=180 imports=182-192 all=194-219 "
             "core=222-1079 desc_banner=1082-1084 desc=1082-2180\n")
    ev.write(f"CORE_EXPORT_TO_DESC={CORE_EXPORT_TO_DESC}\n")
    ev.write(f"runtime={RUNTIME_EXPORTS} doctest_only={DOCTEST_ONLY}\n")
    ev.write(f"core_needs={core_needs} desc_needs={desc_needs} "
             f"core_dataclass={core_dataclass} desc_dataclass={desc_dataclass}\n")
    ev.write(f"core_public={len(CORE_PUB)} desc_public={len(DESC_PUB)} "
             f"probed_privates={CORE_PRIV_PROBED}\n")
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
