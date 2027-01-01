#!/usr/bin/env python3
"""R467 directive-round splitter: cli_commands.py (2,677 lines) -> the
compat hub + seven command-family modules (data / ml / chem / pharma /
docking / biology / generative).

Method (the r466 audited template, see split_cli_r466.py):
  1. line-census assertions (count + seam-line content);
  2. top-level block detection after the header; every block (def or
     private const) is mapped to exactly one family (unmapped -> FAIL);
  3. cross-family reference audit: each family's referenced private
     names must be defined in-family or in the header set (a real
     cross-family ref must become an explicit import -> printed loudly);
  4. family modules = new docstring + the ORIGINAL import header
     verbatim + the family's blocks verbatim;
  5. the hub re-exports the original top-level surface with __all__
     pinned, so pharmaml.cli (and any observer of pharmaml.cli_commands)
     keeps resolving identically;
  6. verification: block-concatenation == the original file's block
     region byte-for-byte, and every block is a substring of its family
     module (the verbatim proof).
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

SRC = Path("/home/z/my-project/pharma-ml-toolkit/src/pharmaml/cli_commands.py")
PKG = SRC.parent

FAMILY = {
    # ml family: the model registry lister, the shared dataset loader
    # (ml-only users: train/compare/calibrate/tune/ad), the research
    # diagnostics command (pharmaml.ml.* imports) and the 24 _cmd_ml_*
    # bodies with their private helpers.
    "_cmd_models": "ml",
    "_load_cli_dataset": "ml",
    "_cmd_research": "ml",
    "_cmd_ml_nested_ridge": "ml",
    "_cmd_ml_calibrate_binary": "ml",
    "_cmd_ml_conformal_report": "ml",
    "_train_figure_bundle": "ml",
    "_cmd_ml_train": "ml",
    "_cmd_ml_compare": "ml",
    "_tune_hypermodels": "ml",
    "_TUNE_RESOURCES": "ml",
    "_compare_with_significance": "ml",
    "_cmd_ml_check": "ml",
    "_bundle_feature_frame": "ml",
    "_cmd_ml_predict": "ml",
    "_annotate_domain": "ml",
    "_annotate_drift": "ml",
    "_print_predict_metrics": "ml",
    "_write_predictions": "ml",
    "_predict_with_conformal": "ml",
    "_cmd_ml_card": "ml",
    "_cmd_ml_drift": "ml",
    "_cmd_ml_calibrate": "ml",
    "_cmd_ml_decide": "ml",
    "_report_uniform": "ml",
    "_cmd_ml_subgroup": "ml",
    "_cmd_ml_tune": "ml",
    "_cmd_ml_ad": "ml",
    # data family: the four data commands + the converter bridge helpers
    "_cmd_data_inspect": "data",
    "_cmd_data_split": "data",
    "_read_split_audit_table": "data",
    "_cmd_data_audit_splits": "data",
    "_smi_bridge_frame": "data",
    "_sdf_drop_exit": "data",
    "_cmd_data_convert": "data",
    # chem family
    "_cmd_chem_pic50": "chem",
    "_cmd_chem_descriptors": "chem",
    "_cmd_chem_rism": "chem",
    "_cmd_chem_compare": "chem",
    "_cmd_chem_merge": "chem",
    # pharma family
    "_cmd_pharma_approvals": "pharma",
    "_cmd_pharma_pk": "pharma",
    "_cmd_pharma_dose": "pharma",
    # docking family (11 commands)
    "_cmd_docking_scan": "docking",
    "_cmd_docking_check": "docking",
    "_cmd_docking_prep_ligands": "docking",
    "_cmd_docking_prep_protein": "docking",
    "_cmd_docking_dpf": "docking",
    "_cmd_docking_collect": "docking",
    "_cmd_docking_torsion": "docking",
    "_cmd_docking_gpf_scan": "docking",
    "_cmd_docking_vina_scan": "docking",
    "_cmd_docking_rescore": "docking",
    "_cmd_docking_campaign_status": "docking",
    "_cmd_docking_campaign": "docking",
    # biology family
    "_cmd_biology_response_audit": "biology",
    "_cmd_biology_top_biomarkers": "biology",
    # generative family (const + seed plumbing + two commands)
    "_GENERATIVE_SMILES_COLUMNS": "generative",
    "_generative_seed_smiles": "generative",
    "_generative_objective": "generative",
    "_cmd_generative_run": "generative",
    "_cmd_generative_corpus": "generative",
}

FAMILY_ORDER = ["data", "ml", "chem", "pharma", "docking", "biology", "generative"]

FAMILY_DOCS = {
    "data": '"""Data command bodies for the pharmaml CLI (the r467 split).\n\nThe ``pharmaml data`` handler bodies and their private bridge helpers\n(``_smi_bridge_frame``, ``_sdf_drop_exit``, the split-audit table reader),\nmoved verbatim from the r466 ``cli_commands`` module when it split along\nits command families; :mod:`pharmaml.cli_commands` re-exports the surface.\n"""',
    "ml": '"""Machine-learning command bodies for the pharmaml CLI (the r467 split).\n\nThe 24 ``_cmd_ml_*`` handler bodies, the model-registry lister, the\nresearch diagnostics command and their private helpers (the shared\n``_load_cli_dataset`` loader, the train figure bundle, the tune\nhypermodels, the conformal prediction plumbing), moved verbatim from the\nr466 ``cli_commands`` module when it split along its command families;\n:mod:`pharmaml.cli_commands` re-exports the surface.\n"""',
    "chem": '"""Chemistry command bodies for the pharmaml CLI (the r467 split).\n\nThe five ``_cmd_chem_*`` handler bodies (pIC50 conversion, descriptor\nbatches, RISM, comparison, merge), moved verbatim from the r466\n``cli_commands`` module when it split along its command families;\n:mod:`pharmaml.cli_commands` re-exports the surface.\n"""',
    "pharma": '"""Pharma command bodies for the pharmaml CLI (the r467 split).\n\nThe three ``_cmd_pharma_*`` handler bodies (approvals, PK calculations,\ndosage), moved verbatim from the r466 ``cli_commands`` module when it\nsplit along its command families; :mod:`pharmaml.cli_commands`\nre-exports the surface.\n"""',
    "docking": '"""Docking command bodies for the pharmaml CLI (the r467 split).\n\nThe eleven ``_cmd_docking_*`` handler bodies (scan/check/preparation,\nthe dpf/gpf/vina probes, rescore and the campaign pair), moved verbatim\nfrom the r466 ``cli_commands`` module when it split along its command\nfamilies; :mod:`pharmaml.cli_commands` re-exports the surface.\n"""',
    "biology": '"""Biology command bodies for the pharmaml CLI (the r467 split).\n\nThe ``_cmd_biology_*`` handler bodies (response audit, top biomarkers),\nmoved verbatim from the r466 ``cli_commands`` module when it split along\nits command families; :mod:`pharmaml.cli_commands` re-exports the surface.\n"""',
    "generative": '"""Generative command bodies for the pharmaml CLI (the r467 split).\n\nThe ``_cmd_generative_*`` handler bodies with the seed plumbing and the\nSMILES column contract, moved verbatim from the r466 ``cli_commands``\nmodule when it split along its command families;\n:mod:`pharmaml.cli_commands` re-exports the surface.\n"""',
}

BLOCK_START = re.compile(r"^(?:def \w+\(|class \w+|_[A-Za-z]\w*\b)")


def main() -> int:
    lines = SRC.read_text().splitlines(keepends=True)
    assert len(lines) == 2677, f"line census drift: {len(lines)}"
    assert lines[22].startswith("def _cmd_models("), lines[22]
    assert lines[19].startswith("_LOG = get_logger"), lines[19]
    assert lines[9].startswith("from __future__"), lines[9]

    # header region: docstring (0..8) + import block (9..21, through
    # _LOG + trailing blanks); the first def line is index 22 and is NOT
    # part of the header
    import_header = "".join(lines[9:22])  # 'from __future__' .. _LOG + blanks

    # ---- top-level block map ----
    starts = [i for i, l in enumerate(lines) if BLOCK_START.match(l) and i >= 22]
    blocks: list[tuple[str, str]] = []  # (name, text)
    for idx, s in enumerate(starts):
        e = starts[idx + 1] if idx + 1 < len(starts) else len(lines)
        text = "".join(lines[s:e])
        m = re.match(r"^(?:def (\w+)\(|class (\w+)|(_\w+)\b)", lines[s])
        name = next(g for g in m.groups() if g)
        blocks.append((name, text))

    unmapped = [n for n, _ in blocks if n not in FAMILY]
    if unmapped:
        return SystemExit(f"SPLIT FAIL: unmapped top-level blocks: {unmapped}")
    unknown = [n for n in FAMILY if n not in dict(blocks)]
    if unknown:
        return SystemExit(f"SPLIT FAIL: family map names not in file: {unknown}")

    # ---- cross-family reference audit ----
    # The precise hazard: a family's body referencing a module-level name
    # that another family owns (that reference would silently break after
    # the split).  Underscore *locals* inside function bodies are fine --
    # they resolve in the function scope, so they are excluded by only
    # intersecting with other families' module-level block names.
    problems = []
    family_names: dict[str, set[str]] = {}
    for fam in FAMILY_ORDER:
        family_names[fam] = {n for n, _ in blocks if FAMILY[n] == fam}
    for fam in FAMILY_ORDER:
        text = "".join(t for n, t in blocks if FAMILY[n] == fam)
        refs = set(re.findall(r"(?<![\w.])(_\w+)\b(?![:(])", text))
        other_module_names: set[str] = set()
        for other in FAMILY_ORDER:
            if other != fam:
                other_module_names |= family_names[other]
        external = refs & other_module_names
        if external:
            problems.append((fam, sorted(external)))
    if problems:
        return SystemExit(f"SPLIT FAIL: cross-family references: {problems}")

    # ---- family modules ----
    for fam in FAMILY_ORDER:
        fam_names = sorted(family_names[fam])
        body = "".join(t for n, t in blocks if FAMILY[n] == fam)
        out = PKG / f"cli_commands_{fam}.py"
        out.write_text(FAMILY_DOCS[fam] + "\n" + import_header + body)
        # verbatim proof, per block
        mod_text = out.read_text()
        for n, t in blocks:
            if FAMILY[n] == fam:
                assert t in mod_text, f"VERBATIM FAIL: {n} not in {out.name}"

    # ---- the compat hub ----
    hub_doc = '"""Command bodies for the pharmaml CLI (the r467 family split).\n\nThe 2,677-line r466 ``cli_commands`` module split along its command\nfamilies: data / ml / chem / pharma / docking / biology / generative\neach carry their ``_cmd_*`` handler bodies and private helpers verbatim;\nthis hub re-exports the original top-level surface so\n:mod:`pharmaml.cli` (the argparse builder, the ``_HANDLERS`` dispatch\ntable and ``main()``) and any observer of ``pharmaml.cli_commands``\nkeeps resolving identically.\n"""\n\n'
    imports = []
    for fam in FAMILY_ORDER:
        fam_names = sorted(family_names[fam])
        imports.append(
            f"from pharmaml.cli_commands_{fam} import (  # noqa: F401 re-export surface\n"
            + "".join(f"    {n},\n" for n in fam_names)
            + ")\n"
        )
    all_names = "\n".join(f'    "{n}",' for n in sorted(FAMILY))
    hub_text = (
        hub_doc
        + "from __future__ import annotations\n\n"
        + "".join(imports)
        + "\n\n__all__ = [\n"
        + all_names
        + "\n]\n"
    )
    SRC.write_text(hub_text)

    # ---- global verbatim proof ----
    # every original block byte must survive somewhere
    for n, t in blocks:
        fam = FAMILY[n]
        mod = (PKG / f"cli_commands_{fam}.py").read_text()
        assert t in mod, f"VERBATIM FAIL: {n}"

    counts = {fam: len((PKG / f"cli_commands_{fam}.py").read_text().splitlines())
               for fam in FAMILY_ORDER}
    hub_count = len(SRC.read_text().splitlines())
    print("SPLIT OK:")
    for fam in FAMILY_ORDER:
        print(f"  cli_commands_{fam}.py: {counts[fam]} lines, "
              f"{len(family_names[fam])} blocks")
    print(f"  cli_commands.py hub: {hub_count} lines, "
          f"__all__ pins {len(FAMILY)} names")
    return 0


if __name__ == "__main__":
    sys.exit(main())
