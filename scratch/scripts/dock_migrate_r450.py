#!/usr/bin/env python3
"""r450 — the Docking WorkflowShell migration (the sixth per-workspace
shell landing, part27 Phase 5). Transforms DockingPage.tsx per the
r444-r448 discipline: the page mounts the shared WorkflowShell with a
page-local DOCKING_STAGES registry (the ten shipped §11.5 stages), the
old per-section StageHeader wrappers retire (the shell owns the stage
headings), and every domain lane's content stays verbatim behind its
stage gate.
"""
from pathlib import Path

PAGE = Path("frontend/src/features/docking/DockingPage.tsx")
src = PAGE.read_text()

# ---------------------------------------------------------------- 1. imports
old_import = "import { DemoDataSection } from \"@/components/demo/DemoDataSection\";"
new_import = (
    "import { DemoDataSection } from \"@/components/demo/DemoDataSection\";\n"
    "import {\n"
    "  WorkflowShell,\n"
    "  type WorkflowStageDef,\n"
    "} from \"@/components/workflow/WorkflowShell\";"
)
assert src.count(old_import) == 1, "DemoDataSection import anchor"
src = src.replace(old_import, new_import)

# retire the StageHeader-only lucide icons (Pill/Boxes/Dna/Cpu/Play/
# FileSearch/Network/LineChart); ArrowDownToLine, FileUp, Target survive
old_icons = """import {
  ArrowDownToLine,
  Boxes,
  Crosshair,
  Cpu,
  Dna,
  FileSearch,
  FileUp,
  LineChart,
  Network,
  Pill,
  Play,
  Target,
} from "lucide-react";"""
new_icons = """import {
  ArrowDownToLine,
  Crosshair,
  FileUp,
  Target,
} from "lucide-react";"""
assert src.count(old_icons) == 1, "lucide import anchor"
src = src.replace(old_icons, new_icons)

# --------------------------------------------- 2. retire the StageHeader def
old_def = """/** A numbered workflow stage header (§11.5's fixed order). */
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
registry = '''/** part27 Phase 5 (r450) — the Docking page's stage registry,
 *  mirroring the definitions.ts block verbatim: the ten §11.5 stages
 *  in the shipped order (the r442 draft registry forked from the page
 *  on seven labels and missed the Visualize stage entirely — nine
 *  stages against the ten the page ships; the registry now carries
 *  the page's own rail). */
const DOCKING_STAGES: readonly WorkflowStageDef[] = [
  {
    id: "ligands",
    label: "Select Ligands",
    description:
      "Paste one SMILES per row — parsed to the deduplicated list the dock lane docks.",
  },
  {
    id: "prepare",
    label: "Prepare Ligands",
    description:
      "The REAL RDKit ETKDG embedding + Meeko typing — a registered, digest-verified artifact.",
  },
  {
    id: "receptor",
    label: "Prepare Receptor",
    description:
      "The REAL prepare_protein audit + the cleaned receptor artifact.",
  },
  {
    id: "binding-site-grid",
    label: "Define Binding Site/Grid",
    description: "A manual center/size box or a REAL DOCKSTRING target box.",
  },
  {
    id: "engine",
    label: "Configure Engine",
    description:
      "The route's own honest catalog + the DOCKSTRING benchmark objectives.",
  },
  {
    id: "dock",
    label: "Run Docking",
    description:
      "The REAL dock_smiles_array — job mode by default, REST-authoritative.",
  },
  {
    id: "poses",
    label: "Inspect Poses",
    description:
      "The REAL parsers over pasted engine logs — vina table + AutoDock4 DLG.",
  },
  {
    id: "interactions",
    label: "Analyze Interactions",
    description:
      "Contacts + PLIF, symmetry-aware pose RMSD, ligand efficiency, consensus.",
  },
  {
    id: "visualize",
    label: "Visualize",
    description:
      "The parsed poses' REAL affinity profile — a bar chart per mode.",
  },
  {
    id: "export",
    label: "Export",
    description:
      "The pose/dock rows through the rows-based table lane, digest-verified.",
  },
];

type DockStageId = "overview" | (typeof DOCKING_STAGES)[number]["id"];

/** The global search's exact-section request (part27 Phase 5,
 *  r443; extended to this workspace at r450): { stageId, nonce }
 *  or null — the App forwards the routing pair for the
 *  shell-migrated workflows and the page consumes it once. */
export interface DockStageRequest {
  readonly stageId: string | null;
  readonly nonce: number;
}

export interface DockingPageProps {
  /** The pending search request (null when none is pending). */
  readonly stageRequest?: DockStageRequest | null;
  /** Called exactly once per consumed request, so App can clear it. */
  readonly onStageRequestConsumed?: () => void;
}

export function DockingPage({'''

old_sig = "export function DockingPage() {\n  // stage 1 — the ligand list"
new_sig = registry + '''  stageRequest = null,
  onStageRequestConsumed,
}: DockingPageProps) {
  // part27 Phase 5 (r450) — the shell stage state: "overview" is the
  // shell's own first stage; the ten §11.5 lanes follow in rail order.
  const [stage, setStage] = useState<DockStageId>("overview");

  // part27 Phase 5 (r450) — the global subsection search's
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
      requested !== null && DOCKING_STAGES.some((s) => s.id === requested);
    setStage(known ? (requested as DockStageId) : "overview");
    onStageRequestConsumed?.();
  }, [stageRequest]);

  // stage 1 — the ligand list'''
assert src.count(old_sig) == 1, "component signature anchor"
src = src.replace(old_sig, new_sig)

# ---------------------------------------------------------- 4. the shell mount
old_mount = '''  return (
    <div className="mx-auto max-w-screen-2xl px-4 pb-16 pt-6 sm:px-6 lg:px-8">
      {/* §6.2 — the page lane spans to the wide canvas cap (1536px):
          the old max-w-7xl centered column starved the stage grid at
          1440p+. The padding is fluid with the app shell (px-4 →
          sm:px-6 → lg:px-8) so the widened canvas never crowds the
          viewport edge; the inner two-column lanes keep their own
          responsive grids unchanged. */}
      <h1 className="text-xl font-semibold text-[var(--color-foreground)]">
        Molecular Docking
      </h1>
      <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
        The §11.5 workflow on the REAL backend: ligand and receptor
        preparation with registered artifacts, a DOCKSTRING-or-manual
        binding box, the honest engine catalog, docking as a managed
        job, pasted-log pose inspection, contacts + PLIF + RMSD +
        scoring analysis, and digest-verified figure/table exports.
      </p>

      <div className="mt-6">
        {/* part16 §8 (Phase 5): the workspace's demo-data entry point —
            a library load fills stage one's ligand list; a DLG load
            fills the pasted-log parse textarea verbatim */}
        <DemoDataSection
          workflow="molecular-docking"
          onLibraryLoaded={(payload) => {
            setLigandText(payload.smiles.join("\\n"));
          }}
          onTextLoaded={(payload) => {
            if (payload.file_type === "dlg") {
              setDlgText(payload.content);
            }
          }}
        />
      </div>
'''
new_mount = '''  return (
    <WorkflowShell
      workflowId="molecular-docking"
      title="Molecular Docking"
      purpose="Select Ligands → Prepare Ligands → Prepare Receptor → Define Binding Site/Grid → Configure Engine → Run Docking → Inspect Poses → Analyze Interactions → Visualize → Export."
      boundaryNotice="Research hypothesis ranking only — docking scores are engine-specific rankings, not binding free energies: compare poses within one engine's run, validate top hypotheses experimentally, and never use these outputs for clinical or regulatory decisions."
      stages={DOCKING_STAGES}
      activeStage={stage}
      onStageChange={(id) => setStage(id as DockStageId)}
      overviewExtra={
        <div className="space-y-4">
          {/* part16 §8 (Phase 5): the workspace's demo-data entry point —
              a library load fills stage one's ligand list; a DLG load
              fills the pasted-log parse textarea verbatim */}
          <DemoDataSection
            workflow="molecular-docking"
            onLibraryLoaded={(payload) => {
              setLigandText(payload.smiles.join("\\n"));
            }}
            onTextLoaded={(payload) => {
              if (payload.file_type === "dlg") {
                setDlgText(payload.content);
              }
            }}
          />
          {/* the §11.5 orientation lane — the page's own honesty
              statement, verbatim from the pre-migration header (the
              shell owns the h1 + purpose; this statement stays
              caller-owned) */}
          <div className="max-w-3xl">
            <p className="mt-1 text-sm leading-relaxed text-[var(--color-muted-foreground)]">
              The §11.5 workflow on the REAL backend: ligand and receptor
              preparation with registered artifacts, a DOCKSTRING-or-manual
              binding box, the honest engine catalog, docking as a managed
              job, pasted-log pose inspection, contacts + PLIF + RMSD +
              scoring analysis, and digest-verified figure/table exports.
            </p>
          </div>
        </div>
      }
    >
'''
assert src.count(old_mount) == 1, "mount anchor"
src = src.replace(old_mount, new_mount)

# ----------------------------------------------------- 5. the ten stage gates
STAGE_IDS = [
    "ligands",
    "prepare",
    "receptor",
    "binding-site-grid",
    "engine",
    "dock",
    "poses",
    "interactions",
    "visualize",
    "export",
]

lines = src.split("\n")
opens = [i for i, l in enumerate(lines) if l == "      <StageHeader"]
closes = [i for i, l in enumerate(lines) if l == "      </StageHeader>"]
assert len(opens) == 10 and len(closes) == 10, (len(opens), len(closes))
# sections are siblings: open[i] < close[i] < open[i+1]
for i in range(10):
    assert opens[i] < closes[i]
    if i < 9:
        assert closes[i] < opens[i + 1]

# process bottom-up so indices stay valid
for i in range(9, -1, -1):
    sid = STAGE_IDS[i]
    o, c = opens[i], closes[i]
    if sid == "export":
        # the export gate swallows the WorkflowArtifactsCard (the PKPD
        # pilot pattern: the workflow's own artifacts card rides the
        # Export stage's content, ownership rule intact)
        assert lines[c + 1].strip().startswith("{/* part25 Phase 8")
        # the three-line ownership comment then the card line
        card_line = None
        for j in range(c + 2, c + 8):
            if "WorkflowArtifactsCard" in lines[j]:
                card_line = j
                break
        assert card_line is not None, "artifacts card not found after export close"
        # delete the </StageHeader> close line; the gate close lands
        # after the artifacts card line
        assert lines[card_line].strip() == '<WorkflowArtifactsCard workflow="docking" title="Docking workflow artifacts" />'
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
# the LAST `    </div>\n  );\n}` in the file is the page wrapper's own
# close (the DockingPage component is the file's final function, its
# tail confirmed by the artifacts-card line above it)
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
assert src.count('{stage === "') == 10, src.count('{stage === "')
assert src.count("WorkflowShell") >= 3
assert "WorkflowArtifactsCard" in src
PAGE.write_text(src)
print("OK: the DockingPage migration applied —", len(src.split(chr(10))), "lines")
