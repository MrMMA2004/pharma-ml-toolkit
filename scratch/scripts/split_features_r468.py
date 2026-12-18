#!/usr/bin/env python3
"""R468 splitter: chem/features.py -> slim compute hub + _feature_vocab + feature_select.

House template (r465 catalog / r466 ml_plots / r467 cli_commands precedent):
sha-asserted verbatim region extraction, __all__-pinned compat surface, caller
imports unchanged.  One trued seam (the cli_commands_ml lazy-import precedent):
recalculate_selected_features gains a single lazy import line for
compute_feature_frame + _as_smiles_list from the hub.
"""
from __future__ import annotations

import ast
import hashlib
from pathlib import Path

ROOT = Path("/home/z/my-project/pharma-ml-toolkit")
SRC = ROOT / "src" / "pharmaml" / "chem"
FEAT = SRC / "features.py"
VOCAB = SRC / "_feature_vocab.py"
SEL = SRC / "feature_select.py"
EV = Path("/home/z/my-project/scratch/logs/p27_r468_split_evidence.txt")

orig_lines = FEAT.read_text().splitlines()
N = len(orig_lines)
assert N == 2616, f"expected 2616 lines, got {N}"


def L(n: int) -> str:
    return orig_lines[n - 1]


def tgt_names(node):
    out = []
    for t in ast.walk(node):
        if isinstance(t, ast.Name):
            out.append(t.id)
    return out


# ---- pin boundaries by content assertion -------------------------------
v_start = next(i for i, l in enumerate(orig_lines, 1)
               if l.startswith("#: The twenty feature families"))
assert 216 <= v_start <= 222, v_start
assert L(384) == '_RANK_TASKS: tuple[str, ...] = ("auto", "classification", "regression")'
assert L(387) == "@dataclass(frozen=True, slots=True)"
assert L(388).startswith("class FeatureReport:")
assert L(421) == "@dataclass(frozen=True, slots=True)"
assert L(422).startswith("class FeatureSelection:")
assert L(447).startswith("def family_of_column(")
assert L(484).startswith("def _as_smiles_list(")
assert L(1813) == "", repr(L(1813))
assert L(1814).startswith("def _cfg_radius(")


def strip_blanks(lines):
    a, b = 0, len(lines)
    while a < b and lines[a].strip() == "":
        a += 1
    while b > a and lines[b - 1].strip() == "":
        b -= 1
    return lines[a:b]


VOCAB_SLICE = orig_lines[v_start - 1:384]      # [v_start..384] minus the cache line
# The mutable _DESCRIPTOR_NAMES_CACHE (its ``global`` mutation semantics)
# stays in the hub: carve line 291 (+ its ':#' comment line above is 289? no --
# the comment belongs to the cache) out of the vocab slice.
CACHE_LINE = "_DESCRIPTOR_NAMES_CACHE: tuple[str, ...] | None = None"
assert CACHE_LINE in VOCAB_SLICE, "cache line not in vocab slice"
_ci = VOCAB_SLICE.index(CACHE_LINE)
# the ':#' comment above the cache line moves WITH the cache to the hub
_c_comment = "#: (part8 Phase D) process-wide ``GetAvailableProperties`` cache."
assert VOCAB_SLICE[_ci - 1] == _c_comment, VOCAB_SLICE[_ci - 1]
CACHE_BLOCK = [VOCAB_SLICE[_ci - 1], VOCAB_SLICE[_ci]]
# remove comment+assign plus the blank line that follows (keep spacing clean)
_del_n = 2 if (len(VOCAB_SLICE) > _ci + 1 and VOCAB_SLICE[_ci + 1].strip() == "") else 1
del VOCAB_SLICE[_ci - 1:_ci + _del_n]
# ...and the blank line that preceded the comment, if doubled
if _ci - 2 >= 0 and VOCAB_SLICE[_ci - 2].strip() == "":
    pass  # keep: separates MORGAN_RADIUS from MACCS comment
VOCAB_SLICE = VOCAB_SLICE[:]  # local rebinding

FAM_A = orig_lines[420:481]                    # [421..481]
FAM_B = list(orig_lines[1813:])                # [1814..2616]
HUB_HEAD = orig_lines[:186]                    # [1..186]
HUB_ALL = orig_lines[186:v_start - 1]          # [187..v_start-1]
FEATREP = orig_lines[386:419]                  # [387..419]
HUB_MID = orig_lines[483:1813]                 # [484..1813]

# ---- vocab names -------------------------------------------------------
_vnames = []
for node in ast.parse("\n".join(VOCAB_SLICE)).body:
    if isinstance(node, ast.Assign):
        for tgt in node.targets:
            _vnames += tgt_names(tgt)
    elif isinstance(node, ast.AnnAssign):
        _vnames += tgt_names(node.target)
VOCAB_NAMES = sorted(set(_vnames))
assert "FEATURE_FAMILIES" in VOCAB_NAMES and "_RANK_TASKS" in VOCAB_NAMES

ALL_LIST = [l.strip().strip('",') for l in HUB_ALL
            if l.strip().startswith('"')]
assert len(ALL_LIST) == 30, ALL_LIST

# ---- vocab names the compute half uses --------------------------------
compute_text = "\n".join(FEATREP + HUB_MID)
comp_defs, comp_refs = set(), set()
for node in ast.walk(ast.parse(compute_text)):
    if isinstance(node, (ast.FunctionDef, ast.ClassDef)):
        comp_defs.add(node.name)
    if isinstance(node, ast.Assign):
        for tgt in node.targets:
            comp_defs.update(tgt_names(tgt))
    if isinstance(node, ast.AnnAssign):
        comp_defs.update(tgt_names(node.target))
    if isinstance(node, ast.Name) and isinstance(node.ctx, ast.Load):
        comp_refs.add(node.id)
used_in_compute = sorted(set(VOCAB_NAMES) & comp_refs)
in_all = sorted(n for n in VOCAB_NAMES if n in ALL_LIST)
hub_vocab_imports = sorted(set(used_in_compute) | set(in_all))
assert "_DESCRIPTOR_NAMES_CACHE" not in VOCAB_NAMES

FAM_EXPECT = ["FEATURE_FAMILIES", "FAMILY_PREFIXES", "MORGAN_RADIUS",
              "_FINGERPRINT_SIZES", "_RANK_METHODS", "_RANK_TASKS"]
family_vocab_imports = sorted(set(FAM_EXPECT) & set(VOCAB_NAMES))
assert family_vocab_imports == sorted(FAM_EXPECT), family_vocab_imports

# ---- family stdlib needs ----------------------------------------------
fam_text = "\n".join(FAM_A + FAM_B)
fam_refs = set()
for node in ast.walk(ast.parse(fam_text)):
    if isinstance(node, ast.Name) and isinstance(node.ctx, ast.Load):
        fam_refs.add(node.id)
need_abc = sorted(n for n in ("Callable", "Iterable", "Mapping", "Sequence", "Iterator")
                  if n in fam_refs)
need_typing = sorted(n for n in ("Any",) if n in fam_refs)
uses_np, uses_pd = "np" in fam_refs, "pd" in fam_refs
uses_dataclass = "@dataclass" in fam_text

# ---- the one trued seam: lazy import in recalculate_selected_features --
rec_idx = next(i for i, l in enumerate(FAM_B)
               if l.startswith("def recalculate_selected_features("))
seen_doc_open = False
doc_end = None
for i in range(rec_idx, len(FAM_B)):
    l = FAM_B[i]
    ls = l.strip()
    if not seen_doc_open and ls.startswith('"""'):
        if ls.endswith('"""') and len(ls) > 3:
            doc_end = i
            break
        seen_doc_open = True
        continue
    if seen_doc_open and ls.startswith('"""'):
        doc_end = i
        break
assert doc_end is not None
SEAM_LINES = [
    "    # the r468 trued seam (the cli_commands_ml lazy-import precedent): the",
    "    # only family->hub runtime dependency.",
    "    from pharmaml.chem.features import _as_smiles_list, compute_feature_frame",
]
FAM_B[doc_end + 1:doc_end + 1] = SEAM_LINES
seam_end = doc_end + 1 + len(SEAM_LINES)  # first original body line after the seam

# ---- write _feature_vocab.py ------------------------------------------
VOCAB_DOC = '''"""The chem.features vocabulary (the r468 split).

The canonical family order, the column-prefix map, every family's bit
width and the rank-method/task whitelists moved VERBATIM from
:mod:`pharmaml.chem.features` when it split along its compute/selection
seam (the r465 catalog / r467 cli_commands precedent).  Pure literals:
importable from both ``features`` (the compute hub, which re-exports the
public names for its unchanged ``__all__``) and ``feature_select`` (the
selection family) without any import cycle.
"""
'''
VOCAB.write_text(VOCAB_DOC + "\n".join(VOCAB_SLICE) + "\n")

# ---- write feature_select.py ------------------------------------------
sel_imports = ["from __future__ import annotations", ""]
if uses_dataclass:
    sel_imports.append("from dataclasses import dataclass")
if need_abc:
    sel_imports.append("from collections.abc import " + ", ".join(need_abc))
sel_imports.append("from typing import " +
                   ", ".join(sorted(set(need_typing + ["TYPE_CHECKING"]))))
sel_imports += ["", "import numpy as np", "import pandas as pd", ""]
sel_imports.append("from pharmaml.chem._feature_vocab import (")
sel_imports += [f"    {n}," for n in family_vocab_imports]
sel_imports.append(")")
sel_imports.append("from pharmaml.logger import get_logger")
sel_imports += ["", "if TYPE_CHECKING:",
                "    from pharmaml.chem.features import FeatureConfig, FeatureReport",
                "", "_LOG = get_logger(__name__)"]

SEL_DOC = '''"""Feature ranking, selection and variance filtering (the r468 split).

The selection half of :mod:`pharmaml.chem.features` -- ``rank_features``,
``select_top_features``, ``selection_metadata``,
``recalculate_selected_features``, ``filter_low_variance`` with their
private model/importance helpers, plus ``FeatureSelection`` and
``family_of_column`` -- moved VERBATIM when ``features`` split along its
compute/selection seam; the hub re-exports the public surface so every
caller and the module ``__all__`` keep resolving identically.

One seam was trued openly (the ``cli_commands_ml`` lazy-import
precedent): ``recalculate_selected_features`` lazily imports
``compute_feature_frame`` and ``_as_smiles_list`` from the hub -- the
single family-to-hub runtime dependency; the hub-side annotations
(``FeatureConfig``, ``FeatureReport``) ride ``TYPE_CHECKING`` so no
import cycle exists.
"""
'''
SEL.write_text(SEL_DOC + "\n".join(sel_imports) + "\n\n\n" +
               "\n".join(FAM_A) + "\n\n\n" + "\n".join(FAM_B) + "\n")

# ---- rewrite features.py hub ------------------------------------------
# provenance paragraph spliced into the module docstring, before its closing
head = list(HUB_HEAD)
doc_close = next(i for i, l in enumerate(head) if l == '"""')
PROV = [
    "",
    "(The r468 split: the module's selection half -- rank/select/metadata/",
    "recalculate/variance + ``FeatureSelection`` + ``family_of_column`` -- now",
    "lives in :mod:`pharmaml.chem.feature_select`, and the vocabulary block in",
    ":mod:`pharmaml.chem._feature_vocab`; this hub re-exports both so the",
    "public surface above is unchanged, the r465 catalog / r467 cli_commands",
    "precedent.)",
]
head = head[:doc_close] + PROV + head[doc_close:]


def fmt_import(mod, names):
    if len(", ".join(names)) + len(mod) + 6 <= 88:
        return [f"from {mod} import {', '.join(names)}"]
    out = [f"from {mod} import ("]
    out += [f"    {n}," for n in names]
    out.append(")")
    return out


vocab_imp = fmt_import("pharmaml.chem._feature_vocab", hub_vocab_imports)
sel_names = ["FeatureSelection", "VarianceFilterResult", "family_of_column",
             "filter_low_variance", "rank_features", "recalculate_selected_features",
             "select_top_features", "selection_metadata"]
sel_imp = fmt_import("pharmaml.chem.feature_select", sel_names)
sel_imp[0] = sel_imp[0] + "  # noqa: F401 -- pure re-export (the ml_plots precedent)"

hub = list(head)
i_desc = next(i for i, l in enumerate(hub)
              if l.startswith("from pharmaml.chem.descriptors"))
hub[i_desc:i_desc] = vocab_imp  # before descriptors
i_desc = next(i for i, l in enumerate(hub)
              if l.startswith("from pharmaml.chem.descriptors"))
hub[i_desc + 1:i_desc + 1] = sel_imp  # after descriptors

parts = [hub, strip_blanks(HUB_ALL), CACHE_BLOCK, strip_blanks(FEATREP), strip_blanks(HUB_MID)]
body = "\n\n\n".join("\n".join(p) for p in parts) + "\n"
FEAT.write_text(body)

# ---- evidence: sha-assert verbatim regions ----------------------------
def sha(lines):
    return hashlib.sha256(("\n".join(lines) + "\n").encode()).hexdigest()[:16]


def region_in(hay_lines, needle_lines):
    h = "\n".join(hay_lines) + "\n"
    n = "\n".join(needle_lines) + "\n"
    return n in h


lines_vocab = VOCAB.read_text().splitlines()
lines_sel = SEL.read_text().splitlines()
lines_hub = FEAT.read_text().splitlines()

famB_pre = FAM_B[:doc_end + 1]
famB_post = FAM_B[seam_end:]
checks = [
    ("vocab block verbatim (cache carved to hub)", VOCAB_SLICE, lines_vocab),
    ("FeatureSelection+family_of_column verbatim", FAM_A, lines_sel),
    ("selection half pre-seam verbatim", famB_pre, lines_sel),
    ("selection half post-seam verbatim", famB_post, lines_sel),
    ("FeatureReport verbatim", FEATREP, lines_hub),
    ("compute half verbatim", strip_blanks(HUB_MID), lines_hub),
    ("cache line verbatim in hub", CACHE_BLOCK, lines_hub),
]
ok_all = True
with EV.open("w") as ev:
    ev.write(f"R468 features.py split evidence\norig lines={N}\n")
    ev.write(f"v_start={v_start} vocab={len(VOCAB_SLICE)} famA={len(FAM_A)} "
             f"famB={len(FAM_B)} seamLines={SEAM_LINES}\n")
    ev.write(f"hub_vocab_imports={hub_vocab_imports}\n")
    ev.write(f"family_vocab_imports={family_vocab_imports}\n")
    ev.write(f"need_abc={need_abc} need_typing={need_typing} np={uses_np} "
             f"pd={uses_pd} dataclass={uses_dataclass}\n")
    for name, needle, hay in checks:
        ok = region_in(hay, needle)
        ok_all = ok_all and ok
        ev.write(f"{name}: {'VERBATIM-OK' if ok else 'FAIL'} sha={sha(needle)}\n")
        print(f"{name}: {'OK' if ok else 'FAIL'}")
    ev.write(f"hub={len(lines_hub)} vocab={len(lines_vocab)} sel={len(lines_sel)} "
             f"__all__={len(ALL_LIST)}\n")
print("splitter done, all-verbatim" if ok_all else "SPLITTER FAILED VERBATIM")
sys_exit = 0 if ok_all else 1
raise SystemExit(sys_exit)
