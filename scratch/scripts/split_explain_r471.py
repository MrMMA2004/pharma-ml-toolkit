#!/usr/bin/env python3
"""R471 splitter: ml/explain.py 2,285 -> hub + _explain_offline.

House template (r465 catalog / r468 features / r469 tuner / r470 xai
precedent): sha-asserted verbatim region extraction, __all__-pinned compat
surface (BOTH blocks -- the gated `__all__ = [...]` and the trailing
`__all__ += [...]`), caller imports unchanged.  The seam at the Round-187
banner (line 880): the gated half (the shap-package-gated family --
ShapSummary/shap_summary, ShapInteractions/shap_interactions,
GroupDifference/group_difference) stays in the hub with the constants; the
offline half (the pure-numpy shap-repo explainer ports from _PathFeature
to tree_shap_vs_kernel) moves VERBATIM to _explain_offline.py, defining
its own _LOG (the r469 engine idiom).  The ONE cross-dependency
(``ShapSummary`` constructed at three runtime sites) is trued by THREE
in-body lazy seams (the r468 cli_commands_ml precedent -- never a
module-level hub back-import) + a TYPE_CHECKING block for the
annotation-only uses (the r468 feature_select precedent).
"""
from __future__ import annotations

import ast
import hashlib
import re
import sys
from pathlib import Path

ROOT = Path("/home/z/my-project/pharma-ml-toolkit")
SRC = ROOT / "src" / "pharmaml" / "ml"
EXPLAIN = SRC / "explain.py"
OFFLINE = SRC / "_explain_offline.py"
EV = Path("/home/z/my-project/scratch/logs/p27_r471_split_evidence.txt")

orig_lines = EXPLAIN.read_text().splitlines()
N = len(orig_lines)
assert N == 2285, f"expected 2285 lines, got {N}"


def L(n: int) -> str:
    return orig_lines[n - 1]


# ---- pin boundaries by content assertion --------------------------------
assert L(63) == '"""', repr(L(63))
assert L(65) == "from __future__ import annotations"
assert L(67) == "from dataclasses import dataclass"
assert L(70) == "import numpy as np"
assert L(73) == "from pharmaml.exceptions import ModelError"
assert L(76) == "_LOG = get_logger(__name__)"
assert L(80) == 'SHAP_REQUIREMENT = "shap"'
assert L(81) == 'SHAP_EXTRA = "explain"'
assert L(84).startswith("@dataclass"), repr(L(84))
assert L(85).startswith("class ShapSummary:"), repr(L(85))
assert L(869) == "__all__ = ["
assert L(878) == "]"
assert L(880).startswith("# ---"), repr(L(880))
assert "Round 187" in L(881), repr(L(881))
assert L(902).startswith("# ---"), repr(L(902))
assert L(905).startswith("@dataclass"), repr(L(905))
assert L(906).startswith("class _PathFeature"), repr(L(906))
assert L(2274).startswith("    return "), repr(L(2274))
assert L(2277) == "__all__ += ["
assert L(2285) == "]"

DOC = orig_lines[:63]                            # module docstring (1-63)
GATED = orig_lines[83:866]                       # gated family (84-866)
ALLBLK1 = orig_lines[868:878]                    # __all__ = [...] (869-878)
OFFLINE_REGION = list(orig_lines[879:2274])      # banner + offline family (880-2274)
ALLBLK2 = orig_lines[2276:2285]                  # __all__ += [...] (2277-2285)

ALL1 = [l.strip().strip('",') for l in ALLBLK1
        if l.strip().startswith('"')]
ALL2 = [l.strip().strip('",') for l in ALLBLK2
        if l.strip().startswith('"')]
assert len(ALL1) == 8, ALL1
assert len(ALL2) == 7, ALL2


# ---- per-half module-level defs and refs (the r469/r470 helpers) --------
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


gated_tree = parse_region(OFFLINE_REGION and GATED)
offline_tree = parse_region(OFFLINE_REGION)
gated_defs = module_names(gated_tree)
offline_defs = module_names(offline_tree)
gated_refs = refs(gated_tree)
offline_refs = refs(offline_tree)

# back-dependency must be empty: the gated half never references offline
back = sorted(r for r in gated_refs if r in offline_defs)
assert not back, f"gated half references offline half: {back}"

# cross-refs the offline half would need from the gated side
cross = sorted(set(offline_refs) & gated_defs)
assert cross == ["ShapSummary"], f"unexpected cross refs: {cross}"

# ---- doctest-name scan (the resource_bounds precedent) ------------------
IDENT = re.compile(r"[A-Za-z_][A-Za-z0-9_]*")


def doctest_names(lines):
    names = set()
    for l in lines:
        s = l.lstrip()
        if s.startswith(">>>") or s.startswith("..."):
            names.update(IDENT.findall(s))
    return names


gated_doc_names = doctest_names(GATED)
offline_doc_names = doctest_names(OFFLINE_REGION)
gated_doc_offline = sorted(n for n in gated_doc_names if n in offline_defs)
offline_doc_gated = sorted(n for n in offline_doc_names if n in gated_defs)
assert not gated_doc_offline, f"gated doctests reference offline names: {gated_doc_offline}"
assert not offline_doc_gated, f"offline doctests reference gated names: {offline_doc_gated}"

# ---- the trued seams: three in-body lazy imports at the constructor sites
SEAM = [
    "    # the r471 trued seam (the cli_commands_ml lazy-import precedent):",
    "    # the single family->hub runtime dependency, at the record construction.",
    "    from pharmaml.ml.explain import ShapSummary",
]
ORIG_OFFLINE = list(OFFLINE_REGION)                 # pristine, pre-seam
_ctor_idx = [i for i, l in enumerate(OFFLINE_REGION)
             if l == "    return ShapSummary("]
assert len(_ctor_idx) == 3, _ctor_idx
for i in reversed(_ctor_idx):
    OFFLINE_REGION[i:i] = SEAM

# ---- import needs per half ----------------------------------------------
STD_CAND = ["math"]
ABC_CAND = ["Callable", "Iterable", "Mapping", "Sequence"]
TYP_CAND = ["Any"]
THIRD_CAND = ["np", "pd"]
PHARMA_CAND = ["ModelError", "get_logger"]
gated_needs = [n for n in STD_CAND + ABC_CAND + TYP_CAND + THIRD_CAND
               + PHARMA_CAND if n in gated_refs]
offline_needs = [n for n in STD_CAND + ABC_CAND + TYP_CAND + THIRD_CAND
                 + PHARMA_CAND if n in offline_refs]
assert "_LOG" in offline_refs, "offline half uses _LOG, so it defines its own"
assert "dataclass" in gated_refs and "dataclass" in offline_refs


# ---- write _explain_offline.py -----------------------------------------
OFFLINE_DOC = '''"""The offline SHAP explainer family (the r471 split).

The Round-187 half of :mod:`pharmaml.ml.explain` -- the SHAP repository's
explainer algorithms ported as PURE numpy (the algorithms, not the
numba/C plumbing): the exact path-dependent TreeSHAP (the PathElement
record, the polynomial extend_path push, the hot/cold unwind_path
bookkeeping), the interventional linear SHAP with the
correlation-transform, the antithetic permutation sampling, the
all-coalitions exact sweep, the identity/logit link pair, and the
honesty check against the kernel-style coalition regression -- moved
VERBATIM when ``explain`` split along its gated/offline seam (the
r468 features / r469 tuner / r470 xai precedent); the hub re-exports
the public surface (the trailing ``__all__ += [...]`` block) so every
caller keeps resolving identically.  Pure numpy + the fitted sklearn
estimator -- no shap import anywhere; errors reuse the package's typed
:class:`~pharmaml.exceptions.ModelError`; the module's own ``_LOG``
follows the r469 engine idiom.

Three seams were trued openly (the ``cli_commands_ml`` lazy-import
precedent): ``linear_shap`` / ``permutation_shap`` / ``exact_shap``
lazily import ``ShapSummary`` from the hub at their construction sites
-- the single family-to-hub runtime dependency; the annotation-only
``ShapSummary`` uses ride ``TYPE_CHECKING`` (the feature_select
precedent) so no import cycle exists.
"""
'''
offline_imports = ["from __future__ import annotations", ""]
if "math" in offline_needs:
    offline_imports.append("import math")
abc = [n for n in ABC_CAND if n in offline_needs]
if abc:
    offline_imports.append("from collections.abc import " + ", ".join(abc))
offline_imports.append("from dataclasses import dataclass")
if "Any" in offline_needs:
    offline_imports.append("from typing import Any")
offline_imports.append("from typing import TYPE_CHECKING")
offline_imports += [""]
if "np" in offline_needs:
    offline_imports.append("import numpy as np")
if "pd" in offline_needs:
    offline_imports.append("import pandas as pd")
if "ModelError" in offline_needs:
    offline_imports.append("from pharmaml.exceptions import ModelError")
offline_imports.append("from pharmaml.logger import get_logger")
offline_imports += ["", "_LOG = get_logger(__name__)", "",
                    "if TYPE_CHECKING:  # the r468 feature_select precedent -- annotation-only",
                    "    from pharmaml.ml.explain import ShapSummary"]
OFFLINE.write_text(OFFLINE_DOC + "\n".join(offline_imports) + "\n\n\n" +
                   "\n".join(OFFLINE_REGION) + "\n")


# ---- rewrite the explain.py hub -----------------------------------------
PROV = [
    "",
    "(The r471 split: the offline half -- the Round-187 pure-numpy SHAP",
    "explainer ports, TreeSHAP through tree_shap_vs_kernel -- now lives in",
    ":mod:`pharmaml.ml._explain_offline`; this hub keeps the shap-gated",
    "family above and re-exports the offline surface so both ``__all__``",
    "blocks keep resolving identically, the r469 tuner / r470 xai",
    "precedent.)",
]
head = orig_lines[:62] + PROV + [orig_lines[62]]   # PROV inside the docstring

OFFLINE_PUB = sorted(ALL2)                          # the 7 re-exported names
assert set(OFFLINE_PUB) <= offline_defs, OFFLINE_PUB


def fmt(mod, names, note=""):
    if len(", ".join(names)) + len(mod) + 6 <= 84:
        return [f"from {mod} import {', '.join(names)}{note}"]
    out = [f"from {mod} import ("]
    out += [f"    {n}," for n in names]
    out.append(")" + note)
    return out


hub = list(head)
hub += ["", "from __future__ import annotations", ""]
hub += ["from dataclasses import dataclass"]
hub += ["from typing import Any", ""]
hub += ["import numpy as np", "import pandas as pd", ""]
hub += ["from pharmaml.exceptions import ModelError"]
hub += ["from pharmaml.logger import get_logger"]
hub += fmt("pharmaml.ml._explain_offline", OFFLINE_PUB,
           "  # noqa: F401 -- pure re-export (the r469/r470 precedent)")
hub += ["", "_LOG = get_logger(__name__)", "",
        "#: The optional dependency this module gates on, and the extra that",
        "#: installs it (mirrors ml/models.py's ``_REQUIREMENT_EXTRAS`` table).",
        'SHAP_REQUIREMENT = "shap"', 'SHAP_EXTRA = "explain"']
hub += ["", ""]
hub += GATED
hub += ["", ""]
hub += ALLBLK1
hub += ["", ""]
hub += ALLBLK2
EXPLAIN.write_text("\n".join(hub) + "\n")


# ---- evidence: sha-assert verbatim regions ------------------------------
def sha(lines):
    return hashlib.sha256(("\n".join(lines) + "\n").encode()).hexdigest()[:16]


def region_in(hay, needle):
    return ("\n".join(needle) + "\n") in ("\n".join(hay) + "\n")


lo = OFFLINE.read_text().splitlines()
le = EXPLAIN.read_text().splitlines()
checks = [
    ("gated family verbatim (hub)", GATED, le),
    ("__all__ block 1 verbatim (hub)", ALLBLK1, le),
    ("__all__ += block 2 verbatim (hub)", ALLBLK2, le),
]
# the offline region carries three inserted seam blocks: prove every
# seam-free SEGMENT of the pristine region verbatim in the output, plus
# every seam line present (the r468 pre/post idiom, thrice)
lo_text = "\n".join(lo) + "\n"
segments = []
prev = 0
for i in sorted(_ctor_idx):
    segments.append(ORIG_OFFLINE[prev:i])
    prev = i
segments.append(ORIG_OFFLINE[prev:])
ok_all = True
with EV.open("w") as ev:
    ev.write("R471 explain.py split evidence\norig lines={}\n".format(N))
    ev.write("boundaries: doc_close=63 imports=65-76 constants=78-81 "
             "gated=84-866 all1=869-878 banner=880-902 offline=880-2274 "
             "all2=2277-2285\n")
    ev.write(f"gated_needs={gated_needs} offline_needs={offline_needs}\n")
    ev.write(f"cross_refs={cross} back_refs={back} seams=3x{len(SEAM)} "
             f"gated_doc_offline={gated_doc_offline} "
             f"offline_doc_gated={offline_doc_gated}\n")
    for name, needle, hay in checks:
        ok = region_in(hay, needle)
        ok_all = ok_all and ok
        ev.write(f"{name}: {'VERBATIM-OK' if ok else 'FAIL'} sha={sha(needle)}\n")
        print(f"{name}: {'OK' if ok else 'FAIL'}")
    seg_ok = all(region_in(lo, seg) for seg in segments if seg)
    seam_ok = all(region_in(lo, [l]) for l in SEAM) and \
        lo_text.count("    from pharmaml.ml.explain import ShapSummary") >= 3
    ok_offline = seg_ok and seam_ok
    ok_all = ok_all and ok_offline
    ev.write(f"offline family verbatim (4 segments + 3 seams proof): "
             f"{'VERBATIM-OK' if ok_offline else 'FAIL'} "
             f"sha={sha(ORIG_OFFLINE)}\n")
    print(f"offline family verbatim (4 segments + 3 seams proof): "
          f"{'OK' if ok_offline else 'FAIL'}")
    ev.write(f"hub={len(le)} offline={len(lo)} "
             f"__all__1={len(ALL1)} __all__2={len(ALL2)}\n")
    old_doc = sum(1 for l in orig_lines if l.strip().startswith(">>>"))
    new_doc = (sum(1 for l in le if l.strip().startswith(">>>"))
               + sum(1 for l in lo if l.strip().startswith(">>>")))
    ev.write(f"doctest lines old={old_doc} new={new_doc}\n")
    if old_doc != new_doc:
        ok_all = False
        print(f"DOCTEST PARITY FAIL: {old_doc} -> {new_doc}")
print("splitter done, all-verbatim" if ok_all else "SPLITTER FAILED")
sys.exit(0 if ok_all else 1)
