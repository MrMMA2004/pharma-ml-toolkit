#!/usr/bin/env python3
"""R469 splitter: ml/tuner.py 2,542 -> hub + _tuner_engine + _tuner_search.

House template (r465 catalog / r468 features precedent): sha-asserted
verbatim region extraction, __all__-pinned compat surface, caller imports
unchanged.  The seam at the TPE banner (line 1263): the engine half
(specs/results/pruners/trial machinery/RandomSearch) is standalone; the
search half (TPE math + TPESearch + Hyperband + importance + builders +
registry) imports 13 engine names.  Private names externally imported
(_make_splitter/_collect_space/_below_above_split/_gamma/
_hyperband_total_trials) re-export from the hub with noqa F401.
"""
from __future__ import annotations

import ast
import hashlib
from pathlib import Path

ROOT = Path("/home/z/my-project/pharma-ml-toolkit")
SRC = ROOT / "src" / "pharmaml" / "ml"
TUNER = SRC / "tuner.py"
ENGINE = SRC / "_tuner_engine.py"
SEARCH = SRC / "_tuner_search.py"
EV = Path("/home/z/my-project/scratch/logs/p27_r469_split_evidence.txt")

orig_lines = TUNER.read_text().splitlines()
N = len(orig_lines)
assert N == 2542, f"expected 2542 lines, got {N}"


def L(n: int) -> str:
    return orig_lines[n - 1]


def find(pred, start=1):
    for i in range(start, N + 1):
        if pred(L(i)):
            return i
    raise AssertionError("not found")


# ---- pin boundaries by content assertion --------------------------------
doc_close = find(lambda l: l == '"""')
future = find(lambda l: l == "from __future__ import annotations", doc_close)
log_idx = find(lambda l: l == "_LOG = get_logger(__name__)", future)
all_start = find(lambda l: l == "__all__ = [", log_idx)
all_end = find(lambda l: l == "]", all_start)
assert L(all_end + 3).startswith("#: A hypermodel") or L(all_end + 2).startswith("#: A hypermodel")
hm_idx = find(lambda l: l == 'HyperModel = Callable[["HyperParameters"], Any]', all_end)
gamma_idx = find(lambda l: l.startswith("def _gamma("))
# banner: three comment lines above the gamma def (a '# ---' fence pair)
banner_top = find(lambda l: l.startswith("# ---"), gamma_idx - 6)
assert "TPESearch" in L(banner_top + 1), L(banner_top + 1)
assert L(gamma_idx - 1).startswith("# ---")
assert L(hm_idx - 1).startswith("#:") and L(hm_idx - 2).startswith("#:")
# engine region starts right after the HyperModel alias (its comment rides too)
engine_first = find(lambda l: l.startswith("@dataclass"), hm_idx)
assert L(engine_first + 1).startswith("class _HyperParameterSpec")

DOC = orig_lines[:doc_close]                       # module docstring
IMPORTS = orig_lines[future - 1:log_idx - 1]        # future..get_logger import block
ALLBLK = orig_lines[all_start - 1:all_end]          # __all__ block
HM = orig_lines[hm_idx - 3:hm_idx]                  # comment pair + alias (3 lines)
ENG_REGION = orig_lines[engine_first - 1:banner_top - 1]   # region1: @dataclass .. pre-banner
# region2: the builders+registry block (the 'Ready-made hypermodels' banner at
# 2184 rides with the ENGINE -- the resource_bounds doctest references
# build_ann_regressor bare, so the builders must live engine-side, verbatim)
r2_banner = find(lambda l: l.startswith("# ---"), 2180)
assert "Ready-made hypermodels" in L(r2_banner + 1), L(r2_banner + 1)
assert L(r2_banner + 3).startswith("def build_ann_regressor")
ENG_REGION2 = orig_lines[r2_banner - 1:]               # builders banner .. EOF
SRCH_REGION = orig_lines[banner_top - 1:r2_banner - 1]  # TPE banner .. importance end

ALL_LIST = [l.strip().strip('",') for l in ALLBLK
            if l.strip().startswith('"')]
assert len(ALL_LIST) == 20, ALL_LIST

# ---- per-half import needs (module-level refs vs locals handled) ---------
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
    # wrap in a module: parse a dummy header so future-import ok
    text = "from __future__ import annotations\n" + "\n".join(lines)
    return ast.parse(text).body[0:], text

eng_tree = ast.parse("from __future__ import annotations\n" + "\n".join(ENG_REGION) + "\n".join(HM) + "\n" + "\n".join(ENG_REGION2))
srch_tree = ast.parse("from __future__ import annotations\n" + "\n".join(SRCH_REGION))

eng_defs = module_names(eng_tree.body)
srch_defs = module_names(srch_tree.body)
eng_refs = refs(eng_tree.body)
srch_refs = refs(srch_tree.body)

# engine names the search half needs (module-level intersection)
ENGINE_EXPORT_TO_SEARCH = sorted(set(["HyperModel", "HyperParameters", "PercentilePruner",
    "TrialResult", "TunerResults", "_HyperParameterSpec", "_LOG", "_collect_space",
    "_evaluate_trial", "_resolve_objective", "_run_trials", "_validate_search_args",
    "make_cv_splitter"]) & (eng_defs | {"_LOG"}))  # _LOG: engine-assigned header name
assert len(ENGINE_EXPORT_TO_SEARCH) == 13, ENGINE_EXPORT_TO_SEARCH

# back-dependency must be empty
back = sorted(r for r in eng_refs if r in srch_defs)
assert not back, f"engine references search half: {back}"

# stdlib/3p needs per half
STD_CAND = ["math", "perf_counter"]
ABC_CAND = ["Callable", "Sequence", "Iterable", "Mapping"]
TYP_CAND = ["Any"]
TP_CAND = ["np", "pd", "RandomForestRegressor", "get_scorer", "KFold",
           "StratifiedKFold", "cross_val_score", "ModelError", "get_logger"]
eng_needs = [n for n in STD_CAND + ABC_CAND + TYP_CAND + TP_CAND if n in eng_refs]
srch_needs = [n for n in STD_CAND + ABC_CAND + TYP_CAND + TP_CAND if n in srch_refs]

# ---- write _tuner_engine.py ---------------------------------------------
ENGINE_DOC = '''"""Tuner engine: hyperparameter specs, trials, pruners (the r469 split).

The engine half of :mod:`pharmaml.ml.tuner` -- ``_HyperParameterSpec``,
``HyperParameters``, ``TrialResult``/``TunerResults``, the pruners,
``make_cv_splitter``/``resource_bounds``, the trial evaluation machinery
(``_evaluate_trial``/``_run_trials``), ``RandomSearch`` with the
``HyperModel`` alias, AND the ready-made hypermodels (the build_*
builders + the registry) -- moved VERBATIM when ``tuner`` split along
its engine/search seam (the r465 catalog / r468 features precedent; the
builders ride the ENGINE because ``resource_bounds``' doctest example
references ``build_ann_regressor`` bare in the module namespace); the
hub re-exports the public surface so every caller and the module
``__all__`` keep resolving identically.
"""
'''
eng_imports = ["from __future__ import annotations", ""]
if "perf_counter" in eng_needs:
    eng_imports.append("from time import perf_counter")
if "math" in eng_needs:
    eng_imports.append("import math")
abc = [n for n in ABC_CAND if n in eng_needs]
if abc:
    eng_imports.append("from collections.abc import " + ", ".join(abc))
if "Any" in eng_needs:
    eng_imports.append("from typing import Any")
if "dataclass" in eng_refs:
    eng_imports.append("from dataclasses import dataclass")
eng_imports += [""]
for m in ["np", "pd"]:
    if m in eng_needs:
        eng_imports.append(f"import numpy as {m}" if m == "np" else f"import pandas as {m}")
for m in ["RandomForestRegressor", "get_scorer", "KFold", "StratifiedKFold", "cross_val_score"]:
    if m in eng_needs:
        eng_imports.append("from sklearn." + ("ensemble import " if m == "RandomForestRegressor"
                          else "metrics import " if m == "get_scorer" else "model_selection import ")
                          + m)
if "ModelError" in eng_needs:
    eng_imports.append("from pharmaml.exceptions import ModelError")
eng_imports.append("from pharmaml.logger import get_logger")
eng_imports += ["", "_LOG = get_logger(__name__)"]
# dataclass check: engine uses @dataclass heavily
eng_imports = [l for l in eng_imports if l is not None]
ENGINE.write_text(ENGINE_DOC + "\n".join(eng_imports) + "\n\n\n" +
                  "\n".join(HM) + "\n\n\n" + "\n".join(ENG_REGION) +
                  "\n\n\n" + "\n".join(ENG_REGION2) + "\n")

# ---- write _tuner_search.py --------------------------------------------
SEARCH_DOC = '''"""Search algorithms over the tuner engine (the r469 split).

The search-algorithms half of :mod:`pharmaml.ml.tuner` -- Optuna-style
TPE (the Parzen math, ``TPESearch``), ``Hyperband`` successive halving
and ``HyperparameterImportance``/``param_importances`` — moved VERBATIM when
``tuner`` split along its engine/search seam (the r465 catalog / r468
features precedent); the hub re-exports the public surface so every
caller and the module ``__all__`` keep resolving identically.  The
thirteen engine names (HyperParameters/TrialResult/TunerResults/…/
_run_trials) import from :mod:`pharmaml.ml._tuner_engine` — the single
family-to-engine dependency, one-directional (the engine never imports
this module), no cycle.
"""
'''
srch_imports = ["from __future__ import annotations", ""]
if "math" in srch_needs:
    srch_imports.append("import math")
abc = [n for n in ABC_CAND if n in srch_needs]
if abc:
    srch_imports.append("from collections.abc import " + ", ".join(abc))
if "Any" in srch_needs:
    srch_imports.append("from typing import Any")
if "dataclass" in srch_refs:
    srch_imports.append("from dataclasses import dataclass")
srch_imports += [""]
if "np" in srch_needs:
    srch_imports.append("import numpy as np")
if "pd" in srch_needs:
    srch_imports.append("import pandas as pd")
for m in ["RandomForestRegressor"]:
    if m in srch_needs:
        srch_imports.append("from sklearn.ensemble import RandomForestRegressor")
if "ModelError" in srch_needs:
    srch_imports.append("from pharmaml.exceptions import ModelError")
srch_imports += ["", "from pharmaml.ml._tuner_engine import ("]
for n in ENGINE_EXPORT_TO_SEARCH:
    srch_imports.append(f"    {n},")
srch_imports.append(")")
SEARCH.write_text(SEARCH_DOC + "\n".join(srch_imports) + "\n\n\n" +
                  "\n".join(SRCH_REGION) + "\n")

# ---- rewrite tuner.py hub -----------------------------------------------
PROV = [
    "",
    "(The r469 split: the engine half — specs/results/pruners/trial",
    "machinery/RandomSearch — now lives in :mod:`pharmaml.ml._tuner_engine`,",
    "the search-algorithms half — TPE/Hyperband/importance/builders/registry —",
    "in :mod:`pharmaml.ml._tuner_search`; this hub re-exports both so the",
    "public surface above is unchanged, the r465 catalog / r468 features",
    "precedent.)",
]
head = orig_lines[:doc_close - 1] + PROV + [orig_lines[doc_close - 1]]  # PROV goes INSIDE the docstring (before its closing """ -- doc_close is 1-based)

ENG_PUB = ["HyperParameters", "MedianPruner", "PercentilePruner", "RandomSearch",
           "TrialResult", "TunerResults", "make_cv_splitter", "resource_bounds",
           "build_ann_classifier", "build_ann_regressor", "build_deep_classifier",
           "build_deep_regressor", "build_hsvr", "hypermodel_by_name",
           "registry_hypermodel", "registry_hypermodels"]
ENG_PRIV = ["_collect_space", "_intermediate_curve", "_make_splitter"]  # externally probed (census + doctest)
SRCH_PUB = ["Hyperband", "HyperparameterImportance", "TPESearch", "param_importances"]
SRCH_PRIV = ["_below_above_split", "_gamma", "_hyperband_total_trials"]

def fmt(mod, names, note=""):
    if len(", ".join(names)) + len(mod) + 6 <= 84:
        return [f"from {mod} import {', '.join(names)}{note}"]
    out = [f"from {mod} import ("]
    out += [f"    {n}," for n in names]
    out.append(")" + note)
    return out

hub = list(head)
hub += ["", "from __future__ import annotations", ""]
hub += fmt("pharmaml.ml._tuner_engine", ENG_PUB)  # public: every name rides __all__
hub += ["from pharmaml.ml._tuner_engine import HyperModel as HyperModel  # noqa: F401 -- pure re-export (the ml_plots idiom)"]
hub += fmt("pharmaml.ml._tuner_engine", ENG_PRIV,
           "  # noqa: F401 -- private, externally probed (the test census)")
hub += fmt("pharmaml.ml._tuner_search", SRCH_PUB)  # public: every name rides __all__
hub += fmt("pharmaml.ml._tuner_search", SRCH_PRIV,
           "  # noqa: F401 -- private, externally probed (the test census)")
hub += ["", ""]
hub += ALLBLK
TUNER.write_text("\n".join(hub) + "\n")

# ---- evidence: sha-assert verbatim regions ------------------------------
def sha(lines):
    return hashlib.sha256(("\n".join(lines) + "\n").encode()).hexdigest()[:16]

def region_in(hay, needle):
    return ("\n".join(needle) + "\n") in ("\n".join(hay) + "\n")

le = ENGINE.read_text().splitlines()
ls = SEARCH.read_text().splitlines()
lt = TUNER.read_text().splitlines()
checks = [
    ("HyperModel alias verbatim", HM, le),
    ("engine region1 verbatim", ENG_REGION, le),
    ("engine region2 (builders+registry) verbatim", ENG_REGION2, le),
    ("search half verbatim (banner+all)", SRCH_REGION, ls),
    ("__all__ verbatim in hub", ALLBLK, lt),
]
import sys
ok_all = True
with EV.open("w") as ev:
    ev.write(f"R469 tuner.py split evidence\norig lines={N}\n")
    ev.write(f"boundaries: doc_close={doc_close} future={future} log={log_idx} "
             f"all={all_start}-{all_end} hm={hm_idx} engine_first={engine_first} "
             f"banner={banner_top} gamma={gamma_idx}\n")
    ev.write(f"engine_exports_to_search={ENGINE_EXPORT_TO_SEARCH}\n")
    ev.write(f"eng_needs={eng_needs}\nsrch_needs={srch_needs}\n")
    for name, needle, hay in checks:
        ok = region_in(hay, needle)
        ok_all = ok_all and ok
        ev.write(f"{name}: {'VERBATIM-OK' if ok else 'FAIL'} sha={sha(needle)}\n")
        print(f"{name}: {'OK' if ok else 'FAIL'}")
    ev.write(f"hub={len(lt)} engine={len(le)} search={len(ls)} __all__={len(ALL_LIST)}\n")
    # doctest parity
    old_doc = sum(1 for l in orig_lines if l.strip().startswith(">>>"))
    new_doc = (sum(1 for l in lt if l.strip().startswith(">>>"))
               + sum(1 for l in le if l.strip().startswith(">>>"))
               + sum(1 for l in ls if l.strip().startswith(">>>")))
    ev.write(f"doctest lines old={old_doc} new={new_doc}\n")
    if old_doc != new_doc:
        ok_all = False
        print(f"DOCTEST PARITY FAIL: {old_doc} -> {new_doc}")
print("splitter done, all-verbatim" if ok_all else "SPLITTER FAILED")
sys.exit(0 if ok_all else 1)
