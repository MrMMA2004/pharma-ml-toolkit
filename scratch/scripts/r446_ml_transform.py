#!/usr/bin/env python3
"""r446 — the ML WorkflowShell migration transform (part27 Phase 5,
the third per-workspace shell migration).

Single source of truth: the 29-stage registry below (the shipped page's
22 numbered StageHeader sections + the 7 annex lanes). The script:

  1. MLPage.tsx surgery:
     - insert the WorkflowShell import
     - insert ML_STAGES (mirroring definitions.ts verbatim) + the
       stage-request types/props/effect
     - replace the page wrapper (header + demo lane) with the shell
       mount; the two orientation paragraphs + DemoDataSection ride
       the overviewExtra slot verbatim
     - wrap each of the 22 StageHeader sections in its stage
       conditional (the shell owns the heading chrome; every lane
       stays byte-identical)
     - wrap the 7 annex lanes in their stage conditionals
     - remove the now-dead StageHeader component
     - drop lucide icons that lose their last usage
  2. definitions.ts: replace the machine-learning block — the trued
     29-stage registry (the r442 draft had 12 and forked from the
     shipped page: Target/Features split, no Compare, the whole
     specialist + annex lanes missing), the summary trued to the
     shipped sequence, reinforcement_learning added to the algorithm
     claims (the EXPERIMENTAL lane ships).
  3. app/workspaces.ts: the summary trued in lockstep (the parity
     guard requires both sides equal).

Idempotent: refuses to run twice (anchors disappear after pass 1).
"""

import re
import sys
from pathlib import Path

ROOT = Path("/home/z/my-project/pharma-ml-toolkit/frontend/src")
MLPAGE = ROOT / "features/ml/MLPage.tsx"
DEFS = ROOT / "features/workflows/definitions.ts"
WORKSPACES = ROOT / "app/workspaces.ts"

# ---------------------------------------------------------------------------
# The 29-stage registry — (id, label, description, inputs, outputs).
# Labels mirror the shipped page's own headings verbatim; descriptions
# mirror the page's own hint lines / lane card copy.
# ---------------------------------------------------------------------------
STAGES: list[tuple[str, str, str, list[str], list[str]]] = [
    ("select-dataset", "Select Dataset",
     "Pick the prepared dataset — the session registry, one dataset selected.",
     ["a registered dataset"], ["the modeling dataset binding"]),
    ("target-features", "Target & Features",
     "The read-only target and feature columns, from the registered dataset's own loader policy.",
     ["the dataset binding"], ["the target definition", "the feature set"]),
    ("preprocess", "Preprocess",
     "The training pipeline's own imputation and scaling — fitted inside the split, never before it.",
     ["the feature set"], ["the preprocessing plan"]),
    ("configure-split-cv", "Configure Split / CV",
     "The CV folds, hyperparameter search, workers, and seed — the guard against optimistic metrics.",
     ["the dataset binding"], ["the split and CV configuration"]),
    ("select-algorithm", "Select Algorithm",
     "Pick the estimator from the registry catalog, task-synced to the dataset's own task.",
     ["the task type"], ["the algorithm selection"]),
    ("configure-hyperparameters", "Configure Hyperparameters",
     "The estimator's parameter overrides as JSON — the route's own defaults unless overridden.",
     ["the algorithm selection"], ["the hyperparameter set"]),
    ("train", "Train",
     "Fit the model as a real managed job — live progress, cancellation, and a lineage run record.",
     ["the full configuration"], ["the fitted model artifact", "the run record"]),
    ("evaluate-predictions", "Evaluate — Inspect Predictions",
     "The model's predictions over the selected dataset — the parity scatter with per-click sample metadata and the confusion heatmap.",
     ["the fitted model", "the selected dataset"], ["the evaluation metrics and plots"]),
    ("compare", "Compare",
     "The session's trained models side by side, ranked by CV mean.",
     ["the session's trained models"], ["the model comparison"]),
    ("applicability-domain", "Applicability Domain",
     "The bounded column bridge + the bootstrap ensemble — where the model may be trusted.",
     ["the fitted model", "the training features"], ["the applicability-domain verdicts"]),
    ("admet-profile", "ADMET Profile",
     "The vendored admet_ai registry + the physchem panel — sync, per molecule.",
     ["a SMILES string per molecule"], ["the ADMET property profile"]),
    ("drug-target-interaction", "Drug–Target Interaction",
     "DeepDTA's alphabets + the paired ECFP/AAC featurization — sync, per pair.",
     ["a drug-target pair"], ["the interaction score"]),
    ("drug-repurposing", "Drug Repurposing",
     "The CaDRReS recommender over the seeded SYNTHETIC screen — ranked candidates, sync.",
     ["the seeded synthetic screen"], ["the ranked repurposing candidates"]),
    ("drug-response", "Cancer Cell-Line Drug Response",
     "The bilinear CaDRReS-style model over the seeded SYNTHETIC screen — sensitivity ranking + biomarkers, sync.",
     ["the seeded synthetic screen"], ["the sensitivity ranking and biomarkers"]),
    ("pharmacogenomics", "Pharmacogenomics",
     "The classic GDSC ANOVA over the seeded SYNTHETIC screen — top associations + volcano + the guarded baseline, sync.",
     ["the seeded synthetic screen"], ["the association report"]),
    ("multiobjective-optimization", "Multi-objective Optimization",
     "The Pareto HPO study over the seeded SYNTHETIC frame — front + crowding + the 2-D indicator, sync.",
     ["the optimization frame"], ["the Pareto front and trials"]),
    ("workflow-builder", "Workflow Builder",
     "The construct/save/reproduce surface over the in-tree engines — templates, the editable spec, validation, sync + job runs, the ledger.",
     ["a workflow specification"], ["the saved workflow and its reproduction run"]),
    ("semi-supervised-learning", "Semi-supervised Learning",
     "The classification lane + the part26 R21 regression lane — each refuses the other's datasets by design.",
     ["a partially-labelled dataset"], ["the semi-supervised model and its metrics"]),
    ("explainability", "Explainability & Uncertainty",
     "The real SHAP lane + the AD bootstrap's uncertainty surface.",
     ["the fitted model"], ["the feature-attribution report", "the uncertainty surface"]),
    ("multiresponse-regression", "Multi-Response Regression",
     "The generic multi-output ML lane — per-target metrics, the masked multi-task missing lane, ordered predictions.",
     ["a multi-target dataset"], ["the per-target metrics and predictions"]),
    ("experimental-design", "Experimental Design & Response Surface",
     "The RSM engine — design generators, the second-order fit, contours, desirability optimisation.",
     ["the design frame"], ["the design, the fit, and the optimization"]),
    ("export", "Export",
     "A registered table artifact + a digest-verified download.",
     ["the predictions block"], ["the exported table artifact"]),
    ("unsupervised-learning", "Unsupervised Learning",
     "Density, mode-seeking, graph clustering and anomaly detection over the REAL backend — no target column, degenerate outcomes reported honestly.",
     ["a dataset without a target"], ["the clustering and anomaly verdicts"]),
    ("reinforcement-learning", "Reinforcement Learning",
     "The EXPERIMENTAL Q-learning / SARSA lane over the real engine.",
     ["an environment specification"], ["the learned policy and its rewards"]),
    ("distributions", "Statistical Distributions",
     "The nine scipy-backed families — density/mass + CDF evaluation, PPF quantiles, and the seeded sampling with goodness-of-fit diagnostics.",
     ["a distribution family and its parameters"], ["the evaluations and the seeded sample"]),
    ("cleaning-sampling", "Data Cleaning & Sampling",
     "The auditable cleaning pipeline with preview/apply/undo and per-row reasons, plus the survey sampling designs with their honest statements.",
     ["a raw table"], ["the cleaned dataset", "the sampling draw"]),
    ("algorithm-catalog", "Algorithm Catalog",
     "The algorithm taxonomy over the live registry — categorised model cards with the engine audit (native / external / reference).",
     ["nothing — the registry's own catalog"], ["the categorised model cards"]),
    ("feature-selection", "Feature Selection",
     "The leakage-safe Top-K lane — supervised methods select INSIDE each CV fold; unsupervised methods never claim predictive relevance.",
     ["the registered dataset"], ["the selected feature set"]),
    ("ad-method-catalog", "AD Method Catalog",
     "The applicability-domain method catalog — the registry's own answer for the four AD entry points: engines, defaults, result columns.",
     ["nothing — the registry's own catalog"], ["the AD method registry answer"]),
]

SUMMARY = (
    "Select Dataset → Target & Features → Preprocess → Configure Split/CV → "
    "Select Algorithm → Configure Hyperparameters → Train → Evaluate → Compare → "
    "Applicability Domain → Explainability & Uncertainty → Export — with the "
    "specialist modeling lanes (ADMET, DTI, repurposing, drug response, "
    "pharmacogenomics, multi-objective, workflow builder, semi-supervised, "
    "multi-response, experimental design) and the catalog annexes."
)

BOUNDARY_NOTICE = (
    "Research modeling only — a fitted model is only as good as its split and "
    "its applicability domain: trust predictions inside the domain, treat "
    "extrapolation as a hypothesis rather than a result, and never use these "
    "outputs for clinical or regulatory decisions."
)

TITLE_TO_ID = {label: sid for sid, label, _, _, _ in STAGES}

OPENER_RE = re.compile(
    r'      <StageHeader\n'
    r'        index=\{(\d+)\}\n'
    r'        title="([^"]+)"\n'
    r'        hint="[^"]*"\n'
    r'        icon=\{[^\n]*\}\n'
    r'      >\n'
)
CLOSER = "\n      </StageHeader>\n"

ANNEX_WRAPS: list[tuple[str, str]] = [
    ("unsupervised-learning", "      <UnsupervisedLearningLane selected={selected} />"),
    ("reinforcement-learning", "      <ReinforceLane />"),
    ("distributions", "      <DistributionsLane />"),
    ("cleaning-sampling", "      <CleaningSamplingLane />"),
    ("algorithm-catalog", "      <AlgorithmCatalogLane />"),
    ("feature-selection", "      <FeatureSelectionLane selected={selected} />"),
    ("ad-method-catalog", "      <AdCatalogLane />"),
]


def ts_str(value: str) -> str:
    """Emit a TS string literal, preferring double quotes."""
    return '"' + value.replace('"', '\\"') + '"'


def build_registry_block() -> str:
    """Emit ML_STAGES + types + props (clean implementation)."""
    out: list[str] = []
    out.append("/**")
    out.append(" * part27 Phase 5 (r446) — the shared-workflow-shell migration: the")
    out.append(" * 29 stage lanes (the 22 numbered workflow sections + the seven")
    out.append(" * annex lanes) ride the generic WorkflowShell. The stage")
    out.append(" * ids/labels/descriptions mirror the workflows/definitions.ts")
    out.append(" * registry verbatim (the parity pin in definitions.test.ts fails")
    out.append(" * the suite if either side drifts); every domain lane, input, API")
    out.append(" * call and result type stays in this page exactly as it shipped —")
    out.append(" * the shell owns only the chrome.")
    out.append(" */")
    out.append("const ML_STAGES: readonly WorkflowStageDef[] = [")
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
    out.append('type MLStageId = "overview" | (typeof ML_STAGES)[number]["id"];')
    out.append("")
    out.append("/** The global search's exact-section request (part27 Phase 5,")
    out.append(" *  r443; extended to this workspace at r446): { stageId, nonce }")
    out.append(" *  or null — the App forwards the routing pair for the")
    out.append(" *  shell-migrated workflows and the page consumes it once. */")
    out.append("export interface MLStageRequest {")
    out.append("  readonly stageId: string | null;")
    out.append("  readonly nonce: number;")
    out.append("}")
    out.append("")
    out.append("export interface MLPageProps {")
    out.append("  /** The pending search request (null when none is pending). */")
    out.append("  readonly stageRequest?: MLStageRequest | null;")
    out.append("  /** Called exactly once per consumed request, so App can clear it. */")
    out.append("  readonly onStageRequestConsumed?: () => void;")
    out.append("}")
    return "\n".join(out)


def build_defs_stages() -> str:
    """Emit the definitions.ts stage(...) calls for the ML block."""
    out: list[str] = ["    stages: ["]
    for sid, label, desc, inputs, outputs in STAGES:
        out.append("      stage(")
        out.append(f"        {ts_str(sid)},")
        out.append(f"        {ts_str(label)},")
        out.append("        " + ts_str(desc) + ",")
        out.append("        [" + ", ".join(ts_str(i) for i in inputs) + "],")
        out.append("        [" + ", ".join(ts_str(o) for o in outputs) + "],")
        out.append("      ),")
    out.append("    ],")
    return "\n".join(out)


def transform_mlpage(src: str) -> str:
    # --- 1. the WorkflowShell import (after the ModelRegistry import) ---
    anchor = 'import { ModelRegistry } from "@/components/registry/ModelRegistry";\n'
    assert anchor in src, "ModelRegistry import anchor missing"
    src = src.replace(
        anchor,
        anchor
        + 'import {\n  WorkflowShell,\n  type WorkflowStageDef,\n} from "@/components/workflow/WorkflowShell";\n',
        1,
    )

    # --- 2. the registry + types before the component ---
    fn_anchor = "export function MLPage() {\n"
    assert fn_anchor in src, "MLPage signature anchor missing"
    new_sig = (
        build_registry_block()
        + "\n\n"
        + "export function MLPage({\n"
        + "  stageRequest = null,\n"
        + "  onStageRequestConsumed,\n"
        + "}: MLPageProps) {\n"
        + '  const [stage, setStage] = useState<MLStageId>("overview");\n'
        + "\n"
        + "  // part27 Phase 5 (r446) — the global subsection search's\n"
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
        + "      requested !== null && ML_STAGES.some((s) => s.id === requested);\n"
        + "    setStage(known ? (requested as MLStageId) : \"overview\");\n"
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

    def reindent(block: str, pad: str = "    ") -> str:
        return "\n".join(pad + line if line.strip() else line for line in block.split("\n"))

    mount = (
        "  return (\n"
        "    <WorkflowShell\n"
        '      workflowId="machine-learning"\n'
        '      title="Machine Learning"\n'
        f"      purpose={ts_str(SUMMARY)}\n"
        f"      boundaryNotice={ts_str(BOUNDARY_NOTICE)}\n"
        "      stages={ML_STAGES}\n"
        "      activeStage={stage}\n"
        "      onStageChange={(id) => setStage(id as MLStageId)}\n"
        "      overviewExtra={\n"
        '        <div className="space-y-4">\n'
        "          {/* part16 §8 (Phase 5): the workspace's demo-data entry point */}\n"
        "          <DemoDataSection\n"
        '            workflow="machine-learning"\n'
        "            onDatasetLoaded={() => void refreshRegistry()}\n"
        "          />\n"
        "          {/* the §6.2 prose lane — the page's own orientation,\n"
        "              verbatim from the pre-migration header (the shell\n"
        "              owns the h1 + purpose; this honesty statement stays\n"
        "              caller-owned) */}\n"
        '          <div className="max-w-3xl">\n'
        f"{reindent(p_blocks[0])}\n"
        f"{reindent(p_blocks[1])}\n"
        "          </div>\n"
        "        </div>\n"
        "      }\n"
        "    >\n"
    )
    src = src[:head_start] + mount + src[first_stage:]

    # --- 4. wrap the 22 sections ---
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
    assert count == 22, f"expected 22 sections wrapped, got {count}"

    # --- 5. wrap the 7 annex lanes ---
    for sid, line in ANNEX_WRAPS:
        target = line + "\n"
        assert target in src, f"annex lane anchor missing: {line}"
        wrapped = (
            f'      {{stage === "{sid}" && (\n'
            f"        {line[6:]}\n"
            f"      )}}\n"
        )
        src = src.replace(target, wrapped, 1)

    # --- 6. the return close ---
    tail_anchor = "    </div>\n  );\n}\n\n/** Feature chips"
    assert tail_anchor in src, "return tail anchor missing"
    src = src.replace(
        tail_anchor,
        "    </WorkflowShell>\n  );\n}\n\n/** Feature chips",
        1,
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
    m = lucide_block_re.search(src)
    assert m is not None, "lucide import block not found"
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
    if dropped:
        new_block = "import {\n" + "".join(f"  {n},\n" for n in kept) + '} from "lucide-react";\n'
        src = body[: m.start()] + new_block + body[m.start():]
        print(f"  dropped lucide imports: {', '.join(dropped)}")
    else:
        src = body[: m.start()] + m.group(0) + body[m.start():]
        print("  no lucide imports dropped")

    return src


def transform_defs(src: str) -> str:
    start_marker = '  {\n    id: "machine-learning",\n'
    end_marker = '  {\n    id: "deep-learning",\n'
    start = src.index(start_marker)
    end = src.index(end_marker)
    old_block = src[start:end]

    # carry the introduction + requiredInputs + dependencies +
    # computeProfile + artifacts + visualizations + capabilities verbatim
    def grab(field: str) -> str:
        # single-line form first: "    field: [...],\n" / "    field: {...},\n"
        m = re.search(rf"    {field}: [\[\{{][^\n]*[\]\}}],\n", old_block)
        if m is not None:
            return m.group(0)
        # multi-line form
        m = re.search(rf"    {field}: [\[\{{]\n(?:.*\n)*?    [\]\}}],\n", old_block)
        assert m is not None, f"field {field} not found in old ML block"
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
        '    id: "machine-learning",\n'
        '    displayName: "Machine Learning",\n'
        '    summary:\n'
        f'      {ts_str(SUMMARY)},\n'
        f"{introduction}"
        f"{build_defs_stages()}\n"
        f"{required_inputs}"
        '    supportedAlgorithms: [\n'
        '      "supervised_regression",\n'
        '      "supervised_classification",\n'
        '      "anomaly_detection",\n'
        '      "clustering",\n'
        '      "dimensionality_reduction",\n'
        '      "evolutionary_optimization",\n'
        '      "reinforcement_learning",\n'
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
        r'    summary:\n      "Select Dataset → Target → Features → [^"]*",\n'
    )
    assert old_summary_re.search(src) is not None, "workspaces ML summary not found"
    return old_summary_re.sub(
        f'    summary:\n      {ts_str(SUMMARY)},\n', src, count=1
    )


def main() -> int:
    mlp_src = MLPAGE.read_text()
    if "WorkflowShell" in mlp_src:
        print("MLPage already migrated — refusing to run twice")
        return 1
    print(f"MLPage: {len(mlp_src.splitlines())} lines in")
    mlp_src = transform_mlpage(mlp_src)
    MLPAGE.write_text(mlp_src)
    print(f"MLPage: {len(mlp_src.splitlines())} lines out")

    defs_src = DEFS.read_text()
    if "reinforcement_learning" in defs_src.split('id: "machine-learning"')[1].split('id: "deep-learning"')[0]:
        print("definitions ML block already trued — skipping")
    else:
        defs_src = transform_defs(defs_src)
        DEFS.write_text(defs_src)
        print(f"definitions: ML block trued ({len(STAGES)} stages)")

    ws_src = WORKSPACES.read_text()
    if SUMMARY in ws_src:
        print("workspaces summary already trued — skipping")
    else:
        ws_src = transform_workspaces(ws_src)
        WORKSPACES.write_text(ws_src)
        print("workspaces: ML summary trued")

    print("TRANSFORM COMPLETE")
    return 0


if __name__ == "__main__":
    sys.exit(main())
