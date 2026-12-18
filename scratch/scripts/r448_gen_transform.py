#!/usr/bin/env python3
"""r448 — the Generative AI page's WorkflowShell migration transform.

The fifth per-workspace shell landing (part27 Phase 5, after Bacteriology
& AMR r444, Machine Learning r446, Deep Learning r447): GenerativePage
rides the shared WorkflowShell. The twelve-lane registry (the ten §11.4
stages in the shipped order + the two annex lanes), the stage gates, the
overviewExtra (DemoDataSection + the §11.4 orientation prose), the
annex-heading dedup (the shell owns the stage headings), the dead
StageHeader removal, and the lucide import pruning.

Idempotent: every section asserts its anchor and skips if already
applied. Run from frontend/:  python3 ../scratch/scripts/r448_gen_transform.py
(Actually run from anywhere; paths resolve from the frontend root.)
"""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent.parent / "pharma-ml-toolkit" / "frontend"
PAGE = ROOT / "src/features/generative/GenerativePage.tsx"

SUMMARY = (
    "Select Generation Method → Define Starting Molecules → Configure "
    "Constraints/Objectives → Generate → Validate → Calculate Properties → "
    "Filter → Rank → Visualize → Export — with the generative annexes "
    "(SELFIES robustness, the feature-space GAN & diffusion lanes)."
)

# the ten §11.4 stage ids in the shipped call-site order + the two annexes
STAGE_IDS = [
    "select-method",
    "starting-molecules",
    "constraints-objectives",
    "generate",
    "validate",
    "properties",
    "filter",
    "rank",
    "visualize",
    "export",
]

REGISTRY = '''/** part27 Phase 5 (r448) — the Generative AI page's stage registry,
 *  mirroring the definitions.ts block verbatim: the twelve lanes (the
 *  ten §11.4 stages in the shipped order + the two annex lanes that
 *  lived unregistered since r441). */
const GEN_STAGES: readonly WorkflowStageDef[] = [
  {
    id: "select-method",
    label: "Select Generation Method",
    description:
      "Pick the generative method — the sampler, the evolutionary search, the MCTS planner, or the RL lane, each with its own contract.",
  },
  {
    id: "starting-molecules",
    label: "Define Starting Molecules",
    description: "Supply the seed structures the method starts from.",
  },
  {
    id: "constraints-objectives",
    label: "Configure Constraints/Objectives",
    description:
      "State the hard constraints and the scored objectives generation must respect.",
  },
  {
    id: "generate",
    label: "Generate",
    description:
      "Run the generator as a real job — live progress with cancellation.",
  },
  {
    id: "validate",
    label: "Validate",
    description:
      "Check every candidate: parseable, chemically valid, inside the stated constraints.",
  },
  {
    id: "properties",
    label: "Calculate Properties",
    description: "Compute each survivor's property profile.",
  },
  {
    id: "filter",
    label: "Filter",
    description:
      "Apply the filters — the hard cuts that decide what survives.",
  },
  {
    id: "rank",
    label: "Rank",
    description: "Order the survivors by the declared objectives.",
  },
  {
    id: "visualize",
    label: "Visualize",
    description:
      "The structures and their property landscape — the workflow-owned view.",
  },
  {
    id: "export",
    label: "Export",
    description:
      "Write the ranked structures and their profiles to portable formats.",
  },
  {
    id: "selfies-robustness",
    label: "SELFIES robustness — validity under corruption",
    description:
      "VIZ-3's chem lane (kind selfies-robustness) over a registered dataset's own SMILES column — how much survives corruption.",
  },
  {
    id: "feature-generative",
    label: "Feature-space GAN & diffusion — the generative model lanes",
    description:
      "part18 §5.6's FEATURE-space generative models over the selected dataset's feature matrix — synthetic feature ROWS, never molecules.",
  },
];

type GenStageId = "overview" | (typeof GEN_STAGES)[number]["id"];

/** The global search's exact-section request (part27 Phase 5,
 *  r443; extended to this workspace at r448): { stageId, nonce }
 *  or null — the App forwards the routing pair for the
 *  shell-migrated workflows and the page consumes it once. */
export interface GenStageRequest {
  readonly stageId: string | null;
  readonly nonce: number;
}

export interface GenerativePageProps {
  /** The pending search request (null when none is pending). */
  readonly stageRequest?: GenStageRequest | null;
  /** Called exactly once per consumed request, so App can clear it. */
  readonly onStageRequestConsumed?: () => void;
}

'''

MOUNT = '''  return (
    <WorkflowShell
      workflowId="generative-ai"
      title="Generative AI"
      purpose="{PURPOSE}"
      boundaryNotice="Research hypothesis generation only — a generated molecule is a hypothesis with a synthesizability question mark: the workflow ranks candidates by the objectives you declared, it cannot promise that any of them can be made or will work, and never use these outputs for clinical or regulatory decisions."
      stages={GEN_STAGES}
      activeStage={stage}
      onStageChange={(id) => setStage(id as GenStageId)}
      overviewExtra={
        <div className="space-y-4">
          {/* part16 §8 (Phase 5): the workspace's demo-data entry point —
              a library load fills the stage-two corpus textarea verbatim */}
          <DemoDataSection
            workflow="generative-ai"
            onDatasetLoaded={() => void refreshRegistries()}
            onLibraryLoaded={(payload) => {
              setInlineSmiles(payload.smiles.join("\\n"));
            }}
          />
          {/* the §11.4 orientation lane — the page's own honesty
              statement, verbatim from the pre-migration header (the
              shell owns the h1 + purpose; this statement stays
              caller-owned) */}
          <div className="max-w-3xl">
            <p className="mt-1 text-sm leading-relaxed text-[var(--color-muted-foreground)]">
              The §11.4 workflow on the REAL backend: the RNN prior + sample
              lane and the genetic-optimizer evolution over the nine-objective
              scoring catalog, validated and profiled by the descriptor engine,
              ranked, visualized, and exported as artifacts.
            </p>
          </div>
        </div>
      }
    >
'''.replace("{PURPOSE}", SUMMARY)

SIG_OLD = "export function GenerativePage() {"
SIG_NEW = '''export function GenerativePage({
  stageRequest = null,
  onStageRequestConsumed,
}: GenerativePageProps) {
  const [stage, setStage] = useState<GenStageId>("overview");

  // part27 Phase 5 (r448) — the global subsection search's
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
      requested !== null && GEN_STAGES.some((s) => s.id === requested);
    setStage(known ? (requested as GenStageId) : "overview");
    onStageRequestConsumed?.();
  }, [stageRequest]);
'''


def main() -> None:
    src = PAGE.read_text(encoding="utf-8")

    # ---- 0. idempotency gate -------------------------------------------
    if "GEN_STAGES" in src:
        print("transform already applied (GEN_STAGES present) — nothing to do")
        return

    # ---- 1. the WorkflowShell import ------------------------------------
    anchor = 'import { useCallback, useEffect, useMemo, useRef, useState } from "react";\n'
    assert src.count(anchor) == 1
    shell_import = (
        anchor
        + 'import {\n  WorkflowShell,\n  type WorkflowStageDef,\n} from "@/components/workflow/WorkflowShell";\n'
    )
    src = src.replace(anchor, shell_import, 1)

    # ---- 2. the registry + types before the component -------------------
    assert src.count(SIG_OLD) == 1
    src = src.replace(SIG_OLD, REGISTRY + SIG_NEW, 1)

    # ---- 3. the mount (replaces the outer div + header + demo div) ------
    # the return opening through the first StageHeader's opening line
    ret_i = src.index("  return (\n    <div className=\"mx-auto max-w-screen-2xl px-4 pb-16 pt-6\">")
    first_sh = src.index("      <StageHeader\n", ret_i)
    src = src[:ret_i] + MOUNT + src[first_sh:]
    # the old closing outer div of the page's return -> the shell's close
    tail_old = "    </div>\n  );\n}\n"
    # find the LAST occurrence at the page function's end (before the
    # FeatureSampleCard helper that follows the page component)
    fsc = src.index("/** The feature-sample card: rows count + the honest parity report. */")
    page_part = src[:fsc]
    assert page_part.count(tail_old) >= 1
    idx = page_part.rindex(tail_old)
    src = (
        src[:idx]
        + "    </WorkflowShell>\n  );\n}\n\n"
        + src[idx + len(tail_old):]
    )

    # ---- 4. the ten StageHeader gates -----------------------------------
    lines = src.split("\n")
    opens = [i for i, l in enumerate(lines) if l == "      <StageHeader"]
    closes = [i for i, l in enumerate(lines) if l == "      </StageHeader>"]
    assert len(opens) == 10, f"StageHeader opens: {len(opens)}"
    assert len(closes) == 10, f"StageHeader closes: {len(closes)}"
    # verify interleave: open[0] < close[0] < open[1] < close[1] ...
    seq = [x for pair in zip(opens, closes) for x in pair]
    assert seq == sorted(seq), "StageHeader blocks interleave unexpectedly"
    # parse each opening block: from the <StageHeader line to the '      >' line
    open_ends = []
    for o in opens:
        j = o
        while lines[j] != "      >":
            j += 1
            assert j < o + 12, f"StageHeader opening at line {o+1} too long"
        open_ends.append(j)
    # walk BACKWARDS so indices stay valid
    for k in range(9, -1, -1):
        sid = STAGE_IDS[k]
        o, oe, c = opens[k], open_ends[k], closes[k]
        lines[o] = "      {stage === \"" + sid + "\" && ("
        lines[oe] = "        <>"
        lines[c] = "        </>\n      )}"
        # blank the intermediate prop lines (index/title/hint/icon)
        for m in range(o + 1, oe):
            lines[m] = None  # type: ignore[assignment]
    lines = [l for l in lines if l is not None]
    src = "\n".join(lines)

    # ---- 5. the two annex gates (heading dedup) -------------------------
    for sid, labelledby, h2_text in [
        (
            "selfies-robustness",
            "selfies-robustness-title",
            "SELFIES robustness — validity under corruption",
        ),
        (
            "feature-generative",
            "feature-generative-title",
            "Feature-space GAN &amp; diffusion — the generative model lanes",
        ),
    ]:
        old_open = (
            "      <section className=\"mt-12\" aria-labelledby=\"" + labelledby + "\">\n"
        )
        assert src.count(old_open) == 1, f"annex open anchor {labelledby}: {src.count(old_open)}"
        new_open = "      {stage === \"" + sid + "\" && (\n      <section className=\"mt-12\">\n"
        src = src.replace(old_open, new_open, 1)
        # the h2 block: <h2 id=... > text </h2>  (6 lines, one blank line
        # shape or the multiline shape — parse programmatically)
        h2_pat = re.compile(
            r"          <h2\n"
            r"            id=\"" + labelledby + r"\"\n"
            r"            className=\"text-lg font-semibold text-\[var\(--color-foreground\)\]\"\n"
            r"          >\n"
            r"            " + re.escape(h2_text) + r"\n"
            r"          </h2>\n",
        )
        assert len(h2_pat.findall(src)) == 1, f"h2 block anchor {labelledby}"
        src = h2_pat.sub("", src, count=1)
        # the annex section close: the LAST '</section>' before the page
        # return end becomes the gated close. Simpler: each annex's close
        # is the next '      </section>' after its gate opening.
        gate_i = src.index("      {stage === \"" + sid + "\" && (")
        close_i = src.index("      </section>", gate_i)
        src = (
            src[:close_i]
            + "      </section>\n      )}"
            + src[close_i + len("      </section>"):]
        )

    # ---- 6. the dead StageHeader function removal -----------------------
    f_start = src.index("function StageHeader({")
    # back up over any preceding doc comment/blank lines
    pre = src.rindex("\n\n", 0, f_start)
    f_end = src.index("\n}\n", f_start) + len("\n}\n")
    src = src[: pre + 1] + src[f_end:]

    # ---- 7. lucide import pruning ---------------------------------------
    # after the icon props died, prune icons unused in the body
    m = re.search(r"import \{\n((?:  \w+,\n)+)\} from \"lucide-react\";\n", src)
    assert m is not None, "lucide import block not found"
    icons = [x.strip().rstrip(",") for x in m.group(1).strip().split("\n")]
    body = src[m.end():]
    kept = [ic for ic in icons if re.search(r"\b" + ic + r"\b", body)]
    dropped = [ic for ic in icons if ic not in kept]
    if kept:
        new_import = (
            "import {\n"
            + "".join("  " + ic + ",\n" for ic in kept)
            + '} from "lucide-react";\n'
        )
    else:
        new_import = ""
    src = src[: m.start()] + new_import + src[m.end():]
    print("lucide icons kept:", kept)
    print("lucide icons dropped:", dropped)

    PAGE.write_text(src, encoding="utf-8")
    # report
    n_gates = len(re.findall(r"\{stage === \"", src))
    print(f"transform applied: {n_gates} stage gates, GEN_STAGES registry,")
    print("mount + overviewExtra, 2 annex dedups, StageHeader removed")


if __name__ == "__main__":
    main()
