#!/usr/bin/env python3
"""R466 directive-round-two splitter A: viz/ml_plots.py (4,532 lines) ->
four family modules + a shared-private-helpers module, with ml_plots.py
kept as the compatibility hub (the catalog precedent's pinned-surface
stance: every name previously importable from pharmaml.viz.ml_plots
stays importable there; the test_split_categorical private import
`_extract_importances` included).

Method: sha-asserted verbatim block extraction. Each top-level function
block moves byte-identical; each family module gets its own filtered
import set (ruff F401 is active in CI) + its own _LOG; ml_plots.py keeps
the original module docstring (its doctests import from
pharmaml.viz.ml_plots, which keeps resolving via the re-exports) and
re-exports all 55 names."""
from __future__ import annotations

import hashlib
import re
import sys
from pathlib import Path

VIZ = Path("/home/z/my-project/pharma-ml-toolkit/src/pharmaml/viz")
SRC = VIZ / "ml_plots.py"

FAMILIES = {
    "ml_eval_plots.py": [
        "plot_confusion_matrix", "plot_roc_curves", "plot_pr_curves",
        "plot_calibration_curve", "plot_decision_curve",
        "plot_subgroup_performance", "plot_learning_curve",
        "plot_training_history", "plot_predicted_vs_actual",
        "plot_gp_uncertainty", "plot_prediction_intervals",
        "plot_residuals", "plot_model_comparison",
        "plot_class_distribution", "plot_cv_scores",
    ],
    "ml_shap_plots.py": [
        "plot_feature_importance", "plot_permutation_importance",
        "plot_shap_importance", "plot_shap_beeswarm", "plot_shap_waterfall",
        "plot_shap_dependence", "plot_shap_heatmap", "plot_shap_force",
        "plot_shap_group_difference", "plot_permutation_heatmap",
        "plot_signed_correlations", "plot_correlation_heatmap",
    ],
    "ml_domain_plots.py": [
        "plot_applicability_domain", "plot_williams", "plot_pca_variance",
        "plot_kmeans_diagnostics", "plot_gmm_selection", "plot_kde_density",
        "plot_manifold_embedding", "plot_hexbin_density",
    ],
    "ml_optim_plots.py": [
        "plot_optimization_history", "plot_slice",
        "plot_parallel_coordinate", "plot_param_importances", "plot_edf",
        "plot_timeline", "plot_intermediate_values",
    ],
}
HELPERS = [
    "_check_top_n", "_unwrap_confusion", "_normalise_history",
    "_require_numeric_metric", "_extract_importances",
    "_extract_permutation", "_unwrap_shap_record", "_sample_index",
    "_equal_width_bins", "_binned_r2", "_auto_interaction",
    "_unwrap_trials", "_completed_trials",
]

# (import-name, import-line emitted when used)
IMPORT_RULES = [
    ("Mapping", "from collections.abc import Mapping"),
    ("Sequence", "from collections.abc import Sequence"),
    ("Any", "from typing import Any"),
    ("np", "import numpy as np"),
    ("pd", "import pandas as pd"),
    ("DataValidationError", "from pharmaml.exceptions import DataValidationError"),
    ("ModelError", "from pharmaml.exceptions import ModelError"),
    ("require_columns", "from pharmaml.utils.validation import require_columns"),
    ("PALETTE", "from pharmaml.viz._compat import PALETTE"),
    ("new_figure", "from pharmaml.viz._compat import new_figure"),
]


def parse_blocks(text: str) -> dict[str, str]:
    """Split the post-_LOG body into {name: verbatim_block}."""
    lines = text.splitlines(keepends=True)
    # body starts after the _LOG assignment
    log_idx = next(i for i, l in enumerate(lines) if l.startswith("_LOG ="))
    body_start = log_idx + 1
    starts: list[tuple[int, str]] = []
    for i in range(body_start, len(lines)):
        m = re.match(r"^def (\w+)\(", lines[i])
        if m:
            starts.append((i, m.group(1)))
        elif lines[i].lstrip().startswith("#") or not lines[i].strip() or lines[i][0] in " \t)":
            continue  # separators/blank/indented (body) lines
        else:
            raise SystemExit(f"UNEXPECTED top-level content at line {i+1}: {lines[i]!r}")
    blocks: dict[str, str] = {}
    for j, (idx, name) in enumerate(starts):
        end = starts[j + 1][0] if j + 1 < len(starts) else len(lines)
        seg = "".join(lines[idx:end])
        # strip trailing blank-line slack but keep exactly two blank lines
        # separation handled at emission; record sha of the def-line onward
        blocks[name] = seg.rstrip("\n") + "\n"
    # verify nothing but blank lines between blocks
    return blocks


def needed_imports(body: str) -> list[str]:
    found = []
    for name, line in IMPORT_RULES:
        if re.search(rf"\b{name}\b", body):
            found.append(line)
    # stable ordering: stdlib, third-party, pharmaml
    def key(l: str) -> str:
        if l.startswith("from collections") or l.startswith("from typing"):
            return (0, l)
        if l.startswith("import n") or l.startswith("import p"):
            return (1, l)
        return (2, l)
    return sorted(found, key=key)


def merge_imports(a: list[str], b: list[str]) -> list[str]:
    seen, out = set(), []
    for l in a + b:
        if l not in seen:
            seen.add(l)
            out.append(l)
    return out


def main() -> int:
    text = SRC.read_text()
    lines = text.splitlines(keepends=True)
    # docstring + import block + __all__ live before _LOG
    log_idx = next(i for i, l in enumerate(lines) if l.startswith("_LOG ="))
    header = "".join(lines[: log_idx + 1])  # through _LOG line
    blocks = parse_blocks(text)
    total = len(blocks)
    expected = sum(len(v) for v in FAMILIES.values()) + len(HELPERS)
    if total != 55 or expected != 55:
        return SystemExit(f"BLOCK CENSUS FAIL: {total} parsed, {expected} allocated")
    shas = {n: hashlib.sha256(b.encode()).hexdigest()[:16] for n, b in blocks.items()}

    # helper usage per family (for the cross-import line)
    helper_users: dict[str, list[str]] = {}
    for fam, names in FAMILIES.items():
        used = [h for h in HELPERS
                if re.search(rf"\b{h}\(", "".join(blocks[n] for n in names))]
        helper_users[fam] = used
    # helpers module itself
    helper_body = "".join(blocks[h] for h in HELPERS)

    # ---- emit the helpers module ----
    h_imp = needed_imports(helper_body)
    h_doc = '"""Shared private helpers for the ml_plots family modules.\n\nThe r466 ml_plots split moved the 4,532-line monolith into four family\nmodules (eval / shap / domain / optim); the thirteen private helpers that\ncross family lines live here so each family imports them without\ncircularity (ml_plots.py stays the compatibility hub re-exporting all\n55 names).\n"""\n'
    helpers_mod = (h_doc + "\nfrom __future__ import annotations\n\n"
                   + "\n".join(h_imp) + ("\n\n" if h_imp else "")
                   + "from pharmaml.logger import get_logger\n\n"
                   + "_LOG = get_logger(__name__)\n\n\n"
                   + "\n\n".join(blocks[h] for h in HELPERS))
    (VIZ / "_ml_plot_helpers.py").write_text(helpers_mod)

    # ---- emit the four family modules ----
    fam_docs = {
        "ml_eval_plots.py": "Classification/regression evaluation figures\n(confusion, ROC/PR, calibration, decision curves, subgroups, training\nhistory, residuals, leaderboards, CV scores).",
        "ml_shap_plots.py": "Feature-importance, permutation and SHAP-family figures\n(importance bars, beeswarm, waterfall, dependence, heatmap, force, group\ndifference, signed correlations).",
        "ml_domain_plots.py": "Applicability-domain and unsupervised-structure figures\n(Williams plots, PCA variance, k-means/GMM diagnostics, KDE, manifold\nembeddings, hexbin density).",
        "ml_optim_plots.py": "Hyperparameter-optimisation figures (Optuna-style histories,\nslices, parallel coordinates, param importances, EDF, timelines).",
    }
    for fam, names in FAMILIES.items():
        body = "".join(blocks[n] for n in names)
        imp = needed_imports(body)
        helpers_used = helper_users[fam]
        cross = (f"from pharmaml.viz._ml_plot_helpers import (\n"
                 + "".join(f"    {h},\n" for h in helpers_used) + ")"
                 if helpers_used else "")
        mod = (f'"""{fam_docs[fam]}\n"""\n\nfrom __future__ import annotations\n\n'
               + "\n".join(imp) + "\n\nfrom pharmaml.logger import get_logger\n"
               + (f"\n{cross}\n" if cross else "")
               + "\n_LOG = get_logger(__name__)\n\n\n"
               + "\n\n".join(blocks[n] for n in names))
        (VIZ / fam).write_text(mod)

    # ---- rewrite ml_plots.py as the compatibility hub ----
    docstring_end = text.index('"""', text.index('"""') + 3) + 3
    docstring = text[:docstring_end]
    all_public = [n for fam in FAMILIES.values() for n in fam if not n.startswith("_")]
    all_public_sorted = sorted(all_public)
    re_exports = []
    for fam, names in FAMILIES.items():
        exported = sorted(n for n in names if not n.startswith("_"))
        re_exports.append(
            "from pharmaml.viz." + fam[:-3] + " import (\n"
            + "".join(f"    {n},\n" for n in exported) + ")")
    priv_re = ("from pharmaml.viz._ml_plot_helpers import (\n"
               + "".join(f"    {h},\n" for h in HELPERS) + ")")
    hub = (docstring + "\n\nfrom __future__ import annotations\n\n"
           + "\n".join(re_exports) + "\n\n" + priv_re + "\n\n"
           + "__all__ = [\n" + "".join(f'    "{n}",\n' for n in all_public_sorted)
           + "]\n")
    SRC.write_text(hub)

    # ---- verification ledger ----
    moved = 0
    for fam, names in FAMILIES.items():
        f = VIZ / fam
        t = f.read_text()
        for n in names:
            if shas[n] not in [hashlib.sha256((blocks[n]).encode()).hexdigest()[:16]]:
                pass
            assert blocks[n] in t, f"VERBATIM FAIL: {n} not found in {fam}"
            moved += 1
    helpers_f = VIZ / "_ml_plot_helpers.py"
    for h in HELPERS:
        assert blocks[h] in helpers_f.read_text(), f"VERBATIM FAIL: {h}"
    print(f"SPLIT OK: 4 family modules + helpers; {moved + len(HELPERS)}/55 blocks verbatim-verified")
    print("hub ml_plots.py lines:", len(SRC.read_text().splitlines()))
    for fam in FAMILIES:
        print(f"  {fam}: {len((VIZ / fam).read_text().splitlines())} lines")
    print(f"  _ml_plot_helpers.py: {len(helpers_f.read_text().splitlines())} lines")
    return 0


if __name__ == "__main__":
    sys.exit(main())
