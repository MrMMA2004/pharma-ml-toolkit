import { describe, expect, it } from "vitest";

import { WORKSPACES } from "@/app/workspaces";
import {
  TOTAL_WORKFLOW_STAGES,
  WORKFLOW_DEFINITIONS,
  getWorkflowDefinition,
} from "@/features/workflows/definitions";

/**
 * part27 Phase 5 — the WorkflowDefinition contract guards.
 *
 * The registry is the machine-readable half of the shared workflow
 * framework: this suite locks it to the navigation carrier
 * (WORKSPACES — the §10.1 order), enforces the contract's
 * completeness rules, and polices the Phase-5 honesty rules (stage
 * titles name the actual scientific task; capability flags state
 * what the clients implement; algorithm claims are taxonomy/engine
 * vocabulary, never free text).
 */
describe("the WorkflowDefinition registry (Phase 5)", () => {
  it("carries exactly the ten §10.1 workspaces in the WORKSPACES order", () => {
    expect(WORKFLOW_DEFINITIONS).toHaveLength(10);
    expect(WORKFLOW_DEFINITIONS.map((d) => d.id)).toEqual(WORKSPACES.map((w) => w.id));
  });

  it("keeps Bacteriology & AMR immediately before Visualization", () => {
    const ids = WORKFLOW_DEFINITIONS.map((d) => d.id);
    const amr = ids.indexOf("bacteriology-amr");
    expect(ids[amr + 1]).toBe("visualization");
  });

  it("mirrors displayName and summary verbatim from WORKSPACES (no drift)", () => {
    for (const def of WORKFLOW_DEFINITIONS) {
      const nav = WORKSPACES.find((w) => w.id === def.id);
      expect(nav, `WORKSPACES row for ${def.id}`).toBeDefined();
      expect(def.displayName).toBe(nav?.label);
      expect(def.summary).toBe(nav?.summary);
    }
  });

  it("gives every workflow a 4–6 line original introduction ending in the honest limitation", () => {
    for (const def of WORKFLOW_DEFINITIONS) {
      expect(
        def.introduction.length,
        `${def.id} introduction lines`,
      ).toBeGreaterThanOrEqual(4);
      expect(def.introduction.length).toBeLessThanOrEqual(6);
      for (const line of def.introduction) {
        expect(line.trim().length).toBeGreaterThan(40);
      }
      const last = def.introduction[def.introduction.length - 1] ?? "";
      expect(last.toLowerCase()).toContain("limitation");
    }
  });

  it("declares at least three stages per staged workflow, ids stable kebab-case and unique", () => {
    for (const def of WORKFLOW_DEFINITIONS) {
      expect(def.stages.length, `${def.id} stage count`).toBeGreaterThanOrEqual(3);
      const ids = def.stages.map((s) => s.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) {
        expect(id).toMatch(/^[a-z][a-z0-9-]*$/);
      }
    }
  });

  it("never uses a generic stage label (the Phase-5 heading rule)", () => {
    // r443's review retired the bare action-void labels the registry
    // still carried ("Execute", "Prepare", "Engine", "Configure",
    // the self-colliding "Visualization") — the words themselves are
    // now banned so no future stage regresses to them. "Inspect" and
    // "Generate" stay legal: the parity-locked WORKSPACES summaries
    // pin them verbatim (Datasets/MD/Visualization arrows), and the
    // shell's explanatory subtitle carries the actual task.
    const generic = new Set([
      "process",
      "results",
      "output",
      "step",
      "data",
      "run",
      "view",
      "execute",
      "engine",
      "prepare",
      "configure",
      "visualization",
    ]);
    for (const def of WORKFLOW_DEFINITIONS) {
      for (const s of def.stages) {
        expect(
          generic.has(s.label.trim().toLowerCase()),
          `${def.id}/${s.id} label "${s.label}" is generic`,
        ).toBe(false);
        expect(s.label.trim().length).toBeGreaterThan(2);
      }
    }
  });

  it("no stage label collides with its own workflow's display name (the r443 self-collision rule)", () => {
    // r443's review: the visualization workflow had a stage literally
    // labelled "Visualization" — indistinguishable from the workflow
    // itself in the search results and the section menu.
    for (const def of WORKFLOW_DEFINITIONS) {
      for (const s of def.stages) {
        expect(
          s.label.trim().toLowerCase(),
          `${def.id}/${s.id} label "${s.label}" collides with the workflow name`,
        ).not.toBe(def.displayName.trim().toLowerCase());
      }
    }
  });

  it("the r443-reviewed headings name their actual scientific tasks (spot pins)", () => {
    const labelOf = (workflowId: string, stageId: string): string => {
      const def = getWorkflowDefinition(workflowId as Parameters<typeof getWorkflowDefinition>[0]);
      const stage = def.stages.find((s) => s.id === stageId);
      expect(stage, `${workflowId}/${stageId}`).toBeDefined();
      return stage!.label;
    };
    // the six retired bare labels, each now naming the task (the
    // docking engine pin trued at r450: the shipped page's own
    // "Configure Engine" label is the authority, per the r448
    // fork-truing discipline)
    expect(labelOf("pkpd", "inspect")).toBe("Non-Compartmental Analysis");
    expect(labelOf("molecular-dynamics", "execute")).toBe("Run Selected Analysis");
    expect(labelOf("visualization", "choose-visualization")).toBe("Choose Visualization");
    expect(labelOf("molecular-docking", "engine")).toBe("Configure Engine");
    expect(labelOf("molecular-docking", "prepare")).toBe("Prepare Ligands");
    expect(labelOf("deep-learning", "configure-training")).toBe("Configure Training");
  });

  it("gives every stage a non-empty schema, description, and distinct scientific labels", () => {
    for (const def of WORKFLOW_DEFINITIONS) {
      const labels = new Set<string>();
      for (const s of def.stages) {
        expect(s.description.trim().length).toBeGreaterThan(10);
        expect(s.schema.inputs.length).toBeGreaterThan(0);
        expect(s.schema.outputs.length).toBeGreaterThan(0);
        for (const item of [...s.schema.inputs, ...s.schema.outputs]) {
          expect(item.trim().length).toBeGreaterThan(3);
        }
        // labels distinct within a workflow (no copy-paste stages)
        expect(labels.has(s.label), `${def.id} duplicate label ${s.label}`).toBe(false);
        labels.add(s.label);
      }
    }
  });

  it("states required inputs and dependencies for every workflow", () => {
    for (const def of WORKFLOW_DEFINITIONS) {
      expect(def.requiredInputs.length).toBeGreaterThan(0);
      for (const item of def.requiredInputs) {
        expect(item.trim().length).toBeGreaterThan(5);
      }
      // dependencies may be empty for self-contained workflows, but
      // Visualization (the comparison workspace) MUST declare its
      // source dependency — the Phase-15 rule.
      if (def.id === "visualization") {
        expect(def.dependencies.length).toBeGreaterThan(0);
      }
    }
  });

  it("confines algorithm claims to the taxonomy/engine vocabulary (verified at r442)", () => {
    const taxonomyCategories = new Set([
      "anomaly_detection",
      "clustering",
      "dimensionality_reduction",
      "evolutionary_optimization",
      "framework",
      "neural_architecture",
      "reinforcement_learning",
      "supervised_classification",
      "supervised_regression",
    ]);
    const dockingEngines = new Set(["vina", "autogrid4", "autodock4"]);
    for (const def of WORKFLOW_DEFINITIONS) {
      for (const claim of def.supportedAlgorithms) {
        const ok = taxonomyCategories.has(claim) || dockingEngines.has(claim);
        expect(
          ok,
          `${def.id} algorithm claim "${claim}" is neither taxonomy category nor verified engine`,
        ).toBe(true);
      }
    }
    // the algorithm-centric workflows DO claim (never an empty cop-out)
    const ml = getWorkflowDefinition("machine-learning");
    expect(ml.supportedAlgorithms).toContain("supervised_regression");
    expect(ml.supportedAlgorithms).toContain("supervised_classification");
    expect(getWorkflowDefinition("deep-learning").supportedAlgorithms).toContain(
      "neural_architecture",
    );
    const docking = getWorkflowDefinition("molecular-docking");
    expect([...docking.supportedAlgorithms].sort()).toEqual(["autodock4", "autogrid4", "vina"]);
    expect(docking.computeProfile.engineSelection).toEqual(["vina", "autogrid4", "autodock4"]);
  });

  it("states capability flags honestly (run history is the ML family only)", () => {
    for (const def of WORKFLOW_DEFINITIONS) {
      if (def.id === "machine-learning") {
        expect(def.capabilities.runHistory).toBe(true);
        expect(def.capabilities.cancellation).toBe(true);
        expect(def.capabilities.persistence).toBe(true);
      } else {
        // the /api/v1/runs registry records ml.train/ml.rsm/ml.multiresponse only
        expect(def.capabilities.runHistory, `${def.id} runHistory`).toBe(false);
      }
    }
    // the audited cancellation lanes (r442 client audit)
    const cancellable = new Set([
      "machine-learning",
      "generative-ai",
      "molecular-docking",
      "pkpd",
      "molecular-dynamics",
    ]);
    for (const def of WORKFLOW_DEFINITIONS) {
      expect(def.capabilities.cancellation).toBe(cancellable.has(def.id));
    }
    // the audited persistence lanes (studio database / run registry / checkpoints)
    const persistent = new Set(["datasets", "machine-learning", "deep-learning"]);
    for (const def of WORKFLOW_DEFINITIONS) {
      expect(def.capabilities.persistence).toBe(persistent.has(def.id));
    }
  });

  it("declares artifacts and workflow-owned visualizations for every workflow", () => {
    for (const def of WORKFLOW_DEFINITIONS) {
      expect(def.artifacts.length).toBeGreaterThan(0);
      expect(def.visualizations.length).toBeGreaterThan(0);
    }
  });

  it("exposes the typed lookup and the census number", () => {
    expect(getWorkflowDefinition("pkpd").displayName).toBe("PK/PD");
    expect(() => getWorkflowDefinition("nope" as never)).toThrow();
    expect(TOTAL_WORKFLOW_STAGES).toBe(
      WORKFLOW_DEFINITIONS.reduce((n, d) => n + d.stages.length, 0),
    );
    expect(TOTAL_WORKFLOW_STAGES).toBeGreaterThanOrEqual(70);
  });

  it("keeps the PK/PD stage registry identical to the shipped PKPD_STAGES ids", () => {
    // the shell's pilot workflow — the contract must never fork from
    // the live stage registry the PKPDPage renders.
    const expected = [
      "import",
      "inspect",
      "select-model",
      "configure",
      "fit",
      "diagnostics",
      "visualize",
      "export",
    ];
    expect(getWorkflowDefinition("pkpd").stages.map((s) => s.id)).toEqual(expected);
  });

  it("keeps the Bacteriology & AMR stage registry identical to the shipped page's ids and labels (r444)", () => {
    // the second shell migration. The r442 draft registry had split
    // the AST lane into ast-mic + breakpoint-interpretation and
    // carried a board-only "AMR-ML Lane" that never matched the
    // shipped page; r444 trued the registry to the live carrier
    // (the combined AST & Breakpoints stage, the real leakage-
    // controlled AMR ML lane, the part25 Phase-16 audit board) —
    // this pin keeps the two sides from ever forking again.
    expect(
      getWorkflowDefinition("bacteriology-amr").stages.map(
        (s) => `${s.id}:${s.label}`,
      ),
    ).toEqual([
      "organisms:Organisms",
      "isolates:Isolates",
      "antibiotics:Antibiotics",
      "ast:AST & Breakpoints",
      "resistance:Resistance",
      "genomics:Genomics",
      "epidemiology:Epidemiology",
      "ml:AMR ML",
      "reports:Reports",
      "audit:Workspace Audit",
    ]);
  });

  it("keeps the Machine Learning stage registry identical to the shipped page's ids and labels (r446)", () => {
    // the third shell migration. The r442 draft registry had forked
    // from the shipped page at every seam: "Target"/"Features" as two
    // stages where the page ships one combined lane, no Compare, and
    // the whole specialist + annex surface (ADMET, DTI, repurposing,
    // drug response, pharmacogenomics, multi-objective, workflow
    // builder, semi-supervised, multi-response, experimental design,
    // unsupervised, reinforcement, distributions, cleaning/sampling,
    // the two catalogs) missing entirely — twelve stages against the
    // twenty-nine the page actually ships. r446 trued the registry to
    // the live carrier; this pin keeps the two sides from forking.
    expect(
      getWorkflowDefinition("machine-learning").stages.map(
        (s) => `${s.id}:${s.label}`,
      ),
    ).toEqual([
      "select-dataset:Select Dataset",
      "target-features:Target & Features",
      "preprocess:Preprocess",
      "configure-split-cv:Configure Split / CV",
      "select-algorithm:Select Algorithm",
      "configure-hyperparameters:Configure Hyperparameters",
      "train:Train",
      "evaluate-predictions:Evaluate — Inspect Predictions",
      "compare:Compare",
      "applicability-domain:Applicability Domain",
      "admet-profile:ADMET Profile",
      "drug-target-interaction:Drug–Target Interaction",
      "drug-repurposing:Drug Repurposing",
      "drug-response:Cancer Cell-Line Drug Response",
      "pharmacogenomics:Pharmacogenomics",
      "multiobjective-optimization:Multi-objective Optimization",
      "workflow-builder:Workflow Builder",
      "semi-supervised-learning:Semi-supervised Learning",
      "explainability:Explainability & Uncertainty",
      "multiresponse-regression:Multi-Response Regression",
      "experimental-design:Experimental Design & Response Surface",
      "export:Export",
      "unsupervised-learning:Unsupervised Learning",
      "reinforcement-learning:Reinforcement Learning",
      "distributions:Statistical Distributions",
      "cleaning-sampling:Data Cleaning & Sampling",
      "algorithm-catalog:Algorithm Catalog",
      "feature-selection:Feature Selection",
      "ad-method-catalog:AD Method Catalog",
    ]);
  });

  it("keeps the Deep Learning stage registry identical to the shipped page's ids and labels (r447)", () => {
    // the fourth shell migration. The r442 draft registry had forked
    // from the shipped page at every seam: "Architecture"/"Configure"
    // as single stages where the page ships Select Architecture plus
    // Configure Model AND Configure Training, no Monitor, no
    // Visualize, and the whole annex surface (GNN/MPNN, D-MPNN,
    // Sequence CNN, the tabular autoencoder) missing entirely — eight
    // stages against the fifteen the page actually ships. r447 trued
    // the registry to the live carrier; this pin keeps the two sides
    // from forking.
    expect(
      getWorkflowDefinition("deep-learning").stages.map(
        (s) => `${s.id}:${s.label}`,
      ),
    ).toEqual([
      "select-dataset:Select Dataset",
      "validate:Validate",
      "preprocess:Preprocess",
      "select-architecture:Select Architecture",
      "configure-model:Configure Model",
      "configure-training:Configure Training",
      "train:Train",
      "monitor:Monitor",
      "evaluate-predictions:Evaluate — Inspect Predictions",
      "visualize:Visualize",
      "save-checkpoint:Save Checkpoint / Export",
      "graph-neural-network:GNN / MPNN — the graph lane",
      "directed-mpnn:D-MPNN — the molecular lane",
      "sequence-cnn:Sequence CNN — the convolutional lane",
      "tabular-autoencoder:Tabular autoencoder — the representation lane",
    ]);
  });

  it("keeps the Generative AI stage registry identical to the shipped page's ids and labels (r448)", () => {
    // the fifth shell migration. The r442 draft registry had forked
    // from the shipped page on labels (Select Method vs the page's
    // Select Generation Method, Starting Molecules vs Define Starting
    // Molecules, Constraints/Objectives vs Configure
    // Constraints/Objectives, Properties vs Calculate Properties) and
    // missed the annex surface entirely (SELFIES robustness, the
    // feature-space GAN & diffusion lanes) — ten stages against the
    // twelve the page actually ships. r448 trued the registry to the
    // live carrier; this pin keeps the two sides from forking.
    expect(
      getWorkflowDefinition("generative-ai").stages.map(
        (s) => `${s.id}:${s.label}`,
      ),
    ).toEqual([
      "select-method:Select Generation Method",
      "starting-molecules:Define Starting Molecules",
      "constraints-objectives:Configure Constraints/Objectives",
      "generate:Generate",
      "validate:Validate",
      "properties:Calculate Properties",
      "filter:Filter",
      "rank:Rank",
      "visualize:Visualize",
      "export:Export",
      "selfies-robustness:SELFIES robustness — validity under corruption",
      "feature-generative:Feature-space GAN & diffusion — the generative model lanes",
    ]);
  });

  it("keeps the Molecular Docking stage registry identical to the shipped page's ids and labels (r450)", () => {
    // the sixth shell migration. The r442 draft registry had forked
    // from the shipped page on labels (Ligands vs the page's Select
    // Ligands, Receptor vs Prepare Receptor, Binding Site/Grid vs
    // Define Binding Site/Grid, Select Engine vs Configure Engine,
    // Dock vs Run Docking, Poses vs Inspect Poses, Interactions vs
    // Analyze Interactions) and missed the Visualize stage entirely —
    // nine stages against the ten the page actually ships. r450 trued
    // the registry to the live carrier; this pin keeps the two sides
    // from forking.
    expect(
      getWorkflowDefinition("molecular-docking").stages.map(
        (s) => `${s.id}:${s.label}`,
      ),
    ).toEqual([
      "ligands:Select Ligands",
      "prepare:Prepare Ligands",
      "receptor:Prepare Receptor",
      "binding-site-grid:Define Binding Site/Grid",
      "engine:Configure Engine",
      "dock:Run Docking",
      "poses:Inspect Poses",
      "interactions:Analyze Interactions",
      "visualize:Visualize",
      "export:Export",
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

  it("keeps the Introduction stage registry identical to the shipped page's ids and labels (r457)", () => {
    // the ninth shell migration. The r442 draft registry carried a
    // standalone "overview" stage ("What PharmaML Studio Is") that
    // structurally collides with the shared shell's own reserved
    // Overview stage; r457 trues the registry to the shipped rail by
    // the fold — the shell's Overview IS this page's opening
    // orientation (the architecture cards + the lead prose ride the
    // caller-owned overviewExtra), leaving the four navigable
    // sections. This pin keeps the two sides from forking.
    expect(
      getWorkflowDefinition("introduction").stages.map(
        (s) => `${s.id}:${s.label}`,
      ),
    ).toEqual([
      "workspaces:The Ten Workspaces",
      "census:Live Capability Census",
      "design-directions:Design Directions Evidence",
      "database:The Studio Database",
    ]);
  });

  it("keeps the Visualization stage registry identical to the shipped page's ids and labels (r458)", () => {
    // the TENTH and last shell migration. The r442 registry was
    // already canonical on the seven-stage rail (the r443 renames —
    // "Choose Visualization" over the page's "Select Visualization",
    // "Variables" over "Configure Variables" — and the FOLD: the page's
    // old stage-6 Filter/Compare + stage-7 Cross-workflow lanes ride
    // the single registry `compare` stage, the r444/r456 fold
    // precedent); r458 trues the page INTO the registry and this pin
    // keeps the two sides from forking.
    expect(
      getWorkflowDefinition("visualization").stages.map(
        (s) => `${s.id}:${s.label}`,
      ),
    ).toEqual([
      "select-source:Select Dataset/Analysis Result",
      "choose-visualization:Choose Visualization",
      "variables:Variables",
      "generate:Generate",
      "inspect:Inspect",
      "compare:Compare",
      "export:Export",
    ]);
  });
});
