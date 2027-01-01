#!/usr/bin/env python3
"""r456 — the Datasets WorkflowShell migration (the eighth per-workspace
shell landing, part27 Phase 5). Transforms DatasetsPage.tsx per the
r444-r455 discipline: the page mounts the shared WorkflowShell with a
page-local DS_STAGES registry (the eight §11.1 stages the page ships —
the r442 draft registry had NINE with a standalone Feature Selection
stage the page folds into its Clean / Standardize / Select Columns
stage, the r444 BACT precedent), the old per-section StageHeader
wrappers retire (the shell owns the stage headings), and every domain
lane's content stays verbatim behind its stage gate.

The lockstep edits ride the same script:
  * definitions.ts — the datasets block trued to the page's rail (the
    feature-selection stage folded into clean, the labels trued to the
    page's own spellings) + the summary trued to the 8-step chain;
  * workspaces.ts — the summary trued in lockstep (no drift);
  * App.tsx — the exact-section routing pair wired to the page;
  * definitions.test.ts — the datasets parity member (ids AND labels);
  * tests/test_workflow_contract_r442.py — the Python twin;
  * stage_d_width_guard.test.tsx — a Datasets member added (the
    shell-rider shape).
"""
from pathlib import Path

# ----------------------------------------------------------------- the page
PAGE = Path("frontend/src/features/datasets/DatasetsPage.tsx")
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

# NOTE: the lucide icons stay — every StageHeader icon is ALSO used by
# other lanes in this page (Upload x2, FileSearch x2, Columns3 x2,
# Fingerprint x3, ArrowDownToLine x6) — no import retirement possible.

# --------------------------------------------- 2. retire the StageHeader def
old_def = """/** A numbered workflow stage header (§11.1's fixed order). */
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
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-8">
      <div className="flex items-center gap-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--color-muted)] text-xs font-semibold text-[var(--color-muted-foreground)]">
          {index}
        </span>
        <h2 className="text-lg font-semibold text-[var(--color-foreground)]">{title}</h2>
        <span className="text-xs text-[var(--color-muted-foreground)]">{hint}</span>
        <span aria-hidden className="flex items-center text-[var(--color-muted-foreground)]">{icon}</span>
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

"""
assert src.count(old_def) == 1, "StageHeader definition anchor"
src = src.replace(old_def, "")

# ------------------------------------------------ 3. the registry + the props
registry = '''/** part27 Phase 5 (r456) — the Datasets page's stage registry,
 *  mirroring the trued definitions.ts block: the eight §11.1 stages
 *  in the shipped order. The r442 draft registry carried NINE stages
 *  with a standalone Feature Selection stage the page folds into its
 *  Clean / Standardize / Select Columns stage (the r444 BACT
 *  precedent — the registry trues to the shipped rail); the labels
 *  are the page's own spellings (the registry's terse "Clean/
 *  Standardize" and "Descriptor/Fingerprint Generation" follow the
 *  page's task-naming at this truing). */
const DS_STAGES: readonly WorkflowStageDef[] = [
  {
    id: "import",
    label: "Import",
    description:
      "Bring a molecular table in from CSV/TSV/Excel or reference a registered dataset.",
  },
  {
    id: "inspect",
    label: "Inspect",
    description:
      "Profile the table before any science — types, missing values, duplicates.",
  },
  {
    id: "validate",
    label: "Validate",
    description:
      "Run the validation rules — structures that parse, properties in plausible ranges.",
  },
  {
    id: "clean",
    label: "Clean / Standardize / Select Columns",
    description:
      "Chemically-aware cleaning, standardization, and the column selection that trims to the informative few.",
  },
  {
    id: "descriptor-generation",
    label: "Descriptor / Fingerprint Generation",
    description:
      "The backend's own featurization engine — descriptors and fingerprints over the standardized structures.",
  },
  {
    id: "split-leakage-audit",
    label: "Split / Leakage Audit",
    description:
      "Carve train/validation/test splits and audit for the leakage that would flatter a model.",
  },
  {
    id: "visualize",
    label: "Visualize",
    description:
      "The dataset's own distribution and property plots — the workflow-owned view.",
  },
  {
    id: "export",
    label: "Export",
    description:
      "Write the dataset, its features, and its audit trail to portable formats.",
  },
];

type DsStageId = "overview" | (typeof DS_STAGES)[number]["id"];

/** The global search's exact-section request (part27 Phase 5,
 *  r443; extended to this workspace at r456): { stageId, nonce }
 *  or null — the App forwards the routing pair for the
 *  shell-migrated workflows and the page consumes it once. */
export interface DsStageRequest {
  readonly stageId: string | null;
  readonly nonce: number;
}

export interface DatasetsPageProps {
  /**
   * The DS-3 "continue in Machine Learning" lane: the shell's own
   * workspace switcher, passed down so the featurized dataset's
   * report card can hand the workflow over to the ML stage.
   */
  readonly onNavigate?: (id: WorkspaceId) => void;
  /** The pending search request (null when none is pending). */
  readonly stageRequest?: DsStageRequest | null;
  /** Called exactly once per consumed request, so App can clear it. */
  readonly onStageRequestConsumed?: () => void;
}

export function DatasetsPage({
  onNavigate,
  stageRequest = null,
  onStageRequestConsumed,
}: DatasetsPageProps) {
  // part27 Phase 5 (r456) — the shell stage state: "overview" is the
  // shell's own first stage; the eight §11.1 lanes follow in rail order.
  const [stage, setStage] = useState<DsStageId>("overview");

  // part27 Phase 5 (r456) — the global subsection search's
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
      requested !== null && DS_STAGES.some((s) => s.id === requested);
    setStage(known ? (requested as DsStageId) : "overview");
    onStageRequestConsumed?.();
  }, [stageRequest]);

'''
old_sig = """export function DatasetsPage({
  onNavigate,
}: {
  /**
   * The DS-3 "continue in Machine Learning" lane: the shell's own
   * workspace switcher, passed down so the featurized dataset's
   * report card can hand the workflow over to the ML stage.
   */
  onNavigate?: (id: WorkspaceId) => void;
}) {
"""
assert src.count(old_sig) == 1, "component signature anchor"
src = src.replace(old_sig, registry)

# ---------------------------------------------------------- 4. the shell mount
old_mount = '''  return (
    <div className="mx-auto max-w-screen-2xl px-4 py-10">
      {/* part23 Stage D §6.2 — the page lane spans to the wide canvas
          cap (1536px): the old max-w-7xl centered column starved the
          side-by-side descriptor/fingerprint lanes at 1440p+. The
          prose lane below stays narrow; the padding matches the app
          shell (px-4, the shell's own fluid gutter). */}
      <div className="max-w-3xl">
        <h1 className="text-2xl font-bold tracking-tight text-[var(--color-foreground)]">
          Datasets
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted-foreground)]">
          The complete sequential workflow — import, inspect, validate,
          clean, select columns, generate descriptors and fingerprints,
          split with a leakage audit, visualize, and export — every step
          runs the real Python backend through the local API.
        </p>
      </div>

      <div className="mt-6">
        {/* part16 §8 (Phase 5): the workspace's demo-data entry point */}
        <DemoDataSection
          workflow="datasets"
          onDatasetLoaded={() => void refreshRegistry()}
        />
      </div>
'''
new_mount = '''  return (
    <WorkflowShell
      workflowId="datasets"
      title="Datasets"
      purpose="Import → Inspect → Validate → Clean/Standardize/Select Columns → Descriptor/Fingerprint Generation → Split/Leakage Audit → Visualize → Export."
      boundaryNotice="Standardization follows documented cheminformatics rules — stereochemistry and tautomer choices can change descriptor values, so record the standardization settings with every export: cleaned outputs are only comparable when their cleaning configuration is."
      stages={DS_STAGES}
      activeStage={stage}
      onStageChange={(id) => setStage(id as DsStageId)}
      overviewExtra={
        <div className="space-y-4">
          {/* part16 §8 (Phase 5): the workspace's demo-data entry point */}
          <DemoDataSection
            workflow="datasets"
            onDatasetLoaded={() => void refreshRegistry()}
          />
          {/* the §11.1 orientation lane — the page's own orientation
              prose, verbatim from the pre-migration header (the shell
              owns the h1 + purpose; this statement stays
              caller-owned) */}
          <div className="max-w-3xl">
            <p className="mt-2 text-sm leading-relaxed text-[var(--color-muted-foreground)]">
              The complete sequential workflow — import, inspect,
              validate, clean, select columns, generate descriptors and
              fingerprints, split with a leakage audit, visualize, and
              export — every step runs the real Python backend through
              the local API.
            </p>
          </div>
        </div>
      }
    >
'''
assert src.count(old_mount) == 1, "mount anchor"
src = src.replace(old_mount, new_mount)

# ---------------------------------------------------- 5. the eight stage gates
STAGE_IDS = [
    "import",
    "inspect",
    "validate",
    "clean",
    "descriptor-generation",
    "split-leakage-audit",
    "visualize",
    "export",
]

lines = src.split("\n")
opens = [i for i, l in enumerate(lines) if l == "      <StageHeader"]
closes = [i for i, l in enumerate(lines) if l == "      </StageHeader>"]
assert len(opens) == 8 and len(closes) == 8, (len(opens), len(closes))
for i in range(8):
    assert opens[i] < closes[i]
    if i < 7:
        assert closes[i] < opens[i + 1]

for i in range(7, -1, -1):
    sid = STAGE_IDS[i]
    o, c = opens[i], closes[i]
    lines[c] = "        </>\n      )}"
    icon_line = o + 4
    assert lines[icon_line].lstrip().startswith("icon={"), lines[icon_line]
    assert lines[icon_line + 1] == "      >", lines[icon_line + 1]
    gate_open = (
        "      {stage === \"" + sid + "\" && (\n"
        "        <>"
    )
    lines[o] = gate_open
    for j in range(o + 1, icon_line + 2):
        lines[j] = None

src = "\n".join(l for l in lines if l is not None)

# --------------------------------------------- 6. the wrapper close (helpers below)
# the export stage's gate close (the loop above already converted the
# final </StageHeader>) is followed directly by the page wrapper's own
# </div>);  — the helpers ride BELOW it (unlike the r455 tail shape)
close_pat = "        </>\n      )}\n    </div>\n  );\n}"
idx = src.rfind(close_pat)
assert idx != -1, "wrapper close anchor"
# unique: only the page's final close has the wrapper </div> right after
assert src.count(close_pat) == 1, "the wrapper close is not unique"
src = src.replace(
    close_pat,
    "        </>\n      )}\n    </WorkflowShell>\n  );\n}",
)

# ------------------------------------------------------------- 7. the checks
assert "StageHeader" not in src, "a StageHeader reference survived"
assert src.count('{stage === "') == 8, src.count('{stage === "')
assert src.count("WorkflowShell") >= 3
assert src.count("DS_STAGES") >= 2
PAGE.write_text(src)
print("OK: the DatasetsPage migration applied —", len(src.split(chr(10))), "lines")

# ------------------------------------------- 8. definitions.ts — the block truing
DEFS = Path("frontend/src/features/workflows/definitions.ts")
defs = DEFS.read_text()

old_clean_stage = """      stage(
        "clean",
        "Clean/Standardize",
        "Apply chemically-aware cleaning and structure standardization, with every transformation recorded for reproducibility.",
        ["the dataset frame", "the cleaning configuration"],
        ["the cleaned dataset", "the transformation log"],
      ),
      stage(
        "descriptor-generation",
        "Descriptor/Fingerprint Generation",
        "Generate molecular descriptors and fingerprints from the standardized structures — the backend's own featurization engine (the application/descriptors lane).",
        ["the cleaned dataset with valid structures"],
        ["the descriptor matrix", "the fingerprint matrix"],
      ),
      stage(
        "feature-selection",
        "Feature Selection",
        "Rank and trim features by the documented methods, keeping the informative few for modeling.",
        ["the descriptor matrix"],
        ["the selected feature set"],
      ),
      stage(
        "split-leakage-audit",
        "Split/Leakage Audit",
        "Carve train/validation/test splits and audit for the leakage (duplicates, near-duplicates, temporal spills) that would flatter a model.",
        ["the feature-selected dataset"],
        ["the split datasets", "the leakage audit report"],
      ),"""
new_clean_stage = """      // r456 — trued to the shipped page: the page's own stage 4
      // covers clean + standardize + select columns in ONE stage (its
      // Select Columns verb IS the feature-selection surface), so the
      // r442 draft's standalone Feature Selection stage folds in (the
      // r444 BACT precedent); the labels follow the page's own
      // task-namings.
      stage(
        "clean",
        "Clean / Standardize / Select Columns",
        "Apply chemically-aware cleaning, structure standardization, and the column selection that trims the table to the informative few — every transformation recorded for reproducibility.",
        ["the dataset frame", "the cleaning configuration"],
        ["the cleaned dataset", "the transformation log"],
      ),
      stage(
        "descriptor-generation",
        "Descriptor / Fingerprint Generation",
        "Generate molecular descriptors and fingerprints from the standardized structures — the backend's own featurization engine (the application/descriptors lane).",
        ["the cleaned dataset with valid structures"],
        ["the descriptor matrix", "the fingerprint matrix"],
      ),
      stage(
        "split-leakage-audit",
        "Split / Leakage Audit",
        "Carve train/validation/test splits and audit for the leakage (duplicates, near-duplicates, temporal spills) that would flatter a model.",
        ["the cleaned dataset"],
        ["the split datasets", "the leakage audit report"],
      ),"""
assert defs.count(old_clean_stage) == 1, "definitions datasets stages anchor"
defs = defs.replace(old_clean_stage, new_clean_stage)

old_summary = (
    '"Import → Inspect → Validate → Clean/Standardize → Descriptor/Fingerprint '
    'Generation → Feature Selection → Split/Leakage Audit → Visualize → Export."'
)
new_summary = (
    '"Import → Inspect → Validate → Clean/Standardize/Select Columns → '
    'Descriptor/Fingerprint Generation → Split/Leakage Audit → Visualize → '
    'Export."'
)
assert defs.count(old_summary) == 1, "definitions summary anchor"
defs = defs.replace(old_summary, new_summary)
DEFS.write_text(defs)
print("OK: definitions.ts — the datasets block trued to the shipped rail (the feature-selection fold)")

# ------------------------------------------------- 9. the workspaces.ts true
WK = Path("frontend/src/app/workspaces.ts")
wk = WK.read_text()
assert wk.count(old_summary) == 1, "workspaces.ts summary anchor"
wk = wk.replace(old_summary, new_summary)
WK.write_text(wk)
print("OK: workspaces.ts — the summary trued in lockstep")

# ------------------------------------------------------ 10. the App.tsx wiring
APP = Path("frontend/src/app/App.tsx")
app = APP.read_text()
old_app = "            <DatasetsPage onNavigate={handleSelect} />"
new_app = """            <DatasetsPage
              onNavigate={handleSelect}
              stageRequest={stageRequest}
              onStageRequestConsumed={consumeStageRequest}
            />"""
assert app.count(old_app) == 1, "App.tsx DatasetsPage mount anchor"
app = app.replace(old_app, new_app)
APP.write_text(app)
print("OK: App.tsx — the exact-section routing pair wired to DatasetsPage")

# --------------------------------------- 11. the definitions.test.ts parity member
DT = Path("frontend/src/features/workflows/__tests__/definitions.test.ts")
dt = DT.read_text()
anchor = '''      "load-topology-trajectory:Load Topology/Trajectory",
      "validate:Validate",
      "select-analysis:Select Analysis",
      "execute:Run Selected Analysis",
      "inspect:Inspect",
      "visualize:Visualize",
      "export:Export",
    ]);
  });
});'''
ds_member = '''      "load-topology-trajectory:Load Topology/Trajectory",
      "validate:Validate",
      "select-analysis:Select Analysis",
      "execute:Run Selected Analysis",
      "inspect:Inspect",
      "visualize:Visualize",
      "export:Export",
    ]);
  });

  it("keeps the Datasets stage registry identical to the shipped page's ids and labels (r456)", () => {
    // the eighth shell migration. The r442 draft registry carried
    // NINE stages with a standalone Feature Selection stage the
    // shipped page folds into its Clean / Standardize / Select
    // Columns stage (the r444 BACT fold precedent); r456 trued the
    // registry to the page's eight-stage rail and the labels to the
    // page's own spellings — this pin keeps the two sides from
    // forking.
    expect(
      getWorkflowDefinition("datasets").stages.map(
        (s) => `${s.id}:${s.label}`,
      ),
    ).toEqual([
      "import:Import",
      "inspect:Inspect",
      "validate:Validate",
      "clean:Clean / Standardize / Select Columns",
      "descriptor-generation:Descriptor / Fingerprint Generation",
      "split-leakage-audit:Split / Leakage Audit",
      "visualize:Visualize",
      "export:Export",
    ]);
  });
});'''
assert dt.count(anchor) == 1, "definitions.test.ts tail anchor"
dt = dt.replace(anchor, ds_member)
DT.write_text(dt)
print("OK: definitions.test.ts — the Datasets parity member pinned")

# ------------------------------------------------ 12. the Python contract twin
PY = Path("tests/test_workflow_contract_r442.py")
py = PY.read_text()
py_tail = '''                labels = [label for _, label in stages]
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
        raise AssertionError("molecular-dynamics block not found")'''
ds_twin = py_tail + '''

    def test_the_datasets_stage_ids_match_the_shipped_registry(self) -> None:
        # r456 — the eighth shell migration. The r442 draft registry
        # carried NINE stages with a standalone Feature Selection stage
        # the shipped page folds into its Clean / Standardize / Select
        # Columns stage (the r444 BACT fold precedent); r456 trued the
        # registry to the page's eight-stage rail. This Python twin of
        # the vitest parity pin keeps the source contract honest even
        # when the frontend suite is not running.
        src = _defs_source()
        for block in _definition_blocks(src):
            if 'id: "datasets"' in block:
                stages = _extract_stage_calls(block)
                ids = [sid for sid, _ in stages]
                assert ids == [
                    "import",
                    "inspect",
                    "validate",
                    "clean",
                    "descriptor-generation",
                    "split-leakage-audit",
                    "visualize",
                    "export",
                ]
                labels = [label for _, label in stages]
                assert labels == [
                    "Import",
                    "Inspect",
                    "Validate",
                    "Clean / Standardize / Select Columns",
                    "Descriptor / Fingerprint Generation",
                    "Split / Leakage Audit",
                    "Visualize",
                    "Export",
                ]
                return
        raise AssertionError("datasets block not found")'''
assert py.count(py_tail) == 1, "python contract md-twin tail anchor"
py = py.replace(py_tail, ds_twin)
PY.write_text(py)
print("OK: test_workflow_contract_r442.py — the Datasets Python twin added")

# -------------------------------------------- 13. the width-guard member
WG = Path("frontend/src/app/__tests__/stage_d_width_guard.test.tsx")
wg = WG.read_text()
viz_anchor = '''  it("VisualizationPage main container uses max-w-screen-2xl and never max-w-5xl", () => {'''
ds_member = '''  it("DatasetsPage rides the shared WorkflowShell container and never max-w-5xl (r456)", () => {
    const source = readSource("../../features/datasets/DatasetsPage.tsx");
    // r456 — the eighth shell migration moved the page's main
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
      "part27 Phase 5: DatasetsPage must render through the shared WorkflowShell (the eighth shell migration)",
    ).toBe(true);
    expect(
      source.includes("max-w-5xl"),
      "part23 Stage D §6.2: DatasetsPage must not keep a max-w-5xl main container (the 1440p width rule)",
    ).toBe(false);
  });

  it("VisualizationPage main container uses max-w-screen-2xl and never max-w-5xl", () => {'''
assert wg.count(viz_anchor) == 1, "width guard viz member anchor"
wg = wg.replace(viz_anchor, ds_member)
WG.write_text(wg)
print("OK: stage_d_width_guard.test.tsx — the Datasets member added (the shell-rider shape)")

print("TRANSFORM COMPLETE — DatasetsPage + six lockstep files")
