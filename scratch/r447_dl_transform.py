#!/usr/bin/env python3
"""r447 — the DL WorkflowShell migration transform (part27 Phase 5,
the fourth per-workspace shell migration).

Single source of truth: the 15-stage registry below (the shipped page's
11 numbered StageHeader sections + the 4 annex lanes). The script:

  1. DLPage.tsx surgery:
     - insert the WorkflowShell import
     - insert DL_STAGES (mirroring definitions.ts verbatim) + the
       stage-request types/props/effect
     - replace the page wrapper (header + demo lane) with the shell
       mount; the two orientation paragraphs + DemoDataSection ride
       the overviewExtra slot verbatim
     - wrap each of the 11 StageHeader sections in its stage
       conditional (the shell owns the heading chrome; every lane
       stays byte-identical)
     - wrap the 4 annex section blocks in their stage conditionals
     - replace the return tail with the shell close
     - remove the now-dead StageHeader component
     - drop lucide icons that lose their last usage
  2. definitions.ts: replace the deep-learning block — the trued
     15-stage registry (the r442 draft had 8 and forked from the
     shipped page: Architecture/Configure split as one stage, no
     Configure Model, no Monitor, no Visualize, the whole annex
     surface missing), the summary trued to the shipped sequence.
  3. app/workspaces.ts: the summary trued in lockstep (the parity
     guard requires both sides equal).
  4. App.tsx: the exact-section search routing extended to
     deep-learning (the r446 three-workspace set + this one), and
     the DL mount forwards the stage-request pair.

Idempotent: refuses to run twice (anchors disappear after pass 1).
"""

import re
import sys
from pathlib import Path

ROOT = Path("/home/z/my-project/pharma-ml-toolkit/frontend/src")
DLPAGE = ROOT / "features/dl/DLPage.tsx"
DEFS = ROOT / "features/workflows/definitions.ts"
WORKSPACES = ROOT / "app/workspaces.ts"
APP = ROOT / "app/App.tsx"

# ---------------------------------------------------------------------------
# The 15-stage registry — (id, label, description, inputs, outputs).
# Labels mirror the shipped page's own headings verbatim (the 11
# StageHeader titles + the 4 annex lane h2s); descriptions mirror the
# page's own hint lines / lane subtitle copy.
# ---------------------------------------------------------------------------
STAGES: list[tuple[str, str, str, list[str], list[str]]] = [
    ("select-dataset", "Select Dataset",
     "The session registry, one dataset selected.",
     ["a registered dataset"], ["the modeling dataset binding"]),
    ("validate", "Validate",
     "Read-only, from the registered dataset's own loader policy.",
     ["the dataset binding"], ["the validation verdicts"]),
    ("preprocess", "Preprocess",
     "The torch estimator's own standardisation, fitted on the training rows.",
     ["the validated dataset"], ["the preprocessed tensors"]),
    ("select-architecture", "Select Architecture",
     "The live torch catalog, task-matched.",
     ["the task type"], ["the architecture selection"]),
    ("configure-model", "Configure Model",
     "The architecture overrides (hidden layers, dropout, activation, batchnorm).",
     ["the architecture selection"], ["the model configuration"]),
    ("configure-training", "Configure Training",
     "Epochs, batch size, optimiser, early stopping, the validation split, seed, device.",
     ["the model configuration"], ["the training configuration"]),
    ("train", "Train",
     "Job mode — the torch network's own fit, tracked live.",
     ["the training configuration"], ["the trained network", "the training curves"]),
    ("monitor", "Monitor",
     "The live loss and validation curves — the REAL per-epoch telemetry.",
     ["the training job"], ["the live loss/val telemetry"]),
    ("evaluate-predictions", "Evaluate — Inspect Predictions",
     "The SINGLE session prediction path, dataset mode, sync.",
     ["the trained network"], ["the prediction inspection view"]),
    ("visualize", "Visualize",
     "The loss-curve figure artifact through the real export stack.",
     ["the training run"], ["the loss-curve figure artifact"]),
    ("save-checkpoint", "Save Checkpoint / Export",
     "The joblib bundle with the metadata sidecar + the digest-verified table export.",
     ["the trained network"], ["the saved checkpoint", "the exported table"]),
    ("graph-neural-network", "GNN / MPNN — the graph lane",
     "The REAL GraphClassifier (conv stack → pool → linear head) over inline graphs or the synthetic motif fixture.",
     ["an inline graph or the synthetic motif fixture"], ["the trained graph classifier"]),
    ("directed-mpnn", "D-MPNN — the molecular lane",
     "The REAL numpy chemprop-style directed message passing — SMILES in, property out.",
     ["a SMILES dataset"], ["the trained D-MPNN model"]),
    ("sequence-cnn", "Sequence CNN — the convolutional lane",
     "The REAL 1-D temporal conv (kernel → batch-norm → ReLU, avg+max pool) over 3-D sequences or the motif fixture.",
     ["3-D sequences or the motif fixture"], ["the trained sequence model"]),
    ("tabular-autoencoder", "Tabular autoencoder — the representation lane",
     "The REAL encoder/decoder pair — latent representation, reconstruction, dimensionality reduction, anomaly ranking by reconstruction error.",
     ["a registered dataset"], ["the latent representation", "the anomaly ranking"]),
]

SUMMARY = (
    "Select Dataset → Validate → Preprocess → Select Architecture → "
    "Configure Model → Configure Training → Train → Monitor → Evaluate → "
    "Visualize → Save Checkpoint / Export — with the representation annexes "
    "(GNN/MPNN, D-MPNN, Sequence CNN, the tabular autoencoder)."
)

BOUNDARY_NOTICE = (
    "Research modeling only — a deep model is only as good as its split "
    "and its domain: treat a small-molecule network's gains over tuned "
    "classical models as real only when the split and the domain say so, "
    "and never use these outputs for clinical or regulatory decisions."
)

TITLE_TO_ID = {label: sid for sid, label, _, _, _ in STAGES}

OPENER_RE = re.compile(
    r'      <StageHeader\n'
    r'        index=\{(\d+)\}\n'
    r'        title="([^"]+)"\n'
    r'        hint="[^"]*"\n'
    r'      >\n'
)
CLOSER = "\n      </StageHeader>\n"

# the 4 annex lanes: (stage id, aria-labelledby target). Each wraps its
# whole top-level <section> block (6-space indent, one matching closer).
ANNEX_SECTIONS: list[tuple[str, str]] = [
    ("graph-neural-network", "gnn-lane-title"),
    ("directed-mpnn", "mpnn-lane-title"),
    ("sequence-cnn", "cnn-lane-title"),
    ("tabular-autoencoder", "ae-lane-title"),
]


def ts_str(value: str) -> str:
    """Emit a TS string literal, preferring double quotes."""
    return '"' + value.replace('"', '\\"') + '"'


def build_registry_block() -> str:
    """Emit DL_STAGES + types (clean implementation)."""
    out: list[str] = []
    out.append("/**")
    out.append(" * part27 Phase 5 (r447) — the shared-workflow-shell migration: the")
    out.append(" * 15 stage lanes (the 11 numbered workflow sections + the four")
    out.append(" * annex lanes) ride the generic WorkflowShell. The stage")
    out.append(" * ids/labels/descriptions mirror the workflows/definitions.ts")
    out.append(" * registry verbatim (the parity pin in definitions.test.ts fails")
    out.append(" * the suite if either side drifts); every domain lane, input, API")
    out.append(" * call and result type stays in this page exactly as it shipped —")
    out.append(" * the shell owns only the chrome.")
    out.append(" */")
    out.append("const DL_STAGES: readonly WorkflowStageDef[] = [")
    for sid, label, desc, _, _ in STAGES:
        out.append("  {")
        out.append(f"    id: {ts_str(sid)},")
        out.append(f"    label: {ts_str(label)},")
        lit = ts_str(desc)
        if len("    description: ") + len(lit) <= 100:
            out.append(f"    description: {lit},")
        else:
            out.append("    description:")
            mid = len(desc) // 2
            cut = desc.find(" ", mid)
            part1, part2 = desc[:cut] + " ", desc[cut + 1:]
            out.append(f"      {ts_str(part1)} +")
            out.append(f"      {ts_str(part2)},")
        out.append("  },")
    out.append("];")
    out.append("")
    out.append('type DLStageId = "overview" | (typeof DL_STAGES)[number]["id"];')
    out.append("")
    out.append("/** The global search's exact-section request (part27 Phase 5,")
    out.append(" *  r443; extended to this workspace at r447): { stageId, nonce }")
    out.append(" *  or null — the App forwards the routing pair for the")
    out.append(" *  shell-migrated workflows and the page consumes it once. */")
    out.append("export interface DLStageRequest {")
    out.append("  readonly stageId: string | null;")
    out.append("  readonly nonce: number;")
    out.append("}")
    out.append("")
    out.append("export interface DLPageProps {")
    out.append("  /** The pending search request (null when none is pending). */")
    out.append("  readonly stageRequest?: DLStageRequest | null;")
    out.append("  /** Called exactly once per consumed request, so App can clear it. */")
    out.append("  readonly onStageRequestConsumed?: () => void;")
    out.append("}")
    return "\n".join(out)


def build_defs_stages() -> str:
    """Emit the definitions.ts stage(...) calls for the DL block."""
    out: list[str] = ["    stages: ["]
    for sid, label, desc, inputs, outputs in STAGES:
        out.append("      stage(")
        out.append(f"        {ts_str(sid)},")
        out.append(f"        {ts_str(label)},")
        lit = ts_str(desc)
        if len("        ") + len(lit) <= 100:
            out.append(f"        {lit},")
        else:
            out.append("        " + lit + ",")
        out.append("        [" + ", ".join(ts_str(i) for i in inputs) + "],")
        out.append("        [" + ", ".join(ts_str(o) for o in outputs) + "],")
        out.append("      ),")
    out.append("    ],")
    return "\n".join(out)


def reindent(block: str, pad: str) -> str:
    return "\n".join(pad + line if line.strip() else line for line in block.split("\n"))


def transform_dlpage(src: str) -> str:
    # --- 1. the WorkflowShell import (after the DemoDataSection import) ---
    anchor = 'import { DemoDataSection } from "@/components/demo/DemoDataSection";\n'
    assert anchor in src, "DemoDataSection import anchor missing"
    src = src.replace(
        anchor,
        anchor
        + 'import {\n  WorkflowShell,\n  type WorkflowStageDef,\n} from "@/components/workflow/WorkflowShell";\n',
        1,
    )

    # --- 2. the registry + types before the component ---
    fn_anchor = "export function DLPage() {\n"
    assert fn_anchor in src, "DLPage signature anchor missing"
    new_sig = (
        build_registry_block()
        + "\n\n"
        + "export function DLPage({\n"
        + "  stageRequest = null,\n"
        + "  onStageRequestConsumed,\n"
        + "}: DLPageProps) {\n"
        + '  const [stage, setStage] = useState<DLStageId>("overview");\n'
        + "\n"
        + "  // part27 Phase 5 (r447) — the global subsection search's\n"
        + "  // exact-section routing: consume the pending request once (the\n"
        + "  // nonce lets repeated requests to the same stage re-fire), and\n"
        + "  // only honor stage ids the shipped registry actually contains —\n"
        + "  // an unknown id degrades to the Overview, never a silent\n"
        + "  // wrong-section jump.\n"
        + "  useEffect(() => {\n"
        + "    if (stageRequest === null) {\n"
        + "      return;\n"
        + "    }\n"
        + "    const requested = stageRequest.stageId;\n"
        + "    const known =\n"
        + "      requested !== null && DL_STAGES.some((s) => s.id === requested);\n"
        + '    setStage(known ? (requested as DLStageId) : "overview");\n'
        + "    onStageRequestConsumed?.();\n"
        + "  }, [stageRequest]);\n"
    )
    src = src.replace(fn_anchor, new_sig, 1)

    # --- 3. the return head -> the shell mount ---
    head_anchor = (
        '  return (\n'
        '    <div className="mx-auto max-w-screen-2xl px-4 py-10 sm:px-6 lg:px-8">\n'
    )
    assert head_anchor in src, "return head anchor missing"
    head_start = src.index(head_anchor)
    first_stage = src.index("      <StageHeader", head_start)
    removed = src[head_start:first_stage]

    p_blocks = re.findall(
        r'(        <p className="mt-2[^"]*">\n(?:.*\n)*?        </p>)', removed
    )
    assert len(p_blocks) == 2, f"expected 2 orientation paragraphs, got {len(p_blocks)}"
    demo_anchor = "        {/* part16 §8 (Phase 5): the workspace's demo-data entry point */}\n"
    assert demo_anchor in removed, "demo-data comment anchor missing"

    mount = (
        "  return (\n"
        "    <WorkflowShell\n"
        '      workflowId="deep-learning"\n'
        '      title="Deep Learning"\n'
        f"      purpose={ts_str(SUMMARY)}\n"
        f"      boundaryNotice={ts_str(BOUNDARY_NOTICE)}\n"
        "      stages={DL_STAGES}\n"
        "      activeStage={stage}\n"
        "      onStageChange={(id) => setStage(id as DLStageId)}\n"
        "      overviewExtra={\n"
        '        <div className="space-y-4">\n'
        "          {/* part16 §8 (Phase 5): the workspace's demo-data entry point */}\n"
        "          <DemoDataSection\n"
        '            workflow="deep-learning"\n'
        "            onDatasetLoaded={() => void refreshRegistry()}\n"
        "          />\n"
        "          {/* the §6.2 prose lane — the page's own orientation,\n"
        "              verbatim from the pre-migration header (the shell\n"
        "              owns the h1 + purpose; this honesty statement stays\n"
        "              caller-owned) */}\n"
        '          <div className="max-w-3xl">\n'
        f"{reindent(p_blocks[0], '          ')}\n"
        f"{reindent(p_blocks[1], '          ')}\n"
        "          </div>\n"
        "        </div>\n"
        "      }\n"
        "    >\n"
    )
    src = src[:head_start] + mount + src[first_stage:]

    # --- 4. wrap the 11 numbered sections ---
    count = 0
    while True:
        m = OPENER_RE.search(src)
        if m is None:
            break
        title = m.group(2)
        sid = TITLE_TO_ID.get(title)
        assert sid is not None, f"no stage id for title {title!r}"
        closer_idx = src.index(CLOSER, m.end())
        # replace the closer FIRST (indices after opener shift otherwise)
        replacement_close = "\n        </>\n      )}\n"
        src = src[:closer_idx] + replacement_close + src[closer_idx + len(CLOSER):]
        # now replace the opener
        opener_repl = f'      {{stage === "{sid}" && (\n        <>\n'
        src = src[: m.start()] + opener_repl + src[m.end():]
        count += 1
    assert count == 11, f"expected 11 sections wrapped, got {count}"

    # --- 5. wrap the 4 annex section blocks ---
    for sid, lane_id in ANNEX_SECTIONS:
        tag = f'aria-labelledby="{lane_id}"'
        pos = src.index(tag)
        line_start = src.rfind("\n", 0, pos) + 1
        assert src.startswith("      <section", line_start), (
            f"annex opener indent unexpected for {lane_id}"
        )
        close_marker = "\n      </section>\n"
        close_idx = src.index(close_marker, pos)
        block = src[line_start:close_idx + len("\n      </section>")]
        reindented = reindent(block, "  ")  # 6 -> 8 spaces
        wrapped = (
            f'      {{stage === "{sid}" && (\n'
            f"{reindented}\n"
            f"      )}}\n"
        )
        src = src[:line_start] + wrapped + src[close_idx + len("\n      </section>\n"):]

    # --- 6. the return close (the main component's tail, directly before
    #        the parseCnnInlineSequences doc comment) ---
    tail_next = src.index("function parseCnnInlineSequences")
    tail_anchor = "    </div>\n  );\n}\n"
    tail_pos = src.rfind(tail_anchor, 0, tail_next)
    assert tail_pos != -1, "main return tail anchor missing"
    src = (
        src[:tail_pos]
        + "    </WorkflowShell>\n  );\n}\n"
        + src[tail_pos + len(tail_anchor):]
    )

    # --- 7. remove the dead StageHeader component (with its doc comment) ---
    sh_start = src.index("function StageHeader({")
    comment_start = src.rfind("/**", 0, sh_start)
    assert comment_start != -1 and sh_start - comment_start < 200, "doc comment anchor"
    sh_end = src.index("\n}\n", sh_start) + len("\n}\n")
    src = src[:comment_start] + src[sh_end:]
    # sweep the blank lines the removal leaves behind (max 2 consecutive)
    src = re.sub(r"\n{4,}", "\n\n\n", src)

    # --- 8. drop lucide imports that lost their last usage ---
    lucide_block_re = re.compile(
        r"import \{\n((?:  \w+,\n)*  \w+,\n)\} from \"lucide-react\";\n"
    )
    single_re = re.compile(r"import \{ (\w+) \} from \"lucide-react\";\n")
    m = lucide_block_re.search(src)
    ms = single_re.search(src)
    if m is not None:
        names = [n.strip().rstrip(",") for n in m.group(1).strip().split("\n")]
        body = src[: m.start()] + src[m.end():]
        kept = []
        dropped = []
        for name in names:
            uses = len(re.findall(rf"\b{name}\b", body))
            if uses == 0:
                dropped.append(name)
            else:
                kept.append(name)
        new_block = (
            "import {\n" + "".join(f"  {n},\n" for n in kept) + '} from "lucide-react";\n'
        )
        src = body[: m.start()] + new_block + body[m.start():]
        print(f"  lucide block kept={len(kept)} dropped={dropped}")
    elif ms is not None:
        name = ms.group(1)
        body = src[: ms.start()] + src[ms.end():]
        if len(re.findall(rf"\b{name}\b", body)) == 0:
            print(f"  dropped single lucide import: {name}")
        else:
            src = body[: ms.start()] + ms.group(0) + body[ms.start():]
            print(f"  single lucide import kept: {name}")
    else:
        print("  no lucide import found")

    return src


def transform_defs(src: str) -> str:
    start_marker = '  {\n    id: "deep-learning",\n'
    end_marker = '  {\n    id: "generative-ai",\n'
    start = src.index(start_marker)
    end = src.index(end_marker)
    old_block = src[start:end]

    # carry the introduction + requiredInputs + dependencies +
    # computeProfile + artifacts + visualizations + capabilities verbatim
    def grab(field: str) -> str:
        m = re.search(rf"    {field}: [\[\{{][^\n]*[\]\}}],\n", old_block)
        if m is not None:
            return m.group(0)
        m = re.search(rf"    {field}: [\[\{{]\n(?:.*\n)*?    [\]\}}],\n", old_block)
        assert m is not None, f"field {field} not found in old DL block"
        return m.group(0)

    introduction = grab("introduction")
    required_inputs = grab("requiredInputs")
    dependencies = grab("dependencies")
    compute_profile = grab("computeProfile")
    artifacts = grab("artifacts")
    visualizations = grab("visualizations")
    capabilities = grab("capabilities")

    new_block = (
        '  {\n'
        '    id: "deep-learning",\n'
        '    displayName: "Deep Learning",\n'
        '    summary:\n'
        f'      {ts_str(SUMMARY)},\n'
        f"{introduction}"
        f"{build_defs_stages()}\n"
        f"{required_inputs}"
        '    supportedAlgorithms: [\n'
        '      "neural_architecture",\n'
        '    ],\n'
        f"{dependencies}"
        f"{compute_profile}"
        f"{artifacts}"
        f"{visualizations}"
        f"{capabilities}"
        '  },\n'
    )
    return src[:start] + new_block + src[end:]


def transform_workspaces(src: str) -> str:
    old_summary_re = re.compile(
        r'    summary:\n      "Select Dataset → Validate → Preprocess → Architecture → '
        r'Configure → Train with live loss/val curves → Inspect Predictions → Save Checkpoint\.",\n'
    )
    assert old_summary_re.search(src) is not None, "workspaces DL summary not found"
    return old_summary_re.sub(
        f'    summary:\n      {ts_str(SUMMARY)},\n', src, count=1
    )


def transform_app(src: str) -> str:
    # the exact-section routing condition gains deep-learning
    old_cond = (
        '    if (id === "pkpd" || id === "machine-learning" || id === "bacteriology-amr") {\n'
    )
    assert old_cond in src, "App routing condition anchor missing"
    new_cond = (
        '    if (\n'
        '      id === "pkpd" ||\n'
        '      id === "machine-learning" ||\n'
        '      id === "bacteriology-amr" ||\n'
        '      id === "deep-learning"\n'
        '    ) {\n'
    )
    src = src.replace(old_cond, new_cond, 1)
    # the DL mount forwards the stage-request pair
    old_mount = (
        '          ) : entry.id === "deep-learning" ? (\n'
        '            <DLPage />\n'
    )
    assert old_mount in src, "App DL mount anchor missing"
    new_mount = (
        '          ) : entry.id === "deep-learning" ? (\n'
        '            <DLPage\n'
        '              stageRequest={stageRequest}\n'
        '              onStageRequestConsumed={consumeStageRequest}\n'
        '            />\n'
    )
    src = src.replace(old_mount, new_mount, 1)
    return src


def main() -> int:
    dlp_src = DLPAGE.read_text()
    if "WorkflowShell" in dlp_src:
        print("DLPage already migrated — refusing to run twice")
        return 1
    print(f"DLPage: {len(dlp_src.splitlines())} lines in")
    dlp_src = transform_dlpage(dlp_src)
    DLPAGE.write_text(dlp_src)
    print(f"DLPage: {len(dlp_src.splitlines())} lines out")

    defs_src = DEFS.read_text()
    if '"graph-neural-network"' in defs_src.split('id: "deep-learning"')[1].split('id: "generative-ai"')[0]:
        print("definitions DL block already trued — skipping")
    else:
        defs_src = transform_defs(defs_src)
        DEFS.write_text(defs_src)
        print(f"definitions: DL block trued ({len(STAGES)} stages)")

    ws_src = WORKSPACES.read_text()
    if SUMMARY in ws_src:
        print("workspaces summary already trued — skipping")
    else:
        ws_src = transform_workspaces(ws_src)
        WORKSPACES.write_text(ws_src)
        print("workspaces: DL summary trued")

    app_src = APP.read_text()
    if 'id === "deep-learning"\n' in app_src and "stageRequest={stageRequest}" in app_src.split('entry.id === "deep-learning"')[1][:300]:
        print("App wiring already trued — skipping")
    else:
        app_src = transform_app(app_src)
        APP.write_text(app_src)
        print("App: the search routing + the DL mount props trued")

    print("TRANSFORM COMPLETE")
    return 0


if __name__ == "__main__":
    sys.exit(main())
