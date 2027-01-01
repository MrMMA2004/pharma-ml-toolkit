#!/usr/bin/env python3
"""r455 — the Molecular Dynamics Analysis WorkflowShell migration (the
seventh per-workspace shell landing, part27 Phase 5; RE-LANDED after the
TWENTY-FIFTH sandbox rollback ate the in-flight session's uncommitted
work — the transform is byte-rebuilt from the round's own authored
source). Transforms MDPage.tsx per the r444-r450 discipline: the page
mounts the shared WorkflowShell with a page-local MD_STAGES registry
(the seven §11.7 stages, ids/labels/descriptions mirroring
workflows/definitions.ts verbatim — the registry is the Phase-5
canonical the page trues INTO: the two r442-renamed labels "Run
Selected Analysis"/"Inspect" replace the page's own
"Execute"/"Inspect Results" headings), the old per-section StageHeader
wrappers retire (the shell owns the stage headings), and every domain
lane's content stays verbatim behind its stage gate.

The lockstep edits ride the same script:
  * workspaces.ts + definitions.ts — the MD summary trued together (the
    no-drift parity: the arrow chain carries the registry labels);
  * App.tsx — the exact-section routing pair wired to the page;
  * definitions.test.ts — the MD parity member (ids AND labels);
  * tests/test_workflow_contract_r442.py — the Python twin (the anchor
    the corrected snake_case _extract_supported_algorithms form);
  * stage_d_width_guard.test.tsx — the MDPage member trued to the
    PKPD/r443 shape (the page rides the shell's own max-w-screen-2xl).
"""
from pathlib import Path

# ----------------------------------------------------------------- the page
PAGE = Path("frontend/src/features/md/MDPage.tsx")
src = PAGE.read_text()

# ---------------------------------------------------------------- 1. imports
old_demo_import = 'import { DemoDataSection } from "@/components/demo/DemoDataSection";'
new_demo_import = (
    'import { DemoDataSection } from "@/components/demo/DemoDataSection";\n'
    "import {\n"
    "  WorkflowShell,\n"
    "  type WorkflowStageDef,\n"
    '} from "@/components/workflow/WorkflowShell";'
)
assert src.count(old_demo_import) == 1, "DemoDataSection import anchor"
src = src.replace(old_demo_import, new_demo_import)

# retire the lucide import entirely — all seven icons were StageHeader-
# only (each used exactly once, in the retired stage headings' icon props)
old_icons = """import {
  ArrowDownToLine,
  Atom,
  ClipboardCheck,
  ClipboardList,
  LineChart,
  Play,
  ShieldCheck,
} from "lucide-react";
"""
assert src.count(old_icons) == 1, "lucide import anchor"
src = src.replace(old_icons, "", 1)

# --------------------------------------------- 2. retire the StageHeader def
old_def = """/** A numbered workflow stage header (§11.7's fixed order). */
function StageHeader({
  index,
  title,
  hint,
  icon,
  children,
}: {
  index: number;
  title: string;
  hint: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-8">
      <div className="flex items-center gap-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--color-muted)] text-xs font-semibold text-[var(--color-muted-foreground)]">
          {index}
        </span>
        <h2 className="text-lg font-semibold text-[var(--color-foreground)]">{title}</h2>
        {icon ?? null}
        <span className="text-xs text-[var(--color-muted-foreground)]">{hint}</span>
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

"""
assert src.count(old_def) == 1, "StageHeader definition anchor"
src = src.replace(old_def, "")

# ------------------------------------------------ 3. the registry + the props
registry = '''/** part27 Phase 5 (r455) — the Molecular Dynamics Analysis page's
 *  stage registry, mirroring the definitions.ts block verbatim: the
 *  seven §11.7 stages in the shipped order. The registry is the
 *  Phase-5 canonical the page trues INTO (the r442 note): the page's
 *  own "Execute"/"Inspect Results" headings follow the r443-renamed
 *  registry labels "Run Selected Analysis"/"Inspect" at this
 *  migration, the stage ids never renamed. */
const MD_STAGES: readonly WorkflowStageDef[] = [
  {
    id: "load-topology-trajectory",
    label: "Load Topology/Trajectory",
    description:
      "Bring the simulation's topology and trajectory pair in.",
  },
  {
    id: "validate",
    label: "Validate",
    description:
      "Check the topology/trajectory consistency before analysis.",
  },
  {
    id: "select-analysis",
    label: "Select Analysis",
    description:
      "Pick the documented trajectory analyses — RMSD/RMSF, geometry, the trajectory metrics.",
  },
  {
    id: "execute",
    label: "Run Selected Analysis",
    description:
      "Run the analysis as a real job with cancellation.",
  },
  {
    id: "inspect",
    label: "Inspect",
    description:
      "Read the analysis outputs — the numbers behind the trajectory's story.",
  },
  {
    id: "visualize",
    label: "Visualize",
    description:
      "The trajectory's own plots — the workflow-owned view of the analysis.",
  },
  {
    id: "export",
    label: "Export",
    description:
      "Write the analysis tables and figures to portable formats.",
  },
];

type MdStageId = "overview" | (typeof MD_STAGES)[number]["id"];

/** The global search's exact-section request (part27 Phase 5,
 *  r443; extended to this workspace at r455): { stageId, nonce }
 *  or null — the App forwards the routing pair for the
 *  shell-migrated workflows and the page consumes it once. */
export interface MdStageRequest {
  readonly stageId: string | null;
  readonly nonce: number;
}

export interface MDPageProps {
  /** The pending search request (null when none is pending). */
  readonly stageRequest?: MdStageRequest | null;
  /** Called exactly once per consumed request, so App can clear it. */
  readonly onStageRequestConsumed?: () => void;
}

export function MDPage({'''
old_sig = """export function MDPage() {
  // stage 1: the trajectory source lanes (MD-5 adds the real-file lane:"""
new_sig = registry + """  stageRequest = null,
  onStageRequestConsumed,
}: MDPageProps) {
  // part27 Phase 5 (r455) — the shell stage state: "overview" is the
  // shell's own first stage; the seven §11.7 lanes follow in rail order.
  const [stage, setStage] = useState<MdStageId>("overview");

  // part27 Phase 5 (r455) — the global subsection search's
  // exact-section routing: consume the pending request once (the
  // nonce lets repeated requests to the same stage re-fire), and
  // only honor stage ids the shipped registry actually contains —
  // an unknown id degrades to the Overview, never a silent
  // wrong-section jump.
  useEffect(() => {
    if (stageRequest === null) {
      return;
    }
    const requested = stageRequest.stageId;
    const known =
      requested !== null && MD_STAGES.some((s) => s.id === requested);
    setStage(known ? (requested as MdStageId) : "overview");
    onStageRequestConsumed?.();
  }, [stageRequest]);

  // stage 1: the trajectory source lanes (MD-5 adds the real-file lane:"""
assert src.count(old_sig) == 1, "component signature anchor"
src = src.replace(old_sig, new_sig)

# ---------------------------------------------------------- 4. the shell mount
old_mount = '''  return (
    <div className="mx-auto max-w-screen-2xl px-4 pb-16 sm:px-6 lg:px-8">
      {/* §6.2 — the page lane spans to the wide canvas cap (1536px)
          with the app shell's own fluid padding (px-4 → sm:px-6 →
          lg:px-8); the inner analysis/result lanes keep their own
          responsive grids (md:grid-cols-2 and friends) unchanged. */}
      <header className="pt-8">
        <h1 className="text-2xl font-semibold text-[var(--color-foreground)]">
          Molecular Dynamics Analysis
        </h1>
        <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
          Load Topology/Trajectory → Validate → Select Analysis → Execute →
          Inspect Results → Visualize → Export — trajectory ANALYSIS over the
          REAL MD backend: RMSD/RMSF/Rg, native contacts, PCA, `.xvg` series
          and ANM fluctuations. This workspace analyzes trajectories; it does
          not run simulations — no MD engine is bundled or launched.
        </p>
      </header>

      <div className="mt-6">
        {/* part16 §8 (Phase 5): the workspace's demo-data entry point
            (the lysozyme receptor structure + the ligand files the
            analysis lanes inspect; content copies to the paste lanes) */}
        <DemoDataSection workflow="molecular-dynamics" />
      </div>
'''
new_mount = '''  return (
    <WorkflowShell
      workflowId="molecular-dynamics"
      title="Molecular Dynamics Analysis"
      purpose="Load Topology/Trajectory → Validate → Select Analysis → Run Selected Analysis → Inspect → Visualize → Export. Trajectory analysis, distinct from simulation."
      boundaryNotice="Every analysis inherits the source simulation's force field and sampling — an analysis cannot rescue a trajectory that never sampled the state you care about: validate the topology/trajectory pair first, and never treat these outputs as clinical or regulatory evidence."
      stages={MD_STAGES}
      activeStage={stage}
      onStageChange={(id) => setStage(id as MdStageId)}
      overviewExtra={
        <div className="space-y-4">
          {/* part16 §8 (Phase 5): the workspace's demo-data entry point
              (the lysozyme receptor structure + the ligand files the
              analysis lanes inspect; content copies to the paste lanes) */}
          <DemoDataSection workflow="molecular-dynamics" />
          {/* the §11.7 orientation lane — the page's own honesty
              statement, its arrow chain trued to the registry labels at
              the r455 migration (the shell owns the h1 + purpose; this
              statement stays caller-owned) */}
          <div className="max-w-3xl">
            <p className="mt-1 text-sm leading-relaxed text-[var(--color-muted-foreground)]">
              Load Topology/Trajectory → Validate → Select Analysis → Run
              Selected Analysis → Inspect → Visualize → Export — trajectory
              ANALYSIS over the REAL MD backend: RMSD/RMSF/Rg, native
              contacts, PCA, `.xvg` series and ANM fluctuations. This
              workspace analyzes trajectories; it does not run simulations —
              no MD engine is bundled or launched.
            </p>
          </div>
        </div>
      }
    >
'''
assert src.count(old_mount) == 1, "mount anchor"
src = src.replace(old_mount, new_mount)

# ----------------------------------------------------- 5. the seven stage gates
STAGE_IDS = [
    "load-topology-trajectory",
    "validate",
    "select-analysis",
    "execute",
    "inspect",
    "visualize",
    "export",
]

lines = src.split("\n")
opens = [i for i, l in enumerate(lines) if l == "      <StageHeader"]
closes = [i for i, l in enumerate(lines) if l == "      </StageHeader>"]
assert len(opens) == 7 and len(closes) == 7, (len(opens), len(closes))
# sections are siblings: open[i] < close[i] < open[i+1]
for i in range(7):
    assert opens[i] < closes[i]
    if i < 6:
        assert closes[i] < opens[i + 1]

# process bottom-up so indices stay valid
for i in range(6, -1, -1):
    sid = STAGE_IDS[i]
    o, c = opens[i], closes[i]
    if sid == "export":
        # the export gate swallows the WorkflowArtifactsCard (the
        # PKPD/Docking pattern: the workflow's own artifacts card rides
        # the Export stage's content, ownership rule intact)
        assert lines[c + 1].strip().startswith("{/* part25 Phase 8")
        card_line = None
        for j in range(c + 2, c + 8):
            if "WorkflowArtifactsCard" in lines[j]:
                card_line = j
                break
        assert card_line is not None, "artifacts card not found after export close"
        assert lines[card_line].strip() == '<WorkflowArtifactsCard workflow="md" title="Molecular-dynamics workflow artifacts" />'
        # delete the </StageHeader> close line; the gate close lands
        # after the artifacts card line
        lines[c] = None  # removed
        lines[card_line] = lines[card_line] + "\n        </>\n      )}"
    else:
        lines[c] = "        </>\n      )}"
    # the open block: <StageHeader line through the '>' continuation
    icon_line = o + 4
    assert lines[icon_line].lstrip().startswith("icon={"), lines[icon_line]
    assert lines[icon_line + 1] == "      >", lines[icon_line + 1]
    gate_open = (
        "      {stage === \"" + sid + "\" && (\n"
        "        <>"
    )
    # replace lines o..icon_line+1 inclusive with the gate open
    lines[o] = gate_open
    for j in range(o + 1, icon_line + 2):
        lines[j] = None

src = "\n".join(l for l in lines if l is not None)

# ------------------------------------------------- 6. the wrapper close true
# the LAST `    </div>\n  );\n}\n` in the file is the page wrapper's own
# close (the MDPage component is the file's final function, its tail
# confirmed by the artifacts-card line above it)
tail_pat = "\n    </div>\n  );\n}\n"
idx = src.rfind(tail_pat)
assert idx != -1, "wrapper close anchor"
# the LAST occurrence must be the file's final bytes (the page wrapper's
# own close — anything after it would mean a helper rode below)
assert idx + len(tail_pat) == len(src), "the tail is not the page wrapper"
src = (
    src[:idx]
    + "\n    </WorkflowShell>\n  );\n}\n"
    + src[idx + len(tail_pat):]
)

# ------------------------------------------------------------- 7. the checks
assert "StageHeader" not in src, "a StageHeader reference survived"
assert src.count('{stage === "') == 7, src.count('{stage === "')
assert src.count("WorkflowShell") >= 3
assert "WorkflowArtifactsCard" in src
assert src.count("MD_STAGES") >= 2
PAGE.write_text(src)
print("OK: the MDPage migration applied —", len(src.split(chr(10))), "lines")

# ------------------------------------------------- 8. the workspaces.ts true
WK = Path("frontend/src/app/workspaces.ts")
wk = WK.read_text()
old_summary = (
    '"Load Topology/Trajectory → Validate → Select Analysis → Execute → '
    "Inspect → Visualize → Export. Trajectory analysis, distinct from "
    'simulation.",'
)
new_summary = (
    '"Load Topology/Trajectory → Validate → Select Analysis → Run Selected '
    "Analysis → Inspect → Visualize → Export. Trajectory analysis, distinct "
    'from simulation.",'
)
assert wk.count(old_summary) == 1, "workspaces.ts summary anchor"
wk = wk.replace(old_summary, new_summary)
WK.write_text(wk)
print("OK: workspaces.ts — the MD summary trued to the registry labels")

# --------------------------------------------------- 9. the definitions.ts true
DEFS = Path("frontend/src/features/workflows/definitions.ts")
defs = DEFS.read_text()
assert defs.count(old_summary) == 1, "definitions.ts summary anchor"
defs = defs.replace(old_summary, new_summary)
DEFS.write_text(defs)
print("OK: definitions.ts — the summary trued in lockstep (no drift)")

# ------------------------------------------------------ 10. the App.tsx wiring
APP = Path("frontend/src/app/App.tsx")
app = APP.read_text()
old_app = (
    '          ) : entry.id === "molecular-dynamics" ? (\n'
    "            <MDPage />"
)
new_app = (
    '          ) : entry.id === "molecular-dynamics" ? (\n'
    "            <MDPage\n"
    "              stageRequest={stageRequest}\n"
    "              onStageRequestConsumed={consumeStageRequest}\n"
    "            />"
)
assert app.count(old_app) == 1, "App.tsx MDPage mount anchor"
app = app.replace(old_app, new_app)
APP.write_text(app)
print("OK: App.tsx — the exact-section routing pair wired to MDPage")

# --------------------------------------- 11. the definitions.test.ts parity member
DT = Path("frontend/src/features/workflows/__tests__/definitions.test.ts")
dt = DT.read_text()
tail_anchor = '''      "export:Export",
    ]);
  });
});'''
md_member = '''      "export:Export",
    ]);
  });

  it("keeps the Molecular Dynamics Analysis stage registry identical to the shipped page's ids and labels (r455)", () => {
    // the seventh shell migration. The r442 registry was already
    // canonical on the labels (the r443 renames — "Run Selected
    // Analysis" over the page's bare "Execute", "Inspect" over the
    // page's "Inspect Results"); r455 trues the page INTO the registry
    // and this pin keeps the two sides from forking.
    expect(
      getWorkflowDefinition("molecular-dynamics").stages.map(
        (s) => `${s.id}:${s.label}`,
      ),
    ).toEqual([
      "load-topology-trajectory:Load Topology/Trajectory",
      "validate:Validate",
      "select-analysis:Select Analysis",
      "execute:Run Selected Analysis",
      "inspect:Inspect",
      "visualize:Visualize",
      "export:Export",
    ]);
  });
});'''
assert dt.count(tail_anchor) == 1, "definitions.test.ts tail anchor"
dt = dt.replace(tail_anchor, md_member)
DT.write_text(dt)
print("OK: definitions.test.ts — the MD parity member pinned (ids AND labels)")

# ------------------------------------------------ 12. the Python contract twin
PY = Path("tests/test_workflow_contract_r442.py")
py = PY.read_text()
py_tail = """                # the engine-trio claim survives the truing
                algorithms = _extract_supported_algorithms(block)
                assert sorted(algorithms) == ["autodock4", "autogrid4", "vina"]
                return
        raise AssertionError("molecular-docking block not found")"""
md_twin = py_tail + """

    def test_the_md_stage_ids_match_the_shipped_registry(self) -> None:
        # r455 — the seventh shell migration. The r442 registry was
        # already canonical on the labels (the r443 renames — "Run
        # Selected Analysis" over the page's bare "Execute", "Inspect"
        # over the page's "Inspect Results"); r455 trues the page INTO
        # the registry. This Python twin of the vitest parity pin keeps
        # the source contract honest even when the frontend suite is
        # not running.
        src = _defs_source()
        for block in _definition_blocks(src):
            if 'id: "molecular-dynamics"' in block:
                stages = _extract_stage_calls(block)
                ids = [sid for sid, _ in stages]
                assert ids == [
                    "load-topology-trajectory",
                    "validate",
                    "select-analysis",
                    "execute",
                    "inspect",
                    "visualize",
                    "export",
                ]
                labels = [label for _, label in stages]
                assert labels == [
                    "Load Topology/Trajectory",
                    "Validate",
                    "Select Analysis",
                    "Run Selected Analysis",
                    "Inspect",
                    "Visualize",
                    "Export",
                ]
                return
        raise AssertionError("molecular-dynamics block not found")"""
assert py.count(py_tail) == 1, "python contract tail anchor (the twin's own ending)"
py = py.replace(py_tail, md_twin)
PY.write_text(py)
print("OK: test_workflow_contract_r442.py — the MD Python twin added")

# -------------------------------------------- 13. the width-guard member true-up
WG = Path("frontend/src/app/__tests__/stage_d_width_guard.test.tsx")
wg = WG.read_text()
old_md_guard = '''  it("MDPage main container uses max-w-screen-2xl and never max-w-5xl", () => {
    const source = readSource("../../features/md/MDPage.tsx");
    expect(
      source.includes("max-w-screen-2xl"),
      "part23 Stage D §6.2: MDPage main container must use max-w-screen-2xl (the 1440p width rule)",
    ).toBe(true);
    expect(
      source.includes("max-w-5xl"),
      "part23 Stage D §6.2: MDPage must not keep a max-w-5xl main container (the 1440p width rule)",
    ).toBe(false);
  });'''
new_md_guard = '''  it("MDPage main container uses max-w-screen-2xl and never max-w-5xl", () => {
    const source = readSource("../../features/md/MDPage.tsx");
    // r455 — the seventh shell migration moved the page's main
    // container into the shared WorkflowShell (which itself carries
    // the max-w-screen-2xl rule); the page must ride the shell and
    // never reintroduce its own narrower container
    const shell = readSource("../../components/workflow/WorkflowShell.tsx");
    expect(
      shell.includes("max-w-screen-2xl"),
      "part23 Stage D §6.2: the WorkflowShell container must use max-w-screen-2xl (the 1440p width rule)",
    ).toBe(true);
    expect(
      source.includes("<WorkflowShell"),
      "part27 Phase 5: MDPage must render through the shared WorkflowShell (the seventh shell migration)",
    ).toBe(true);
    expect(
      source.includes("max-w-5xl"),
      "part23 Stage D §6.2: MDPage must not keep a max-w-5xl main container (the 1440p width rule)",
    ).toBe(false);
  });'''
assert wg.count(old_md_guard) == 1, "width guard MD member anchor"
wg = wg.replace(old_md_guard, new_md_guard)
WG.write_text(wg)
print("OK: stage_d_width_guard.test.tsx — the MD member trued to the shell-rider shape")

# ----------------------------- 14. the two MD Python source-pin carries
# (the r455 catches the m-o leg fired in the first flight — re-landed here
# so the re-run gate is green first-pass)
MDW = Path("tests/test_md_workspace.py")
mdw = MDW.read_text()
old_chain = '''def test_stage_order_matches_the_spec_chain() -> None:
    """The page's StageHeader sequence = §11.7's fixed workflow order
    (Load Topology/Trajectory → Validate → Select Analysis → Execute →
    Inspect Results → Visualize → Export)."""
    page = _read(FEATURES / "md" / "MDPage.tsx")
    titles = re.findall(r'<StageHeader\\b[^>]*?title="([^"]+)"', page, re.DOTALL)
    expected = [
        "Load Topology/Trajectory",
        "Validate",
        "Select Analysis",
        "Execute",
        "Inspect Results",
        "Visualize",
        "Export",
    ]
    assert titles == expected, f"the §11.7 stage order drifted: {titles}"'''
new_chain = '''def test_stage_order_matches_the_spec_chain() -> None:
    """The page's stage registry sequence = §11.7's fixed workflow order
    (Load Topology/Trajectory → Validate → Select Analysis → Run
    Selected Analysis → Inspect → Visualize → Export). r455 — the
    WorkflowShell migration retired the per-section StageHeader
    wrappers (the shell owns the stage headings); the chain now lives
    in the page-local MD_STAGES registry, its labels trued to the
    r443 renames (the page's own "Execute"/"Inspect Results" headings
    followed the registry at the migration)."""
    page = _read(FEATURES / "md" / "MDPage.tsx")
    registry = page.split("const MD_STAGES: readonly WorkflowStageDef[] = [", 1)[1]
    registry = registry.split("\\n];", 1)[0]
    labels = re.findall(r'label: "([^"]+)"', registry)
    expected = [
        "Load Topology/Trajectory",
        "Validate",
        "Select Analysis",
        "Run Selected Analysis",
        "Inspect",
        "Visualize",
        "Export",
    ]
    assert labels == expected, f"the §11.7 stage order drifted: {labels}"'''
assert mdw.count(old_chain) == 1, "the §11.7 chain pin anchor"
mdw = mdw.replace(old_chain, new_chain)
MDW.write_text(mdw)
print("OK: test_md_workspace.py — the §11.7 chain pin carried to the registry")

M3D = Path("tests/test_molecular3d.py")
m3d = M3D.read_text()
old_place = '''    def test_stage_two_placement(self) -> None:
        source = _read(FEATURES / "md" / "MDPage.tsx")
        # the 3D card rides INSIDE the Validate stage (index 2) — the
        # §11.7 stage order is untouched
        validate_at = source.index('title="Validate"')
        playback_at = source.index('title="Trajectory playback (3D)"')
        select_at = source.index('title="Select Analysis"')
        assert validate_at < playback_at < select_at'''
new_place = '''    def test_stage_two_placement(self) -> None:
        source = _read(FEATURES / "md" / "MDPage.tsx")
        # the 3D card rides INSIDE the Validate stage gate (index 2) —
        # the §11.7 stage order is untouched. r455 — the WorkflowShell
        # migration retired the StageHeader wrappers (the old
        # title="Validate" anchor vanished); the stage gates are the
        # placement anchors now
        validate_at = source.index('{stage === "validate"')
        playback_at = source.index('title="Trajectory playback (3D)"')
        select_at = source.index('{stage === "select-analysis"')
        assert validate_at < playback_at < select_at'''
assert m3d.count(old_place) == 1, "the 3D placement pin anchor"
m3d = m3d.replace(old_place, new_place)
M3D.write_text(m3d)
print("OK: test_molecular3d.py — the 3D placement pin carried to the stage gates")

# --------------------------- 15. the healer's node_modules self-refill
# (the first flight's own catch: the reaper now wipes node_modules
# full-scale mid-round; the healer refills it before restarting)
HL = Path("/home/z/my-project/scratch/scripts/dev_healer.py")
hl = HL.read_text()
old_heal = """    subprocess.run(["rm", "-rf", os.path.join(ROOT, ".next")], timeout=60)
    ok = full_start()"""
new_heal = """    subprocess.run(["rm", "-rf", os.path.join(ROOT, ".next")], timeout=60)
    # r455 (2026-12-09): the host-level reaper now ALSO wipes node_modules
    # (top-level dirs + .bin vanish within ~1-3 min of a big write; dev.log
    # shows repeated "next: command not found"). Without a refill every heal
    # cycle dies at daemon start, so bun install (cache-warm, ~15s) first.
    next_bin = os.path.join(ROOT, "node_modules", ".bin", "next")
    if not os.path.exists(next_bin):
        log("HEAL: node_modules/.bin/next missing; bun install refilling")
        try:
            refill = subprocess.run(
                ["bun", "install"], cwd=ROOT, capture_output=True,
                text=True, timeout=180,
            )
            tail = (refill.stdout or "").strip().splitlines()
            log(f"HEAL: bun install rc={refill.returncode} "
                f"{tail[-1] if tail else '(no output)'}; "
                f"next_bin={'ok' if os.path.exists(next_bin) else 'STILL MISSING'}")
        except Exception as exc:
            log(f"HEAL: bun install failed: {exc!r}")
    ok = full_start()"""
assert hl.count(old_heal) == 1, "the healer refill anchor"
hl = hl.replace(old_heal, new_heal)
HL.write_text(hl)
print("OK: dev_healer.py — the node_modules self-refill ride re-landed")

print("TRANSFORM COMPLETE (the re-land) — MDPage + five lockstep files + two pin carries + the healer refill")
