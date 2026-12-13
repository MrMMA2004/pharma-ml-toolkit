import type { WorkspaceId } from "@/app/workspaces";
import type { SettingsErrorCode } from "@/services/settings/types";

/**
 * part27 Phase 6 (flight 1 — the locale foundation) — the ENGLISH
 * dictionary, the shipped default locale.
 *
 * Rules pinned here (part27 §4 REQ-11 + §8):
 *  - English stays the DEFAULT; nothing about the English rendering
 *    changes because of this module — every string below is the exact
 *    literal the components rendered before the lane existed (the
 *    parity is drift-guarded by tests against the WORKSPACES registry
 *    and asserted at runtime by the locale suite).
 *  - Machine-readable values (SMILES, units, file names, the settings
 *    storage key, version carriers) are never translated; the
 *    dictionary only owns human-facing chrome.
 *  - Scientific standard names and abbreviations (PK/PD, AMR, AST/MIC,
 *    MDR/XDR/PDR, GNN/MPNN, SELFIES, GAN) keep their canonical Latin
 *    spelling inside the Persian prose as well — mixed-script tokens
 *    are the honest representation, not an inconsistency.
 *  - The dictionary is one versioned, typed object: the shape IS the
 *    contract (fa.ts is typed `Dictionary` so the compiler rejects a
 *    missing or extra key).
 */

export interface WorkspaceStrings {
  readonly label: string;
  readonly summary: string;
}

export const en = {
  nav: {
    ariaLabel: "Workspaces",
  },
  workspaces: {
    introduction: {
      label: "Introduction",
      summary:
        "What PharmaML Studio is, the scientific areas it covers, and the offline local-backend architecture.",
    },
    datasets: {
      label: "Datasets",
      summary:
        "Import → Inspect → Validate → Clean/Standardize/Select Columns → Descriptor/Fingerprint Generation → Split/Leakage Audit → Visualize → Export.",
    },
    "machine-learning": {
      label: "Machine Learning",
      summary:
        "Select Dataset → Target & Features → Preprocess → Configure Split/CV → Select Algorithm → Configure Hyperparameters → Train → Evaluate → Compare → Applicability Domain → Explainability & Uncertainty → Export — with the specialist modeling lanes (ADMET, DTI, repurposing, drug response, pharmacogenomics, multi-objective, workflow builder, semi-supervised, multi-response, experimental design) and the catalog annexes.",
    },
    "deep-learning": {
      label: "Deep Learning",
      summary:
        "Select Dataset → Validate → Preprocess → Select Architecture → Configure Model → Configure Training → Train → Monitor → Evaluate → Visualize → Save Checkpoint / Export — with the representation annexes (GNN/MPNN, D-MPNN, Sequence CNN, the tabular autoencoder).",
    },
    "generative-ai": {
      label: "Generative AI",
      summary:
        "Select Generation Method → Define Starting Molecules → Configure Constraints/Objectives → Generate → Validate → Calculate Properties → Filter → Rank → Visualize → Export — with the generative annexes (SELFIES robustness, the feature-space GAN & diffusion lanes).",
    },
    "molecular-docking": {
      label: "Molecular Docking",
      summary:
        "Select Ligands → Prepare Ligands → Prepare Receptor → Define Binding Site/Grid → Configure Engine → Run Docking → Inspect Poses → Analyze Interactions → Visualize → Export.",
    },
    pkpd: {
      label: "PK/PD",
      summary:
        "Import Data → Inspect → Model → Parameters → Fit/Simulate → Diagnostics → Exposure/Response → Export.",
    },
    "molecular-dynamics": {
      label: "Molecular Dynamics Analysis",
      summary:
        "Load Topology/Trajectory → Validate → Select Analysis → Run Selected Analysis → Inspect → Visualize → Export. Trajectory analysis, distinct from simulation.",
    },
    "bacteriology-amr": {
      label: "Bacteriology & AMR",
      summary:
        "Organisms → Isolates → Antibiotics → AST/MIC → Breakpoint Interpretation → Resistance (MDR/XDR/PDR) → Genomics → Epidemiology → ML → Reports.",
    },
    visualization: {
      label: "Visualization",
      summary:
        "Select Dataset/Analysis Result → Choose Visualization → Variables → Generate → Inspect → Compare → Export.",
    },
  },
  settings: {
    button: "Settings",
    dialog: "Application settings",
    language: {
      title: "Language",
      legend: "Interface language",
      english: "English",
      persian: "فارسی",
      note: "Persian switches the interface to right-to-left; scientific identifiers (SMILES, units, file names) stay machine-readable.",
    },
    appearance: {
      title: "Appearance",
      theme: "Theme",
      light: "Light",
      dark: "Dark",
      system: "System",
      density: "Density",
      comfortable: "Comfortable",
      compact: "Compact",
    },
    charts: {
      title: "Charts",
      paletteLegend: "Chart palette (the canvas's two documented sets)",
      canvas: "Canvas paired (7 · light/dark)",
      okabe: "Classic Okabe-Ito (5 · fixed)",
      paletteNote:
        "The canvas set follows the theme (a separate brightened dark palette); the classic set keeps the same five colors on both surfaces. Data colors never borrow the action teal.",
      exportLegend: "Default chart export",
      png: "PNG",
      svg: "SVG",
    },
    execution: {
      title: "Scientific execution defaults",
      presetLegend: "Resource preset (the engine's own table)",
      recommendsLow: "the live snapshot recommends the low-memory preset",
      recommendsBalanced: "the live snapshot does not signal low memory — balanced stands",
      memoryVia: " (memory: {0})",
      memoryUnknown: " (memory unknown — never treated as a low-memory signal)",
      presetHint: ". Selecting a preset prefills n_jobs for every workspace.",
      presetsUnreachable: "the presets lane is unreachable",
      standsAlone: " — the n_jobs field stands alone.",
      parallelism: "Default parallelism (n_jobs)",
      parallelismHint:
        "1 is conservative; -1 uses all cores (the memory-aware clamp stays automatic and advisory-reported).",
    },
    notifications: {
      title: "Notifications",
      jobToasts: "Job completion toasts",
    },
    monitor: {
      title: "Resource monitor",
      interval: "Monitor update interval (ms)",
      showOnLaunch: "Show on launch",
      hint: "Consumed by the Phase-8 floating resource monitor when that lane ships (the roadmap's #5); persisted here so the choice survives it.",
    },
    diagnostics: {
      title: "Diagnostics",
      appVersion: "App version",
      backendVersion: "Backend version",
      backendNotConnected: "not connected yet",
      settingsStorage: "Settings storage",
      settingsStorageValue: "browser local storage (pharmaml.studio.settings.v1)",
      dataLocation: "Data + cache location",
      dataLocationValue:
        "backend-managed (the artifact registry + dataset store); this app adds no local files beyond settings",
      privacy: "Privacy + security",
      privacyValue:
        "offline application: no telemetry, no external network calls; the backend runs locally with session-token auth",
    },
    reset: "Reset all settings to defaults",
    wholeNumber: "the value must be a whole number",
  },
  /**
   * part27 Phase 6 (flight 2 — the cut-off lane, completed) — the
   * validation-error messages keyed by the store's stable machine
   * codes. The English values mirror the store's machine strings
   * verbatim (the pre-lane rendering preserved); {0} templates the
   * dynamic part (the quoted key, the contract range) at render time.
   * An unknown code never reaches here — the panel falls back to the
   * English machine string, so a future rule can never render a blank.
   */
  settingsErrors: {
    "root-object": "settings must be an object",
    "unknown-key": "unknown setting \"{0}\" (rejected — no unsafe values)",
    "schema-version": "schemaVersion must be 1",
    "language-enum": "language must be one of \"en\" | \"fa\"",
    "theme-enum": "theme must be one of \"light\" | \"dark\" | \"system\"",
    "density-enum": "density must be \"comfortable\" | \"compact\"",
    "group-object": "{0} must be an object",
    "unknown-group-key": "unknown setting \"{0}\"",
    "charts-colorblindSafe-type": "charts.colorblindSafe must be a boolean",
    "charts-format-enum": "charts.defaultExportFormat must be \"png\" | \"svg\"",
    "notifications-toasts-type": "notifications.jobCompletionToasts must be a boolean",
    "parallelism-range": "execution.defaultParallelism must be an integer in {0}",
    "interval-range": "resourceMonitor.updateIntervalMs must be an integer in {0}",
    "monitor-visible-type": "resourceMonitor.visible must be a boolean",
  },
  /**
   * part27 Phase 6 (flight 3 — the startup surface): the boot gate's
   * own chrome — the honest failure headlines (the part14 D-3 rule:
   * each cause named for what it IS), the connecting prose, the retry
   * action and the live-update banner. The brand wordmark and the
   * stage/cause machine ids stay untranslated (machine data).
   */
  startup: {
    headlineAuth: "The backend rejected this app's request",
    headlineNetwork: "The backend could not be reached",
    headlineUnhealthy: "The backend is not healthy",
    headlineDefault: "The backend did not start",
    startingTitle: "Starting the local scientific backend",
    startingProse:
      "Completing the secure startup handshake: launching the Python sidecar, verifying backend health, and opening the live event stream. The nine workspaces unlock when the backend is ready.",
    startingStatus: "Backend startup in progress",
    stageCause: "stage: {0} · cause: {1}",
    retry: "Retry the startup handshake",
    readySr: "backend {0} ready via {1}",
    wsConnecting: "connecting the live event stream",
    wsReconnecting: "reconnecting the live event stream (attempt {0})",
    wsClosedReason:
      "live updates closed — {0}; job progress falls back to REST polling",
    wsClosed: "live updates closed — job progress falls back to REST polling",
  },
  shell: {
    backToTop: "Back to top",
    workflowTitle: "The sequential workflow",
    workflowDescription:
      "The §11 workflow this workspace will implement, connected to the real backend API in its campaign row:",
  },
  /**
   * part27 Phase 6 (flight 2) — the shared workflow chrome: the
   * shell's own vocabulary (Overview, the honest status labels, the
   * accessibility names, the honesty note) consumed by ALL TEN
   * workspaces. The workspace title / purpose / stage labels /
   * introductions stay page-registry-owned (the parity pins read
   * them verbatim) — this branch owns only what the shell itself
   * renders. The templates carry the registry-owned titles through
   * positional placeholders.
   */
  workflowChrome: {
    overview: "Overview",
    open: "Open",
    statusTodo: "not started",
    statusInProgress: "in progress",
    statusDone: "done",
    sectionsAria: "{0} sections",
    stagesAria: "{0} stages",
    showSectionsTitle: "{0} — show sections",
    goToStageAria: "go to stage {0}",
    stageRegionAria: "stage {0}",
    overviewRegionAria: "workflow overview",
    errorRegionAria: "workflow error",
    statusNote:
      "Stage statuses are honest progress markers only — every stage stays independently navigable and no stage is ever blocked on another's completion.",
  },
  /**
   * part27 Phase 6 (flight 2) — the cross-workflow section search
   * (REQ-10's surface): the search MATCHES the registry's English
   * vocabulary (the index is machine data, never translated), while
   * every string THIS component renders comes from here — the group
   * headers resolve the live locale's workspace labels from the
   * dictionaries, the hit descriptors and the guidance strings are
   * fully bilingual.
   */
  sectionSearch: {
    placeholder: "Search {0} sections…",
    inputAria: "Search workflow sections",
    resultsAria: "Section search results",
    openWorkflowAria: "go to {0}",
    openSectionAria: "go to {0} — {1}",
    wholeWorkflow: "the whole workflow",
    stageSubsection: "stage subsection",
    noResultsAria: "no search results",
    noResults:
      "No section matches “{0}” — try a workflow name, a stage label, or a schema keyword.",
    censusHint:
      "Search {0} sections across the ten workflows — names, summaries, stage labels, and schema keywords.",
  },
  /**
   * part27 Phase 6 (flight 4 — the page-registry stage vocabulary):
   * the ten pages' own STAGES registries, keyed by the stable workspace
   * id and the stable stage id. The registry arrays stay the machine
   * source (the pages pass them verbatim; the parity suite pins them)
   * — this branch carries the HUMAN-FACING rendering: the English
   * values are byte-identical to the registries (the r480 extractor
   * generated them mechanically; the suite re-proves the parity), the
   * Persian values are the flight-4 translation under the flight-1
   * rules (canonical Latin scientific tokens stay Latin inside the
   * Persian prose). The shell resolves the live locale's entry with
   * the registry's own label/description as the fallback (a synthetic
   * workflow id or an unknown stage id renders the registry source,
   * never a blank).
   */
  stageVocabulary: {
    introduction: {
      "workspaces": { label: "The Ten Workspaces", description: "The fixed left-to-right workspace directory — the data-to-insight order every workflow hangs on." },
      "census": { label: "Live Capability Census", description: "The live backend capability census — what is integrated, queued, or reference-only, straight from the registry (never a static list)." },
      "design-directions": { label: "Design Directions Evidence", description: "The design-canvas extraction evidence: why Mineral won, the three numbered principles, and the documented alternatives (documentation only — never selectable themes)." },
      "database": { label: "The Studio Database", description: "The studio database section: registered datasets, saved artifacts, and the restore lane — the durable local store." },
    },
    datasets: {
      "import": { label: "Import", description: "Bring a molecular table in from CSV/TSV/Excel or reference a registered dataset." },
      "inspect": { label: "Inspect", description: "Profile the table before any science — types, missing values, duplicates." },
      "validate": { label: "Validate", description: "Run the validation rules — structures that parse, properties in plausible ranges." },
      "clean": { label: "Clean / Standardize / Select Columns", description: "Chemically-aware cleaning, standardization, and the column selection that trims to the informative few." },
      "descriptor-generation": { label: "Descriptor / Fingerprint Generation", description: "The backend's own featurization engine — descriptors and fingerprints over the standardized structures." },
      "split-leakage-audit": { label: "Split / Leakage Audit", description: "Carve train/validation/test splits and audit for the leakage that would flatter a model." },
      "visualize": { label: "Visualize", description: "The dataset's own distribution and property plots — the workflow-owned view." },
      "export": { label: "Export", description: "Write the dataset, its features, and its audit trail to portable formats." },
    },
    "machine-learning": {
      "select-dataset": { label: "Select Dataset", description: "Pick the prepared dataset — the session registry, one dataset selected." },
      "target-features": { label: "Target & Features", description: "The read-only target and feature columns, from the registered dataset's own loader policy." },
      "preprocess": { label: "Preprocess", description: "The training pipeline's own imputation and scaling — fitted inside the split, never before it." },
      "configure-split-cv": { label: "Configure Split / CV", description: "The CV folds, hyperparameter search, workers, and seed — the guard against optimistic metrics." },
      "select-algorithm": { label: "Select Algorithm", description: "Pick the estimator from the registry catalog, task-synced to the dataset's own task." },
      "configure-hyperparameters": { label: "Configure Hyperparameters", description: "The estimator's parameter overrides as JSON — the route's own defaults unless overridden." },
      "train": { label: "Train", description: "Fit the model as a real managed job — live progress, cancellation, and a lineage run record." },
      "evaluate-predictions": { label: "Evaluate — Inspect Predictions", description: "The model's predictions over the selected dataset — the parity scatter with per-click sample metadata and the confusion heatmap." },
      "compare": { label: "Compare", description: "The session's trained models side by side, ranked by CV mean." },
      "applicability-domain": { label: "Applicability Domain", description: "The bounded column bridge + the bootstrap ensemble — where the model may be trusted." },
      "admet-profile": { label: "ADMET Profile", description: "The vendored admet_ai registry + the physchem panel — sync, per molecule." },
      "drug-target-interaction": { label: "Drug–Target Interaction", description: "DeepDTA's alphabets + the paired ECFP/AAC featurization — sync, per pair." },
      "drug-repurposing": { label: "Drug Repurposing", description: "The CaDRReS recommender over the seeded SYNTHETIC screen — ranked candidates, sync." },
      "drug-response": { label: "Cancer Cell-Line Drug Response", description: "The bilinear CaDRReS-style model over the seeded SYNTHETIC screen — sensitivity ranking + biomarkers, sync." },
      "pharmacogenomics": { label: "Pharmacogenomics", description: "The classic GDSC ANOVA over the seeded SYNTHETIC screen — top associations + volcano + the guarded baseline, sync." },
      "multiobjective-optimization": { label: "Multi-objective Optimization", description: "The Pareto HPO study over the seeded SYNTHETIC frame — front + crowding + the 2-D indicator, sync." },
      "workflow-builder": { label: "Workflow Builder", description: "The construct/save/reproduce surface over the in-tree engines — templates, the editable spec, validation, sync + job runs, the ledger." },
      "semi-supervised-learning": { label: "Semi-supervised Learning", description: "The classification lane + the part26 R21 regression lane — each refuses the other's datasets by design." },
      "explainability": { label: "Explainability & Uncertainty", description: "The real SHAP lane + the AD bootstrap's uncertainty surface." },
      "multiresponse-regression": { label: "Multi-Response Regression", description: "The generic multi-output ML lane — per-target metrics, the masked multi-task missing lane, ordered predictions." },
      "experimental-design": { label: "Experimental Design & Response Surface", description: "The RSM engine — design generators, the second-order fit, contours, desirability optimisation." },
      "export": { label: "Export", description: "A registered table artifact + a digest-verified download." },
      "unsupervised-learning": { label: "Unsupervised Learning", description: "Density, mode-seeking, graph clustering and anomaly detection over the REAL backend — no target column, degenerate outcomes reported honestly." },
      "reinforcement-learning": { label: "Reinforcement Learning", description: "The EXPERIMENTAL Q-learning / SARSA lane over the real engine." },
      "distributions": { label: "Statistical Distributions", description: "The nine scipy-backed families — density/mass + CDF evaluation, PPF quantiles, and the seeded sampling with goodness-of-fit diagnostics." },
      "cleaning-sampling": { label: "Data Cleaning & Sampling", description: "The auditable cleaning pipeline with preview/apply/undo and per-row reasons, plus the survey sampling designs with their honest statements." },
      "algorithm-catalog": { label: "Algorithm Catalog", description: "The algorithm taxonomy over the live registry — categorised model cards with the engine audit (native / external / reference)." },
      "feature-selection": { label: "Feature Selection", description: "The leakage-safe Top-K lane — supervised methods select INSIDE each CV fold; unsupervised methods never claim predictive relevance." },
      "ad-method-catalog": { label: "AD Method Catalog", description: "The applicability-domain method catalog — the registry's own answer for the four AD entry points: engines, defaults, result columns." },
    },
    "deep-learning": {
      "select-dataset": { label: "Select Dataset", description: "The session registry, one dataset selected." },
      "validate": { label: "Validate", description: "Read-only, from the registered dataset's own loader policy." },
      "preprocess": { label: "Preprocess", description: "The torch estimator's own standardisation, fitted on the training rows." },
      "select-architecture": { label: "Select Architecture", description: "The live torch catalog, task-matched." },
      "configure-model": { label: "Configure Model", description: "The architecture overrides (hidden layers, dropout, activation, batchnorm)." },
      "configure-training": { label: "Configure Training", description: "Epochs, batch size, optimiser, early stopping, the validation split, seed, device." },
      "train": { label: "Train", description: "Job mode — the torch network's own fit, tracked live." },
      "monitor": { label: "Monitor", description: "The live loss and validation curves — the REAL per-epoch telemetry." },
      "evaluate-predictions": { label: "Evaluate — Inspect Predictions", description: "The SINGLE session prediction path, dataset mode, sync." },
      "visualize": { label: "Visualize", description: "The loss-curve figure artifact through the real export stack." },
      "save-checkpoint": { label: "Save Checkpoint / Export", description: "The joblib bundle with the metadata sidecar + the digest-verified table export." },
      "graph-neural-network": { label: "GNN / MPNN — the graph lane", description: "The REAL GraphClassifier (conv stack → pool → linear head) over inline graphs or the synthetic motif fixture." },
      "directed-mpnn": { label: "D-MPNN — the molecular lane", description: "The REAL numpy chemprop-style directed message passing — SMILES in, property out." },
      "sequence-cnn": { label: "Sequence CNN — the convolutional lane", description: "The REAL 1-D temporal conv (kernel → batch-norm → ReLU, avg+max pool) over 3-D sequences or the motif fixture." },
      "tabular-autoencoder": { label: "Tabular autoencoder — the representation lane", description: "The REAL encoder/decoder pair — latent representation, reconstruction, dimensionality reduction, anomaly ranking by reconstruction error." },
    },
    "generative-ai": {
      "select-method": { label: "Select Generation Method", description: "Pick the generative method — the sampler, the evolutionary search, the MCTS planner, or the RL lane, each with its own contract." },
      "starting-molecules": { label: "Define Starting Molecules", description: "Supply the seed structures the method starts from." },
      "constraints-objectives": { label: "Configure Constraints/Objectives", description: "State the hard constraints and the scored objectives generation must respect." },
      "generate": { label: "Generate", description: "Run the generator as a real job — live progress with cancellation." },
      "validate": { label: "Validate", description: "Check every candidate: parseable, chemically valid, inside the stated constraints." },
      "properties": { label: "Calculate Properties", description: "Compute each survivor's property profile." },
      "filter": { label: "Filter", description: "Apply the filters — the hard cuts that decide what survives." },
      "rank": { label: "Rank", description: "Order the survivors by the declared objectives." },
      "visualize": { label: "Visualize", description: "The structures and their property landscape — the workflow-owned view." },
      "export": { label: "Export", description: "Write the ranked structures and their profiles to portable formats." },
      "selfies-robustness": { label: "SELFIES robustness — validity under corruption", description: "VIZ-3's chem lane (kind selfies-robustness) over a registered dataset's own SMILES column — how much survives corruption." },
      "feature-generative": { label: "Feature-space GAN & diffusion — the generative model lanes", description: "part18 §5.6's FEATURE-space GAN and diffusion models over the selected dataset's feature matrix — synthetic feature-space rows, never molecular structures." },
    },
    "molecular-docking": {
      "ligands": { label: "Select Ligands", description: "Paste one SMILES per row — parsed to the deduplicated list the dock lane docks." },
      "prepare": { label: "Prepare Ligands", description: "The REAL RDKit ETKDG embedding + Meeko typing — a registered, digest-verified artifact." },
      "receptor": { label: "Prepare Receptor", description: "The REAL prepare_protein audit + the cleaned receptor artifact." },
      "binding-site-grid": { label: "Define Binding Site/Grid", description: "A manual center/size box or a REAL DOCKSTRING target box." },
      "engine": { label: "Configure Engine", description: "The route's own honest catalog + the DOCKSTRING benchmark objectives." },
      "dock": { label: "Run Docking", description: "The REAL dock_smiles_array — job mode by default, REST-authoritative." },
      "poses": { label: "Inspect Poses", description: "The REAL parsers over pasted engine logs — vina table + AutoDock4 DLG." },
      "interactions": { label: "Analyze Interactions", description: "Contacts + PLIF, symmetry-aware pose RMSD, ligand efficiency, consensus." },
      "visualize": { label: "Visualize", description: "The parsed poses' REAL affinity profile — a bar chart per mode." },
      "export": { label: "Export", description: "The pose/dock rows through the rows-based table lane, digest-verified." },
    },
    pkpd: {
      "import": { label: "Import Data", description: "The pasted concentration-time series (time conc per line), or a registered dataset's own time/conc columns." },
      "inspect": { label: "Non-Compartmental Analysis", description: "The REAL non-compartmental analysis: NCA, the terminal-phase regression, and the steady-state interval metrics." },
      "select-model": { label: "Select Model", description: "The backend's own /pkpd/catalog model inventory — never a client-side guess." },
      "configure": { label: "Configure Parameters", description: "The selected model's own parameters (the route's own defaults) and the parameter-sensitivity lane." },
      "fit": { label: "Fit/Simulate", description: "The selected model executed on the REAL backend — the analytic lanes, the ODE engine, and the custom compartmental card." },
      "diagnostics": { label: "Diagnostics", description: "The DDI risk assessment, the NLME estimation, and the popPK diagnostics over the fit." },
      "visualize": { label: "Exposure/Response Visualization", description: "REAL figure artifacts through the §17 four-format export stack." },
      "export": { label: "Export", description: "The rows-based table lane (the backend's own 5000-row cap mirrored) and the workflow's own artifacts." },
    },
    "molecular-dynamics": {
      "load-topology-trajectory": { label: "Load Topology/Trajectory", description: "Bring the simulation's topology and trajectory pair in." },
      "validate": { label: "Validate", description: "Check the topology/trajectory consistency before analysis." },
      "select-analysis": { label: "Select Analysis", description: "Pick the documented trajectory analyses — RMSD/RMSF, geometry, the trajectory metrics." },
      "execute": { label: "Run Selected Analysis", description: "Run the analysis as a real job with cancellation." },
      "inspect": { label: "Inspect", description: "Read the analysis outputs — the numbers behind the trajectory's story." },
      "visualize": { label: "Visualize", description: "The trajectory's own plots — the workflow-owned view of the analysis." },
      "export": { label: "Export", description: "Write the analysis tables and figures to portable formats." },
    },
    "bacteriology-amr": {
      "organisms": { label: "Organisms", description: "Manage the reference organism vocabulary the surveillance hangs on." },
      "isolates": { label: "Isolates", description: "Register the isolates — the laboratory's own entities with their provenance." },
      "antibiotics": { label: "Antibiotics", description: "Manage the antibiotic vocabulary and its classes." },
      "ast": { label: "AST & Breakpoints", description: "Enter the susceptibility measurements and interpret them through the versioned EUCAST / CLSI / FDA rulesets — raw AST/MIC becomes S/I/R calls." },
      "resistance": { label: "Resistance", description: "Classify the resistance phenotypes — MDR/XDR/PDR by the standard definitions." },
      "genomics": { label: "Genomics", description: "The genomics lane — resistance determinants over the isolate set." },
      "epidemiology": { label: "Epidemiology", description: "The surveillance view — the resistance epidemiology over the isolate set." },
      "ml": { label: "AMR ML", description: "The leakage-controlled genotype→phenotype training lane over clearly-labelled SYNTHETIC cohorts — no clinical claim." },
      "reports": { label: "Reports", description: "Assemble the audit-ready outputs — the workflow's own report artifacts." },
      "audit": { label: "Workspace Audit", description: "The live workspace audit — the executable findings board over this workspace's own lanes (items 93–102)." },
    },
    visualization: {
      "select-source": { label: "Select Dataset/Analysis Result", description: "Pick the dataset or analysis result to read." },
      "choose-visualization": { label: "Choose Visualization", description: "Choose the visualization type for the source." },
      "variables": { label: "Variables", description: "Map the variables — which columns and roles the chart uses." },
      "generate": { label: "Generate", description: "Render the figure from the mapped data." },
      "inspect": { label: "Inspect", description: "Read the figure — the interactive inspection of what was drawn." },
      "compare": { label: "Compare", description: "The comparison lane — side-by-side reads across sources." },
      "export": { label: "Export", description: "Write the figures and their data to portable formats." },
    },
  },
  /**
   * part27 Phase 6 (flight 5 — the definitions-registry
   * introductions): the ten workflows' original ~five-line
   * introductions (progressive beginner->advanced, the honest
   * limitation last — written at r442, first rendered by the shell at
   * r459). The definitions registry stays the machine source; this
   * branch carries the HUMAN-FACING rendering — the English values
   * are byte-identical to the registry arrays (the r481 extractor
   * generated them mechanically; the parity twin re-proves it), the
   * Persian values are the flight-5 translation under the flight-1
   * rules. The tuple LENGTH is part of the compile-time contract
   * (`Widen` preserves it): both locales carry exactly the same line
   * count per workflow, so the progressive five-line structure itself
   * is pinned.
   */
  workflowIntroductions: {
    introduction: [
      "PharmaML Studio is an offline pharmaceutical-research workbench: every workflow — from dataset preparation to docking, PK/PD, and antimicrobial-resistance surveillance — runs against a local Python backend, with no cloud calls and no data leaving this machine.",
      "The ten workspaces open left-to-right in a fixed order that mirrors real research: prepare data first, model second, apply the specialized scientific engines third, and compare results at the end.",
      "Each workspace is a sequential workflow backed by real jobs — the backend reports live progress, supports cancellation where marked, and records ML-family runs into a lineage registry you can audit.",
      "The studio database keeps your datasets, artifacts, and model checkpoints durable across sessions; the design system (Mineral) and the capability census on this page are themselves live backend projections, not screenshots.",
      "Limitation: the scientific engines are research tools, not clinical or regulatory software — every result must be interpreted by a domain scientist before it informs any decision.",
    ],
    datasets: [
      "Every study in PharmaML Studio starts here: a molecular dataset is a table of compounds whose structures (SMILES) and measured properties become the raw material for every downstream workflow.",
      "Import brings CSV/TSV/Excel tables in; Inspect and Validate then profile the table — types, missing values, duplicates, and invalid structures — before any science touches it, so bad data never flows silently downstream.",
      "Clean/Standardize applies chemically-aware fixes, then Descriptor/Fingerprint Generation turns each structure into numeric feature vectors (the R441-migrated application lane), and Feature Selection trims them to the informative few.",
      "Split/Leakage Audit carves train/validation/test sets and explicitly checks for the leakage that would flatter a model, and Visualize + Export close the loop with distribution plots and portable outputs.",
      "Limitation: standardization follows documented cheminformatics rules — stereochemistry and tautomer choices can change descriptor values, so record the standardization settings with every export.",
    ],
    "machine-learning": [
      "Machine Learning turns a prepared dataset into a fitted, evaluated, and explained predictive model — the workhorse workflow for property prediction across the toolkit.",
      "The path is deliberately explicit: choose the dataset, the target column, and the features; preprocess; configure the split and cross-validation scheme; then pick the algorithm family and its hyperparameters before any training starts.",
      "Training runs as a real job — live progress, cancellation, and (for the ML family) a run record in the lineage registry with status, model artifact, and metrics; boosting engines use GPU acceleration when the machine has it.",
      "Evaluation goes beyond a single score: the applicability domain says where the model may be trusted, and the explainability lane shows which features drove it.",
      "Limitation: a fitted model is only as good as its split and its domain — trust predictions inside the applicability domain and treat extrapolation as a hypothesis, not a result.",
    ],
    "deep-learning": [
      "Deep Learning trains neural architectures on molecular data — the representation-learning lane where the features are learned, not hand-computed.",
      "The workflow enforces validation before architecture: the dataset must pass the same validation rules as Datasets, then preprocessing prepares tensors the network can consume.",
      "Architecture selection is the scientific heart: pick and configure the network family, then train with live loss and validation curves — the capability-aware device selector puts the job on the best available device (GPU when present).",
      "Trained networks are inspected on their predictions and saved as durable checkpoints the studio database keeps across sessions.",
      "Limitation: deep models need more data than they usually get in drug research — treat a small-molecule network's gains over tuned classical models as real only when the split and the domain say so.",
    ],
    "generative-ai": [
      "Generative AI proposes new molecules: starting from structures you supply and constraints you state, the engines generate candidates that are then validated, scored, filtered, and ranked — always inside the same workflow.",
      "Method selection is honest about what each engine is: the sampler, the genetic search, the MCTS planner, and the reinforcement-learning lane each carry their own contract, never a generic 'AI' label.",
      "Generation runs as a real job with cancellation; every proposal is validated (does the structure parse, is it drug-like) before properties are computed and your filters decide what survives.",
      "Ranking orders survivors by the objectives you declared, and the visual + export lanes close the loop with structures you can carry into Datasets or Docking.",
      "Limitation: a generated molecule is a hypothesis with a synthesizability question mark — the workflow ranks candidates, it cannot promise that any of them can be made or will work.",
    ],
    "molecular-docking": [
      "Molecular Docking predicts how a small molecule fits a protein binding site — the structure-based hypothesis engine of the toolkit.",
      "The workflow is a physical pipeline, not a single button: ligands are prepared (protonation, tautomers, 3D embedding), the receptor is read and checked, and the binding site or grid is defined before any engine runs.",
      "Engine selection is explicit — the three documented engines carry their own scoring and search contracts — and docking runs as a real job with cancellation.",
      "Poses are inspected and their protein-ligand interactions analyzed inside the workflow; export carries the poses forward with their scores.",
      "Limitation: docking scores are engine-specific rankings, not binding free energies — compare poses within one engine's run and validate top hypotheses experimentally.",
    ],
    pkpd: [
      "PK/PD turns concentration-time data into quantified pharmacology: non-compartmental analysis first, then compartmental models fitted and simulated against the data.",
      "Inspect is the REAL non-compartmental analysis — terminal-phase regression and steady-state metrics computed by the backend, not sketched by hand; model selection reads the backend's own catalog, never a client-side guess.",
      "Fitting runs the selected model through the analytic lanes, the ODE engine, and the custom compartmental card — with the parameter-sensitivity lane showing which parameters the fit actually constrains.",
      "Diagnostics add the DDI risk assessment and the NLME/popPK view over the fit, and the exposure/response figures export through the four-format stack.",
      "Limitation: compartmental fits are identification-limited — a model that fits your data is one hypothesis, and popPK conclusions need the samples and design to support them.",
    ],
    "molecular-dynamics": [
      "Molecular Dynamics Analysis examines existing simulation output — trajectories and their topologies — rather than running simulations; the distinction is the workflow's first honesty rule.",
      "Load brings the topology/trajectory pair in; Validate checks the pair is consistent before any analysis can mislead.",
      "Select Analysis picks the documented analyses — RMSD/RMSF, geometry, and the trajectory metrics — each executed on the backend with job-backed progress and cancellation.",
      "Inspect and Visualize read the results as the trajectory's own story; Export closes the loop with portable tables and figures.",
      "Limitation: every analysis inherits the simulation's force field and sampling — an analysis cannot rescue a trajectory that never sampled the state you care about.",
    ],
    "bacteriology-amr": [
      "Bacteriology & AMR organizes antimicrobial-resistance surveillance: the reference entities (organisms, isolates, antibiotics) first, the measurements (AST/MIC) second, and the interpretations built on documented breakpoint rules.",
      "Breakpoint Interpretation applies the standard rule sets to raw measurements — the step that turns a MIC value into S/I/R calls a laboratory can stand behind.",
      "Resistance classification (MDR/XDR/PDR), genomics, and epidemiology layer the surveillance view; Reports assemble the audit-ready outputs.",
      "The ML lane's state is whatever its module board honestly reports — the synthetic cohorts train a real leakage-controlled model, and nothing pretends to be fitted until it is.",
      "Limitation: breakpoint rules are standard-specific and revision-controlled — record which ruleset version interpreted every call, and re-interpret when the standard changes.",
    ],
    visualization: [
      "Visualization is the comparison workspace: it charts datasets and analysis results produced elsewhere in the toolkit — it owns no science of its own (the Phase-15 rule).",
      "Select a dataset or an analysis result, choose the visualization, map the variables, and generate — the same data can be read many ways without recomputing anything.",
      "Inspect and Compare are the workspace's purpose: side-by-side reads of results across runs, models, or experiments.",
      "Export carries the figures out in the documented formats with the data that drew them.",
      "Limitation: a comparison is only as aligned as its sources — differing splits, versions, or units must be stated by you, not inferred by the chart.",
    ],
  },
  /**
   * part27 Phase 6 (flight 6 — the App-shell chrome): the shell-level
   * surfaces the app renders AROUND the ten workspaces. The header
   * tagline (the brand wordmark above it stays the component literal —
   * machine data never translated, the r479 wordmark rule); the
   * shell-mounted job-completion toast lane (the template carries the
   * machine job id and the localized kind label through the
   * positional {0}/{1}); the floating resource monitor's own chrome —
   * its accessibility names, its two section titles, the health
   * tooltip pair, the fetching line, and the telemetry row/meter
   * labels (the VALUES stay machine: CPU/RAM/PID/GPU/1/5/15 keep
   * their Latin canonical forms inside the Persian prose too).
   */
  appShell: {
    tagline: "Offline computational pharmacy workbench",
    jobToast: "Job {0} {1}",
    jobCompleted: "completed",
    jobFailed: "failed",
    jobCancelled: "cancelled",
  },
  resourceMonitor: {
    panelAria: "Resource monitor",
    moveAria: "Move panel (drag or arrow keys)",
    resizeAria: "Resize panel (drag or arrow keys)",
    toggleAria: "Toggle detail",
    closeAria: "Close resource monitor",
    compactAria: "Compact summary",
    compactJobs: "Jobs",
    fetching: "fetching the first snapshot…",
    healthyTitle: "backend live",
    failingTitle: "snapshot failing",
    systemSection: "System — host",
    applicationSection: "Application — backend process",
    rows: {
      cpuCores: "CPU cores",
      cpuUtilization: "CPU utilization",
      loadAverage: "Load average (1/5/15)",
      memoryUsedTotal: "Memory used / total",
      memoryUsage: "Memory usage",
      memoryAvailable: "Memory available",
      swapUsedTotal: "Swap used / total",
      swapUsage: "Swap usage",
      diskUsedTotal: "Disk used / total",
      diskUsage: "Disk usage",
      diskFree: "Disk free",
      backend: "Backend",
      pid: "PID",
      processCpu: "Process CPU",
      memoryRss: "Memory (RSS)",
      threads: "Threads",
      jobsActive: "Jobs (active)",
      gpuMemory: "GPU memory",
      gpuTemp: "GPU temp",
      driver: "Driver",
      power: "Power",
    },
  },
  /**
   * part27 Phase 6 (flight 7 — the page chrome: the shell title/purpose
   * wiring + the boundary-notice lane) — the ten pages' own header
   * literals ride the live locale: the h1 title, the one-line purpose
   * under it, and the optional boundary notice, each keyed by the
   * STABLE workspace id. The English values are byte-identical to the
   * pages' WorkflowShell prop literals (the r483 extractor generated
   * them mechanically so transcription drift was impossible; the parity
   * twin re-proves it source-level, and the titles equal the workspace
   * registry labels); the Persian is a real translation under the
   * flight-1 rules (the canonical Latin tokens — PK/PD, AST/MIC,
   * EUCAST / CLSI / FDA, MDR/XDR/PDR, SMILES, CSV/TSV/Excel, GNN/MPNN,
   * D-MPNN, SELFIES, GAN, ADMET, DTI, Wilson 95% — stay Latin inside
   * the Persian prose).
   */
  pageChrome: {
    introduction: {
      title: "Introduction",
      purpose: "What PharmaML Studio is, the scientific areas it covers, and the offline local-backend architecture.",
      boundaryNotice: "Limitation: the scientific engines are research tools, not clinical or regulatory software — every result must be interpreted by a domain scientist before it informs any decision.",
    },
    datasets: {
      title: "Datasets",
      purpose: "Import → Inspect → Validate → Clean/Standardize/Select Columns → Descriptor/Fingerprint Generation → Split/Leakage Audit → Visualize → Export.",
      boundaryNotice: "Standardization follows documented cheminformatics rules — stereochemistry and tautomer choices can change descriptor values, so record the standardization settings with every export: cleaned outputs are only comparable when their cleaning configuration is.",
    },
    "machine-learning": {
      title: "Machine Learning",
      purpose: "Select Dataset → Target & Features → Preprocess → Configure Split/CV → Select Algorithm → Configure Hyperparameters → Train → Evaluate → Compare → Applicability Domain → Explainability & Uncertainty → Export — with the specialist modeling lanes (ADMET, DTI, repurposing, drug response, pharmacogenomics, multi-objective, workflow builder, semi-supervised, multi-response, experimental design) and the catalog annexes.",
      boundaryNotice: "Research modeling only — a fitted model is only as good as its split and its applicability domain: trust predictions inside the domain, treat extrapolation as a hypothesis rather than a result, and never use these outputs for clinical or regulatory decisions.",
    },
    "deep-learning": {
      title: "Deep Learning",
      purpose: "Select Dataset → Validate → Preprocess → Select Architecture → Configure Model → Configure Training → Train → Monitor → Evaluate → Visualize → Save Checkpoint / Export — with the representation annexes (GNN/MPNN, D-MPNN, Sequence CNN, the tabular autoencoder).",
      boundaryNotice: "Research modeling only — a deep model is only as good as its split and its domain: treat a small-molecule network's gains over tuned classical models as real only when the split and the domain say so, and never use these outputs for clinical or regulatory decisions.",
    },
    "generative-ai": {
      title: "Generative AI",
      purpose: "Select Generation Method → Define Starting Molecules → Configure Constraints/Objectives → Generate → Validate → Calculate Properties → Filter → Rank → Visualize → Export — with the generative annexes (SELFIES robustness, the feature-space GAN & diffusion lanes).",
      boundaryNotice: "Research hypothesis generation only — a generated molecule is a hypothesis with a synthesizability question mark: the workflow ranks candidates by the objectives you declared, it cannot promise that any of them can be made or will work, and never use these outputs for clinical or regulatory decisions.",
    },
    "molecular-docking": {
      title: "Molecular Docking",
      purpose: "Select Ligands → Prepare Ligands → Prepare Receptor → Define Binding Site/Grid → Configure Engine → Run Docking → Inspect Poses → Analyze Interactions → Visualize → Export.",
      boundaryNotice: "Research hypothesis ranking only — docking scores are engine-specific rankings, not binding free energies: compare poses within one engine's run, validate top hypotheses experimentally, and never use these outputs for clinical or regulatory decisions.",
    },
    pkpd: {
      title: "PK/PD",
      purpose: "Import Data → Inspect → Select Model → Configure Parameters → Fit/Simulate → Diagnostics → Exposure/Response Visualization → Export — every lane the REAL pharmacometrics backend.",
      boundaryNotice: "Research pharmacometrics — the computed exposures, fits and interaction estimates are research outputs, never clinical dosing or therapeutic guidance.",
    },
    "molecular-dynamics": {
      title: "Molecular Dynamics Analysis",
      purpose: "Load Topology/Trajectory → Validate → Select Analysis → Run Selected Analysis → Inspect → Visualize → Export. Trajectory analysis, distinct from simulation.",
      boundaryNotice: "Every analysis inherits the source simulation's force field and sampling — an analysis cannot rescue a trajectory that never sampled the state you care about: validate the topology/trajectory pair first, and never treat these outputs as clinical or regulatory evidence.",
    },
    "bacteriology-amr": {
      title: "Bacteriology & AMR",
      purpose: "Organisms → Isolates → Antibiotics → AST/MIC → versioned breakpoint interpretation (EUCAST / CLSI / FDA) → resistance phenotypes with MDR/XDR/PDR coverage → genomics adapters → antibiograms with Wilson 95% CIs → manifest exports.",
      boundaryNotice: "Research & laboratory data analysis only. Bacteriology & AMR is not a clinical diagnosis, treatment-selection or dosing system, and does not replace an accredited laboratory or an infectious-diseases specialist. Breakpoint tables ship as clearly-labelled synthetic demo rows until licensed verified data is imported.",
    },
    visualization: {
      title: "Visualization",
      purpose: "Select Dataset/Analysis Result → Choose Visualization → Variables → Generate → Inspect → Compare → Export.",
      boundaryNotice: "Limitation: a comparison is only as aligned as its sources — differing splits, versions, or units must be stated by you, not inferred by the chart.",
    },
  },
  /**
   * part27 Phase 6 (flight 8 — the system-ledger lane) — the
   * Introduction workspace's session-ledger cluster rides the live
   * locale: the Job Center (the live cross-workspace job ledger), the
   * audit-trail browser, and the startup-recovery notice. The English
   * values are byte-identical to the components' pre-flight literals
   * (the parity twin re-proves it source-level, with the JSX
   * `&rsquo;` entity normalized to the rendered apostrophe); every
   * VALUE stays machine — the job ids, the states, the operations, the
   * workspaces, the progress numbers, the timestamps, the event
   * types, the subject ids, the table names — so only the chrome
   * localizes. The intro splits A/route/B around the machine `GET
   * /api/v1/jobs` route so the <code> rendering survives; the
   * positional templates carry the machine values through untouched.
   */
  systemLedger: {
    jobCenter: {
      sectionAria: "Job Center",
      title: "The Job Center",
      introA: "The live cross-workspace job ledger — every managed job of the current session over ",
      introB: ", with the authoritative result and cancellation routes. This is the in-session operational view; the persisted history that survives restarts is the studio database card's own table below.",
      cardTitle: "The session ledger",
      reading: "Reading the ledger…",
      unavailable: "The ledger is unavailable.",
      countSingular: "{0} job in the current session.",
      countPlural: "{0} jobs in the current session.",
      refresh: "Refresh",
      progressWord: "progress",
      startedTemplate: " · started {0}",
      idTemplate: " · id {0}",
      fetchResultAria: "Fetch the result of {0}",
      result: "Result",
      hideResult: "Hide result",
      cancelAria: "Cancel {0}",
      cancelAction: "Cancel…",
      fetchingResult: "fetching the completed result…",
      empty: "No jobs this session yet — run a computation in any workspace and it lands here.",
      cancelTitle: "Cancel {0} ({1})?",
      cancelBody: "The job's cooperative cancellation is requested through POST /api/v1/jobs/{0}/cancel — a running computation stops at its next checkpoint. Completed jobs and the persisted history stay untouched.",
      keepRunning: "Keep it running",
      cancelling: "Cancelling…",
      confirmCancel: "Confirm cancel",
      acknowledged: "Cancellation acknowledged for {0} ({1}).",
      alreadyGone: "{0} ({1}) was already gone (404) — ledger refreshed.",
    },
    auditTrail: {
      cardAria: "Audit trail",
      title: "The audit trail",
      description: "The append-only ledger's own read lane — every download, every digest mismatch the client reports, and every lifecycle action, newest first. Read-only by construction: there is no edit or delete lane to call.",
      refresh: "Refresh",
      subjectType: "Subject type",
      filterSubjectTypeAria: "Filter by subject type",
      any: "any",
      subjectId: "Subject id",
      filterSubjectIdAria: "Filter by subject id",
      eventType: "Event type",
      filterEventTypeAria: "Filter by event type",
      limit: "Limit",
      tailBoundAria: "The tail bound",
      empty: "No audit events matched — the ledger records downloads, reported digest mismatches and lifecycle actions (soft delete / restore / purge) as they happen.",
      tableAria: "Audit events ({0})",
      colWhen: "When",
      colEvent: "Event",
      colSubject: "Subject",
      colDetail: "Detail",
      loading: "Reading the audit tail…",
      ringNote: "The in-memory ring keeps the newest 500 rows (an audit ring, not a ledger with legal-retention guarantees); the durable mode additionally writes every row to the local database — this table renders the route's own answer either way.",
    },
    startupRecovery: {
      recoveredTemplate: "last session recovered: {0}",
      droppedSingular: "{0} persisted row honestly dropped (version drift or corruption — reported, never silently skipped)",
      droppedPlural: "{0} persisted rows honestly dropped (version drift or corruption — reported, never silently skipped)",
      fullReport: "the full recovery report",
    },
  },
  /**
   * part27 Phase 6 (flight 9 — the capability-census lane) — the
   * Introduction workspace's live capability census card (the
   * by-status summary, the honest-exceptions table, the r426 detail
   * drill-down) rides the live locale. The English values are
   * byte-identical to the card's pre-flight literals (the JSX
   * `&rsquo;`/`&amp;`/`&#123;`/`&#125;` entities normalized to their
   * rendered characters — the parity twin re-proves it source-level);
   * every VALUE stays machine — the totals, the status names, the
   * card counts, the capability ids, the names, the workspaces, the
   * test files, the optional deps, the backend modules, the public
   * API symbols, the engines — so only the chrome localizes. The
   * `GET /api/v1/capabilities/{capability_id}` route stays Latin
   * inside the Persian prose; the positional templates carry the
   * machine counts through untouched.
   */
  capabilityCensus: {
    cardAria: "Live capability census",
    title: "Live capability census",
    description: "What the backend actually ships, read from the live registry — the page's directory above is the curated view; this card is the honest count underneath it.",
    refresh: "Refresh",
    totalTemplate: "{0} capabilities",
    exceptionsAllIntegrated: "every row is integrated",
    exceptionsSingular: "the {0} row not integrated (the honest exceptions)",
    exceptionsPlural: "the {0} rows not integrated (the honest exceptions)",
    colStatus: "Status",
    colCapability: "Capability",
    colTests: "Tests & optional deps",
    noTestReferences: "no test references",
    rowOptionalPrefix: "optional: ",
    detailTitle: "Inspect one capability (the detail lane)",
    detailRouteNote: "GET /api/v1/capabilities/{capability_id} — the FULL registry record for one id: the backend module, the public API surface and the engines, fields the census summary above omits.",
    detailLabel: "The capability id to inspect",
    detailPlaceholder: "e.g. ml.scaffold-split",
    detailEmptyId: "name a capability_id first (the census rows above carry them)",
    detailReading: "Reading…",
    detailAction: "Read the detail lane",
    backendWord: "backend",
    publicApiPrefix: "public API: ",
    enginesPrefix: "engines: ",
    testsPrefix: "tests: ",
    optionalDepsPrefix: "optional deps: ",
    reading: "Reading the registry…",
  },
  /**
   * part27 Phase 6 (flight 10 — the design-directions lane) — the
   * Introduction workspace's design-directions evidence card rides the
   * live locale. The English values are byte-identical to the card's
   * pre-flight literals; every VALUE stays machine — the canvas's own
   * extracted evidence (the direction card numbers/names, the state
   * lines, the font stacks, the descriptions, the assessments, the
   * swatch hexes and labels, the "Why Mineral wins" rationale lines,
   * the three numbered principles, the plot-contract lines, the
   * status-role names) renders verbatim from the canvasTokens
   * registry, never re-worded and never translated — so only the
   * surrounding chrome (the headings, the descriptions, the notes,
   * the palette-row labels, the arias, the documentation-only
   * notice) localizes. The machine tokens (01/MINERAL, chart/*,
   * status/*, fg/bg) stay Latin inside the Persian prose.
   */
  designDirections: {
    sectionAria: "Design directions",
    title: "The design canvas: three directions, one scientific foundation",
    description: "The authoritative design source (the 19.9 MB vector canvas) documents exactly three direction variants and their evidence. 01/MINERAL was selected — it is the theme this app ships (light and dark); the two alternatives are recorded here as documentation, never as invented themes.",
    selectedAria: "selected direction",
    swatchesAria: "direction swatches",
    documentationOnly: "Documentation only — the canvas gives this direction a card and swatches, not a full token set. It is not offered as an app theme (that would invent tokens the canvas never documented).",
    whyTitle: "Why Mineral wins",
    palettesTitle: "The data palettes (chart/* primitives)",
    palettesNote: "Seven colors per surface, separate from the action teal; the dark set is its own brightened palette, not a reuse.",
    lightLabel: "Light",
    darkLabel: "Dark",
    statusTitle: "The semantic state colors (status/* roles)",
    statusNote: "Distinct from the data palettes — states never borrow chart colors and vice versa.",
    lightFgBg: "light fg/bg",
    darkFgBg: "dark fg/bg",
    plotTitle: "The scientific plot contract",
  },
  /**
   * part27 Phase 6 (flight 11 — the database-preferences lane) — the
   * Introduction workspace's durable user-preference manager rides the
   * live locale. The English values are byte-identical to the card's
   * pre-flight literals (the JSX `&rsquo;`/`&#123;`/`&#125;` entities
   * normalized to their rendered characters, the curly quotes kept
   * verbatim); every VALUE stays machine — the preference keys, the
   * JSON values, the updated_at timestamps, the route tokens
   * (PUT /api/v1/database/preferences/{key}) — so only the chrome
   * localizes. The positional templates carry the machine keys and
   * values through untouched; the refusal errors ride the LIVE locale
   * through the strings-dep closures.
   */
  databasePreferences: {
    sectionAria: "Studio preferences",
    title: "The durable preference store",
    description: "The backend's own user-preference key/value store over the local SQLite database — one JSON value per key, persisted with everything else in the backup bundles. The app's session settings (theme, density) are a different surface — the settings panel's localStorage store — neither pretends to be the other.",
    cardTitle: "The stored preferences",
    reading: "Reading the store…",
    unavailable: "The store is unavailable for this instance.",
    countSingular: "{0} preference in the durable store.",
    countPlural: "{0} preferences in the durable store.",
    refresh: "Refresh",
    updatedPrefix: "updated ",
    verifyAriaTemplate: "Verify the stored value of {0} through the single-key read lane",
    verifyReading: "Reading…",
    verify: "Verify",
    deleteAriaTemplate: "Delete preference {0}",
    delete: "Delete",
    empty: "The durable store is empty — save a preference below and it lands here (and in every backup bundle).",
    verifiedTemplate: "verified — the durable read-back for \"{0}\" matches the listed value",
    changedTemplate: "CHANGED since the list was read — \"{0}\" now holds {1} (the list showed {2}); refresh to reconcile",
    goneTemplate: "\"{0}\" was already gone (404) — the list refreshed.",
    writeTitle: "Write one preference",
    writeNote: "PUT /api/v1/database/preferences/{key} — an existing key is replaced, a new key is created. The value is validated as strict JSON before the request leaves this page.",
    keyLabel: "The preference key",
    keyPlaceholder: "the key (1–128 characters)",
    valueLabel: "The preference value (strict JSON)",
    valuePlaceholder: "the value (strict JSON — e.g. {\"units\": \"mg/L\"} or true)",
    saving: "Saving…",
    save: "Save",
    deleteConfirmTitle: "Delete the preference “{0}”?",
    deleteConfirmMetaTemplate: "value {0} · updated {1}",
    deleteConfirmBody: "This removes exactly this one row from the durable store. Every other preference, every dataset, model and job stays untouched — and the next backup bundle simply no longer carries this key.",
    keepIt: "Keep it",
    deleting: "Deleting…",
    deletePreference: "Delete preference",
    keyBoundError: "the preference key must be 1–128 characters (the backend's own bound)",
    valueJsonError: "the preference value must be strict JSON (a number, string, boolean, array or object)",
    savedTemplate: "Saved the preference \"{0}\".",
    deletedTemplate: "Deleted the preference \"{0}\".",
    ephemeralNote: "Non-durable instance — the preference store is unavailable (the shipped host always runs durable).",
  },
  /**
   * part27 Phase 6 (flight 12 — the diagnostics lane) — the
   * Introduction workspace's §15.5 diagnostics/recovery card rides
   * the live locale: the LAST Introduction page-body surface. The
   * English values are byte-identical to the card's pre-flight
   * literals (the JSX `&amp;` entity normalized to the rendered
   * `&`); every VALUE stays machine — the dependency names, the
   * versions, the probe expressions, the tier tokens, the byte
   * figures with their GB/kB units, the integrity tokens, the
   * reasons, the crash rows (the job ids, the operations, the
   * workspaces, the raw errors, the timestamps), the log level and
   * the handler kinds, the recovery state tokens — so only the
   * chrome localizes. The §15.5 guarantee quote stays VERBATIM in
   * both locales (the requirements' own English sentence, quoted as
   * the spec wrote it — the honest-evidence rule the
   * design-directions lane set: localizing a direct quote would
   * fabricate words the spec never said); the positional templates
   * carry the machine counts and errors through, and the cleanup
   * note renders from the LIVE dictionary at render time (the count
   * held in state, never a locale-frozen closure snapshot — the
   * r485/r487 lesson applied from the start).
   */
  diagnostics: {
    title: "System Diagnostics & Recovery",
    description: "The §15.5 surface: dependency and scientific-tool availability, storage health, crash diagnostics, logs, recoverable job state — and the safe cache cleanup.",
    refresh: "Refresh",
    refreshAria: "Refresh the diagnostics snapshot",
    backendWord: "backend",
    loading: "Loading the diagnostics snapshot…",
    failedPrefix: "Diagnostics failed:",
    toolsTitle: "Scientific tools",
    functionalProbesPrefix: "Functional probes: ",
    toolAbsent: "absent",
    storageTitle: "Storage health",
    diskFreeLabel: "disk free",
    databaseLabel: "database",
    vaultLabel: "vault",
    ephemeralPrefix: "Ephemeral session — ",
    dependencyTableTemplate: "The dependency availability table ({0} probes)",
    unavailableTemplate: "unavailable ({0})",
    crashTitle: "Crash diagnostics",
    noFailedTemplate: "No failed jobs recorded ({0}).",
    logsTitle: "Logs (configuration)",
    levelLabel: "level",
    handlersLabel: "handlers",
    handlersNone: "none configured",
    recoveryTitle: "Recoverable job state",
    persistedLabel: "persisted",
    inSessionLabel: "in-session",
    recoveryNone: "none",
    recoveryIdle: "idle",
    cleanupButton: "Clear derived cache",
    cleanupAria: "Clear the derived cache (user data preserved)",
    cleanupNoteSingular: "Cleared {0} cached sample stat — user data preserved.",
    cleanupNotePlural: "Cleared {0} cached sample stats — user data preserved.",
    cleanupGuarantee: "§15.5: \"Do not delete user data during diagnostic or cleanup operations.\" The cleared list is the complete inventory of the backend's derived caches — datasets, models, priors, artifacts, preferences, the job history, and the run lineage are preserved.",
  },
  /**
   * part27 Phase 6 (flight 13 — the Datasets page-body's Import
   * stage lane, the FIRST of the nine workflow pages' bodies): the
   * Datasets workspace's Import stage plus the page's shared
   * upload-flow machinery rides the live locale — the §11.1
   * orientation prose (the overviewExtra's caller-owned statement),
   * the upload card (the file label, the target/task labels and
   * placeholders, the upload button and busy state, the engine
   * parse note), and the three shared subcomponents every later
   * Datasets lane reuses: ErrorBanner's prefix, JobRunCard's chrome
   * (Tracking / Cancel / the progress template / the queued
   * fallback), and PreviewTable's footer note. The English values
   * are byte-identical to the page's pre-flight literals (the JSX
   * `&apos;` entity normalized to the rendered apostrophe — the
   * frozen anchors in the twin); every VALUE stays machine — the
   * accept-suffix list, the job states, the operations, the progress
   * numbers, the backend stage words, the column names, the dtypes,
   * the cells, the row counts — so only the chrome localizes. The
   * canonical engine tokens (load_dataset, sdf_to_table,
   * smi_to_csv, CSV / TSV / TXT / XLSX / SDF / MOL / SMI) stay
   * Latin inside the Persian prose; the positional templates carry
   * the machine counts and percentages through untouched.
   */
  datasetsImport: {
    orientation: "The complete sequential workflow — import, inspect, validate, clean, select columns, generate descriptors and fingerprints, split with a leakage audit, visualize, and export — every step runs the real Python backend through the local API.",
    fileLabel: "CSV / TSV / TXT / XLSX / SDF / MOL / SMI file",
    targetLabel: "Target column",
    targetPlaceholder: "auto-detect",
    taskLabel: "Task override",
    taskPlaceholder: "inferred",
    uploadButton: "Upload",
    uploading: "Uploading…",
    parseNote: "The upload parses through the backend's own load_dataset engine (target auto-detection, task inference, non-numeric column policy) as a managed background job. Molecule files (.sdf / .sdf.gz / .mol / .smi) convert through the REAL sdf_to_table / smi_to_csv engines first — the canonical SMILES column plus every SD property as typed columns, unparseable records counted, never silently dropped — then take the same registration path as any table.",
    resultLabelUpload: "the registered dataset view",
    trackingJob: "Tracking job…",
    cancelJob: "Cancel",
    progressTemplate: "{0}% · {1}",
    queuedStage: "queued",
    requestFailedPrefix: "Request failed:",
    previewNoteTemplate: "{0} of {1} rows shown — the backend keeps the authoritative frame; workflows reference the dataset ID.",
  },
  /**
   * part27 Phase 6 (flight 14 — the Datasets page-body's
   * Inspect/registry lane): the Inspect stage rides the live locale —
   * the registry table's chrome (the bulk sr-only header, the seven
   * column headers), the row action labels (the select / delete
   * aria-label templates), the empty-registry lane, the honest
   * deletion notices (rendered from the MACHINE payload state at
   * render time — the r488 lesson), the two-step delete gate (the
   * name-carrying title, the six-slot metadata line, the scope note,
   * the Cancel / busy / confirm chrome), the trash view (the counted
   * title, the restorable description, the two mode buttons, the
   * trash table's headers), and the selected card (the five-slot
   * profile line, the loader/categorical badges, the preview-limit
   * label). The English values are byte-identical to the page's
   * pre-flight literals (the frozen anchors in the twin); every VALUE
   * stays machine — the dataset names, the ids, the row/column
   * counts, the created timestamps, the backend's target/task
   * vocabulary, the 404 token — so only the chrome localizes.
   */
  datasetsInspect: {
    bulkHeaderSrOnly: "Select for bulk actions",
    bulkHeaderChip: "Bulk",
    headerName: "Name",
    headerRows: "Rows",
    headerColumns: "Columns",
    headerTarget: "Target",
    headerTask: "Task",
    headerCreated: "Created",
    headerActions: "Actions",
    rowSelectTemplate: "Select {0} for bulk actions",
    rowDeleteTemplate: "Delete dataset {0}",
    deleteButton: "Delete",
    emptyRegistry: "No datasets registered yet — import one above.",
    deletedNoticeTemplate: "Deleted \"{0}\" from the registry.",
    alreadyGoneNoticeTemplate: "\"{0}\" was already gone (404) — registry refreshed.",
    deleteCardTitleTemplate: "Delete dataset “{0}”?",
    deleteCardMetaTemplate: "{0} rows × {1} columns · target {2} · task {3} · created {4} · id {5}",
    deleteCardBodyTemplate: "This evicts the session record and its persisted copy (dataset_id {0}). Exports and artifacts already generated from it stay in the artifact registry — this action never touches another record. A running job that already captured the frame is unaffected.",
    noTarget: "none",
    inferredTask: "inferred",
    deleteCardCancel: "Cancel",
    deleteCardBusy: "Deleting…",
    deleteCardConfirm: "Delete dataset",
    trashTitleTemplate: "Trash — {0} {1}",
    trashCountNoun: "dataset",
    trashDescription: "Bulk-deleted datasets stay here, restorable, invisible to every calculation until restored. The permanent purge (the second confirmation) removes them and their own source bytes forever — models, runs and artifacts are never touched by either action.",
    trashEmpty: "the trash is empty — bulk-deleted datasets appear here with their restore and purge actions.",
    restoreModeButton: "Restore mode",
    purgeModeButton: "Permanently-delete mode",
    trashCaptionSrOnly: "The trashed datasets (restorable)",
    trashBulkHeaderSrOnly: "Select for trash actions",
    trashHeaderDeleted: "Deleted",
    trashRowSelectTemplate: "Select trashed dataset {0}",
    selectedMetaTemplate: "{0} rows × {1} columns · {2} numeric features · target {3} · task {4}",
    droppedBadgeTemplate: "{0} dropped by the loader",
    categoricalBadgeTemplate: "{0} categorical",
    rowsPerPageLabel: "rows",
  },
  /**
   * part27 Phase 6 (flight 14 — the registry lane's shared bulk
   * machinery): the BulkActionBar component (the Datasets page's
   * registry + trash views AND the runs lineage's bulk lanes) rides
   * the live locale through this branch. The bar counts rows by a
   * caller-declared ``rowKind`` — the noun slot comes from ``nouns``
   * keyed by that kind, pluralized per locale by ``countedNoun`` (en
   * morphology appends the suffix; the fa numeral takes the singular
   * noun). The English values are byte-identical to the component's
   * pre-flight literals (including the pre-flight purge body's
   * ``the trashed {noun}`` composition); every VALUE stays machine —
   * the counts, the action tokens (delete / restore / purge), the
   * per-ID outcome tokens, the id column — so only the chrome
   * localizes.
   */
  bulkBar: {
    noneSelectedTemplate: "No {0} selected",
    selectedCountTemplate: "{0} of {1} {2} selected",
    selectAllButtonTemplate: "Select all ({0})",
    selectAllAriaTemplate: "Select all {0} filtered {1}",
    clearButton: "Clear",
    deleteLabelTemplate: "Delete {0} {1} (to trash)",
    restoreLabelTemplate: "Restore {0} {1}",
    purgeLabelTemplate: "Permanently delete {0} {1}",
    busyTemplate: "the bulk {0} is running…",
    deleteConfirmTemplate: "Move {0} {1} to the trash? Nothing is permanently deleted — the trash keeps them restorable, and nothing else is touched (models, runs, artifacts and source files survive; they keep their references).",
    moveToTrashButton: "Move to trash",
    cancelButton: "Cancel",
    purgeConfirmTitleTemplate: "Permanently delete {0} {1}?",
    purgeConfirmBodyTemplate: "This is the SECOND confirmation: the permanent purge removes the trashed {0} and their own source bytes forever. Models, runs and artifacts are never deleted by this action — only the {1} themselves and their own payloads.",
    purgeAck: "I understand this cannot be undone (the restore lane is gone after the purge).",
    purgeConfirmButton: "Permanently delete",
    resultsTitleTemplate: "Bulk {0} — the per-ID outcomes",
    dismissButton: "Dismiss",
    dismissAria: "Dismiss the results summary",
    duplicatesTemplate: " · duplicates collapsed: {0}",
    deleteDialogAria: "Confirm the bulk delete",
    purgeDialogAria: "Confirm the permanent purge",
    nouns: {
      dataset: "dataset",
      trashedDataset: "trashed dataset",
      analysisResult: "analysis result",
      trashedAnalysisResult: "trashed analysis result",
    },
  },
  /**
   * part27 Phase 6 (flight 15 — the ML page-body's Select Dataset
   * lane, the SECOND workspace of the two-workspaces directive): the
   * Machine Learning workspace's own orientation prose (the §6.2
   * honesty pair riding the overviewExtra) plus the stage's
   * ML-specific prose — the empty-registry pointer (its own sentence,
   * distinct from the Datasets page's own empty lane) and the
   * selected card's §17.1 control-plane note. The registry table's
   * six column headers and the selected card's five-slot profile line
   * are the DATASET REGISTRY's own vocabulary — the same literals the
   * Datasets Inspect stage renders — so the ML page reads them from
   * the shared ``datasetsInspect`` branch (the r490 shared-branch
   * precedent extended to the registry chrome the Datasets/ML/DL
   * pages all render). The English values are byte-identical to the
   * page's pre-flight literals (the frozen anchors in the twin);
   * every VALUE stays machine — the dataset names, the ids, the
   * row/column counts, the feature counts, the timestamps, the
   * backend's target/task vocabulary, the §17.1 token — so only the
   * chrome localizes.
   */
  mlSelectDataset: {
    orientationWorkflow: "The complete sequential workflow — select dataset, target and features, preprocess, configure split/CV, algorithm, hyperparameters, train, evaluate, compare, applicability domain, semi-supervised learning, explainability, export — every step runs the real Python backend through the local API.",
    orientationHonesty: "State, honestly: the train and semi-supervised lanes run as managed background jobs with the authoritative REST result relay; the predict lane runs sync over the registered dataset's own feature matrix (its evaluation block now plots through the interactive Plotly lanes — the parity scatter with per-click sample metadata, the confusion heatmap, the AD query-distance view, the mean-|SHAP| bar); the applicability-domain stage assembles x_test through the bounded column bridge; the explainability stage runs the real shap_summary engine sync over a bounded sample (job mode available) and refuses non-tree estimators honestly. No feature on this page is a claim that was not executed.",
    emptyRegistry: "No datasets registered yet — import one in the Datasets workspace.",
    controlPlaneNote: "The registered dataset's own view — the training, prediction and applicability-domain lanes below all reference this dataset_id; the authoritative frame stays server-side (§17.1's control-plane rule).",
  },
  /**
   * part27 Phase 6 (flight 16 — the ML page-body's Target & Features
   * lane, the first workspace of the standing two-workspaces directive
   * continuing): the stage's own prose rides the live locale through
   * this branch — the empty-state pointer, the three read-only chip
   * templates (target / task / the numeric-features count) with their
   * fallback values, the feature-chips section title, the
   * FeatureChips component's own chrome (the none fallback, the
   * +N-more overflow template), and the loader-policy note. The
   * chips' VALUE slots stay machine — the backend's target/task
   * vocabulary, the n_features count, the feature column names — so
   * only the chrome localizes. The English values are byte-identical
   * to the page's pre-flight literals (the JSX &apos; entity
   * normalized to the rendered apostrophe — the frozen anchors in the
   * twin); the Persian is a real translation under the flight-1
   * rules (the JSON token stays Latin inside the Persian prose).
   */
  mlTargetFeatures: {
    emptyState: "Select a dataset above to see its target and feature columns.",
    targetChipTemplate: "target: {0}",
    targetFallback: "none (auto-detected)",
    taskChipTemplate: "task: {0}",
    taskFallback: "inferred",
    numericFeaturesTemplate: "{0} numeric features",
    featureChipsTitle: "Feature columns (the training matrix)",
    chipsNone: "none",
    chipsMoreTemplate: "+{0} more",
    loaderPolicyNote: "The target and feature columns come from the registered dataset's own loader policy (target auto-detection, task inference, non-numeric column dropping) — this frame does not re-derive or override them; the matrix itself never crosses the JSON boundary.",
  },
  /**
   * part27 Phase 6 (flight 17 — the DL page-body's Select Dataset
   * lane, the second workspace of the standing two-workspaces
   * directive opening): the Deep Learning workspace's own orientation
   * prose — the §6.2 honesty pair (the complete-sequential-workflow
   * paragraph and the "State, honestly:" statement) — plus the
   * stage's DL-specific prose (the empty-registry pointer, its own
   * sentence under the mlSelectDataset precedent) rides the live
   * locale through this branch. The registry table's chrome rides the
   * SHARED ``datasetsInspect`` branch (the r491 shared-branch
   * precedent extended to the DL page's own registry — the same six
   * column headers the Datasets/ML registries render, read cross-page
   * so the registry chrome can never fork between the pages). Every
   * VALUE stays machine — the dataset names, the ids, the row/column
   * counts, the timestamps, the backend's target/task vocabulary, the
   * em-dash fallbacks — so only the chrome localizes. The English
   * values are byte-identical to the page's pre-flight literals (the
   * JSX &apos; entity normalized to the rendered apostrophe — the
   * frozen anchors in the twin); the Persian is a real translation
   * under the flight-1 rules (the machine tokens — training.metrics,
   * /api/v1/ml/predict, joblib, torch, Python, API — stay Latin
   * inside the Persian prose).
   */
  dlSelectDataset: {
    orientationWorkflow: "The complete sequential workflow — select dataset, validate, preprocess, select the torch architecture, configure the model and the training, train, monitor the live loss and validation curves, evaluate, inspect predictions, visualize, save the checkpoint, export — every step runs the real Python backend through the local API.",
    orientationHonesty: "State, honestly: the train lane runs as a managed background job whose REAL per-epoch `training.metrics` telemetry drives the Monitor stage; predictions ride the SINGLE session prediction path `/api/v1/ml/predict` (a DL-trained model registers in the same model store — never a second path); the checkpoint is the estimator's own joblib bundle with the full provenance metadata sidecar. The DL train route carries no preprocess toggle and no CV scores — both stated plainly in their own stages below. No feature on this page is a claim that was not executed.",
    emptyRegistry: "No datasets registered yet — import one in the Datasets workspace.",
  },
  /**
   * part27 Phase 6 (flight 18 — the DL page-body's Validate lane, the
   * FIRST workspace of the standing two-workspaces directive
   * continuing) — the stage's own prose rides the live locale through
   * this branch: the empty-state pointer, the shape/dropped/
   * categorical chip templates, the task-mismatch warning, and the
   * loader-policy note. The target/task/numeric-features chips ride
   * the SHARED ``mlTargetFeatures`` branch (the r492 lane's own
   * vocabulary, read cross-page so the chip chrome can never fork
   * between the ML/DL pages). Every VALUE stays machine — the shapes,
   * the counts, the backend's target/task vocabulary — so only the
   * chrome localizes. The English values are byte-identical to the
   * page's pre-flight literals (the JSX &apos; entity normalized to
   * the rendered apostrophe — the frozen anchors in the twin); the
   * Persian is a real translation under the flight-1 rules (the
   * machine tokens — torch, classification / regression, 422, JSON,
   * §17.1 — stay Latin inside the Persian prose).
   */
  dlValidate: {
    emptyState: "Select a dataset above to see its validation view.",
    shapeTemplate: "{0} rows × {1} columns",
    droppedChipTemplate: "{0} dropped",
    categoricalChipTemplate: "{0} categorical",
    taskMismatch: "The dataset's task is not one of the two the torch families serve (classification / regression) — the DL train route would refuse it with its own 422; no network below is selectable until a suited dataset is.",
    loaderPolicy: "The validation view comes from the registered dataset's own loader policy — target auto-detection, task inference, non-numeric column dropping — this frame does not re-derive or override any of it; the training matrix itself never crosses the JSON boundary (§17.1's control-plane rule).",
  },
  /**
   * part27 Phase 6 (flight 19 — the ML page-body's Preprocess lane,
   * the SECOND workspace of the standing two-workspaces directive
   * continuing) — the stage's own prose rides the live locale through
   * this branch: the preprocess toggle's label and the policy note.
   * The English values are byte-identical to the page's pre-flight
   * literals (the JSX &apos; entity normalized to the rendered
   * apostrophe — the frozen anchors in the twin); the Persian is a
   * real translation under the flight-1 rules (the machine tokens —
   * preprocess, train_model — stay Latin inside the Persian prose,
   * and the toggle's VALUE stays machine).
   */
  mlPreprocess: {
    checkboxLabel: "preprocess (imputation + standardization inside the fitted pipeline)",
    policyNote: "On, the train engine wraps the estimator in its own preprocessing pipeline (missing-value imputation and scaling fitted on the training folds only); off, the raw numeric feature matrix goes straight to the estimator — the backend's own train_model policy either way.",
  },
  /**
   * part27 Phase 6 (flight 20 — the DL page-body's Preprocess lane, the
   * Deep Learning workspace continuing, the four-rounds firing opening)
   * — the stage's own prose rides the live locale through this branch:
   * the empty-state pointer and the no-toggle honesty note (the
   * per-feature standardisation policy, with the {0} slot carrying the
   * machine column count). The English values are byte-identical to
   * the page's pre-flight literals (the JSX &apos; entity normalized
   * to the rendered apostrophe — the frozen anchors in the twin); the
   * Persian is a real translation under the flight-1 rules (the
   * machine tokens — POST /api/v1/dl/train, fit, torch — stay Latin
   * inside the Persian prose, and the column-count VALUE stays
   * machine).
   */
  dlPreprocess: {
    emptyState: "Select a dataset above — its numeric feature matrix is what the network trains on.",
    policyNoteTemplate: "There is no preprocess toggle on this lane — that is the backend's own design, stated honestly: the DL train route (`POST /api/v1/dl/train`) passes the dataset's numeric feature matrix straight to the torch estimator, whose own `fit` standardises per-feature on the training rows only (and regression targets too), so the validation split never leaks into the scaling — the estimator's internal policy, not a page-side pretence. Non-numeric columns were already dropped by the loader (stage 2's count); the matrix the network sees is the {0}-column numeric frame.",
  },
  /**
   * part27 Phase 6 (flight 21 — the ML page-body's Split/CV configure
   * lane, the Machine Learning workspace continuing, the second round
   * of the four-rounds firing) — the stage's own prose rides the live
   * locale through this branch: the SuggestedValueInput labels and
   * their one-line scientific explanations (CV folds, Random seed,
   * Held-out size), the tune toggle's label, the n_jobs policy note,
   * the split-strategy selector's label and its none-option display,
   * the conditional SMILES/group column labels with their placeholder
   * options, the group-required note, and the closing policy note.
   * The machine tokens (n_jobs, cv_mean, cv_std, TrainRequest,
   * ml/splits, Bemis–Murcko, the strategy vocabulary) stay Latin
   * inside the Persian prose; the strategy option NAMES and the
   * n_jobs field label are backend vocabulary and stay machine
   * (page-local, never dictionary chrome). Every VALUE — the folds
   * count, the seed, the test fraction, the strategy id — stays
   * machine. The English values are byte-identical to the page's
   * pre-flight literals (the frozen anchors in the twin).
   */
  mlSplitCV: {
    cvFoldsLabel: "CV folds",
    cvFoldsExplanation: "K-fold cross-validation refits the estimator k times and averages the held-out fold scores — cv_mean and cv_std estimate generalization.",
    tuneLabel: "tune (hyperparameter search)",
    nJobsNote: "n_jobs: parallel workers for training. 1 (safe default) trains sequentially — each model also runs its own internal workers at the same count, and BLAS threads are budgeted so layers never oversubscribe the machine. -1 requests all cores; a memory-aware guard may reduce it (reported in the result), never your data, folds, or search space.",
    randomSeedLabel: "Random seed",
    randomSeedExplanation: "The RNG seed for the split and the estimator; fixing it makes the run reproducible.",
    splitStrategyLabel: "split strategy",
    strategyNone: "none (train on the full frame)",
    smilesColumnLabel: "SMILES column",
    smilesAutoDetect: "auto-detect",
    groupColumnLabel: "group column",
    groupColumnSelect: "select…",
    heldOutSizeLabel: "Held-out size",
    heldOutSizeExplanation: "The held-out fraction used once for the final unbiased estimate.",
    groupColumnRequiredNote: "The group strategy needs an explicit group column — group labels are never guessed.",
    policyNote: "The cv folds (2-10), the hyperparameter search toggle, the worker count (-1 = all cores, the backend passes it through verbatim) and the seed feed the TrainRequest body verbatim — the split itself is the backend's own cross-validation structure over the registered frame. A split strategy beyond \"none\" additionally carves a strategy-aware held-out side BEFORE the fit (the same ml/splits engine the Datasets workspace's split stage rides): scaffold holds Bemis–Murcko families whole, group holds labeled cohorts whole, kennard_stone spreads the feature space, and temporal cuts in given order — the carve, its sides and its group census ride the train answer and the run record.",
  },
  /**
   * part27 Phase 6 (flight 22 — the DL page-body's Select Architecture
   * lane, the Deep Learning workspace continuing, the third round of
   * the four-rounds firing) — the stage's own prose rides the live
   * locale through this branch: the catalog table's six column
   * headers, the GPU cell's template and its not-stated fallback, the
   * selected-row marker, the task-mismatch cell with its tooltip
   * template, the two empty-catalog rows, the table note, the
   * selected-entry card's description/GPU/signature templates with
   * their fallbacks. Every VALUE stays machine — the network/class/
   * task/engine/defaults vocabulary, the GPU classification and
   * device parameter, the catalog notes, the hyperparameter key
   * vocabulary — so only the chrome localizes. The English values are
   * byte-identical to the page's pre-flight literals (the JSX
   * &apos; entity normalized to the rendered apostrophe — the frozen
   * anchors in the twin); the Persian is a real translation under the
   * flight-1 rules (the machine tokens — GPU, torch, 422 — stay Latin
   * inside the Persian prose).
   */
  dlArchitecture: {
    headerNetwork: "Network",
    headerClass: "Class",
    headerTask: "Task",
    headerEngine: "Engine",
    headerSignatureDefaults: "Signature defaults",
    headerGpu: "GPU",
    gpuCellTemplate: "GPU: {0} — {1}",
    gpuNotStated: "GPU: not stated by this catalog",
    selectedMarker: "selected",
    mismatchCell: "task mismatch — the backend's 422",
    mismatchTitleTemplate: "network {0} is a {1} family but the dataset is {2}",
    catalogFailedRow: "the catalog request failed above",
    catalogEmptyRow: "the torch catalog carried no entries",
    tableNote: "The four tabular torch families from the backend's live catalog — the defaults column is read off the class signatures server-side (one source of truth, never re-declared here). A network whose task differs from the selected dataset's stays disabled with the backend's own refusal reason.",
    cardDescriptionTemplate: "{0} · engine {1} · {2}",
    gpuSupportTemplate: "GPU support: {0} — the {1} request parameter. {2}",
    gpuSupportNotStated: "GPU support: this catalog entry states no GPU classification.",
    signatureNoteTemplate: "The full signature defaults — Configure Model and Configure Training below start from these; only the overrides the page sends ride the request (the unknown key is the backend's honest 422, the vocabulary is {0}).",
  },
  /**
   * part27 Phase 6 (flight 23 — the ML page-body's Select Algorithm
   * lane, the Machine Learning workspace continuing, the fourth round
   * of the four-rounds firing closing) — the stage's own prose rides
   * the live locale through this branch: the empty-state pointer (no
   * suited dataset), the task-filter line with its busy suffix, the
   * catalog table's four column headers, the availability cell's
   * vocabulary with the requires template, the empty-catalog row, and
   * the one-source-of-truth table note. Every VALUE stays machine —
   * the entry names, the task vocabulary, the availability, the
   * requires dependency names, the notes, the MEASURED compute note
   * (the host's own report, rendered verbatim, never localized) — so
   * only the chrome localizes. The English values are byte-identical
   * to the page's pre-flight literals (the JSX &apos; entity
   * normalized to the rendered apostrophe — the frozen anchors in
   * the twin); the Persian is a real translation under the flight-1
   * rules (the machine tokens — classification / regression,
   * list_models — stay Latin inside the Persian prose).
   */
  mlAlgorithm: {
    emptyState: "Select a dataset whose task is one of the registry's two (classification / regression) — the catalog filter syncs with the dataset's own task.",
    taskFilterTemplate: "task filter: {0}",
    fetchingCatalog: " — fetching the catalog…",
    headerName: "Name",
    headerTask: "Task",
    headerAvailable: "Available",
    headerNotes: "Notes",
    availableYes: "yes",
    availableUnavailable: "unavailable",
    requiresTemplate: " (requires {0})",
    catalogEmptyRow: "The registry catalog returned no entries for this task.",
    tableNote: "One source of truth: the backend's own list_models projection (name, task, available, requires, notes). Unavailable entries stay visible, disabled — their optional dependency is not built into this offline bundle, and no request fires for them.",
  },
} as const;

/**
 * The dictionary shape — the compile-time contract every locale must
 * satisfy. `Widen` keeps the exact key structure while widening the
 * `as const` literal leaf types to plain strings, so `fa` can carry
 * different strings under exactly the same keys — a missing key, an
 * extra key or a non-string leaf fails the build, not the runtime.
 */
type Widen<T> = T extends string
  ? string
  : { readonly [K in keyof T]: Widen<T[K]> };

export type Dictionary = Widen<typeof en>;

// Compile-time coverage: every workspace id carries its strings (the
// nav and the shell consume exactly this set).
const _workspaceCoverage: Record<WorkspaceId, WorkspaceStrings> = en.workspaces;
void _workspaceCoverage;

// Compile-time coverage: every machine error code carries its message
// (the panel's settingsErrors mapping consumes exactly this set) — a
// NEW validation rule without a dictionary entry fails the build.
const _errorCodeCoverage: Record<SettingsErrorCode, string> = en.settingsErrors;
void _errorCodeCoverage;
