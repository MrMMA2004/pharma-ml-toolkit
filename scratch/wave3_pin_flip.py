#!/usr/bin/env python3
"""the escape-aware literal-pin flip (wave 1 + wave 3): every OLD-region
guard pin of a pre-flight literal that a wave lane moved into the
dictionary flips to the lookup-pin form — now covering BOTH the raw
form ('aria-label="lit"') and the backslash-escaped form (apostrophes:
'aria-label="the lane\\'s dataset"'), and BOTH the aria-label and
placeholder/title attribute forms. Intent unchanged."""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path("/home/z/my-project")
GUARDS = ROOT / "pharma-ml-toolkit/tests/test_frontend_i18n.py"
STAGE = ROOT / "scratch"

BRANCH_VAR = {
    "mlApplicabilityDomain": "adStrings",
    "mlAdmet": "admetStrings",
    "mlDta": "dtaStrings",
    "mlMultiobjective": "mooStrings",
    "mlWorkflowBuilder": "builderStrings",
    "mlSemiSupervised": "semiStrings",
    "mlExplainability": "xaiStrings",
    "mlMultiresponse": "mrsStrings",
    "mlExperimentalDesign": "doeStrings",
    "mlSelectDataset": "mlStrings",
    "dlConfigureModel": "cfgModelStrings",
    "dlSaveCheckpoint": "saveStrings",
    "dlGnn": "gnnStrings",
    "dlMpnn": "mpnnStrings",
    "dlSequence": "seqStrings",
    "dlAutoencoder": "aeStrings",
    "dlTrain": "trainStrings",
    "dlSelectDataset": "dlStrings",
    "generativeConstraints": "constraintStrings",
    "generativeGenerate": "generateStrings",
    "generativeValidate": "validateStrings",
    "pkpdDiagnostics": "diagnosticsStrings",
    "pkpdFit": "fitStrings",
    "dockingBindingSiteGrid": "bindingSiteStrings",
    "dockingResultsExport": "resultsExportStrings",
    "mdInspect": "inspectStrings",
    "mdLoadTopology": "loadStrings",
    "mlDistributions": "distributionStrings",
    "mlFeatureSelection": "featureSelectionStrings",
    "mlAlgorithmCatalog": "algorithmCatalogStrings",
    "mlCleaningSampling": "cleaningSamplingStrings",
    "mlUnsupervised": "unsupervisedStrings",
}

LANES = [f"wave1_r{n}" for n in range(562, 577)] + [f"wave3_r{n}" for n in range(583, 589)]

ATTRS = ("aria-label", "placeholder", "title")


def main() -> int:
    lit2pin: dict[str, str] = {}
    for lane in LANES:
        p = STAGE / lane / "en_keys.txt"
        if not p.exists():
            continue
        branch = None
        for line in p.read_text().splitlines():
            m = re.match(r"^#\s*branch(?:es)?:\s*(.*)$", line)
            if m:
                rest = re.split(r" — |\(wave", m.group(1))[0]
                names = [n.strip() for n in rest.split("/")]
                names = [n for n in names if n and re.fullmatch(r"[a-zA-Z0-9_]+", n)]
                branch = names if names else None
                continue
            km = re.match(r'^\s+([a-zA-Z0-9_]+): "(.*)",?$', line)
            if km and branch:
                for b in branch:
                    if b in BRANCH_VAR:
                        lit2pin[km.group(2)] = f"{BRANCH_VAR[b]}.{km.group(1)}"
    print(f"literal->pin mappings: {len(lit2pin)}")

    text = GUARDS.read_text()
    lines = text.splitlines(keepends=True)
    wave_start = next(i for i, l in enumerate(lines) if "the r562-r576 wave" in l)
    flips = 0
    for i in range(wave_start):
        line = lines[i]
        for lit, pin in lit2pin.items():
            if "'" not in lit:
                for attr in ATTRS:
                    old = f"'{attr}=\"{lit}\"'"
                    if old in line:
                        lines[i] = line.replace(old, f'"{pin}"')
                        flips += 1
                        line = lines[i]
            else:
                # the apostrophe literal: the guard writes it backslash-escaped
                esc = lit.replace("'", "\\'")
                for attr in ATTRS:
                    old = f"'{attr}=\"{esc}\"'"
                    if old in line:
                        lines[i] = line.replace(old, f'"{pin}"')
                        flips += 1
                        line = lines[i]
                    oldraw = f"'{attr}=\"{lit}\"'"
                    if oldraw in line:
                        lines[i] = line.replace(oldraw, f'"{pin}"')
                        flips += 1
                        line = lines[i]
    GUARDS.write_text("".join(lines))
    print(f"escape-aware flips applied: {flips}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
