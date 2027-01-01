#!/usr/bin/env python3
"""r456 — the Datasets lane-suite carries to the stage-nav helper.

After the WorkflowShell migration only ONE stage renders at a time, so
every suite that drives a lane must first open the stage exactly the
way a user does (the number-prefixed nav button). The stage map (the
pre-migration section spans, verified against the driven controls):

  DatasetsPage.test.tsx (36 mounts + the §5.1 helper):
    Import      <- the Import + JobRunCard describes (5 mounts)
    Inspect     <- the empty-registry, Inspect + §3.1 deletion
                   describes (11 mounts)
    Clean       <- the DS-2 + DS-5 describes (4 mounts)
    Descriptor  <- the DS-3 register + §2.1 compute describes
                   (11 mounts, one with onNavigate)
    Split       <- the DS-1 strategy describe (3 mounts)
    the §5.1 helper selectDataset renders at Inspect (the registry
    row click), then each caller walks to its lane: Visualize (the
    histogram/stat/similarity/chem tests), Descriptor (the
    missing-value plot tests), Split (the split-diagnostics test).
  StageDSuggestedInputs.test.tsx: the split knobs -> Split (2 mounts).
"""
from pathlib import Path

TESTS = Path("frontend/src/features/datasets/__tests__")


def carry_page_mounts(path, label_for_line, helper_import, extra=None):
    """Line-based (bottom-up) mount replacement: the i-th
    `render(<DatasetsPage ... />);` line becomes the labeled
    renderAtStage call. extra = dict(line -> insert-after lines)."""
    src = path.read_text()
    lines = src.split("\n")
    mounts = [
        i for i, l in enumerate(lines)
        if l.strip().startswith("render(<DatasetsPage")
    ]
    # 0-based indices; process bottom-up
    for i in sorted(mounts, reverse=True):
        label = label_for_line(i + 1)  # 1-based
        stripped = lines[i].strip()
        if stripped == "render(<DatasetsPage />);":
            indent = lines[i][: len(lines[i]) - len(lines[i].lstrip())]
            lines[i] = f'{indent}await renderAtStage("{label}");'
        elif stripped == "render(<DatasetsPage onNavigate={onNavigate} />);":
            indent = lines[i][: len(lines[i]) - len(lines[i].lstrip())]
            lines[i] = (
                f'{indent}await renderAtStage("{label}", '
                "{ onNavigate });"
            )
        else:
            raise AssertionError(f"unhandled mount form at line {i+1}: {stripped!r}")
    if extra:
        for ln in sorted(extra, reverse=True):
            i = ln - 1
            assert lines[i].strip() == "await selectDataset(user);", (
                f"selectDataset call site drift at {ln}: {lines[i]!r}"
            )
            indent = lines[i][: len(lines[i]) - len(lines[i].lstrip())]
            lines.insert(i + 1, extra[ln])
    src = "\n".join(lines)
    # the import trues
    page_import = 'import { DatasetsPage } from "@/features/datasets/DatasetsPage";\n'
    assert src.count(page_import) == 1, (path.name, "page import")
    src = src.replace(page_import, "")
    # drop `render` from the RTL import (the helper owns the mount)
    import re as _re
    m = _re.search(r'import \{([^}]*)\} from "@testing-library/react";', src)
    assert m is not None, (path.name, "rtl import")
    names = [x.strip() for x in m.group(1).split(",") if x.strip()]
    assert "render" in names, (path.name, names)
    names.remove("render")
    fixed = "import { " + ", ".join(names) + ' } from "@testing-library/react";'
    src = src.replace(m.group(0), fixed)
    # the helper import rides after the last vitest import line
    anchor = "import userEvent from \"@testing-library/user-event\";\n"
    assert src.count(anchor) == 1, (path.name, "userEvent anchor")
    src = src.replace(anchor, anchor + helper_import)
    assert "renderAtStage" in src, (path.name, "helper usage")
    path.write_text(src)
    print(f"OK: {path.name} — {len(mounts)} mount carry(ies)")


# ------------------------------------------------- 1. DatasetsPage.test.tsx
LABELS = {
    # Import describe + JobRunCard describe
    254: "Import", 287: "Import", 308: "Import", 342: "Import", 382: "Import",
    # empty-registry + Inspect + deletion describes
    243: "Inspect", 417: "Inspect", 438: "Inspect", 456: "Inspect",
    468: "Inspect", 490: "Inspect", 502: "Inspect", 517: "Inspect",
    544: "Inspect", 572: "Inspect", 591: "Inspect",
    # DS-2 + DS-5 describes
    781: "Clean / Standardize / Select Columns",
    845: "Clean / Standardize / Select Columns",
    903: "Clean / Standardize / Select Columns",
    966: "Clean / Standardize / Select Columns",
    # DS-3 register + §2.1 compute describes
    1042: "Descriptor / Fingerprint Generation",
    1164: "Descriptor / Fingerprint Generation",
    1244: "Descriptor / Fingerprint Generation",
    1302: "Descriptor / Fingerprint Generation",
    1347: "Descriptor / Fingerprint Generation",
    1382: "Descriptor / Fingerprint Generation",
    1435: "Descriptor / Fingerprint Generation",
    1507: "Descriptor / Fingerprint Generation",
    1541: "Descriptor / Fingerprint Generation",
    1586: "Descriptor / Fingerprint Generation",
    1644: "Descriptor / Fingerprint Generation",
    # DS-1 strategy describe
    635: "Split / Leakage Audit",
    685: "Split / Leakage Audit",
    714: "Split / Leakage Audit",
    # the §5.1 helper + the chem-lane direct mount
    1760: "Inspect",
    2246: "Inspect",
}

WALKS = {
    1811: '    await gotoStage("Visualize");',
    1866: '    await gotoStage("Visualize");',
    1909: '    await gotoStage("Descriptor / Fingerprint Generation");',
    1962: '    await gotoStage("Descriptor / Fingerprint Generation");',
    2011: '    await gotoStage("Split / Leakage Audit");',
    2062: '    await gotoStage("Visualize");',
    2159: '    await gotoStage("Visualize");',
    2220: '    await gotoStage("Visualize");',
}

carry_page_mounts(
    TESTS / "DatasetsPage.test.tsx",
    lambda ln: LABELS[ln],
    'import { gotoStage, renderAtStage } from "./dsStageNav";\n',
    extra=WALKS,
)

# the chem-lane direct mount (2246): after the row await, walk to
# Visualize before clicking Generate
path = TESTS / "DatasetsPage.test.tsx"
src = path.read_text()
old_chem = """    render(<DatasetsPage />);
    await screen.findByText("solubility.csv");

    await user.click(
      screen.getByRole("button", { name: "Generate the figure" }),
    );"""
new_chem = """    await renderAtStage("Inspect");
    await screen.findByText("solubility.csv");
    await gotoStage("Visualize");

    await user.click(
      screen.getByRole("button", { name: "Generate the figure" }),
    );"""
assert src.count(old_chem) == 1, "the chem-lane direct mount anchor"
src = src.replace(old_chem, new_chem)
path.write_text(src)
print("OK: DatasetsPage.test.tsx — the chem-lane walk trued")

# --------------------------------------- 2. StageDSuggestedInputs.test.tsx
sd = TESTS / "StageDSuggestedInputs.test.tsx"
src = sd.read_text()
old_mount = "    render(<DatasetsPage />);"
assert src.count(old_mount) == 2, src.count(old_mount)
src = src.replace(
    old_mount,
    '    await renderAtStage("Split / Leakage Audit");',
)
page_import = 'import { DatasetsPage } from "@/features/datasets/DatasetsPage";\n'
assert src.count(page_import) == 1
src = src.replace(page_import, "")
import re as _re
m = _re.search(r'import \{([^}]*)\} from "@testing-library/react";', src)
names = [x.strip() for x in m.group(1).split(",") if x.strip()]
assert "render" in names
names.remove("render")
fixed = "import { " + ", ".join(names) + ' } from "@testing-library/react";'
src = src.replace(m.group(0), fixed)
anchor = "import userEvent from \"@testing-library/user-event\";\n"
assert src.count(anchor) == 1
src = src.replace(
    anchor, anchor + 'import { renderAtStage } from "./dsStageNav";\n'
)
sd.write_text(src)
print("OK: StageDSuggestedInputs.test.tsx — 2 mounts carried to Split")
print("ALL THE DATASETS SUITES CARRIED")
