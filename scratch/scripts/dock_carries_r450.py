#!/usr/bin/env python3
"""r450 — the ten Docking lane-suite carries to the stage-nav helper.

After the WorkflowShell migration only ONE stage renders at a time, so
every suite that drives a lane must first open the stage exactly the
way a user does (the number-prefixed nav button). The stage map (the
pre-migration section spans, verified against the driven controls):

  BadResidueLane        -> Prepare Receptor   (stage 3)
  CampaignLane          -> Run Docking        (stage 6)
  DockFigureLane        -> Inspect Poses (t1-2, stage 7) + Analyze
                           Interactions (t3, stage 8)
  DockingLifecycleLane  -> the walk: Select Ligands -> Prepare
                           Receptor -> Run Docking (stages 1/3/6)
  GridBoxSuggestedInputs-> Define Binding Site/Grid (stage 4) + the
                           campaign walk to Run Docking (stage 6)
  PosePlifCharts        -> Inspect Poses (t1-2) + Analyze
                           Interactions (t3-4)
  PosesVsControlLane    -> Inspect Poses       (stage 7)
  ReceptorFormatLane    -> Prepare Receptor    (stage 3)
  StageDSuggestedInputs -> Run Docking         (stage 6)
  StructureImportLane   -> Prepare Receptor    (stage 3)
"""
from pathlib import Path

TESTS = Path("frontend/src/features/docking/__tests__")
RENDER = "    render(<DockingPage />);"


def carry(
    fname: str,
    targets: list[str],
    import_variants: dict[str, str] | None = None,
) -> None:
    """Replace the i-th `render(<DockingPage />);` with the i-th stage
    target via renderAtStage, true the imports (render and the direct
    DockingPage mount retire; the helper owns them now)."""
    path = TESTS / fname
    src = path.read_text()
    n = src.count(RENDER)
    assert n == len(targets), (fname, n, len(targets))
    parts = src.split(RENDER)
    out = parts[0]
    for i, target in enumerate(targets):
        out += f'    await renderAtStage("{target}");' + parts[i + 1]
    src = out
    # the import trues: render leaves the RTL import (the helper owns
    # the mount), the DockingPage import retires with the direct mounts
    if import_variants:
        for old, new in import_variants.items():
            assert src.count(old) == 1, (fname, old)
            src = src.replace(old, new)
    rtl = 'import { render, screen, waitFor } from "@testing-library/react";'
    if src.count(rtl) == 1:
        src = src.replace(
            rtl, 'import { screen, waitFor } from "@testing-library/react";'
        )
    rtl2 = "import { fireEvent, render, screen, waitFor, within } from \"@testing-library/react\";"
    if src.count(rtl2) == 1:
        src = src.replace(
            rtl2,
            "import { fireEvent, screen, waitFor, within } from \"@testing-library/react\";",
        )
    rtl3 = "import { render, screen, waitFor, within } from \"@testing-library/react\";"
    if src.count(rtl3) == 1:
        src = src.replace(
            rtl3,
            'import { screen, waitFor, within } from "@testing-library/react";',
        )
    page_import = 'import { DockingPage } from "@/features/docking/DockingPage";\n'
    assert src.count(page_import) == 1, (fname, "page import")
    src = src.replace(page_import, "")
    needs_goto = "gotoStage(" in src and "renderAtStage" in src
    helper = (
        'import { gotoStage, renderAtStage } from "./dockStageNav";\n'
        if needs_goto
        else 'import { renderAtStage } from "./dockStageNav";\n'
    )
    anchor = 'import { DockingPage } from "@/features/docking/DockingPage";'
    # the page import was removed above; insert the helper where it was
    idx = src.index("import userEvent")
    end = src.index("\n", idx) + 1
    # place the helper import after the last testing import line
    src = src[:end] + helper.rstrip("\n") + "\n" + src[end:]
    assert "renderAtStage" in src
    path.write_text(src)
    print(f"OK: {fname} — {len(targets)} carry walk(s)")


carry("BadResidueLane.test.tsx", ["Prepare Receptor"] * 5)
carry("CampaignLane.test.tsx", ["Run Docking"] * 3)
carry(
    "DockFigureLane.test.tsx",
    ["Inspect Poses", "Inspect Poses", "Analyze Interactions"],
)
carry("PosesVsControlLane.test.tsx", ["Inspect Poses"] * 3)
carry("ReceptorFormatLane.test.tsx", ["Prepare Receptor"] * 3)
carry("StructureImportLane.test.tsx", ["Prepare Receptor"] * 4)
carry(
    "PosePlifCharts.test.tsx",
    ["Inspect Poses", "Inspect Poses", "Analyze Interactions", "Analyze Interactions"],
)

# --------------------------------------------------------- the special cases
# DockingLifecycleLane — the three-stage walk, in-test
path = TESTS / "DockingLifecycleLane.test.tsx"
src = path.read_text()
old = '''    const user = userEvent.setup();
    render(<DockingPage />);

    // fill the form: one ligand SMILES + a receptor block
    await user.type(
      screen.getByLabelText("the ligand SMILES list"),
      "CCO",
    );
    await user.type(
      screen.getByLabelText("the pasted receptor text"),
      "ATOM      1  CA  ALA A   1      1.000  2.000  3.000",
    );

    const submit = screen.getByRole("button", { name: "Dock ligands" });'''
new = '''    const user = userEvent.setup();
    // the r450 multi-stage carry walk: the ligand list (stage 1), the
    // receptor paste lane (stage 3), and the dock submit (stage 6) are
    // separate shell stages now — the test walks the rail exactly the
    // way a user does, the page-level state carrying between stages
    await renderAtStage("Select Ligands");

    // fill the form: one ligand SMILES + a receptor block
    await user.type(
      screen.getByLabelText("the ligand SMILES list"),
      "CCO",
    );
    await gotoStage("Prepare Receptor");
    await user.type(
      screen.getByLabelText("the pasted receptor text"),
      "ATOM      1  CA  ALA A   1      1.000  2.000  3.000",
    );
    await gotoStage("Run Docking");

    const submit = screen.getByRole("button", { name: "Dock ligands" });'''
assert src.count(old) == 1, "lifecycle body anchor"
src = src.replace(old, new)
rtl = 'import { render, screen, waitFor } from "@testing-library/react";'
assert src.count(rtl) == 1
src = src.replace(rtl, 'import { screen, waitFor } from "@testing-library/react";')
page_import = 'import { DockingPage } from "@/features/docking/DockingPage";\n'
assert src.count(page_import) == 1
src = src.replace(page_import, "")
idx = src.index("import userEvent")
end = src.index("\n", idx) + 1
src = (
    src[:end]
    + 'import { gotoStage, renderAtStage } from "./dockStageNav";\n'
    + src[end:]
)
path.write_text(src)
print("OK: DockingLifecycleLane.test.tsx — the walk")

# GridBoxSuggestedInputs — the helper rides stage 4; runCampaign walks
path = TESTS / "GridBoxSuggestedInputs.test.tsx"
src = path.read_text()
old_helper = '''async function renderDockingPage() {
  render(<DockingPage />);
  await screen.findByTestId("campaign-card");
}'''
new_helper = '''async function renderDockingPage() {
  // the r450 carry: the grid-box panel rides the Define Binding
  // Site/Grid stage (the campaign card the old sentinel awaited lives
  // on the Run Docking stage now)
  await renderAtStage("Define Binding Site/Grid");
}'''
assert src.count(old_helper) == 1, "gridbox helper anchor"
src = src.replace(old_helper, new_helper)
old_campaign = '''async function runCampaign() {
  await userEvent.type(
    screen.getByLabelText("the campaign ligand PDBQT blocks"),'''
new_campaign = '''async function runCampaign() {
  // the r450 carry walk: the campaign lane rides the Run Docking stage
  await gotoStage("Run Docking");
  await userEvent.type(
    screen.getByLabelText("the campaign ligand PDBQT blocks"),'''
assert src.count(old_campaign) == 1, "gridbox campaign anchor"
src = src.replace(old_campaign, new_campaign)
rtl = "import { fireEvent, render, screen, waitFor, within } from \"@testing-library/react\";"
assert src.count(rtl) == 1
src = src.replace(
    rtl,
    "import { fireEvent, screen, waitFor, within } from \"@testing-library/react\";",
)
page_import = 'import { DockingPage } from "@/features/docking/DockingPage";\n'
assert src.count(page_import) == 1
src = src.replace(page_import, "")
idx = src.index("import userEvent")
end = src.index("\n", idx) + 1
src = (
    src[:end]
    + 'import { gotoStage, renderAtStage } from "./dockStageNav";\n'
    + src[end:]
)
path.write_text(src)
print("OK: GridBoxSuggestedInputs.test.tsx — the helper + the campaign walk")

# StageDSuggestedInputs — the helper rides stage 6
path = TESTS / "StageDSuggestedInputs.test.tsx"
src = path.read_text()
assert src.count(old_helper) == 1, "stageD helper anchor"
src = src.replace(
    old_helper,
    '''async function renderDockingPage() {
  // the r450 carry: the §6.3 dock-form knobs (exhaustiveness, seed)
  // and the campaign lane both ride the Run Docking stage
  await renderAtStage("Run Docking");
}''',
)
rtl = "import { fireEvent, render, screen, waitFor, within } from \"@testing-library/react\";"
assert src.count(rtl) == 1
src = src.replace(
    rtl,
    "import { fireEvent, screen, waitFor, within } from \"@testing-library/react\";",
)
page_import = 'import { DockingPage } from "@/features/docking/DockingPage";\n'
assert src.count(page_import) == 1
src = src.replace(page_import, "")
idx = src.index("import userEvent")
end = src.index("\n", idx) + 1
src = (
    src[:end]
    + 'import { renderAtStage } from "./dockStageNav";\n'
    + src[end:]
)
path.write_text(src)
print("OK: StageDSuggestedInputs.test.tsx — the helper")
print("ALL TEN SUITES CARRIED")
