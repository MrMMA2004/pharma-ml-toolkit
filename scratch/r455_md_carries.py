#!/usr/bin/env python3
"""r455 — the eight MD lane-suite carries to the stage-nav helper (the
re-land after the twenty-fifth rollback; the first flight's verified
content, byte-rebuilt from the round's own authored source).

After the WorkflowShell migration only ONE stage renders at a time, so
every suite that drives a lane must first open the stage exactly the
way a user does (the number-prefixed nav button). The stage map (the
pre-migration section spans, verified against the driven controls):

  TrajectoryUploadLane      -> Load Topology/Trajectory (stage 1)
  MovingAverageWindowLane   -> Load Topology/Trajectory (the .xvg
                               window field) -> Select Analysis (the
                               xvg-stats mode) -> Run Selected Analysis
  SuggestedAnalysisOptions  -> Load Topology/Trajectory (the inline
                               stack + Load & validate) -> Select
                               Analysis (the PCA mode + fields) ->
                               Run Selected Analysis
  CvSeriesCard              -> Select Analysis (the CV card + demo) ->
                               Run Selected Analysis -> Inspect (the
                               CV verdict + figures)
  HbondTimelineCard         -> Select Analysis (the H-bond card +
                               demo) -> Run Selected Analysis ->
                               Inspect
  PlifOccupancyCard         -> Select Analysis (the PLIF card + demo)
                               -> Run Selected Analysis -> Inspect
  RdfDihedralLane           -> Load Topology/Trajectory (the load
                               walk) -> Select Analysis (the g(r)/
                               dihedral card) -> Run Selected Analysis
                               -> Inspect (the bundle + curves)
  ResultCharts              -> the load walk + Select Analysis (the
                               PCA/ENM modes) -> Run Selected Analysis
                               -> Inspect (the figures); the RMSD
                               Visualize-stage test walks to Visualize
"""
from pathlib import Path
import re

TESTS = Path("frontend/src/features/md/__tests__")
RENDER = "    render(<MDPage />);"

GOTO_SA = '    await gotoStage("Select Analysis");\n'
GOTO_RUN = '    await gotoStage("Run Selected Analysis");\n'
GOTO_INSP = '    await gotoStage("Inspect");\n'
GOTO_VIS = '    await gotoStage("Visualize");\n'

EXEC_OLD = """    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );"""
EXEC_NEW = GOTO_RUN + """    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );"""

PCA_CLICK_OLD = """    await userEvent.click(
      screen.getByRole("button", { name: /Standalone trajectory PCA/ }),
    );"""
PCA_CLICK_NEW = GOTO_SA + """    await userEvent.click(
      screen.getByRole("button", { name: /Standalone trajectory PCA/ }),
    );"""

ENM_CLICK_OLD = """    await userEvent.click(
      await screen.findByRole("button", {
        name: /Elastic-network ANM fluctuations/,
      }),
    );"""
ENM_CLICK_NEW = GOTO_SA + """    await userEvent.click(
      await screen.findByRole("button", {
        name: /Elastic-network ANM fluctuations/,
      }),
    );"""

XVG_MODE_OLD = """    await userEvent.click(
      screen.getByRole("button", {
        name: /series stats \\+ moving average/,
      }),
    );"""
XVG_MODE_NEW = GOTO_SA + """    await userEvent.click(
      screen.getByRole("button", {
        name: /series stats \\+ moving average/,
      }),
    );"""

RDF_BOX_OLD = """    await loadInlineStack();
    await userEvent.click(
      screen.getByLabelText("the g(r) include checkbox"),
    );"""
RDF_BOX_NEW = """    await loadInlineStack();
    await gotoStage("Select Analysis");
    await userEvent.click(
      screen.getByLabelText("the g(r) include checkbox"),
    );"""

DIHE_BOX_OLD = """    await loadInlineStack();
    await userEvent.click(
      screen.getByLabelText("the dihedral-distributions include checkbox"),
    );"""
DIHE_BOX_NEW = """    await loadInlineStack();
    await gotoStage("Select Analysis");
    await userEvent.click(
      screen.getByLabelText("the dihedral-distributions include checkbox"),
    );"""


def carry(fname, targets, seg_edits, helper_import):
    """Replace the i-th `render(<MDPage />);` with the i-th stage
    target via renderAtStage, apply the i-th segment's anchored edits
    (the walk insertions), and true the imports (render leaves the RTL
    import — the helper owns the mount; the MDPage import retires with
    the direct mounts)."""
    path = TESTS / fname
    src = path.read_text()
    n = src.count(RENDER)
    assert n == len(targets), (fname, n, len(targets))
    parts = src.split(RENDER)
    out = parts[0]
    for i, target in enumerate(targets):
        seg = parts[i + 1]
        for old, new in seg_edits[i]:
            assert seg.count(old) == 1, (fname, i, old[:70])
            seg = seg.replace(old, new)
        out += '    await renderAtStage("' + target + '");' + seg
    src = out
    page_import = 'import { MDPage } from "@/features/md/MDPage";'
    assert src.count(page_import) == 1, (fname, "page import")
    src = src.replace(page_import, helper_import)
    m = re.search(r'import \{([^}]*)\} from "@testing-library/react";', src)
    assert m is not None, (fname, "rtl import")
    names = [x.strip() for x in m.group(1).split(",") if x.strip()]
    assert "render" in names, (fname, names)
    names.remove("render")
    fixed = "import { " + ", ".join(names) + ' } from "@testing-library/react";'
    src = src.replace(m.group(0), fixed)
    assert "renderAtStage" in src, (fname, "helper usage")
    path.write_text(src)
    print(f"OK: {fname} — {len(targets)} carry walk(s)")


BOTH = 'import { gotoStage, renderAtStage } from "./mdStageNav";'
ONLY = 'import { renderAtStage } from "./mdStageNav";'

# 1. TrajectoryUploadLane — everything rides stage 1
carry(
    "TrajectoryUploadLane.test.tsx",
    ["Load Topology/Trajectory", "Load Topology/Trajectory"],
    [[], []],
    ONLY,
)

# 2. MovingAverageWindowLane — the .xvg window rides stage 1; the mode
# button rides Select Analysis; Execute rides Run Selected Analysis
carry(
    "MovingAverageWindowLane.test.tsx",
    ["Load Topology/Trajectory", "Load Topology/Trajectory"],
    [
        [(XVG_MODE_OLD, XVG_MODE_NEW), (EXEC_OLD, EXEC_NEW)],
        [(XVG_MODE_OLD, XVG_MODE_NEW), (EXEC_OLD, EXEC_NEW)],
    ],
    BOTH,
)

# 3. SuggestedAnalysisOptions — test 1 walks the load lane then the
# PCA mode; test 2's H-bond cutoff card renders on Select Analysis
carry(
    "SuggestedAnalysisOptions.test.tsx",
    ["Load Topology/Trajectory", "Select Analysis"],
    [
        [(PCA_CLICK_OLD, PCA_CLICK_NEW), (EXEC_OLD, EXEC_NEW)],
        [],
    ],
    BOTH,
)

# 4. CvSeriesCard — the CV card rides Select Analysis; the verdict +
# the figures ride Inspect
carry(
    "CvSeriesCard.test.tsx",
    ["Select Analysis"] * 6,
    [
        [],
        [
            (EXEC_OLD, EXEC_NEW),
            (
                "    // the verdict renders: the summary line + the stats table + the",
                GOTO_INSP
                + "    // the verdict renders: the summary line + the stats table + the",
            ),
        ],
        [
            (EXEC_OLD, EXEC_NEW),
            (
                '    await waitFor(() => {\n      expect(screen.getByTestId("plotly-trace-0").textContent).toEqual(',
                GOTO_INSP
                + '    await waitFor(() => {\n      expect(screen.getByTestId("plotly-trace-0").textContent).toEqual(',
            ),
        ],
        [(EXEC_OLD, EXEC_NEW)],
        [(EXEC_OLD, EXEC_NEW)],
        [(EXEC_OLD, EXEC_NEW)],
    ],
    BOTH,
)

# 5. HbondTimelineCard — the same shape as the CV card
carry(
    "HbondTimelineCard.test.tsx",
    ["Select Analysis"] * 5,
    [
        [],
        [
            (EXEC_OLD, EXEC_NEW),
            (
                "    // the verdict renders: the summary line + the mean/min/max row",
                GOTO_INSP
                + "    // the verdict renders: the summary line + the mean/min/max row",
            ),
        ],
        [
            (EXEC_OLD, EXEC_NEW),
            (
                "    // the H-bond timeline trace rides the figure's data, verbatim",
                GOTO_INSP
                + "    // the H-bond timeline trace rides the figure's data, verbatim",
            ),
        ],
        [(EXEC_OLD, EXEC_NEW)],
        [(EXEC_OLD, EXEC_NEW)],
    ],
    BOTH,
)

# 6. PlifOccupancyCard — the same shape
carry(
    "PlifOccupancyCard.test.tsx",
    ["Select Analysis"] * 5,
    [
        [],
        [
            (EXEC_OLD, EXEC_NEW),
            (
                "    // the verdict renders: the summary line + the totals chips + the",
                GOTO_INSP
                + "    // the verdict renders: the summary line + the totals chips + the",
            ),
        ],
        [
            (EXEC_OLD, EXEC_NEW),
            (
                "    // the heatmap trace rides the figure's data: one z row per",
                GOTO_INSP
                + "    // the heatmap trace rides the figure's data: one z row per",
            ),
        ],
        [(EXEC_OLD, EXEC_NEW)],
        [(EXEC_OLD, EXEC_NEW)],
    ],
    BOTH,
)

# 7. RdfDihedralLane — the load walk rides stage 1; the g(r)/dihedral
# card rides Select Analysis; the bundle + curves ride Inspect
carry(
    "RdfDihedralLane.test.tsx",
    [
        "Select Analysis",
        "Load Topology/Trajectory",
        "Load Topology/Trajectory",
        "Load Topology/Trajectory",
        "Load Topology/Trajectory",
    ],
    [
        [],
        [
            (EXEC_OLD, EXEC_NEW),
            (
                "    // the bundle renders, the structure blocks do not (the card's own",
                GOTO_INSP
                + "    // the bundle renders, the structure blocks do not (the card's own",
            ),
        ],
        [
            (RDF_BOX_OLD, RDF_BOX_NEW),
            (EXEC_OLD, EXEC_NEW),
            (
                "    // the g(r) block renders with the engine's own curve",
                GOTO_INSP
                + "    // the g(r) block renders with the engine's own curve",
            ),
        ],
        [
            (DIHE_BOX_OLD, DIHE_BOX_NEW),
            (EXEC_OLD, EXEC_NEW),
            (
                "    // the dihedral block renders: the header + the histogram bar",
                GOTO_INSP
                + "    // the dihedral block renders: the header + the histogram bar",
            ),
        ],
        [(DIHE_BOX_OLD, DIHE_BOX_NEW), (EXEC_OLD, EXEC_NEW)],
    ],
    BOTH,
)

# 8. ResultCharts — the load walk + the PCA/ENM modes; the figures
# ride Inspect; the RMSD curve test rides Visualize
carry(
    "ResultCharts.test.tsx",
    [
        "Load Topology/Trajectory",
        "Load Topology/Trajectory",
        "Load Topology/Trajectory",
        "Select Analysis",
        "Load Topology/Trajectory",
    ],
    [
        [
            (EXEC_OLD, EXEC_NEW),
            (
                "    // the inline rmsf curve renders through the shared PlotlyFigure",
                GOTO_INSP
                + "    // the inline rmsf curve renders through the shared PlotlyFigure",
            ),
        ],
        [
            (PCA_CLICK_OLD, PCA_CLICK_NEW),
            (EXEC_OLD, EXEC_NEW),
            (
                "    // the PC1 × PC2 scatter: one marker per frame over the first two",
                GOTO_INSP
                + "    // the PC1 × PC2 scatter: one marker per frame over the first two",
            ),
        ],
        [
            (PCA_CLICK_OLD, PCA_CLICK_NEW),
            (EXEC_OLD, EXEC_NEW),
            (
                "    // the honest stated note — no fabricated plane",
                GOTO_INSP
                + "    // the honest stated note — no fabricated plane",
            ),
        ],
        [
            (ENM_CLICK_OLD, ENM_CLICK_NEW),
            (EXEC_OLD, EXEC_NEW),
            (
                '    const traces = await waitFor(() => {\n      const figure = stubState.figures.get("fluctuation versus atom");',
                GOTO_INSP
                + '    const traces = await waitFor(() => {\n      const figure = stubState.figures.get("fluctuation versus atom");',
            ),
        ],
        [
            (EXEC_OLD, EXEC_NEW),
            (
                "    // the Visualize-stage RMSD curve carries the same customdata pairs",
                GOTO_VIS
                + "    // the Visualize-stage RMSD curve carries the same customdata pairs",
            ),
        ],
    ],
    BOTH,
)

print("ALL EIGHT SUITES CARRIED")
