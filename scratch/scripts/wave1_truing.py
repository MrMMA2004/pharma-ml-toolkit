#!/usr/bin/env python3
"""wave1 truing pass — the stale-pin class (the r498/r532-561 convention,
intent unchanged): (a) the old consumes-guards' positive machine-aria
pins flip to the page-var lookup form for every literal Wave 1 rode;
(b) the old bilingual-count guards bump to the post-splice inventory;
(c) the five flagged new-guard over-specifications true to the honest
forms. Output: the diff count applied; run pytest after to confirm."""
from __future__ import annotations

import re
from pathlib import Path

ROOT = Path("/home/z/my-project")
GUARDS = ROOT / "pharma-ml-toolkit/tests/test_frontend_i18n.py"
STAGE = ROOT / "scratch"
FRONTEND = ROOT / "pharma-ml-toolkit/frontend"

# branch -> (page file, page var)
BRANCH_VAR = {
    "mlApplicabilityDomain": ("features/ml/MLPage.tsx", "adStrings"),
    "mlAdmet": ("features/ml/MLPage.tsx", "admetStrings"),
    "mlDta": ("features/ml/MLPage.tsx", "dtaStrings"),
    "mlMultiobjective": ("features/ml/MLPage.tsx", "mooStrings"),
    "mlWorkflowBuilder": ("features/ml/MLPage.tsx", "builderStrings"),
    "mlSemiSupervised": ("features/ml/MLPage.tsx", "semiStrings"),
    "mlExplainability": ("features/ml/MLPage.tsx", "xaiStrings"),
    "mlMultiresponse": ("features/ml/MLPage.tsx", "mrsStrings"),
    "mlExperimentalDesign": ("features/ml/MLPage.tsx", "doeStrings"),
    "mlSelectDataset": ("features/ml/MLPage.tsx", "mlStrings"),
    "dlGnn": ("features/dl/DLPage.tsx", "gnnStrings"),
    "dlMpnn": ("features/dl/DLPage.tsx", "mpnnStrings"),
    "dlSequence": ("features/dl/DLPage.tsx", "seqStrings"),
    "dlAutoencoder": ("features/dl/DLPage.tsx", "aeStrings"),
    "dlSaveCheckpoint": ("features/dl/DLPage.tsx", "saveStrings"),
    "dlConfigureModel": ("features/dl/DLPage.tsx", "cfgModelStrings"),
    "dlTrain": ("features/dl/DLPage.tsx", "trainStrings"),
    "dlSelectDataset": ("features/dl/DLPage.tsx", "dlStrings"),
    "generativeGenerate": ("features/generative/GenerativePage.tsx", "generateStrings"),
    "generativeConstraints": ("features/generative/GenerativePage.tsx", "constraintStrings"),
    "generativeValidate": ("features/generative/GenerativePage.tsx", "validateStrings"),
}

# guard name -> new branch count (measured from the live dictionaries
# by the caller below; these are the expected post-splice values)
COUNT_BUMPS = {
    "test_the_ml_select_dataset_branches_are_bilingual": 5,
    "test_the_dl_select_dataset_branch_is_bilingual": 4,
    "test_the_dl_configure_model_branch_is_bilingual": 9,
    "test_the_dl_train_branch_is_bilingual": 15,
    "test_the_dl_save_checkpoint_branch_is_bilingual": 35,
    "test_the_dl_gnn_branch_is_bilingual": 43,
    "test_the_dl_mpnn_branch_is_bilingual": 25,
    "test_the_dl_sequence_branch_is_bilingual": 28,
    "test_the_dl_autoencoder_branch_is_bilingual": 16,
    "test_the_generative_generate_branch_is_bilingual": 64,
    "test_the_generative_constraints_branch_is_bilingual": 62,
    "test_the_generative_validate_branch_is_bilingual": 36,
    "test_the_ml_admet_branch_is_bilingual": 7,
    "test_the_ml_applicability_domain_branch_is_bilingual": 79,
    "test_the_ml_dta_branch_is_bilingual": 12,
    "test_the_ml_multiobjective_branch_is_bilingual": 35,
    "test_the_ml_workflow_builder_branch_is_bilingual": 40,
    "test_the_ml_semi_supervised_branch_is_bilingual": 54,
    "test_the_ml_explainability_branch_is_bilingual": 58,
    "test_the_ml_multiresponse_branch_is_bilingual": 61,
    "test_the_ml_experimental_design_branch_is_bilingual": 118,
}


def parse_staged(path: Path) -> dict[str, str]:
    """key -> en value, from the staged en_keys.txt blocks."""
    out: dict[str, str] = {}
    for line in path.read_text().splitlines():
        m = re.match(r"^\s+([a-zA-Z0-9_]+):\s+\"(.*)\",$", line)
        if m:
            out[m.group(1)] = m.group(2)
    return out


def main() -> int:
    # 1) build literal -> (var, key) from the staged en keys
    lit2pin: dict[str, str] = {}
    for lane in range(562, 577):
        d = STAGE / f"wave1_r{lane}"
        branch = None
        for line in (d / "en_keys.txt").read_text().splitlines():
            m = re.match(r"^#\s*branch:\s*([a-zA-Z0-9_]+)", line)
            if m:
                branch = m.group(1)
                continue
            km = re.match(r"^\s+([a-zA-Z0-9_]+):\s+\"(.*)\",$", line)
            if km and branch:
                var = BRANCH_VAR[branch][1]
                lit2pin[km.group(2)] = f"{var}.{km.group(1)}"
    print(f"literal->pin mappings: {len(lit2pin)}")

    text = GUARDS.read_text()
    lines = text.splitlines(keepends=True)
    wave_start = next(i for i, l in enumerate(lines) if "the r562-r576 wave" in l)

    # 2) flip the stale machine-aria pins (only in the OLD region)
    flips = 0
    for i in range(wave_start):
        line = lines[i]
        for lit, pin in lit2pin.items():
            old = f"'aria-label=\"{lit}\"'"
            if old in line:
                lines[i] = line.replace(old, f'"{pin}"')
                flips += 1
                line = lines[i]
    print(f"aria-pin flips: {flips}")

    # 3) bump the bilingual counts by guard name
    def bump_guard(name: str, new_count: int) -> int:
        start = next((i for i, l in enumerate(lines) if f"def {name}(" in l), None)
        if start is None:
            raise SystemExit(f"FATAL: guard not found: {name}")
        for j in range(start, start + 80):
            m = re.match(r"^(\s+assert sorted\(en_branch\) == sorted\(fa_branch\) and len\(en_branch\) == )(\d+)$", lines[j].rstrip("\n"))
            if m:
                old_count = int(m.group(2))
                lines[j] = f"{m.group(1)}{new_count}\n"
                return old_count
        raise SystemExit(f"FATAL: count assert not found in {name}")

    for name, new_count in COUNT_BUMPS.items():
        old = bump_guard(name, new_count)
        print(f"  {name}: {old} -> {new_count}")

    GUARDS.write_text("".join(lines))
    print("truing script (part 1) applied")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
