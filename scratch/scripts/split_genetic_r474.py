#!/usr/bin/env python3
"""R474 splitter: generative/genetic.py 2,020 -> hub + _genetic_scaffold + _genetic_optimizer.

House template (r465 catalog / r469 tuner / r470 xai / r471 explain / r472
molgraph / r473 rsm precedent): sha-asserted verbatim region extraction,
__all__-pinned compat surface, caller imports unchanged.  The seam at the
file's own ``class GeneticOptimizer`` boundary (line 573): the scaffold-
preserving mutation machinery (the labelled-Murcko split with its decoration
pool, the scaffold mutation, the adaptive _OperatorBook) moves to
_genetic_scaffold.py with its own two constants; the GeneticOptimizer class
(1,429 lines -- a class is never split across files) and the one-call
run_genetic_optimization wrapper move to _genetic_optimizer.py together with
the _validated_score prelude they alone use, importing the three scaffold
names one-directionally (the scaffold never imports the optimizer).  The hub
re-exports both halves so every caller and the module ``__all__`` (2 names)
keep resolving identically; the privately-probed quartet (_build_decoration_pool
/ _scaffold_mutate / _scaffold_split / _OperatorBook -- tests/test_generative.py's
in-body imports) rides the scaffold re-export with noqa on the OPENING import
line (the r472 lesson).  The optimizer module declares its own _LOG
(get_logger(__name__) -- the r469 engine idiom; the original module-level
_LOG is used only inside the class).
"""
from __future__ import annotations

import ast
import hashlib
import re
import sys
from pathlib import Path

ROOT = Path("/home/z/my-project/pharma-ml-toolkit")
SRC = ROOT / "src" / "pharmaml" / "generative"
GENETIC = SRC / "genetic.py"
SCAFFOLD = SRC / "_genetic_scaffold.py"
OPTIMIZER = SRC / "_genetic_optimizer.py"
EV = Path("/home/z/my-project/scratch/logs/p27_r474_split_evidence.txt")

orig_lines = GENETIC.read_text().splitlines()
N = len(orig_lines)
assert N == 2020, f"expected 2020 lines, got {N}"


def L(n: int) -> str:
    return orig_lines[n - 1]


# ---- pin boundaries by content assertion --------------------------------
assert L(111) == '"""', repr(L(111))
assert L(113) == "from __future__ import annotations"
assert L(115) == "import math"
assert L(146) == "from .topology import ring_topology_mutate"
assert L(148) == '__all__ = ["GeneticOptimizer", "run_genetic_optimization"]'
assert L(150) == "_LOG = get_logger(__name__)"
assert "_DROP_PROBABILITY = 0.25" == L(154), repr(L(154))
assert L(165) == "def _validated_score(objective: Any, smiles: str) -> float:"
assert L(185).startswith("# ---"), repr(L(185))
assert "Scaffold-preserving mutation machinery" in L(186), repr(L(186))
assert L(188).startswith("@lru_cache"), repr(L(188))
assert L(573) == "class GeneticOptimizer:", repr(L(573))
assert L(2004).startswith("def run_genetic_optimization("), repr(L(2004))
assert L(2020).startswith("    return optimizer.optimize("), repr(L(2020))

DOC = orig_lines[:111]                          # module docstring (1-111)
ALLBLK = [orig_lines[147]]                       # __all__ (148)
CONST_REGION = orig_lines[150:164]               # the two constants (151-164)
VALIDATED_REGION = orig_lines[164:183]           # _validated_score (165-183)
SCAFFOLD_REGION = orig_lines[184:570]            # the machinery (185-570)
OPT_REGION = orig_lines[572:2020]                # class + runner (573-2020)

ALL_LIST = ["GeneticOptimizer", "run_genetic_optimization"]


# ---- per-half module-level defs and refs (the r469-r473 helpers) ---------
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


sc_tree = parse_region(CONST_REGION + SCAFFOLD_REGION)
op_tree = parse_region(VALIDATED_REGION + OPT_REGION)
sc_defs = module_names(sc_tree)
op_defs = module_names(op_tree)
sc_refs = refs(sc_tree)
op_refs = refs(op_tree)

# back-dependency must be empty: the scaffold never references the optimizer
back = sorted(r for r in sc_refs if r in op_defs)
assert not back, f"scaffold references optimizer half: {back}"

# ---- doctest-name scan (the resource_bounds precedent) ------------------
IDENT = re.compile(r"[A-Za-z_][A-Za-z0-9_]*")


def doctest_names(lines):
    names = set()
    for l in lines:
        s = l.lstrip()
        if s.startswith(">>>") or s.startswith("..."):
            names.update(IDENT.findall(s))
    return names


sc_doc_names = doctest_names(CONST_REGION + SCAFFOLD_REGION)
op_doc_names = doctest_names(VALIDATED_REGION + OPT_REGION)
sc_doc_op = sorted(n for n in sc_doc_names if n in op_defs)
op_doc_sc = sorted(n for n in op_doc_names if n in sc_defs)
assert not sc_doc_op, f"scaffold doctests reference optimizer names: {sc_doc_op}"

# scaffold names the optimizer half needs at module level (runtime refs)
RUNTIME_EXPORTS = sorted(set(op_refs) & sc_defs)
DOCTEST_ONLY = sorted(set(op_doc_sc) - set(RUNTIME_EXPORTS))
SC_EXPORT_TO_OPT = RUNTIME_EXPORTS + DOCTEST_ONLY

# ---- import needs per half ----------------------------------------------
STD_CAND = ["math", "os", "random", "sys", "time"]
COLL_CAND = ["deque", "AnyCallable", "Mapping", "Sequence"]
FUNC_CAND = ["lru_cache", "Path"]
TYP_CAND = ["Any"]
SELFIES_CAND = ["selfies_available", "selfies_to_smiles", "selfies_tokens",
                "semantic_robust_alphabet"]
PHARMA_CAND = ["DataValidationError", "get_logger", "canonical_smiles",
               "require_rdkit", "smiles_alphabet", "bioisostere_mutate",
               "DEFAULT_CORPUS", "GenerationResult", "GEOMETRY_ORDER",
               "_checked_min_heavy_atoms", "_scaffold_hop_core",
               "scaffold_hop_crossover", "ring_topology_mutate"]
sc_needs = [n for n in STD_CAND + COLL_CAND + FUNC_CAND + TYP_CAND
            + SELFIES_CAND + PHARMA_CAND if n in sc_refs]
op_needs = [n for n in STD_CAND + COLL_CAND + FUNC_CAND + TYP_CAND
            + SELFIES_CAND + PHARMA_CAND if n in op_refs]
assert "get_logger" not in sc_needs, "scaffold grew a get_logger use"
assert "require_rdkit" not in op_needs, "optimizer grew a require_rdkit use"


# ---- write _genetic_scaffold.py ------------------------------------------
SC_DOC = '''"""The genetic scaffold machinery -- the labelled-Murcko split, the
scaffold mutation, the adaptive operator book (the r474 split).

The scaffold half of :mod:`pharmaml.generative.genetic` -- the cached
``_scaffold_split`` (a SMILES parsed into its labelled Murcko core +
decoration fragments), the dummy-label stripping, the corpus-backed
decoration pool, the scaffold-preserving mutation with its drop
probability, and the ``_OperatorBook`` adaptive operator selection with
its starvation-floor margin -- moved VERBATIM when ``genetic`` split
along the ``class GeneticOptimizer`` boundary (the r469 tuner / r470 xai
/ r471 explain / r472 molgraph / r473 rsm precedent); the hub re-exports
both halves so every caller and the module ``__all__`` keep resolving
identically.  This module never imports the optimizer -- the dependency
is one-directional, no cycle.
"""
'''
sc_imports = ["from __future__ import annotations", ""]
for n in ("math", "os", "random", "sys", "time"):
    if n in sc_needs:
        sc_imports.append(f"import {n}")
if "deque" in sc_needs:
    sc_imports.append("from collections import deque")
abc = [n for n in ("AnyCallable", "Mapping", "Sequence") if n in sc_needs]
if abc:
    aliased = ["Callable as AnyCallable" if n == "AnyCallable" else n for n in abc]
    sc_imports.append("from collections.abc import " + ", ".join(aliased))
for n in ("lru_cache",):
    if n in sc_needs:
        sc_imports.append("from functools import lru_cache")
if "Path" in sc_needs:
    sc_imports.append("from pathlib import Path")
if "Any" in sc_needs:
    sc_imports.append("from typing import Any")
sc_imports += [""]
if SELFIES_CAND and any(n in sc_needs for n in SELFIES_CAND):
    names = [n for n in SELFIES_CAND if n in sc_needs]
    sc_imports.append("from pharmaml.chem.selfies_codec import (")
    sc_imports += [f"    {n}," for n in names]
    sc_imports.append(")")
ph = [n for n in ("DataValidationError", "get_logger") if n in sc_needs]
if "DataValidationError" in ph:
    sc_imports.append("from pharmaml.exceptions import DataValidationError")
if "get_logger" in ph:
    sc_imports.append("from pharmaml.logger import get_logger")
if ph:
    sc_imports += [""]
utils = [n for n in ("canonical_smiles", "require_rdkit", "smiles_alphabet")
         if n in sc_needs]
if utils:
    sc_imports.append("from pharmaml.generative._utils import " + ", ".join(utils))
for mod, names in (
    ("bioisostere", ["bioisostere_mutate"]),
    ("corpus", ["DEFAULT_CORPUS"]),
    ("result", ["GenerationResult"]),
):
    got = [n for n in names if n in sc_needs]
    if got:
        sc_imports.append(f"from pharmaml.generative.{mod} import " + ", ".join(got))
if any(n in sc_needs for n in ("GEOMETRY_ORDER", "_checked_min_heavy_atoms",
                               "_scaffold_hop_core", "scaffold_hop_crossover")):
    sc_imports.append("from pharmaml.generative.scaffold_hop import (")
    for n in ("GEOMETRY_ORDER", "_checked_min_heavy_atoms", "_scaffold_hop_core",
              "scaffold_hop_crossover"):
        if n in sc_needs:
            sc_imports.append(f"    {n},")
    sc_imports.append(")")
if "ring_topology_mutate" in sc_needs:
    sc_imports.append("from pharmaml.generative.topology import ring_topology_mutate")
SCAFFOLD.write_text(SC_DOC + "\n".join(sc_imports) + "\n\n\n" +
                    "\n".join(CONST_REGION) + "\n\n\n" +
                    "\n".join(SCAFFOLD_REGION) + "\n")


# ---- write _genetic_optimizer.py -----------------------------------------
OP_DOC = '''"""The genetic optimizer -- the tournament-selection GA class and the
one-call wrapper (the r474 split).

The optimizer half of :mod:`pharmaml.generative.genetic` -- the
``_validated_score`` objective contract (scores coerced into [0, 1],
the typed non-numeric refusal), the 1,429-line ``GeneticOptimizer``
class itself (tournament selection over canonical SMILES, the
representation switch between the SMILES grammar and the SELFIES
genome, the resumable generation loop with its checkpointing and
operator statistics, the lead-optimisation / scaffold-hop /
adaptive-operator modes), and the ``run_genetic_optimization``
one-call wrapper -- moved VERBATIM when ``genetic`` split along the
``class GeneticOptimizer`` boundary (the r469 tuner / r470 xai / r471
explain / r472 molgraph / r473 rsm precedent); the hub re-exports both
halves so every caller and the module ``__all__`` keep resolving
identically.  The three scaffold names (``_scaffold_mutate`` /
``_OperatorBook`` / ``_build_decoration_pool``) import from
:mod:`pharmaml.generative._genetic_scaffold` -- the single
optimizer-to-scaffold dependency, one-directional (the scaffold never
imports this module), no cycle.  This module carries its own ``_LOG``
(the r469 engine idiom -- the original module-level logger is used
only inside the class).
"""
'''
op_imports = ["from __future__ import annotations", ""]
for n in ("math", "os", "random", "sys", "time"):
    if n in op_needs:
        op_imports.append(f"import {n}")
if "deque" in op_needs:
    op_imports.append("from collections import deque")
abc = [n for n in ("AnyCallable", "Mapping", "Sequence") if n in op_needs]
if abc:
    aliased = ["Callable as AnyCallable" if n == "AnyCallable" else n for n in abc]
    op_imports.append("from collections.abc import " + ", ".join(aliased))
if "lru_cache" in op_needs:
    op_imports.append("from functools import lru_cache")
if "Path" in op_needs:
    op_imports.append("from pathlib import Path")
if "Any" in op_needs:
    op_imports.append("from typing import Any")
op_imports += [""]
names = [n for n in SELFIES_CAND if n in op_needs]
if names:
    op_imports.append("from pharmaml.chem.selfies_codec import (")
    op_imports += [f"    {n}," for n in names]
    op_imports.append(")")
if "DataValidationError" in op_needs:
    op_imports.append("from pharmaml.exceptions import DataValidationError")
# the optimizer module's own _LOG (the r469 engine idiom -- the header line
# below references get_logger OUTSIDE the verbatim region, so the import
# rides unconditionally, never via the AST-computed op_needs)
op_imports.append("from pharmaml.logger import get_logger")
op_imports += [""]
utils = [n for n in ("canonical_smiles", "require_rdkit", "smiles_alphabet")
         if n in op_needs]
if utils:
    op_imports.append("from pharmaml.generative._utils import " + ", ".join(utils))
for mod, names2 in (
    ("bioisostere", ["bioisostere_mutate"]),
    ("corpus", ["DEFAULT_CORPUS"]),
    ("result", ["GenerationResult"]),
):
    got = [n for n in names2 if n in op_needs]
    if got:
        op_imports.append(f"from pharmaml.generative.{mod} import " + ", ".join(got))
if any(n in op_needs for n in ("GEOMETRY_ORDER", "_checked_min_heavy_atoms",
                               "_scaffold_hop_core", "scaffold_hop_crossover")):
    op_imports.append("from pharmaml.generative.scaffold_hop import (")
    for n in ("GEOMETRY_ORDER", "_checked_min_heavy_atoms", "_scaffold_hop_core",
              "scaffold_hop_crossover"):
        if n in op_needs:
            op_imports.append(f"    {n},")
    op_imports.append(")")
if "ring_topology_mutate" in op_needs:
    op_imports.append("from pharmaml.generative.topology import ring_topology_mutate")
op_imports += ["", "from pharmaml.generative._genetic_scaffold import ("]
for n in SC_EXPORT_TO_OPT:
    op_imports.append(f"    {n},")
op_imports.append(")")
op_imports += ["", "_LOG = get_logger(__name__)", ""]
OPTIMIZER.write_text(OP_DOC + "\n".join(op_imports) + "\n\n" +
                     "\n".join(VALIDATED_REGION) + "\n\n\n" +
                     "\n".join(OPT_REGION) + "\n")


# ---- rewrite the genetic.py hub ------------------------------------------
PROV = [
    "",
    "(The r474 split: the scaffold half -- the labelled-Murcko split, the",
    "decoration pool, the scaffold mutation, the adaptive operator book --",
    "now lives in :mod:`pharmaml.generative._genetic_scaffold`, the",
    "optimizer half -- _validated_score, the GeneticOptimizer class, the",
    "one-call wrapper -- in :mod:`pharmaml.generative._genetic_optimizer`;",
    "this hub re-exports both so the public surface above is unchanged,",
    "the r469 tuner / r470 xai / r471 explain / r472 molgraph / r473 rsm",
    "precedent.)",
]
head = orig_lines[:110] + PROV + [orig_lines[110]]   # inside the docstring

OP_PUB = sorted(n for n in ALL_LIST if n in op_defs)
SC_PUB = sorted(n for n in ALL_LIST if n in sc_defs)
assert set(OP_PUB) | set(SC_PUB) == set(ALL_LIST)
SC_PRIV_PROBED = ["_OperatorBook", "_build_decoration_pool",
                  "_scaffold_mutate", "_scaffold_split"]
for p in SC_PRIV_PROBED:
    assert p in sc_defs, p


def fmt(mod, names, note=""):
    if len(", ".join(names)) + len(mod) + 6 <= 84:
        return [f"from {mod} import {', '.join(names)}{note}"]
    out = [f"from {mod} import ({note}"]
    out += [f"    {n}," for n in names]
    out.append(")")
    return out


hub = list(head)
hub += ["", "from __future__ import annotations", ""]
hub += fmt("pharmaml.generative._genetic_optimizer", OP_PUB,
           "  # every name rides __all__ -- no F401 fires")
hub += fmt("pharmaml.generative._genetic_scaffold",
           SC_PUB + SC_PRIV_PROBED,
           "  # noqa: F401 -- the four probed privates (tests/test_generative.py)")
hub += ["", ""]
hub += ALLBLK
GENETIC.write_text("\n".join(hub) + "\n")


# ---- evidence: sha-assert verbatim regions ------------------------------
def sha(lines):
    return hashlib.sha256(("\n".join(lines) + "\n").encode()).hexdigest()[:16]


def region_in(hay, needle):
    return ("\n".join(needle) + "\n") in ("\n".join(hay) + "\n")


ls = SCAFFOLD.read_text().splitlines()
lo = OPTIMIZER.read_text().splitlines()
lg = GENETIC.read_text().splitlines()
checks = [
    ("constants block verbatim", CONST_REGION, ls),
    ("scaffold machinery verbatim", SCAFFOLD_REGION, ls),
    ("_validated_score verbatim", VALIDATED_REGION, lo),
    ("optimizer class + runner verbatim", OPT_REGION, lo),
    ("__all__ verbatim in hub", ALLBLK, lg),
]
ok_all = True
with EV.open("w") as ev:
    ev.write("R474 genetic.py split evidence\norig lines={}\n".format(N))
    ev.write("boundaries: doc_close=111 imports=113-146 all=148 log=150 "
             "constants=151-164 validated=165-183 scaffold=185-570 "
             "class=573-2002 runner=2004-2020\n")
    ev.write(f"SC_EXPORT_TO_OPT={SC_EXPORT_TO_OPT}\n")
    ev.write(f"runtime={RUNTIME_EXPORTS} doctest_only={DOCTEST_ONLY}\n")
    ev.write(f"sc_needs={sc_needs}\nop_needs={op_needs}\n")
    ev.write(f"opt_public={len(OP_PUB)} scaffold_public={len(SC_PUB)} "
             f"probed_privates={SC_PRIV_PROBED}\n")
    for name, needle, hay in checks:
        ok = region_in(hay, needle)
        ok_all = ok_all and ok
        ev.write(f"{name}: {'VERBATIM-OK' if ok else 'FAIL'} sha={sha(needle)}\n")
        print(f"{name}: {'OK' if ok else 'FAIL'}")
    ev.write(f"hub={len(lg)} scaffold={len(ls)} optimizer={len(lo)} "
             f"__all__={len(ALL_LIST)}\n")
    old_doc = sum(1 for l in orig_lines if l.strip().startswith(">>>"))
    new_doc = (sum(1 for l in lg if l.strip().startswith(">>>"))
               + sum(1 for l in ls if l.strip().startswith(">>>"))
               + sum(1 for l in lo if l.strip().startswith(">>>")))
    ev.write(f"doctest lines old={old_doc} new={new_doc}\n")
    if old_doc != new_doc:
        ok_all = False
        print(f"DOCTEST PARITY FAIL: {old_doc} -> {new_doc}")
print("splitter done, all-verbatim" if ok_all else "SPLITTER FAILED")
sys.exit(0 if ok_all else 1)
