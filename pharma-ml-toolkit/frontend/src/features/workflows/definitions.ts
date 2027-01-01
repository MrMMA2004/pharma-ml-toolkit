/**
 * The WorkflowDefinition contract — part27 Phase 5 (the shared
 * workflow framework's machine-readable half).
 *
 * WHAT THIS IS: one typed, complete, self-contained description per
 * workspace — the stable ID, display name, summary, the stage list
 * with per-stage input/output schemas, required inputs, supported
 * algorithm categories, dependencies, the compute profile, the
 * artifact/visualization surfaces, and the honest cancellation /
 * run-history / persistence capability flags. The common workflow
 * shell, the section menu, and the global subsection search consume
 * THIS registry — never a second hand-written list.
 *
 * SINGLE-SOURCE RULES (guarded in __tests__/definitions.test.ts and
 * pinned from Python in tests/test_workflow_contract_r442.py):
 *
 * - `id` reuses `WorkspaceId` and the registry order IS the
 *   `WORKSPACES` order (the §10.1 + part24 tenth-workspace order,
 *   bacteriology-amr immediately before visualization — never
 *   re-declared here, only referenced).
 * - `displayName`/`summary` mirror the `WORKSPACES` rows verbatim —
 *   the parity guard fails the suite if either side drifts.
 * - `supportedAlgorithms` carries ALGORITHM-CATEGORY names from the
 *   backend taxonomy (`pharmaml.ml.algorithm_catalog.CATEGORIES`)
 *   or engine names verified against the routes (`docking._ENGINES`)
 *   — never free-text algorithm claims that could rot.
 * - the capability flags state what the CLIENTS actually implement
 *   (the job/cancel lanes audited per service client at r442):
 *   cancellation exists where the client wires the jobs cancel
 *   endpoint; runHistory is true only for the ML family (the
 *   `/api/v1/runs` registry records ml.train / ml.rsm /
 *   ml.multiresponse); persistence means a durable store beyond
 *   export (the studio database, the run registry, DL checkpoints).
 *
 * WHAT THIS IS NOT: it is not a theme, not a generic mega-config,
 * and it never flattens the domains — every stage entry names the
 * actual scientific task (the Phase-5 rule: no bare "Process" or
 * "Results" headings), and the per-stage schemas describe that
 * stage's own inputs and outputs, not a shared template.
 */

import type { WorkspaceId } from "@/app/workspaces";

/** One stage of a workflow — the Phase-5 "stage list" entry. */
export interface WorkflowStage {
  /** The stable stage id (kebab-case; never renamed once shipped). */
  readonly id: string;
  /** The display label — names the actual scientific task. */
  readonly label: string;
  /** One line: what this stage does. */
  readonly description: string;
  /** The Phase-5 "stage schema": the stage's own inputs/outputs. */
  readonly schema: {
    readonly inputs: readonly string[];
    readonly outputs: readonly string[];
  };
}

/** The compute profile — what the workflow selects/tunes at run time. */
export interface WorkflowComputeProfile {
  /** The workflow picks among compute devices (capability-aware). */
  readonly deviceSelection: boolean;
  /** Engine choices exposed to the user (verified route vocabulary). */
  readonly engineSelection: readonly string[];
  /** At least one lane can use GPU acceleration when present. */
  readonly gpuAccelerated: boolean;
}

/** The honest capability flags (never aspirational). */
export interface WorkflowCapabilities {
  /** The client wires the jobs cancel endpoint for long runs. */
  readonly cancellation: boolean;
  /** Runs record into the /api/v1/runs registry (lineage + status). */
  readonly runHistory: boolean;
  /** A durable store beyond export (database, run registry, checkpoints). */
  readonly persistence: boolean;
}

/** The Phase-5 contract itself. */
export interface WorkflowDefinition {
  /** The stable workspace id (the §10.1 vocabulary). */
  readonly id: WorkspaceId;
  /** The navigation label (parity-locked to WORKSPACES). */
  readonly displayName: string;
  /** One-line purpose (parity-locked to WORKSPACES). */
  readonly summary: string;
  /**
   * The original ~five-line introduction — progressive from beginner
   * concepts to advanced use, ending with the honest limitation.
   */
  readonly introduction: readonly string[];
  /** The stage list, in the workflow's own scientific order. */
  readonly stages: readonly WorkflowStage[];
  /** What the user must bring before the workflow can start. */
  readonly requiredInputs: readonly string[];
  /**
   * Algorithm-category names (the backend taxonomy) or engine names
   * (the verified route vocabulary) — empty when the workflow is not
   * algorithm-centric.
   */
  readonly supportedAlgorithms: readonly string[];
  /** Cross-workspace data this workflow consumes (never UI nesting). */
  readonly dependencies: readonly string[];
  /** The compute profile. */
  readonly computeProfile: WorkflowComputeProfile;
  /** What the workflow can produce/export. */
  readonly artifacts: readonly string[];
  /** The workflow-owned inline visualizations (Phase-15's rule). */
  readonly visualizations: readonly string[];
  /** The honest capability flags. */
  readonly capabilities: WorkflowCapabilities;
}

const noCompute: WorkflowComputeProfile = {
  deviceSelection: false,
  engineSelection: [],
  gpuAccelerated: false,
};

const stage = (
  id: string,
  label: string,
  description: string,
  inputs: readonly string[],
  outputs: readonly string[],
): WorkflowStage => ({
  id,
  label,
  description,
  schema: { inputs, outputs },
});

/**
 * The ten workflow definitions — THE registry. The array order is
 * the WORKSPACES order (guarded; do not sort or reorder here).
 */
export const WORKFLOW_DEFINITIONS: readonly WorkflowDefinition[] = [
  {
    id: "introduction",
    displayName: "Introduction",
    summary:
      "What PharmaML Studio is, the scientific areas it covers, and the offline local-backend architecture.",
    introduction: [
      "PharmaML Studio is an offline pharmaceutical-research workbench: every workflow — from dataset preparation to docking, PK/PD, and antimicrobial-resistance surveillance — runs against a local Python backend, with no cloud calls and no data leaving this machine.",
      "The ten workspaces open left-to-right in a fixed order that mirrors real research: prepare data first, model second, apply the specialized scientific engines third, and compare results at the end.",
      "Each workspace is a sequential workflow backed by real jobs — the backend reports live progress, supports cancellation where marked, and records ML-family runs into a lineage registry you can audit.",
      "The studio database keeps your datasets, artifacts, and model checkpoints durable across sessions; the design system (Mineral) and the capability census on this page are themselves live backend projections, not screenshots.",
      "Limitation: the scientific engines are research tools, not clinical or regulatory software — every result must be interpreted by a domain scientist before it informs any decision.",
    ],
    stages: [
      // r457 — trued to the shipped rail: the r442 draft registry's
      // standalone "overview" stage ("What PharmaML Studio Is") folds
      // into the shared WorkflowShell's OWN Overview — the first stage
      // of every shell-mounted workspace (the architecture cards and
      // the lead prose ride this page's caller-owned overviewExtra
      // under the shell's registry grid); the fold follows the r456
      // precedent (the registry trues to the shipped page). The four
      // navigable sections below keep their r442 ids and labels.
      stage(
        "workspaces",
        "The Ten Workspaces",
        "The fixed left-to-right workspace directory — the data-to-insight order every workflow hangs on.",
        ["nothing — the directory section"],
        ["the workspace map"],
      ),
      stage(
        "census",
        "Live Capability Census",
        "The live backend capability census — what is integrated, queued, or reference-only, straight from the registry (never a static list).",
        ["the backend capability registry"],
        ["the honest capability board"],
      ),
      stage(
        "design-directions",
        "Design Directions Evidence",
        "The design-canvas extraction evidence: why Mineral won, the three numbered principles, and the documented alternatives (documentation only — never selectable themes).",
        ["the tracked canvas extraction"],
        ["the design rationale"],
      ),
      stage(
        "database",
        "The Studio Database",
        "The studio database section: registered datasets, saved artifacts, and the restore lane — the durable local store.",
        ["the SQLite studio database"],
        ["the database and artifact inventory"],
      ),
    ],
    requiredInputs: ["nothing — Introduction is the always-available orientation"],
    supportedAlgorithms: [],
    dependencies: [],
    computeProfile: noCompute,
    artifacts: ["nothing — Introduction produces no artifacts"],
    visualizations: ["the live capability census board"],
    capabilities: { cancellation: false, runHistory: false, persistence: false },
  },
  {
    id: "datasets",
    displayName: "Datasets",
    summary:
      "Import → Inspect → Validate → Clean/Standardize/Select Columns → Descriptor/Fingerprint Generation → Split/Leakage Audit → Visualize → Export.",
    introduction: [
      "Every study in PharmaML Studio starts here: a molecular dataset is a table of compounds whose structures (SMILES) and measured properties become the raw material for every downstream workflow.",
      "Import brings CSV/TSV/Excel tables in; Inspect and Validate then profile the table — types, missing values, duplicates, and invalid structures — before any science touches it, so bad data never flows silently downstream.",
      "Clean/Standardize applies chemically-aware fixes, then Descriptor/Fingerprint Generation turns each structure into numeric feature vectors (the application lane), and Feature Selection trims them to the informative few.",
      "Split/Leakage Audit carves train/validation/test sets and explicitly checks for the leakage that would flatter a model, and Visualize + Export close the loop with distribution plots and portable outputs.",
      "Limitation: standardization follows documented cheminformatics rules — stereochemistry and tautomer choices can change descriptor values, so record the standardization settings with every export.",
    ],
    stages: [
      stage(
        "import",
        "Import",
        "Bring a molecular table in from CSV/TSV/Excel or reference a dataset already registered in the studio database.",
        ["a delimited table with a structure or identifier column"],
        ["the in-memory dataset frame"],
      ),
      stage(
        "inspect",
        "Inspect",
        "Profile the table before any science: column types, missing values, duplicates, and the structure-parse report.",
        ["the imported dataset frame"],
        ["the dataset profile report"],
      ),
      stage(
        "validate",
        "Validate",
        "Run the validation rules — structures that parse, properties in plausible ranges, and the required columns present.",
        ["the dataset frame", "the validation rule set"],
        ["the validation verdicts"],
      ),
      // r456 — trued to the shipped page: the page's own stage 4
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
      ),
      stage(
        "visualize",
        "Visualize",
        "The dataset's own distribution and property plots — the workflow-owned view of what was just built.",
        ["the cleaned dataset", "the computed features"],
        ["the dataset distribution plots"],
      ),
      stage(
        "export",
        "Export",
        "Write the dataset, its features, and its audit trail to portable formats.",
        ["the dataset artifacts"],
        ["the exported table files"],
      ),
    ],
    requiredInputs: [
      "a molecular table (CSV/TSV/Excel) with a structure or identifier column, or a registered dataset",
    ],
    supportedAlgorithms: [],
    dependencies: [],
    computeProfile: noCompute,
    artifacts: [
      "the registered dataset (studio database)",
      "the cleaned dataset",
      "the descriptor and fingerprint matrices",
      "the leakage audit report",
    ],
    visualizations: ["dataset distribution and property plots"],
    capabilities: { cancellation: false, runHistory: false, persistence: true },
  },
  {
    id: "machine-learning",
    displayName: "Machine Learning",
    summary:
      "Select Dataset → Target & Features → Preprocess → Configure Split/CV → Select Algorithm → Configure Hyperparameters → Train → Evaluate → Compare → Applicability Domain → Explainability & Uncertainty → Export — with the specialist modeling lanes (ADMET, DTI, repurposing, drug response, pharmacogenomics, multi-objective, workflow builder, semi-supervised, multi-response, experimental design) and the catalog annexes.",
    introduction: [
      "Machine Learning turns a prepared dataset into a fitted, evaluated, and explained predictive model — the workhorse workflow for property prediction across the toolkit.",
      "The path is deliberately explicit: choose the dataset, the target column, and the features; preprocess; configure the split and cross-validation scheme; then pick the algorithm family and its hyperparameters before any training starts.",
      "Training runs as a real job — live progress, cancellation, and (for the ML family) a run record in the lineage registry with status, model artifact, and metrics; boosting engines use GPU acceleration when the machine has it.",
      "Evaluation goes beyond a single score: the applicability domain says where the model may be trusted, and the explainability lane shows which features drove it.",
      "Limitation: a fitted model is only as good as its split and its domain — trust predictions inside the applicability domain and treat extrapolation as a hypothesis, not a result.",
    ],
    stages: [
      stage(
        "select-dataset",
        "Select Dataset",
        "Pick the prepared dataset — the session registry, one dataset selected.",
        ["a registered dataset"],
        ["the modeling dataset binding"],
      ),
      stage(
        "target-features",
        "Target & Features",
        "The read-only target and feature columns, from the registered dataset's own loader policy.",
        ["the dataset binding"],
        ["the target definition", "the feature set"],
      ),
      stage(
        "preprocess",
        "Preprocess",
        "The training pipeline's own imputation and scaling — fitted inside the split, never before it.",
        ["the feature set"],
        ["the preprocessing plan"],
      ),
      stage(
        "configure-split-cv",
        "Configure Split / CV",
        "The CV folds, hyperparameter search, workers, and seed — the guard against optimistic metrics.",
        ["the dataset binding"],
        ["the split and CV configuration"],
      ),
      stage(
        "select-algorithm",
        "Select Algorithm",
        "Pick the estimator from the registry catalog, task-synced to the dataset's own task.",
        ["the task type"],
        ["the algorithm selection"],
      ),
      stage(
        "configure-hyperparameters",
        "Configure Hyperparameters",
        "The estimator's parameter overrides as JSON — the route's own defaults unless overridden.",
        ["the algorithm selection"],
        ["the hyperparameter set"],
      ),
      stage(
        "train",
        "Train",
        "Fit the model as a real managed job — live progress, cancellation, and a lineage run record.",
        ["the full configuration"],
        ["the fitted model artifact", "the run record"],
      ),
      stage(
        "evaluate-predictions",
        "Evaluate — Inspect Predictions",
        "The model's predictions over the selected dataset — the parity scatter with per-click sample metadata and the confusion heatmap.",
        ["the fitted model", "the selected dataset"],
        ["the evaluation metrics and plots"],
      ),
      stage(
        "compare",
        "Compare",
        "The session's trained models side by side, ranked by CV mean.",
        ["the session's trained models"],
        ["the model comparison"],
      ),
      stage(
        "applicability-domain",
        "Applicability Domain",
        "The bounded column bridge + the bootstrap ensemble — where the model may be trusted.",
        ["the fitted model", "the training features"],
        ["the applicability-domain verdicts"],
      ),
      stage(
        "admet-profile",
        "ADMET Profile",
        "The vendored admet_ai registry + the physchem panel — sync, per molecule.",
        ["a SMILES string per molecule"],
        ["the ADMET property profile"],
      ),
      stage(
        "drug-target-interaction",
        "Drug–Target Interaction",
        "DeepDTA's alphabets + the paired ECFP/AAC featurization — sync, per pair.",
        ["a drug-target pair"],
        ["the interaction score"],
      ),
      stage(
        "drug-repurposing",
        "Drug Repurposing",
        "The CaDRReS recommender over the seeded SYNTHETIC screen — ranked candidates, sync.",
        ["the seeded synthetic screen"],
        ["the ranked repurposing candidates"],
      ),
      stage(
        "drug-response",
        "Cancer Cell-Line Drug Response",
        "The bilinear CaDRReS-style model over the seeded SYNTHETIC screen — sensitivity ranking + biomarkers, sync.",
        ["the seeded synthetic screen"],
        ["the sensitivity ranking and biomarkers"],
      ),
      stage(
        "pharmacogenomics",
        "Pharmacogenomics",
        "The classic GDSC ANOVA over the seeded SYNTHETIC screen — top associations + volcano + the guarded baseline, sync.",
        ["the seeded synthetic screen"],
        ["the association report"],
      ),
      stage(
        "multiobjective-optimization",
        "Multi-objective Optimization",
        "The Pareto HPO study over the seeded SYNTHETIC frame — front + crowding + the 2-D indicator, sync.",
        ["the optimization frame"],
        ["the Pareto front and trials"],
      ),
      stage(
        "workflow-builder",
        "Workflow Builder",
        "The construct/save/reproduce surface over the in-tree engines — templates, the editable spec, validation, sync + job runs, the ledger.",
        ["a workflow specification"],
        ["the saved workflow and its reproduction run"],
      ),
      stage(
        "semi-supervised-learning",
        "Semi-supervised Learning",
        "The classification lane + the semi-supervised regression lane — each refuses the other's datasets by design.",
        ["a partially-labelled dataset"],
        ["the semi-supervised model and its metrics"],
      ),
      stage(
        "explainability",
        "Explainability & Uncertainty",
        "The real SHAP lane + the AD bootstrap's uncertainty surface.",
        ["the fitted model"],
        ["the feature-attribution report", "the uncertainty surface"],
      ),
      stage(
        "multiresponse-regression",
        "Multi-Response Regression",
        "The generic multi-output ML lane — per-target metrics, the masked multi-task missing lane, ordered predictions.",
        ["a multi-target dataset"],
        ["the per-target metrics and predictions"],
      ),
      stage(
        "experimental-design",
        "Experimental Design & Response Surface",
        "The RSM engine — design generators, the second-order fit, contours, desirability optimisation.",
        ["the design frame"],
        ["the design, the fit, and the optimization"],
      ),
      stage(
        "export",
        "Export",
        "A registered table artifact + a digest-verified download.",
        ["the predictions block"],
        ["the exported table artifact"],
      ),
      stage(
        "unsupervised-learning",
        "Unsupervised Learning",
        "Density, mode-seeking, graph clustering and anomaly detection over the REAL backend — no target column, degenerate outcomes reported honestly.",
        ["a dataset without a target"],
        ["the clustering and anomaly verdicts"],
      ),
      stage(
        "reinforcement-learning",
        "Reinforcement Learning",
        "The EXPERIMENTAL Q-learning / SARSA lane over the real engine.",
        ["an environment specification"],
        ["the learned policy and its rewards"],
      ),
      stage(
        "distributions",
        "Statistical Distributions",
        "The nine scipy-backed families — density/mass + CDF evaluation, PPF quantiles, and the seeded sampling with goodness-of-fit diagnostics.",
        ["a distribution family and its parameters"],
        ["the evaluations and the seeded sample"],
      ),
      stage(
        "cleaning-sampling",
        "Data Cleaning & Sampling",
        "The auditable cleaning pipeline with preview/apply/undo and per-row reasons, plus the survey sampling designs with their honest statements.",
        ["a raw table"],
        ["the cleaned dataset", "the sampling draw"],
      ),
      stage(
        "algorithm-catalog",
        "Algorithm Catalog",
        "The algorithm taxonomy over the live registry — categorised model cards with the engine audit (native / external / reference).",
        ["nothing — the registry's own catalog"],
        ["the categorised model cards"],
      ),
      stage(
        "feature-selection",
        "Feature Selection",
        "The leakage-safe Top-K lane — supervised methods select INSIDE each CV fold; unsupervised methods never claim predictive relevance.",
        ["the registered dataset"],
        ["the selected feature set"],
      ),
      stage(
        "ad-method-catalog",
        "AD Method Catalog",
        "The applicability-domain method catalog — the registry's own answer for the four AD entry points: engines, defaults, result columns.",
        ["nothing — the registry's own catalog"],
        ["the AD method registry answer"],
      ),
    ],
    requiredInputs: ["a prepared dataset with a target column"],
    supportedAlgorithms: [
      "supervised_regression",
      "supervised_classification",
      "anomaly_detection",
      "clustering",
      "dimensionality_reduction",
      "evolutionary_optimization",
      "reinforcement_learning",
    ],
    dependencies: ["a dataset prepared in Datasets (with features and a leakage-audited split)"],
    computeProfile: {
      deviceSelection: false,
      engineSelection: [],
      gpuAccelerated: true,
    },
    artifacts: ["the fitted model artifact", "the lineage run record", "the evaluation report"],
    visualizations: [
      "prediction-parity and residual plots",
      "the feature-attribution charts",
      "the applicability-domain map",
    ],
    capabilities: { cancellation: true, runHistory: true, persistence: true },
  },
  {
    id: "deep-learning",
    displayName: "Deep Learning",
    summary:
      "Select Dataset → Validate → Preprocess → Select Architecture → Configure Model → Configure Training → Train → Monitor → Evaluate → Visualize → Save Checkpoint / Export — with the representation annexes (GNN/MPNN, D-MPNN, Sequence CNN, the tabular autoencoder).",
    introduction: [
      "Deep Learning trains neural architectures on molecular data — the representation-learning lane where the features are learned, not hand-computed.",
      "The workflow enforces validation before architecture: the dataset must pass the same validation rules as Datasets, then preprocessing prepares tensors the network can consume.",
      "Architecture selection is the scientific heart: pick and configure the network family, then train with live loss and validation curves — the capability-aware device selector puts the job on the best available device (GPU when present).",
      "Trained networks are inspected on their predictions and saved as durable checkpoints the studio database keeps across sessions.",
      "Limitation: deep models need more data than they usually get in drug research — treat a small-molecule network's gains over tuned classical models as real only when the split and the domain say so.",
    ],
    stages: [
      stage(
        "select-dataset",
        "Select Dataset",
        "The session registry, one dataset selected.",
        ["a registered dataset"],
        ["the modeling dataset binding"],
      ),
      stage(
        "validate",
        "Validate",
        "Read-only, from the registered dataset's own loader policy.",
        ["the dataset binding"],
        ["the validation verdicts"],
      ),
      stage(
        "preprocess",
        "Preprocess",
        "The torch estimator's own standardisation, fitted on the training rows.",
        ["the validated dataset"],
        ["the preprocessed tensors"],
      ),
      stage(
        "select-architecture",
        "Select Architecture",
        "The live torch catalog, task-matched.",
        ["the task type"],
        ["the architecture selection"],
      ),
      stage(
        "configure-model",
        "Configure Model",
        "The architecture overrides (hidden layers, dropout, activation, batchnorm).",
        ["the architecture selection"],
        ["the model configuration"],
      ),
      stage(
        "configure-training",
        "Configure Training",
        "Epochs, batch size, optimiser, early stopping, the validation split, seed, device.",
        ["the model configuration"],
        ["the training configuration"],
      ),
      stage(
        "train",
        "Train",
        "Job mode — the torch network's own fit, tracked live.",
        ["the training configuration"],
        ["the trained network", "the training curves"],
      ),
      stage(
        "monitor",
        "Monitor",
        "The live loss and validation curves — the REAL per-epoch telemetry.",
        ["the training job"],
        ["the live loss/val telemetry"],
      ),
      stage(
        "evaluate-predictions",
        "Evaluate — Inspect Predictions",
        "The SINGLE session prediction path, dataset mode, sync.",
        ["the trained network"],
        ["the prediction inspection view"],
      ),
      stage(
        "visualize",
        "Visualize",
        "The loss-curve figure artifact through the real export stack.",
        ["the training run"],
        ["the loss-curve figure artifact"],
      ),
      stage(
        "save-checkpoint",
        "Save Checkpoint / Export",
        "Export or import a trusted model bundle; retain family-specific inference for tabular, graph, sequence-CNN, D-MPNN and autoencoder models, plus digest-verified table exports.",
        ["the trained network"],
        ["the saved checkpoint", "the exported table"],
      ),
      stage(
        "graph-neural-network",
        "GNN / MPNN — the graph lane",
        "The REAL GraphClassifier (conv stack → pool → linear head) over inline graphs or the synthetic motif fixture.",
        ["an inline graph or the synthetic motif fixture"],
        ["the trained graph classifier"],
      ),
      stage(
        "directed-mpnn",
        "D-MPNN — the molecular lane",
        "The REAL numpy chemprop-style directed message passing — SMILES in, property out.",
        ["a SMILES dataset"],
        ["the trained D-MPNN model"],
      ),
      stage(
        "sequence-cnn",
        "Sequence CNN — the convolutional lane",
        "The REAL 1-D temporal conv (kernel → batch-norm → ReLU, avg+max pool) over 3-D sequences or the motif fixture.",
        ["3-D sequences or the motif fixture"],
        ["the trained sequence model"],
      ),
      stage(
        "tabular-autoencoder",
        "Tabular autoencoder — the representation lane",
        "The REAL encoder/decoder pair — latent representation, reconstruction, dimensionality reduction, anomaly ranking by reconstruction error.",
        ["a registered dataset"],
        ["the latent representation", "the anomaly ranking"],
      ),
    ],
    requiredInputs: ["a prepared dataset suited to representation learning"],
    supportedAlgorithms: [
      "neural_architecture",
    ],
    dependencies: ["a dataset prepared in Datasets"],
    computeProfile: {
      deviceSelection: true,
      engineSelection: [],
      gpuAccelerated: true,
    },
    artifacts: ["the trained network checkpoint (studio database)"],
    visualizations: ["the live loss and validation curves", "the prediction inspection plots"],
    capabilities: { cancellation: false, runHistory: false, persistence: true },
  },
  {
    id: "generative-ai",
    displayName: "Generative AI",
    summary:
      "Select Generation Method → Define Starting Molecules → Configure Constraints/Objectives → Generate → Validate → Calculate Properties → Filter → Rank → Visualize → Export — with the generative annexes (SELFIES robustness, the feature-space GAN & diffusion lanes).",
    introduction: [
      "Generative AI proposes new molecules: starting from structures you supply and constraints you state, the engines generate candidates that are then validated, scored, filtered, and ranked — always inside the same workflow.",
      "Method selection is honest about what each engine is: the sampler, the genetic search, the MCTS planner, and the reinforcement-learning lane each carry their own contract, never a generic 'AI' label.",
      "Generation runs as a real job with cancellation; every proposal is validated (does the structure parse, is it drug-like) before properties are computed and your filters decide what survives.",
      "Ranking orders survivors by the objectives you declared, and the visual + export lanes close the loop with structures you can carry into Datasets or Docking.",
      "Limitation: a generated molecule is a hypothesis with a synthesizability question mark — the workflow ranks candidates, it cannot promise that any of them can be made or will work.",
    ],
    stages: [
      stage("select-method", "Select Generation Method", "Pick the generative method — the sampler, the evolutionary search, the MCTS planner, or the RL lane, each with its own contract.", ["the generation intent"], ["the method selection"]),
      stage("starting-molecules", "Define Starting Molecules", "Supply the seed structures the method starts from.", ["seed structures (SMILES)"], ["the seed set"]),
      stage("constraints-objectives", "Configure Constraints/Objectives", "State the hard constraints and the scored objectives generation must respect.", ["the property/structure constraints"], ["the generation specification"]),
      stage("generate", "Generate", "Run the generator as a real job — live progress with cancellation.", ["the generation specification"], ["the candidate structures"]),
      stage("validate", "Validate", "Check every candidate: parseable, chemically valid, inside the stated constraints.", ["the candidate structures"], ["the validated candidates"]),
      stage("properties", "Calculate Properties", "Compute each survivor's property profile.", ["the validated candidates"], ["the property table"]),
      stage("filter", "Filter", "Apply the filters — the hard cuts that decide what survives.", ["the property table"], ["the filtered set"]),
      stage("rank", "Rank", "Order the survivors by the declared objectives.", ["the filtered set", "the objectives"], ["the ranked list"]),
      stage("visualize", "Visualize", "The structures and their property landscape — the workflow-owned view.", ["the ranked list"], ["the structure and property plots"]),
      stage("export", "Export", "Write the ranked structures and their profiles to portable formats.", ["the ranked list"], ["the exported structure table"]),
      stage(
        "selfies-robustness",
        "SELFIES robustness — validity under corruption",
        "VIZ-3's chem lane (kind selfies-robustness) over a registered dataset's own SMILES column — how much survives corruption.",
        ["a registered dataset's own SMILES column"],
        ["the corruption-validity report + figure artifact"],
      ),
      stage(
        "feature-generative",
        "Feature-space GAN & diffusion — the generative model lanes",
        "FEATURE-space GAN and diffusion models over the selected dataset's feature matrix — synthetic feature-space rows, never molecular structures.",
        ["the selected dataset's feature matrix"],
        ["the synthetic feature rows", "the honest parity report"],
      ),
    ],
    requiredInputs: ["seed structures (SMILES) and at least one objective"],
    supportedAlgorithms: ["reinforcement_learning", "evolutionary_optimization"],
    dependencies: [],
    computeProfile: noCompute,
    artifacts: ["the ranked candidate set", "the property profile table"],
    visualizations: ["the structure gallery", "the property landscape plots"],
    capabilities: { cancellation: true, runHistory: false, persistence: false },
  },
  {
    id: "molecular-docking",
    displayName: "Molecular Docking",
    summary:
      "Select Ligands → Prepare Ligands → Prepare Receptor → Define Binding Site/Grid → Configure Engine → Run Docking → Inspect Poses → Analyze Interactions → Visualize → Export.",
    introduction: [
      "Molecular Docking predicts how a small molecule fits a protein binding site — the structure-based hypothesis engine of the toolkit.",
      "The workflow is a physical pipeline, not a single button: ligands are prepared (protonation, tautomers, 3D embedding), the receptor is read and checked, and the binding site or grid is defined before any engine runs.",
      "Engine selection is explicit — the three documented engines carry their own scoring and search contracts — and docking runs as a real job with cancellation.",
      "Poses are inspected and their protein-ligand interactions analyzed inside the workflow; export carries the poses forward with their scores.",
      "Limitation: docking scores are engine-specific rankings, not binding free energies — compare poses within one engine's run and validate top hypotheses experimentally.",
    ],
    stages: [
      stage("ligands", "Select Ligands", "Paste one SMILES per row — parsed to the deduplicated list the dock lane docks.", ["ligand structures (SMILES/SDF)"], ["the ligand set"]),
      stage("prepare", "Prepare Ligands", "The REAL RDKit ETKDG embedding + Meeko typing — a registered, digest-verified artifact.", ["the ligand set"], ["the prepared 3D ligands"]),
      stage("receptor", "Prepare Receptor", "The REAL prepare_protein audit + the cleaned receptor artifact.", ["a receptor structure (PDB)"], ["the checked receptor"]),
      stage("binding-site-grid", "Define Binding Site/Grid", "A manual center/size box or a REAL DOCKSTRING target box.", ["the receptor"], ["the site/grid definition"]),
      stage("engine", "Configure Engine", "The route's own honest catalog + the DOCKSTRING benchmark objectives.", ["the engine availability"], ["the engine selection"]),
      stage("dock", "Run Docking", "The REAL dock_smiles_array — job mode by default, REST-authoritative.", ["the prepared ligands", "the site/grid", "the engine selection"], ["the scored poses"]),
      stage("poses", "Inspect Poses", "The REAL parsers over pasted engine logs — vina table + AutoDock4 DLG.", ["the scored poses"], ["the pose inspection view"]),
      stage("interactions", "Analyze Interactions", "Contacts + PLIF, symmetry-aware pose RMSD, ligand efficiency, consensus.", ["the top poses"], ["the interaction analysis"]),
      stage("visualize", "Visualize", "The parsed poses' REAL affinity profile — a bar chart per mode.", ["the parsed poses"], ["the pose figure", "the 3D structure views"]),
      stage("export", "Export", "The pose/dock rows through the rows-based table lane, digest-verified.", ["the pose artifacts"], ["the exported pose files"]),
    ],
    requiredInputs: ["ligand structures and a receptor structure (PDB)"],
    supportedAlgorithms: ["vina", "autogrid4", "autodock4"],
    dependencies: [],
    computeProfile: {
      deviceSelection: false,
      engineSelection: ["vina", "autogrid4", "autodock4"],
      gpuAccelerated: false,
    },
    artifacts: ["the scored pose files", "the interaction analysis"],
    visualizations: ["the pose inspection view", "the interaction plots"],
    capabilities: { cancellation: true, runHistory: false, persistence: false },
  },
  {
    id: "pkpd",
    displayName: "PK/PD",
    summary:
      "Import Data → Inspect → Model → Parameters → Fit/Simulate → Diagnostics → Exposure/Response → Export.",
    introduction: [
      "PK/PD turns concentration-time data into quantified pharmacology: non-compartmental analysis first, then compartmental models fitted and simulated against the data.",
      "Inspect is the REAL non-compartmental analysis — terminal-phase regression and steady-state metrics computed by the backend, not sketched by hand; model selection reads the backend's own catalog, never a client-side guess.",
      "Fitting runs the selected model through the analytic lanes, the ODE engine, and the custom compartmental card — with the parameter-sensitivity lane showing which parameters the fit actually constrains.",
      "Diagnostics add the DDI risk assessment and the NLME/popPK view over the fit, and the exposure/response figures export through the four-format stack.",
      "Limitation: compartmental fits are identification-limited — a model that fits your data is one hypothesis, and popPK conclusions need the samples and design to support them.",
    ],
    stages: [
      stage(
        "import",
        "Import Data",
        "The pasted concentration-time series (time conc per line), or a registered dataset's own time/conc columns.",
        ["concentration-time data (pasted or a registered dataset)"],
        ["the imported series"],
      ),
      stage(
        "inspect",
        "Non-Compartmental Analysis",
        "The REAL non-compartmental analysis: NCA, the terminal-phase regression, and the steady-state interval metrics.",
        ["the imported series"],
        ["the NCA metrics"],
      ),
      stage(
        "select-model",
        "Select Model",
        "The backend's own /pkpd/catalog model inventory — never a client-side guess.",
        ["the catalog inventory"],
        ["the model selection"],
      ),
      stage(
        "configure",
        "Configure Parameters",
        "The selected model's own parameters (the route's own defaults) and the parameter-sensitivity lane.",
        ["the model selection"],
        ["the parameter configuration"],
      ),
      stage(
        "fit",
        "Fit/Simulate",
        "The selected model executed on the REAL backend — the analytic lanes, the ODE engine, and the custom compartmental card.",
        ["the configured model", "the data"],
        ["the fitted/simulated curves"],
      ),
      stage(
        "diagnostics",
        "Diagnostics",
        "The DDI risk assessment, the NLME estimation, and the popPK diagnostics over the fit.",
        ["the fit"],
        ["the diagnostics report"],
      ),
      stage(
        "visualize",
        "Exposure/Response Visualization",
        "REAL figure artifacts through the four-format export stack.",
        ["the fit and diagnostics"],
        ["the exposure/response figures"],
      ),
      stage(
        "export",
        "Export",
        "The rows-based table lane (the backend's own 5000-row cap mirrored) and the workflow's own artifacts.",
        ["the results"],
        ["the exported tables and figures"],
      ),
    ],
    requiredInputs: ["concentration-time data (pasted series or a registered dataset)"],
    supportedAlgorithms: [],
    dependencies: [],
    computeProfile: noCompute,
    artifacts: ["the fitted model parameters", "the NCA and diagnostics tables", "the exposure/response figures"],
    visualizations: ["the fitted concentration-time curves", "the exposure/response figures"],
    capabilities: { cancellation: true, runHistory: false, persistence: false },
  },
  {
    id: "molecular-dynamics",
    displayName: "Molecular Dynamics Analysis",
    summary:
      "Load Topology/Trajectory → Validate → Select Analysis → Run Selected Analysis → Inspect → Visualize → Export. Trajectory analysis, distinct from simulation.",
    introduction: [
      "Molecular Dynamics Analysis examines existing simulation output — trajectories and their topologies — rather than running simulations; the distinction is the workflow's first honesty rule.",
      "Load brings the topology/trajectory pair in; Validate checks the pair is consistent before any analysis can mislead.",
      "Select Analysis picks the documented analyses — RMSD/RMSF, geometry, and the trajectory metrics — each executed on the backend with job-backed progress and cancellation.",
      "Inspect and Visualize read the results as the trajectory's own story; Export closes the loop with portable tables and figures.",
      "Limitation: every analysis inherits the simulation's force field and sampling — an analysis cannot rescue a trajectory that never sampled the state you care about.",
    ],
    stages: [
      stage(
        "load-topology-trajectory",
        "Load Topology/Trajectory",
        "Bring the simulation's topology and trajectory pair in.",
        ["a topology file", "a trajectory file"],
        ["the loaded trajectory pair"],
      ),
      stage("validate", "Validate", "Check the topology/trajectory consistency before analysis.", ["the trajectory pair"], ["the validation verdicts"]),
      stage("select-analysis", "Select Analysis", "Pick the documented trajectory analyses — RMSD/RMSF, geometry, the trajectory metrics.", ["the validated pair"], ["the analysis selection"]),
      stage("execute", "Run Selected Analysis", "Run the analysis as a real job with cancellation.", ["the analysis selection"], ["the analysis outputs"]),
      stage("inspect", "Inspect", "Read the analysis outputs — the numbers behind the trajectory's story.", ["the analysis outputs"], ["the inspection view"]),
      stage("visualize", "Visualize", "The trajectory's own plots — the workflow-owned view of the analysis.", ["the analysis outputs"], ["the trajectory plots"]),
      stage("export", "Export", "Write the analysis tables and figures to portable formats.", ["the analysis outputs"], ["the exported tables and figures"]),
    ],
    requiredInputs: ["a topology file and a matching trajectory file"],
    supportedAlgorithms: [],
    dependencies: ["simulation output produced outside the toolkit (this workflow analyzes, it does not simulate)"],
    computeProfile: noCompute,
    artifacts: ["the analysis tables", "the trajectory figures"],
    visualizations: ["the RMSD/RMSF and geometry plots"],
    capabilities: { cancellation: true, runHistory: false, persistence: false },
  },
  {
    id: "bacteriology-amr",
    displayName: "Bacteriology & AMR",
    summary:
      "Organisms → Isolates → Antibiotics → AST/MIC → Breakpoint Interpretation → Resistance (MDR/XDR/PDR) → Genomics → Epidemiology → ML → Reports.",
    introduction: [
      "Bacteriology & AMR organizes antimicrobial-resistance surveillance: the reference entities (organisms, isolates, antibiotics) first, the measurements (AST/MIC) second, and the interpretations built on documented breakpoint rules.",
      "Breakpoint Interpretation applies the standard rule sets to raw measurements — the step that turns a MIC value into S/I/R calls a laboratory can stand behind.",
      "Resistance classification (MDR/XDR/PDR), genomics, and epidemiology layer the surveillance view; Reports assemble the audit-ready outputs.",
      "The ML lane's state is whatever its module board honestly reports — the synthetic cohorts train a real leakage-controlled model, and nothing pretends to be fitted until it is.",
      "Limitation: breakpoint rules are standard-specific and revision-controlled — record which ruleset version interpreted every call, and re-interpret when the standard changes.",
    ],
    stages: [
      stage("organisms", "Organisms", "Manage the reference organism vocabulary the surveillance hangs on.", ["the organism reference data"], ["the organism registry"]),
      stage("isolates", "Isolates", "Register the isolates — the laboratory's own entities with their provenance.", ["the isolate records"], ["the isolate registry"]),
      stage("antibiotics", "Antibiotics", "Manage the antibiotic vocabulary and its classes.", ["the antibiotic reference data"], ["the antibiotic registry"]),
      // r444 — trued to the shipped page: the live AST stage covers BOTH
      // the measurement entry AND the versioned interpretation in one
      // stage (the r442 draft had split them and invented a board-only
      // ML lane; the shipped page runs the real leakage-controlled
      // training and carries the part25 Phase-16 audit board).
      stage("ast", "AST & Breakpoints", "Enter the susceptibility measurements and interpret them through the versioned EUCAST / CLSI / FDA rulesets — raw AST/MIC becomes S/I/R calls.", ["the measurement records", "the breakpoint ruleset"], ["the interpretation calls"]),
      stage("resistance", "Resistance", "Classify the resistance phenotypes — MDR/XDR/PDR by the standard definitions.", ["the interpretation calls"], ["the resistance classifications"]),
      stage("genomics", "Genomics", "The genomics lane — resistance determinants over the isolate set.", ["the genomics inputs"], ["the determinant report"]),
      stage("epidemiology", "Epidemiology", "The surveillance view — the resistance epidemiology over the isolate set.", ["the classified isolates"], ["the epidemiology summaries"]),
      stage("ml", "AMR ML", "The leakage-controlled genotype→phenotype training lane over clearly-labelled SYNTHETIC cohorts — no clinical claim.", ["the surveillance dataset"], ["the leakage-controlled training run"]),
      stage("reports", "Reports", "Assemble the audit-ready outputs — the workflow's own report artifacts.", ["the interpretation and classification results"], ["the report artifacts"]),
      stage("audit", "Workspace Audit", "The live workspace audit — the executable findings board over this workspace's own lanes (items 93–102).", ["the workspace's own lanes"], ["the audit findings board"]),
    ],
    requiredInputs: ["isolate records with AST/MIC measurements"],
    supportedAlgorithms: [],
    dependencies: [],
    computeProfile: noCompute,
    artifacts: ["the interpretation calls", "the resistance classifications", "the report artifacts"],
    visualizations: ["the resistance epidemiology summaries"],
    capabilities: { cancellation: false, runHistory: false, persistence: false },
  },
  {
    id: "visualization",
    displayName: "Visualization",
    summary:
      "Select Dataset/Analysis Result → Choose Visualization → Variables → Generate → Inspect → Compare → Export.",
    introduction: [
      "Visualization is the comparison workspace: it charts datasets and analysis results produced elsewhere in the toolkit — it owns no science of its own (the Phase-15 rule).",
      "Select a dataset or an analysis result, choose the visualization, map the variables, and generate — the same data can be read many ways without recomputing anything.",
      "Inspect and Compare are the workspace's purpose: side-by-side reads of results across runs, models, or experiments.",
      "Export carries the figures out in the documented formats with the data that drew them.",
      "Limitation: a comparison is only as aligned as its sources — differing splits, versions, or units must be stated by you, not inferred by the chart.",
    ],
    stages: [
      stage("select-source", "Select Dataset/Analysis Result", "Pick the dataset or analysis result to read.", ["a registered dataset or analysis result"], ["the source binding"]),
      stage("choose-visualization", "Choose Visualization", "Choose the visualization type for the source.", ["the source binding"], ["the visualization selection"]),
      stage("variables", "Variables", "Map the variables — which columns and roles the chart uses.", ["the visualization selection"], ["the variable mapping"]),
      stage("generate", "Generate", "Render the figure from the mapped data.", ["the variable mapping"], ["the figure"]),
      stage("inspect", "Inspect", "Read the figure — the interactive inspection of what was drawn.", ["the figure"], ["the inspection view"]),
      stage("compare", "Compare", "The comparison lane — side-by-side reads across sources.", ["two or more figures/sources"], ["the comparison view"]),
      stage("export", "Export", "Write the figures and their data to portable formats.", ["the figure"], ["the exported figure files"]),
    ],
    requiredInputs: ["a registered dataset or an analysis result produced by another workflow"],
    supportedAlgorithms: [],
    dependencies: [
      "datasets and analysis results produced by the other nine workflows (this workspace owns no science of its own)",
    ],
    computeProfile: noCompute,
    artifacts: ["the exported figure files"],
    visualizations: ["the generated figures", "the side-by-side comparison views"],
    capabilities: { cancellation: false, runHistory: false, persistence: false },
  },
];

/** The definition for one workspace id (typed lookup). */
export function getWorkflowDefinition(id: WorkspaceId): WorkflowDefinition {
  const def = WORKFLOW_DEFINITIONS.find((d) => d.id === id);
  if (def === undefined) {
    throw new Error(`no WorkflowDefinition for workspace id ${String(id)}`);
  }
  return def;
}

/** The flat stage count across all ten workflows (the census number). */
export const TOTAL_WORKFLOW_STAGES: number = WORKFLOW_DEFINITIONS.reduce(
  (n, d) => n + d.stages.length,
  0,
);
