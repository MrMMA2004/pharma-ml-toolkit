#!/usr/bin/env python3
"""wave rides re-application — the rollback recovery drill (the r485/
r492/r500/r530 class): the concurrent window applied the r562-r588 rides
to the tracked page files, the sandbox rollback reverted them, and this
script re-applies the FLAT (non-template) rides mechanically from the
staged keys: every staged literal that appears as a complete JSX
attribute value in the target file swaps for the branch-var lookup.
Template keys ({0} slots) and component-binding rides are NOT this
script's — those ride the hand-authored pass. Reports per-key: applied /
not-found / skipped-template."""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path("/home/z/my-project/pharma-ml-toolkit/frontend/src")
STAGE = Path("/home/z/my-project/scratch")

# branch -> (file relative to ROOT, page var)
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
    "dlConfigureModel": ("features/dl/DLPage.tsx", "cfgModelStrings"),
    "dlSaveCheckpoint": ("features/dl/DLPage.tsx", "saveStrings"),
    "dlGnn": ("features/dl/DLPage.tsx", "gnnStrings"),
    "dlMpnn": ("features/dl/DLPage.tsx", "mpnnStrings"),
    "dlSequence": ("features/dl/DLPage.tsx", "seqStrings"),
    "dlAutoencoder": ("features/dl/DLPage.tsx", "aeStrings"),
    "dlTrain": ("features/dl/DLPage.tsx", "trainStrings"),
    "dlSelectDataset": ("features/dl/DLPage.tsx", "dlStrings"),
    "generativeConstraints": ("features/generative/GenerativePage.tsx", "constraintStrings"),
    "generativeGenerate": ("features/generative/GenerativePage.tsx", "generateStrings"),
    "generativeValidate": ("features/generative/GenerativePage.tsx", "validateStrings"),
    "pkpdDiagnostics": ("features/pkpd/PKPDPage.tsx", "diagnosticsStrings"),
    "pkpdFit": ("features/pkpd/PKPDPage.tsx", "fitStrings"),
    "dockingBindingSiteGrid": ("features/docking/DockingPage.tsx", "bindingSiteStrings"),
    "dockingResultsExport": ("features/docking/DockingPage.tsx", "resultsExportStrings"),
    "mdInspect": ("features/md/MDPage.tsx", "inspectStrings"),
    "mdLoadTopology": ("features/md/MDPage.tsx", "loadStrings"),
    "mlDistributions": ("features/ml/DistributionsLane.tsx", "distributionStrings"),
    "mlFeatureSelection": ("features/ml/FeatureSelectionLane.tsx", "featureSelectionStrings"),
    "mlAlgorithmCatalog": ("features/ml/AlgorithmCatalogLane.tsx", "algorithmCatalogStrings"),
    "mlCleaningSampling": ("features/ml/CleaningSamplingLane.tsx", "cleaningSamplingStrings"),
    "mlUnsupervised": ("features/ml/UnsupervisedLearningLane.tsx", "unsupervisedStrings"),
}

LANES = [f"wave1_r{n}" for n in range(562, 577)] + [f"wave3_r{n}" for n in range(583, 589)]

ATTRS = ("aria-label", "aria-labelledby", "placeholder", "title")


def parse_staged(path: Path) -> list[tuple[str, str, str]]:
    """(branch, key, literal) triples; nested blocks skipped (hand pass)."""
    out: list[tuple[str, str, str]] = []
    branch = None
    for line in path.read_text().splitlines():
        m = re.match(r"^#\s*branch(?:es)?:\s*(.*)$", line)
        if m:
            rest = re.split(r" — |\(wave", m.group(1))[0]
            names = [n.strip() for n in rest.split("/")]
            names = [n for n in names if n and re.fullmatch(r"[a-zA-Z0-9_]+", n)]
            branch = names if names else None
            continue
        km = re.match(r'^\s+([a-zA-Z0-9_]+): "(.*)",?$', line)
        if branch and km and len(km.group(1) and "") == 0 or (branch and km):
            if branch and km:
                for b in branch:
                    out.append((b, km.group(1), km.group(2)))
    return out


def main() -> int:
    do_write = "--write" in sys.argv
    lanes = [l for l in LANES if (STAGE / l / "en_keys.txt").exists()]
    triples: list[tuple[str, str, str]] = []
    for lane in lanes:
        triples.extend(parse_staged(STAGE / lane / "en_keys.txt"))
    applied = 0
    notfound: list[str] = []
    skipped: list[str] = []
    files_changed: dict[str, list[str]] = {}
    for branch, key, literal in triples:
        if "{0}" in literal or "{1}" in literal:
            skipped.append(f"{branch}.{key} (template)")
            continue
        if branch not in BRANCH_VAR:
            skipped.append(f"{branch}.{key} (no var map)")
            continue
        relf, var = BRANCH_VAR[branch]
        target = ROOT / relf
        text = target.read_text()
        hit = False
        for attr in ATTRS:
            pat = f'{attr}="{literal}"'
            if pat in text:
                rep = f"{{{var}.{key}}}"
                n = text.count(pat)
                if n > 1:
                    print(f"AMBIG {branch}.{key}: {n} occurrences of {pat!r} in {relf}")
                    hit = True
                    continue
                if do_write:
                    text = text.replace(pat, f'{attr}={rep}')
                files_changed.setdefault(relf, []).append(f"{key} ({attr})")
                hit = True
                applied += 1
                break
        if not hit:
            notfound.append(f"{branch}.{key} :: {literal!r} in {relf}")
        elif do_write:
            target.write_text(text)
    print(f"applied={applied} notfound={len(notfound)} skipped={len(skipped)}")
    for nf in notfound:
        print(f"  NOTFOUND {nf}")
    for sk in skipped:
        print(f"  SKIP {sk}")
    if not do_write:
        print("DRY RUN (no write)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
