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
  /**
   * part27 Phase 6 (flight 24 — the DL page-body's Configure Model
   * lane, the Deep Learning workspace continuing, the thirty-rounds
   * firing opening) — the stage's own prose rides the live locale
   * through this branch: the hidden-layers label with its
   * placeholder, the batchnorm label, and the two architecture policy
   * notes (the transformer note and the MLP note). The architecture
   * KEY labels — d_model, heads, blocks, feedforward, dropout,
   * activation — are the backend's own request vocabulary and stay
   * machine (page-local, never dictionary chrome). The English
   * values are byte-identical to the page's pre-flight literals (the
   * JSX &apos; entity normalized to the rendered apostrophe — the
   * frozen anchors in the twin); the Persian is a real translation
   * under the flight-1 rules (the machine tokens — d_model/heads/
   * n_blocks/dim_feedforward, POST /api/v1/dl/train, relu, tanh,
   * gelu, sigmoid, dropout — stay Latin inside the Persian prose).
   */
  dlConfigureModel: {
    hiddenLayersLabel: "hidden layers (JSON list)",
    hiddenLayersPlaceholder: "[64, 32] — empty = the signature default",
    batchnormLabel: "batch normalisation",
    transformerNote: "The tabular Transformer (part18 §5.4) rides the same tabular train lane with its OWN architecture keys — d_model/heads/n_blocks/dim_feedforward compose the request; the MLP-only keys never ride it (the backend validates per-network and 422s an unknown key honestly). From scratch, every time: no pretrained molecular transformer is claimed anywhere.",
    mlpNote: "The overrides validate BEFORE any request fires — an invalid body never leaves the page. The activation tokens are the backend's own accepted vocabulary (`relu`, `tanh`, `gelu`, `sigmoid`); the estimator validates `dropout` in [0, 1) with its own actionable error — surfaced verbatim, never pre-faked.",
  },
  /**
   * part27 Phase 6 (flight 26 — the DL page-body's Configure Training
   * lane, the Deep Learning workspace continuing) — the three
   * SuggestedValueInput label/explanation pairs (Epochs, Batch size,
   * Learning rate), the four knob labels (weight decay, patience, the
   * validation split, the random seed), the device selector's
   * explanation with its measuring note, and the closing training
   * note. The `device` label itself is the request's own token
   * vocabulary and stays machine. The English values are the
   * pre-flight literals verbatim; the Persian is a real translation
   * (the machine tokens — patience, device_used, torch, NumPy — stay
   * Latin inside the Persian prose).
   */
  dlConfigureTraining: {
    epochsLabel: "Epochs",
    epochsExplanation: "Full training passes over the dataset; more epochs fit longer but risk overfitting — early stopping halts when the loss stops improving.",
    batchSizeLabel: "Batch size",
    batchSizeExplanation: "Samples per optimization step; larger batches smooth the gradient estimates but need more memory.",
    learningRateLabel: "Learning rate",
    learningRateExplanation: "The optimizer's step size; too high diverges, too low stalls — the tune space sweeps it on a log scale.",
    weightDecayLabel: "weight decay",
    patienceLabel: "patience (early stopping)",
    valSplitLabel: "validation split",
    seedLabel: "random seed",
    deviceExplanation: "The torch device the train request asks for (the hyperparams `device` key); auto resolves to cuda only when torch reports one.",
    devicePendingNote: "measuring the host's compute capability…",
    trainingNote: "The minibatch Adam loop's own controls — the early stop watches the held-out validation split (the `patience` stale-epoch counter the Monitor's `stale` column carries); the seed fixes both torch and NumPy RNGs so the same config reproduces (CPU). The device control is capability-aware: the train answer reports the device ACTUALLY used (`device_used` in the Training summary), not merely the requested token.",
  },
  /**
   * part27 Phase 6 (flight 28 — the DL page-body's Train lane, the
   * Deep Learning workspace continuing) — the tune toggle's label and
   * its DL-1 badge, the search block's label, the tune policy note,
   * the trials table's three chrome headers, the objective note, the
   * Train button with its busy label, the selection line's template,
   * and the closing job-mode note. Every VALUE stays machine — the
   * tune summary verdict line (best-of/score/refit/sampler/seed/
   * best_params) is the study's own machine report rendered verbatim,
   * never localized; the n_trials/sampler/seed labels and the option
   * tokens tpe/random stay machine. The English values are the
   * pre-flight literals verbatim; the Persian is a real translation
   * (the machine tokens — POST /api/v1/dl/train, tune: true, fit,
   * accuracy / R² — stay Latin inside the Persian prose).
   */
  dlTrain: {
    tuneToggleLabel: "search the hyperparameters instead of one fixed configuration",
    tuneBadge: "DL-1 · the in-house TPE/Random engine",
    searchBlockLabel: "the search block (one JSON object; each key over the route's own constructor vocabulary — choices, or low/high with optional log)",
    tuneNote: "`POST /api/v1/dl/train` with `tune: true` — each candidate is built and fit on a seeded train side and scored on the held-out val side (accuracy / R²); cancellation lands between trials; the winner refits on the full data and registers like any trained model. The controls above stay the base every candidate rides on top of (keep epochs low for a fast search).",
    headerParams: "params",
    headerScore: "score",
    headerObjective: "objective",
    objectiveNote: "the objective column rides the study's own smaller-is-better convention (the negated score); the score column is the honest bigger-is-better verdict (accuracy / R² on the held-out carve).",
    trainButton: "Train the network",
    submittingLabel: "Submitting…",
    selectionTemplate: "{0} on {1} · job mode",
    trainNote: "The train lane rides `POST /api/v1/dl/train` in job mode — the torch network's own `fit(X, y, on_epoch=…)` with the per-epoch telemetry hook; the COMPLETED result (the registered model view) is relayed by the authoritative REST lane above, never the WS event payload alone.",
  },
  /**
   * part27 Phase 6 (flight 30 — the DL page-body's Monitor lane, the
   * Deep Learning workspace continuing) — the empty-state pointer
   * (train first), the two legend entries, the live stats line as a
   * four-slot template (the machine epoch/loss/stale values ride the
   * slots), the telemetry table's five chrome headers, the
   * no-telemetry note, and the closing reading note. Every VALUE —
   * the epoch counters, the losses, the stale counts — stays machine.
   * The English values are the pre-flight literals verbatim; the
   * Persian is a real translation (the machine token
   * training.metrics stays Latin inside the Persian prose).
   */
  dlMonitor: {
    emptyState: "Train above first — the Monitor accumulates the `training.metrics` envelopes the running job actually publishes (one per epoch, with the train/val losses, the best-so-far and the stale counter).",
    legendTrainLoss: "train loss",
    legendValLoss: "validation loss",
    statsTemplate: "{0} epochs seen · epoch {1}/{2} · best validation loss {3} · {4} stale (the early-stop counter)",
    headerEpoch: "epoch",
    headerTrainLoss: "train loss",
    headerValLoss: "validation loss",
    headerBestVal: "best val",
    headerStale: "stale",
    noTelemetryNote: "No telemetry envelopes yet — the per-epoch metrics arrive on the WS bus as the epochs complete.",
    monitorNote: "Falling train loss with a flattening validation loss marks convergence; a re-rising validation loss marks overfitting — the early-stop patience watches exactly that gap. The curve and the table are the SAME points — the `training.metrics` envelopes the backend's per-epoch hook published for this job, parsed at runtime; nothing is interpolated or invented (a missing loss renders as —).",
  },
  /**
   * part27 Phase 6 (flight 32 — the DL page-body's Evaluate lane, the
   * Deep Learning workspace continuing) — the probabilities toggle
   * label, the Predict button with its busy label, the result
   * summary line as a template (the machine model id and row count
   * ride the slots), the two chrome headers, and the empty-state
   * pointer. Every VALUE — the predictions, the class probabilities,
   * the p(cls) column heads — stays machine. The English values are
   * the pre-flight literals verbatim; the Persian is a real
   * translation (the machine token POST /api/v1/ml/predict stays
   * Latin inside the Persian prose).
   */
  dlEvaluate: {
    probabilitiesLabel: "probabilities (classifiers only)",
    predictButton: "Predict on the dataset",
    predictingLabel: "Predicting…",
    resultLineTemplate: "model {0} · {1} rows · the model's own training dataset",
    headerRow: "row",
    headerPrediction: "prediction",
    emptyState: "Train above first — predictions run through `POST /api/v1/ml/predict` (the single session prediction path every trainer shares), dataset mode, sync; a model without `predict_proba` answers the backend's own 422 — surfaced verbatim, no invented probabilities.",
  },
  /**
   * part27 Phase 6 (flight 34 — the DL page-body's Visualize lane,
   * the Deep Learning workspace continuing) — the format label, the
   * Register button with its busy label, the download button's
   * template (the machine filename rides the slot), the publication
   * figure note, and the artifact line as a template (the machine
   * artifact id/size/digest ride the slots). The format OPTION
   * names — PNG/SVG/TIFF/JPEG — stay machine. The English values are
   * the pre-flight literals verbatim; the Persian is a real
   * translation (the machine tokens — POST /api/v1/artifacts/figure,
   * §17, sha256 — stay Latin inside the Persian prose).
   */
  dlVisualize: {
    formatLabel: "format",
    registerButton: "Register the loss-curve figure",
    registeringLabel: "Registering…",
    downloadTemplate: "Download {0}",
    figureNote: "The artifact preserves the fit's own diagnosis — the train versus validation loss curves — as a publication figure. It registers the Monitor stage's actual series as a REAL figure artifact — `POST /api/v1/artifacts/figure` with the per-epoch points, built through the §17 four-format export stack (lossless TIFF codecs included), then downloaded through the token-header lane with the served digest verified.",
    artifactLineTemplate: "artifact {0} · {1} bytes · sha256 {2}… — the download rides the token-header lane and verifies the served digest.",
  },
  /**
   * part27 Phase 6 (flight 36 — the DL page-body's Save Checkpoint /
   * Export lane, the Deep Learning workspace continuing) — the three
   * sub-card headers (Checkpoint, Export, the Efficiency lab), the
   * three action buttons with their busy labels, the source/format/
   * mode/level/scope labels with the two export-source option
   * displays, the three policy notes, the efficiency empty state,
   * the download template, the two artifact-line templates, and the
   * efficiency table's nine chrome headers. Every VALUE — the
   * artifact ids/sizes/kinds/digests, the layer names/shapes/counts/
   * precisions, the option tokens (predictions/evaluation,
   * csv/tsv/xlsx, quantize_int8/quantize_nf4/prune, local/global),
   * the engine's own efficiency report and its note — stays machine.
   * The English values are the pre-flight literals verbatim; the
   * Persian is a real translation (the machine tokens — POST
   * /api/v1/artifacts/model, joblib, POST /api/v1/visualization/
   * table, POST /api/v1/dl/efficiency, int8, NF4, RMSE — stay Latin
   * inside the Persian prose).
   */
  dlSaveCheckpoint: {
    checkpointHeader: "Checkpoint (model persistence)",
    saveButton: "Save the checkpoint",
    savingLabel: "Saving…",
    checkpointNote: "`POST /api/v1/artifacts/model` — the fitted estimator saved by the backend's own persistence engine as the standard joblib bundle with the full provenance metadata sidecar (the network, the hyperparameters, the feature order, the versions, the best validation loss the Monitor actually saw): a model loaded two years later still knows what it is.",
    exportHeader: "Export (the predictions table)",
    exportButton: "Export the predictions",
    exportingLabel: "Exporting…",
    sourceLabel: "source",
    sourceOptionPredictions: "predictions table",
    sourceOptionEvaluation: "evaluation sample",
    exportFormatLabel: "format",
    exportNote: "Exports the LAST predictions block from Evaluate — the prediction column plus one probability column per class — as a real registered table artifact (POST /api/v1/visualization/table with the backend's own {0}-row cap mirrored client-side), then downloads it through the token-header lane with the served digest verified.",
    efficiencyHeader: "Efficiency lab (DL-3 — quantization / pruning reports)",
    modeLabel: "mode",
    levelLabel: "level (sparsity)",
    scopeLabel: "scope",
    efficiencyButton: "Run the efficiency pass",
    measuringLabel: "Measuring…",
    efficiencyNote: "`POST /api/v1/dl/efficiency` — the trained network's own weight matrices through the REAL engines: int8 absmax or the NF4 block pack (the engine's own report: bits/weight, RMSE, relative error, the honest memory line) or magnitude pruning (local/global masks, the metric delta scored on the model's own training rows through a pruned COPY — the persisted estimator is never mutated). The report registers as a downloadable table artifact.",
    efficiencyEmptyState: "Train a network in stage 6 first — the efficiency lab reads the trained model's own weight matrices.",
    downloadTemplate: "Download {0}",
    checkpointArtifactTemplate: "artifact {0} · {1} bytes · kind {2} · sha256 {3}…",
    exportArtifactTemplate: "artifact {0} · {1} bytes · sha256 {2}…",
    headerLayer: "layer",
    headerShape: "shape",
    headerWeights: "weights",
    headerZeroed: "zeroed",
    headerKept: "kept",
    headerSparsity: "sparsity",
    headerBitsPerWeight: "bits/w",
    headerRmse: "rmse",
    headerRelErr: "rel err",
  },
  dlGnn: {
    lineageNote: "part13 Phase 5 · the REAL GraphClassifier (conv stack → pool → linear head) over inline graphs or the synthetic motif fixture",
    trainHeader: "Train a graph model",
    trainDescription: "the source (synthetic motifs or inline graphs) + the architecture (conv · pool, the live vocabulary below) + the trainer’s own controls — job mode, stage-level telemetry",
    sourceLabel: "source",
    sourceOptionSynthetic: "synthetic motifs",
    sourceOptionInline: "inline graphs",
    motifCountLabel: "motif count (10–500)",
    weightDecayLabel: "weight decay",
    inlineBlockLabel: "inline graphs + labels (JSON)",
    inlineValidationNote: "Every row validates BEFORE any request fires — node features as number arrays, one width per graph, 2×E endpoints within the graph’s node count, one integer label per graph; a malformed block never leaves the page.",
    trainButton: "Train the graph model",
    submittingLabel: "Submitting…",
    syntheticFixtureTemplate: "synthetic motif fixture · {0} graphs · seed {1}",
    inlineFixtureNote: "inline graphs · job mode",
    trainNote: "The lane rides `POST /api/v1/dl/gnn-train` in job mode — the REAL `GraphClassifier` fit with HONEST stage-level telemetry (assembling → training): the torch GNN trainer exposes its `loss_history_` only AFTER the fit, so this card never fabricates a per-epoch stream (unlike the tabular lane’s real `on_epoch` callback, there is none to subscribe to). The conv/pool vocabularies above arrive live from the same catalog call (`gnn.convs` / `gnn.pools` — the backend’s own CONV_NAMES / POOL_NAMES, never re-declared here).",
    predictHeader: "Predict on graphs",
    predictDescription: "the graph models’ OWN prediction path — `/api/v1/dl/gnn-predict`, never the tabular `/api/v1/ml/predict` (which refuses graph models up front)",
    predictProbaLabel: "class probabilities",
    predictButton: "Predict on the graphs",
    predictingLabel: "Predicting…",
    predictBlockLabel: "graphs to predict (JSON — same shape as the train block, no labels)",
    predictResultTemplate: "model {0} · {1} graphs · classes {2}",
    headerGraph: "graph",
    headerPrediction: "prediction",
    predictEmptyState: "Train above first — a mismatched node-feature width surfaces the backend’s own 422 verbatim (“the GNN was trained on W-wide node features; graph i has V”), never a silent failure.",
    explainHeader: "Edge attribution (GNN explainability)",
    explainDescription: "DL-2 — `/api/v1/dl/gnn-explain`, the REAL gnnxai engine: the per-edge importance + the fidelity verdicts over the trained graph model (the role SHAP plays for the tabular models)",
    explainEmptyState: "Train a graph model above first — the explainability lane runs over the session-trained GNN.",
    targetClassLabel: "target class",
    itersPlaceholder: "engine default",
    explainBlockLabel: "graphs to explain (JSON — the same shape as the predict block)",
    explainButton: "Explain the edges",
    explainingLabel: "Explaining…",
    explainSelectionTemplate: "model {0} · sync · method {1} · masked forward passes",
    explainResultTemplate: "{0} graph(s) explained · top_k {1} · seed {2}",
    explainNote: "The lane rides `POST /api/v1/dl/gnn-explain` — the gnnxai engine’s per-edge scores aligned with each graph’s own edge_index columns, the fidelity_plus/minus drops, and the deterministic circular layout (the sized-edge scatter’s canvas). The `pgexplainer` lane trains its parametric scorer over the request’s own labeled graphs (one label per graph); the `attention` lane needs a GAT model (the engine’s own honest refusal otherwise).",
  },
  dlMpnn: {
    lineageNote: "DL-4 · the REAL numpy chemprop-style directed message passing — SMILES in, property out",
    trainHeader: "Train over a SMILES column",
    trainDescription: "`/api/v1/dl/mpnn-train` — the registered dataset's own SMILES column re-read server-side, the honest rejected-rows accounting, the seeded held-out carve, the shipped model as the full-corpus refit",
    datasetLabel: "dataset",
    datasetOptionPlaceholder: "— pick a dataset —",
    smilesColumnLabel: "SMILES column",
    smilesOptionPlaceholder: "— pick —",
    trainButton: "Train the molecular model",
    submittingLabel: "Submitting…",
    taskGateTemplate: "this dataset's task is {0} — the D-MPNN is a regressor; the lane needs a regression target (the route's own refusal)",
    trainNote: "The lane rides `POST /api/v1/dl/mpnn-train` in job mode — the REAL `DMPNN` fit (chemprop's directed message passing over the house graphs) with stage-level progress only (assembling → the carve → the refit) — the per-iteration history lands AFTER the run, never a fabricated epoch stream: the held-out carve's RMSE and correlation ride the result, the shipped model is the FULL-corpus refit, and every unparseable row rides its own rejection accounting (never dropped silently).",
    predictHeader: "Predict on molecules",
    predictDescription: "the molecular models' OWN prediction path — `/api/v1/dl/mpnn-predict` over raw SMILES (never the tabular `/api/v1/ml/predict`)",
    smilesInputLabel: "SMILES (one per line)",
    predictButton: "Predict the properties",
    predictingLabel: "Predicting…",
    predictEmptyNote: "train a molecular model above first",
    predictResultTemplate: "{0} prediction(s) · {1} rejected",
    headerRow: "row",
    headerSmiles: "SMILES",
    headerPrediction: "prediction",
    rejectedCellTemplate: "rejected: {0}",
  },
  dlSequence: {
    lineageNote: "part18 §5.2 · the REAL 1-D temporal conv (kernel → batch-norm → ReLU, avg+max pool) over 3-D sequences or the motif fixture",
    trainHeader: "Train a sequence model",
    trainDescription: "the source (the motif fixture or inline sequences) + the architecture (channels · kernel · layers) + the trainer’s own controls — job mode, the estimator’s real per-epoch telemetry",
    sourceLabel: "source",
    sourceOptionSynthetic: "synthetic motifs",
    sourceOptionInline: "inline sequences",
    motifCountLabel: "motif count (10–500)",
    inlineBlockLabel: "inline sequences + labels (JSON)",
    inlineValidationNote: "Every row validates BEFORE any request fires — rectangular step lists (one width per sequence), one numeric label per sequence; a malformed block never leaves the page. A plain tabular matrix is refused by the backend's own 422 with the pointer to the DeepMLP / Tabular Transformer families — never a fake image reshape.",
    trainButton: "Train the sequence model",
    submittingLabel: "Submitting…",
    syntheticFixtureTemplate: "synthetic motif fixture · {0} sequences · seed {1}",
    inlineFixtureNote: "inline sequences · job mode",
    trainNote: "The lane rides `POST /api/v1/dl/cnn-train` in job mode — the REAL `SequenceCNN` fit with the estimator's own per-epoch `training.metrics` telemetry (the same `on_epoch` contract as the tabular lane). The convolution is scientifically meaningful ONLY over real sequence representations: a tabular matrix is refused up front (part18 §5.2's no-fake-images rule, on the wire).",
    predictHeader: "Predict on sequences",
    predictDescription: "the sequence models' OWN prediction path — `/api/v1/dl/cnn-predict`, never the tabular `/api/v1/ml/predict` (which refuses sequence models up front)",
    predictProbaLabel: "class probabilities",
    predictButton: "Predict on the sequences",
    predictingLabel: "Predicting…",
    predictBlockLabel: "sequences to predict (JSON — same shape as the train block, no labels)",
    predictResultTemplate: "model {0} · {1} sequences",
    predictClassesTemplate: " · classes {0}",
    headerSequence: "sequence",
    headerPrediction: "prediction",
    predictEmptyState: "Train above first — a mismatched channel width surfaces the backend's own 422 verbatim, never a silent failure.",
  },
  dlAutoencoder: {
    lineageNote: "part18 §5.5 · the REAL encoder/decoder pair — latent representation, reconstruction, dimensionality reduction, anomaly ranking by reconstruction error",
    trainHeader: "Train an autoencoder",
    trainDescription: "the SELECTED dataset's feature matrix · the bottleneck width (2–3 gives the scatter-plotable projection) · job mode with the real per-epoch reconstruction telemetry",
    latentDimLabel: "latent dim",
    hiddenLabel: "hidden (JSON list)",
    hiddenPlaceholder: "[16] — the encoder stack, the decoder mirrors",
    trainButton: "Train the autoencoder",
    submittingLabel: "Submitting…",
    selectionTemplate: "dataset {0} · {1} features",
    selectDatasetNote: "select a dataset above",
    encodeButton: "Encode the dataset",
    encodingLabel: "Encoding…",
    encodeCompanionNote: "latent coordinates + per-row reconstruction errors + the honest outlier ranking",
    heuristicNoteTemplate: "{0} — the reconstruction error is a heuristic ranking, never ground truth (the dedicated anomaly lane owns Isolation Forest).",
    trainNote: "The lane rides `POST /api/v1/dl/autoencoder-train` + `POST /api/v1/dl/autoencoder-encode` — unsupervised, the model registers with task `unsupervised` and its own encode URL; the supervised `/api/v1/ml/predict` refuses it up front (one path per model class, never two).",
  },
  mlUnsupervised: {
    title: "Unsupervised Learning (part18 §4.3 + §4.5)",
    headerNote: "density / mode-seeking / graph clustering and anomaly detection over the REAL backend — no target column, no train/test split, degenerate outcomes reported honestly (never fabricated scores)",
    clusteringTitle: "Clustering",
    clusteringNote: "DBSCAN (epsilon + min-samples, first-class noise reporting) · Mean Shift (bandwidth-driven modes, no k) · Spectral (affinity + explicit cluster count — the clustering, not the embedding) · k-means (elbow AND silhouette, blank k scans the engine's own range) · GMM (AIC/BIC sweep, soft responsibilities) · hierarchical (agglomerative k-cut, four linkage rules)",
    methodLabel: "Method",
    epsLabel: "eps (blank = k-distance estimate)",
    bandwidthLabel: "bandwidth (blank = estimate)",
    kLabel: "k (blank = the silhouette scan)",
    hierarchicalKLabel: "k (blank = the engine's own 3)",
    componentsLabel: "components (blank = the BIC/AIC sweep)",
    fitButton: "Fit clustering",
    fittingLabel: "fitting…",
    needDatasetCluster: "select a dataset first (the unsupervised fit runs on its full numeric matrix)",
    needExplicitNClusters: "spectral clustering needs an explicit n_clusters >= 2",
    jobSubmittedTemplate: "submitted as job {0} — watch the Job Center; sync mode re-runs inline",
    labelsLineTemplate: "labels: n={0}, distinct clusters {1}",
    noisePresentSuffix: ", noise present",
    modesSuffixTemplate: ", {0} modes",
    diagnosticsTemplate: "diagnostics — silhouette {0} · Davies–Bouldin {1} · Calinski–Harabasz {2} · noise {3} ({4})",
    emConverged: "EM converged",
    emNotConverged: "EM did not converge",
    mixingWeightsTemplate: "mixing weights: {0}",
    mergeHeightsTemplate: "merge heights [{0}]",
    pcaTitle: "PCA (dimensionality reduction)",
    pcaNote: "the first plot every chemist asks for on a descriptor matrix — the real pca_reduce engine: the explained-variance ladder, the cumulative share, and the loadings preview (the what-does-PC1-mean table); components are axes of retained variance, not causal directions",
    nComponentsLabel: "n_components (blank = min(10, rows, features))",
    standardiseLabel: "standardise columns first",
    pcaButton: "Reduce (PCA)",
    reducingLabel: "reducing…",
    needDatasetPca: "select a dataset first (PCA runs on the full numeric matrix)",
    headerComponent: "component",
    headerExplainedVariance: "explained variance",
    headerCumulative: "cumulative",
    headerFeature: "feature",
    anomalyTitle: "Anomaly Detection (Isolation Forest)",
    anomalyNote: "unsupervised outlier detection — contamination is an analyst prior (a share, not a measured rate); scores follow sklearn's decision_function convention (lower = more anomalous)",
    contaminationLabel: "contamination (auto or 0.0–0.5)",
    detectButton: "Detect anomalies",
    needDatasetAnomaly: "select a dataset first",
    flaggedRowsTemplate: "flagged rows (most anomalous first): {0}",
    headerInlierMean: "inlier mean",
    headerOutlierMean: "outlier mean",
    headerShift: "shift (σ)",
  },
  mlReinforcement: {
    title: "Reinforcement Learning — experimental",
    headerNote: "part18 §6 lane over the REAL engine: Q-learning · SARSA · a compact DQN (NumPy MLP + replay + frozen target) · REINFORCE · actor-critic on the deterministic grid world — NOT supervised registry entries and NOT pharmaceutical models (the scientific honesty the lane carries)",
    agentLabel: "Agent",
    agentOptionQLearning: "Q-Learning (off-policy TD)",
    agentOptionSarsa: "SARSA (on-policy TD)",
    agentOptionDqn: "DQN (compact, NumPy)",
    agentOptionReinforce: "REINFORCE (policy gradient)",
    agentOptionActorCritic: "Actor-Critic (tabular)",
    episodesLabel: "Episodes",
    seedLabel: "Seed",
    trainButton: "Train agent",
    trainingLabel: "training…",
    jobSubmittedTemplate: "submitted as job {0} — watch the Job Center; sync mode re-runs inline",
    experimentalResultTemplate: "experimental result — {0} over {1}",
    successRateTemplate: "success rate {0} · convergence episode {1}",
    neverSettled: "never settled (reported honestly)",
    rewardCurveTemplate: "reward curve: {0} episodes · first-20 mean {1} → last-20 mean {2} · max {3}",
    policyTemplate: "greedy policy over {0} states; actions {1}",
  },
  mlHyperparameters: {
    fieldLabel: "model_params (JSON object of estimator parameter overrides)",
    placeholderExample: "{\"max_depth\": 6} or empty for the registry defaults",
    policyNote: "Hyperparameter overrides pin the estimator's own capacity knobs — tree depth, regularisation strength, iteration counts — before the fit; empty leaves the registry's defaults in force. Validated on submit: the text must parse as a JSON object of parameter overrides, or stay empty — invalid JSON never leaves the page. With tune on, the registry's own hyperparameter search runs over its default grid; these overrides pin the estimator's fixed parameters either way.",
  },

  mlTrain: {
    taskInferred: "inferred",
    tuneOn: "on",
    tuneOff: "off",
    splitCarvedSuffixTemplate: " · split {0} (held-out {1})",
    splitFullFrameSuffix: " · split full frame",
    trainButton: "Train the model",
    submittingLabel: "Submitting…",
    resultRelayNote: "The train job registers the fitted model in the session's model store and relays its view — name, cv scores, best_params, fit_seconds — through the authoritative REST result.",
    splitSummaryTemplate: "strategy={0} · held-out size {1} · seed {2} · train {3} of {4} rows · held-out {5}",
    groupCensusSuffixTemplate: " · {0} train groups · {1} held-out groups",
    carveZeroSharedLead: "0 shared groups across the sides — the honest carve",
    carveScaffoldSuffixTemplate: " (Bemis–Murcko families kept whole over “{0}”)",
    carveGroupSuffixTemplate: " (cohorts kept whole over “{0}”)",
    carveCvNoteTail: ". The cv scores below are computed over the carved train side only.",
    sharedGroupsLeakageTemplate: "{0} shared groups across the sides — a leakage verdict, not a warning.",
    carveSizesTitle: "carve sizes — train versus held-out rows",
  },

  mlEvaluate: {
    modelSelectLabel: "Trained model",
    modelSelectPlaceholder: "select…",
    predictButton: "Inspect predictions",
    predictingLabel: "Predicting…",
    resultLineTemplate: "model {0} over dataset {1} · {2} rows predicted",
    headerRow: "row",
    headerPrediction: "prediction",
    rowsShownNoteTemplate: "20 of {0} rows shown — the backend keeps the authoritative prediction set; the Export stage registers the full rows as the table artifact.",
    probabilitiesTitle: "Probabilities (predict_proba over the classes)",
    classChipTemplate: "class {0}",
    probabilitiesRowsNoteTemplate: "20 of {0} probability rows × first {1} of {2} classes shown — the authoritative matrices stay in the prediction payload; Export carries them.",
    noProbabilitiesNote: "No probabilities block in this answer — either the toggle was off, or the estimator does not expose predict_proba (the backend refuses that combination with its own 422 detail).",
    emptyState: "The predict lane runs sync in dataset mode over the selected dataset's feature matrix; a model without predict_proba answers the backend's honest refusal verbatim in the error banner above.",
  },

  mlCompare: {
    refreshButton: "Refresh the trained registry",
    sessionCountTemplate: "{0} models trained this session",
    headerName: "Name",
    headerTask: "Task",
    headerCreated: "Created",
    emptyRow: "No trained models in this session yet — train one in stage 7.",
    sortNote: "Sorted by CV mean over the session registry's own CV columns — models without CV (tune off, or the semi-supervised registry entries) show — and sort last. Selecting a row arms the Evaluate and Applicability Domain stages with that model's view.",
  },

  mlApplicabilityDomain: {
    emptyState: "Select a trained model in Evaluate or Compare — the AD analysis runs over that model's own training dataset and its feature list.",
    assembleButton: "Assemble x_test",
    modelLineTemplate: "model {0} · {1} features · dataset {2}",
    assemblyLineTemplate: "{0} of {1} rows assembled from the first ≤500 rows per feature column through the bounded column bridge",
    assemblyTruncatedNote: " (the bridge clipped the dataset's full height)",
    assemblySkippedSuffixTemplate: " · {0} rows skipped for non-numeric values",
    uncertaintyToggleLabel: "bootstrap uncertainty",
    figureToggleLabel: "figure artifact",
    analyzeButton: "Run the AD analysis",
    submittingLabel: "Submitting…",
    analyzeNoteTemplate: "The analyze lane runs as a managed job: the kNN distance domain over standardized features, and — with bootstrap uncertainty on — the n_models ensemble whose per-member fits drive the live progress. The figure toggle registers the real plot_applicability_domain artifact. The engine's own feature cap is {0}; larger models are refused here honestly instead of failing server-side.",
    williamsHeader: "Leverage / Williams lane",
    williamsBadge: "regression models only",
    williamsNotRegressionNote: "The backend refuses this lane honestly for a classification model — a classifier's labels have no residual scale to standardize (the route 422s). Train or select a regression model to arm it.",
    residualLimitLabel: "residual_limit (± band)",
    williamsButton: "Run the Williams analysis",
    williamsNoteTemplate: "The hat-matrix leverage of every training row against the warning cut-off h* = 3(p+1)/n, with the standardized-residual ±{0} band — over {1}. The figure toggle registers the real plot_williams artifact.",
    williamsOverXTest: "the SAME assembled x_test (the query rows' leverage-only extrapolation verdicts)",
    williamsOverTrainOnly: "the training set only (assemble x_test above to add the query extrapolation view)",
    knnHeader: "Distance-only AD (kNN)",
    knnBadge: "no trained model required",
    knnTrainLabel: "x_train (≥10 rows, one per line)",
    knnTestLabel: "x_test (the query rows)",
    knnButton: "Run the distance-only AD",
    knnRunningLabel: "Running…",
    knnNote: "POST /api/v1/applicability-domain/knn — StandardScaler + the kNN mean neighbour distance (each training point's own self-match excluded), the threshold cut at the percentile of the training rows' own distances; the same lane serves the analyze stage's distance half without a trained model.",
    knnResultLineTemplate: "k {0} · percentile {1} · threshold {2} · train mean {3} · inside {4}/{5} of {6}+{7} rows",
    insideVerdict: "inside",
    outsideVerdict: "outside",
    boxHeader: "Domain-box check",
    boxBadge: "the persisted feature ranges",
    boxMetadataLabel: "the persisted bundle's metadata JSON (the sidecar save_model writes)",
    boxRowsLabel: "the rows to check (one JSON object per line)",
    boxBridgeLabel: "bridge the rows from a registered dataset",
    boxBridgeNoneOption: "no dataset (paste the rows)",
    datasetOptionTemplate: "{0} · {1} rows",
    boxBridgeButton: "Assemble rows from dataset",
    boxAssemblingLabel: "Assembling…",
    boxButton: "Check the domain box",
    boxCheckingLabel: "Checking…",
    boxNote: "POST /api/v1/applicability-domain/domain-box — the bundle's own per-feature min/max box (the metadata block every save_model writes, `feature_ranges` inside) checked against the rows: a row is out when any recorded feature falls below its training minimum or above its maximum. A metadata block without a box answers `checked: false` with its own reason — never an implied verdict.",
    boxNotCheckedTemplate: "not checked — {0} ({1} rows submitted)",
    boxOutsideTemplate: "{0} of {1} rows outside the box ({2}%)",
    boxBelowLead: "below the training minimum: ",
    boxAboveLead: "above the training maximum: ",
    driftHeader: "Data-drift check (PSI + KS)",
    driftBadge: "score drift before you trust the metrics",
    driftReferenceLabel: "the reference",
    driftRefModelOption: "a trained model's training dataset",
    driftRefDatasetOption: "a registered dataset",
    driftModelLabel: "the model",
    driftNoModelOption: "no model selected",
    driftDatasetLabel: "the dataset",
    driftNoDatasetOption: "no dataset selected",
    driftCurrentLabel: "the current batch (new dataset)",
    driftButton: "Score the drift",
    driftScoringLabel: "Scoring…",
    driftNoteTemplate: "POST /api/v1/ml/drift — the batch-level companion the applicability box cannot answer (a thousand rows can each sit inside the box while the distribution moves): per-feature PSI over the reference's own decile bins + the two-sample KS, the credit-risk verdicts ({0}), the drifted list worst-first.",
    driftThresholdsDefault: "PSI < 0.1 stable · 0.1–0.2 moderate · ≥ 0.2 shifted",
    driftThresholdsTemplate: "PSI < {0} stable · {1}–{2} moderate · ≥ {3} shifted",
    driftShiftedTemplate: "{0} of {1} feature(s) shifted",
    driftShareSuffixTemplate: " (share {0}%) — ",
    driftNoSharedLead: "no shared numeric features — ",
    driftNoShiftLead: "no feature shifted — ",
    driftPsiChartTitle: "PSI by feature (worst first) — the shape view; the table below stays the precise one",
    driftEmptyNote: "the current frame shares no numeric feature with the reference — the honest empty answer, never a verdict",
    driftRefModelPhraseTemplate: "model {0} ({1} training rows)",
    driftRefDatasetPhraseTemplate: "dataset {0} ({1} rows)",
    driftReferenceLineTemplate: "reference: {0} · current: {1} ({2} rows)",
  },

  // (part27 Phase 6, flights 27/31/35/41/43 — the thirty-rounds firing
  // continuing) the ML page-body's six specialist lanes: the ADMET
  // scorecard, the drug–target interaction lane, the drug repurposing
  // lane, the cancer cell-line drug-response lane, the pharmacogenomics
  // lane, and the multi-objective optimization lane.
  mlAdmet: {
    introNote: "The part13 §11.1 lane over the REAL vendored backend (ml/admet.py — swansonk14/admet_ai's own registry): the 11-property physicochemical panel with the three structural-alert counters, the five-axis radial summary on the DrugBank percentile grid, and the low-confidence warnings. Predicted values are model estimates, never experimental facts; the 41 learned ensembles are not shipped — the radial axes use the honest offline stand-ins.",
    registryLineTemplate: "Registry: {0} endpoints across {1} categories ({2}); {3} endpoints below the vendor's 0.6 quality threshold.",
    smilesLabelTemplate: "SMILES (one per line, up to {0})",
    scoreButton: "Score ADMET",
    scoringLabel: "Scoring…",
    resultLineTemplate: "{0} valid · {1} invalid (invalid rows report themselves) · provenance {2} — {3} shipped ensembles (the honest absence, stated)",
  },

  mlDta: {
    introNote: "The part13 Phase-5 lane over the REAL in-tree backend (ml/dta.py — DeepDTA's own alphabets and rm2 metric, the toolkit's 2048-bit ECFP pairing): the per-pair protein composition cards, the kept/dropped row accounting, and the ordinary feature matrix any in-tree regressor can train on. The DeepDTA CNN and the DeepPurpose/DGL-LifeSci/ TorchDrug checkpoints are NOT shipped — this route never invents affinity predictions.",
    registryLineTemplate: "Alphabets: {0} protein symbols · {1} isomeric / {2} canonical SMILES symbols; the {3}-bit ECFP + {4} AAC columns → {5} features (with the dipeptide lane: {6}).",
    pairsLabelTemplate: "Pairs — SMILES,PROTEIN[,AFFINITY] (one per line, up to {0})",
    dipeptideToggleLabel: "dipeptide panel (+401 columns)",
    featurizeButton: "Featurize pairs",
    featurizingLabel: "Featurizing…",
    resultLineTemplate: "{0} pairs → {1} kept · {2} dropped (invalid rows report themselves) · the matrix: {3} features = {4} ECFP + {5} protein columns",
    affinitySuffixTemplate: " · affinity {0} kept values, {1}–{2} (mean {3})",
    noAffinitySuffix: " · no affinity column supplied",
    droppedRowTemplate: "row {0} ({1}): {2}",
    provenanceLineTemplate: "provenance {0} — {1} shipped checkpoints (the honest absence, stated) · {2}",
  },

  mlRepurposing: {
    introNote: "The part13 Phase-5 lane over the REAL in-tree backend (ml/response_model.py — CaDRReS's matrix-factorisation recommender with the paper's update order and stop-before-diverging guard, DeepResponse's metric contract and RepurposingInferenceEngine ranking): the seeded screen, the fit, the predicted IC50 matrix, and the ranked candidates per profile. The SELFormer/CNN/FiLM hybrid is NOT shipped; the screen is SYNTHETIC — never real pharmacology, never a clinical recommendation.",
    registryLineTemplate: "Strategies: {0}; the metric contract: {1} keys at threshold {2}; the candidate schema {3} — {4}.",
    nCellsLabel: "Cell lines",
    nCellsExplanation: "Rows of the synthetic screen — each cell line contributes one genomic profile and one IC50 entry per drug.",
    nDrugsLabel: "Drugs",
    nDrugsExplanation: "Columns of the synthetic cell × drug IC50 matrix the recommender factorises.",
    nFeaturesLabel: "Genomic features",
    nFeaturesExplanation: "Baseline feature columns per cell line that drive the recommender's feature side.",
    nFactorsLabel: "Latent factors",
    nFactorsExplanation: "Dimension of the shared cell–drug latent space the factorisation learns (the CaDRReS paper's f=10 runs sit at the cap).",
    learningRateLabel: "Learning rate",
    learningRateExplanation: "Step size of the matrix-factorisation gradient updates; the paper's runs used 0.01.",
    maxEpochsLabel: "Max epochs",
    maxEpochsExplanation: "Pass ceiling of the fit — training stops early once the observed RMSE stops improving.",
    noiseScaleLabel: "Noise scale",
    noiseScaleExplanation: "Standard deviation of the Gaussian noise mixed into the synthetic IC50 values — higher noise makes the recovery harder.",
    observedShareLabel: "Observed share",
    observedShareExplanation: "Fraction of cell–drug entries the fit sees; the rest are held out and predicted.",
    seedLabel: "Seed",
    seedExplanation: "Fixes the screen's RNG so the same geometry and the same fit reproduce.",
    topKPerProfileLabel: "Top-k per profile",
    topKPerProfileExplanation: "Ranked candidates returned per cell profile, most sensitive (lowest predicted IC50) first.",
    profilesLabel: "Profiles",
    profilesExplanation: "How many cell-line profiles get a ranked candidate table in the answer.",
    runScreenButton: "Run the screen",
    fittingLabel: "Fitting…",
    resultLineTemplate: "{0}×{1} screen (SYNTHETIC) · {2}/{3} observed entries ({4}%) · the fit: {5}/{6} epochs (observed RMSE {7}{8}) · rmse {9} · accuracy {10}",
    stoppedEarlySuffix: ", stopped before diverging",
    profileHeaderTemplate: "{0} — top {1} of {2} (lowest predicted IC50 = rank 1)",
    headerRank: "rank",
    headerDrug: "drug",
    headerPredicted: "predicted IC50 (model estimate)",
    provenanceLineTemplate: "provenance {0} — {1} shipped checkpoints (the honest absence, stated) · the served screen: {2} · {3}",
  },

  mlDrugResponse: {
    introNote: "The part13 Phase-5 lane over the REAL in-tree backend (ml/drugresponse.py — the CaDRReS-style bilinear factorisation with its sigmoid link, the per-cell sensitivity ranking, the composed W w_d biomarker readout, and the cross-cell-line validation folds): the seeded screen, the fit, the predicted response-score matrix, the metric contract on the observed entries, and the ranked drugs per cell profile. No pretrained checkpoints ship; the screen is SYNTHETIC — one response scale only, never real pharmacology, never a clinical recommendation.",
    registryLineTemplate: "The metric contract: {0} keys; the ranking schema {1} — {2}; {3}.",
    nCellsLabel: "Cell lines",
    nCellsExplanation: "Rows of the synthetic screen — the bilinear model pools them through shared cell factors.",
    nDrugsLabel: "Drugs",
    nDrugsExplanation: "Columns of the synthetic cell × drug response-score matrix.",
    nFeaturesLabel: "Genomic features",
    nFeaturesExplanation: "Feature columns composing the biomarker readout (the composed W w_d weights).",
    nFactorsLabel: "Latent factors",
    nFactorsExplanation: "Rank of the bilinear cell–drug factorisation — the dimension of the shared latent space.",
    learningRateLabel: "Learning rate",
    learningRateExplanation: "Step size of the gradient updates over the observed entries.",
    epochsLabel: "Epochs",
    epochsExplanation: "Full passes of the fit over the observed entries.",
    ridgePenaltyLabel: "L2 penalty",
    ridgePenaltyExplanation: "Ridge shrinkage on the factor weights — larger values trade fit for stability.",
    noiseScaleLabel: "Noise scale",
    noiseScaleExplanation: "Standard deviation of the Gaussian noise mixed into the synthetic response scores.",
    observedShareLabel: "Observed share",
    observedShareExplanation: "Fraction of cell–drug entries the fit sees — the rest are held out and predicted.",
    seedLabel: "Seed",
    seedExplanation: "Fixes the synthetic screen and the fit's RNG so the run reproduces.",
    topKPerProfileLabel: "Top-k per profile",
    topKPerProfileExplanation: "Ranked drugs returned per cell profile, highest predicted sensitivity score first.",
    profilesLabel: "Profiles",
    profilesExplanation: "Cell profiles whose ranked drug tables are returned in the answer.",
    cvFoldsLabel: "CV folds",
    cvFoldsExplanation: "Cross-cell-line folds behind the generalization RMSE — folds split cell lines, so folds may not exceed the cell count.",
    runAnalysisButton: "Run the analysis",
    fittingLabel: "Fitting…",
    resultLineTemplate: "{0}×{1} screen (SYNTHETIC) · {2}/{3} observed entries ({4}%) · the fit: {5}/{6} epochs (final loss {7}, pearson r {8}) · rmse {9} · cross-cell-line CV: {10} folds, mean rmse {11}",
    profileHeaderTemplate: "{0} — top {1} of {2} (highest predicted score = rank 1)",
    headerRank: "rank",
    headerDrug: "drug",
    headerPredicted: "predicted score (model estimate)",
    biomarkerHeaderTemplate: "{0} — top {1} biomarker weights (the composed W w_d readout)",
    headerFeature: "feature",
    headerWeight: "weight (logit contribution)",
    provenanceLineTemplate: "provenance {0} — {1} shipped checkpoints (the honest absence, stated) · the served screen: {2} · {3}",
  },

  mlPharmacogenomics: {
    introNote: "The part13 Phase-5 lane over the REAL in-tree backend (ml/pharmacogenomics.py — the classic GDSC ANOVA with its design matrix and feasibility gates, the Storey-Tibshirani q-values, the volcano verdicts, the guarded metric family and the additive mean-effects ruler): the seeded screen, the full association table, the top drug × feature rows, and the ruler's guarded + normalized scores. No real GDSC/CCLE/CTRP/DepMap table ships; the screen is SYNTHETIC — one response scale only (the natural-log µM scale), never real pharmacology, never a clinical recommendation.",
    registryLineTemplate: "The feasibility gates: a drug needs ≥ 6 non-NA IC50s, a feature ≥ 3 positives AND ≥ 3 negatives; {0}.",
    seedLabel: "Seed",
    seedExplanation: "Fixes the synthetic screen the ANOVA runs over, so the association table reproduces.",
    topAssociationsLabel: "Top associations",
    topAssociationsExplanation: "Rows carried into the top-associations table, sorted by p-value.",
    runAnovaButton: "Run the ANOVA",
    analyzingLabel: "Analyzing…",
    resultLineTemplate: "{0}×{1} screen (SYNTHETIC) · {2}/{3} observed entries ({4}%) · {5} associations over {6} drugs × {7} features · volcano: {8} sensitive / {9} resistant / {10} not significant",
    topTitleTemplate: "Top {0} associations (statistic over the synthetic screen, sorted by p)",
    headerDrug: "drug",
    headerFeature: "feature",
    headerCounts: "n+ / n−",
    headerDelta: "Δ mean (ln µM)",
    headerSignedD: "signed d",
    headerP: "p",
    headerQ: "q",
    headerFdr: "FDR %",
    headerVerdict: "verdict",
    rulerLineTemplate: "the mean-effects ruler (guarded pearson {0} · spearman {1} · kendall {2}); normalized beyond the naive drug-mean ruler (pearson {3})",
    provenanceLineTemplate: "provenance {0} — {1} shipped tables, {2} shipped checkpoints (the honest absence, stated) · the served screen: {3} · {4}",
  },

  mlMultiobjective: {
    introNote: "The part13 §12 lane over the REAL in-tree backend (ml/multiobjective.py — the optuna minimize convention and the Pareto order, the exact 2-D hypervolume staircase, NSGA-II's crowding, the MOEA/D Tchebycheff decomposition driving both samplers): the seeded 80×6 SYNTHETIC frame, the cross-validated study over the sklearn registry model, the non-dominated front with its aligned crowding, the per-objective trade-off corners and the crowding-pruned shortlist. No real dataset ships with this route; every objective value is a cross-validated statistic — front members are model estimates for triage, never experimental facts.",
    registryLineTemplate: "Every objective is minimized — 'score' rides the negated mean CV score; the tunable ledger: {0}.",
    modelLabel: "model (any sklearn registry name)",
    trialsLabel: "Trials",
    trialsExplanation: "Candidate configurations the study evaluates — each is scored by its cross-validated objectives.",
    cvFoldsLabel: "CV folds",
    cvFoldsExplanation: "Folds behind every trial's cross-validated objective values.",
    seedLabel: "Seed",
    seedExplanation: "Fixes the synthetic frame and the sampler's draws so the front reproduces.",
    weightVectorsLabel: "Weight vectors",
    weightVectorsExplanation: "MOEA/D simplex weights that spread the search across the objectives.",
    shortlistKeepLabel: "Shortlist keep",
    shortlistKeepExplanation: "Front members kept after the crowding-distance prune — the sparse, well-spread corners.",
    nEstimatorsLowLabel: "n_estimators low",
    nEstimatorsLowExplanation: "Inclusive lower bound of the n_estimators search dimension (integral, low < high).",
    nEstimatorsHighLabel: "n_estimators high",
    nEstimatorsHighExplanation: "Inclusive upper bound of the n_estimators search dimension (integral, low < high).",
    maxDepthLowLabel: "max_depth low",
    maxDepthLowExplanation: "Inclusive lower bound of the max_depth search dimension (integral, low < high).",
    maxDepthHighLabel: "max_depth high",
    maxDepthHighExplanation: "Inclusive upper bound of the max_depth search dimension (integral, low < high).",
    runStudyButton: "Run the study",
    optimizingLabel: "Optimizing…",
    resultLineTemplate: "{0} trials over {1}×{2} (SYNTHETIC) · front {3} · {4} · sampler {5} ({6} weights) · hypervolume {7}{8} · curve {9} points",
    refSuffixTemplate: " under ref [{0}]",
    frontTitleTemplate: "The non-dominated front ({0} members — every objective value a labelled statistic over the synthetic frame)",
    cornersTitle: "Trade-off corners (the front member minimizing each objective)",
    bestForLineTemplate: "best {0}: trial #{1} ( {2} ) — {3}",
    shortlistTitleTemplate: "Shortlist — keep {0} by full-front crowding ( {1} rows)",
    provenanceLineTemplate: "provenance {0} — {1} shipped checkpoints (the honest absence, stated) · the served dataset: {2} · {3}",
  },

  // (part27 Phase 6, flights 45/47/49/51/53 — the thirty-rounds firing
  //  continuing) the ML page-body's LAST six lanes ride the live locale
  //  through their own branches (``mlWorkflowBuilder``/
  //  ``mlSemiSupervised``/``mlExplainability``/``mlMultiresponse``/
  //  ``mlExperimentalDesign``/``mlExport``): the workflow builder lane,
  //  the semi-supervised twin cards, the explainability + conformal
  //  cards, the multi-response regression lane, the experimental-design
  //  (RSM) lane, and the export lane.
  mlWorkflowBuilder: {
    introNote: "The part13 §8 lane over the REAL in-tree engine (pharmaml.workflow — the lightweight layer the §8 assessment itself ordered: no external engine adopted, every step delegating to a REAL backend that already existed, zero new dependencies; job-mode runs ride the EXISTING JobManager for progress, cooperative cancellation between nodes, and the SQLite history).",
    registryLineTemplate: "The registry: {0} steps · {1} port kinds ({2}) — two ports compatible only when their kinds are EQUAL, never an implicit conversion.",
    syntheticNote: "The default dataset is the route's own seeded SYNTHETIC stand-in — every metric a statistic over it, never an experimental fact.",
    templateLineTemplate: "{0} — {1} nodes ({2})",
    leakageSuffix: "· the honest leakage reorder: the split runs BEFORE feature selection (the toolkit's own rule, stated in the template's metadata — §8's illustrative order lists selection first, the leakage contract wins)",
    templateLabel: "template (the saved chains)",
    syncOptionLabel: "sync (bounded)",
    jobOptionLabel: "job (the JobManager)",
    seedLabelTemplate: "seed (0–{0})",
    recordsLabelTemplate: "records ({0}–{1}, SYNTHETIC stand-in)",
    specLabel: "the workflow spec (the construct canvas — edit the nodes, wiring, and per-node params as JSON; the run executes the spec as edited)",
    runBoundsTemplate: "the run bounds (the route's own): sync ≤ {0} nodes · job ≤ {1} nodes — the gates fire client-side before any request; the records ride the route's own seeded SYNTHETIC stand-in (never a server-side file read)",
    validateButton: "Validate the spec",
    validatingLabel: "Working…",
    runButton: "Run the workflow",
    runningLabel: "Running…",
    validLineTemplate: "valid — {0} nodes · digest {1}…",
    invalidLineTemplate: "invalid — {0} finding(s)",
    topologicalLineTemplate: "the executor's order: {0} · the canonical digest is the spec's identity — the reproduce anchor that rides every run's reproducibility block",
    runLineTemplate: "run {0} · {1} · {2} · seed {3} · {4} completed / {5} failed / {6} skipped / {7} cancelled",
    headerNode: "node",
    headerStep: "step",
    headerState: "state",
    headerErrorReason: "error / reason",
    headerArtifacts: "artifacts (kind · digest_kind · lineage)",
    reproducibilityTemplate: "reproducibility — toolkit {0} · python {1} ({2}) · {3} · spec digest {4}… · {5}",
    ledgerButton: "Refresh the runs ledger",
    ledgerReadingLabel: "Reading…",
    ledgerTitleTemplate: "The execution history ({0} runs — {1}) — select a row for the full record",
    headerRun: "run",
    headerWorkflow: "workflow",
    headerSeed: "seed",
    headerNodes: "nodes",
  },

  mlSemiSupervised: {
    selectFirstNote: "Select a dataset first — the semi-supervised lane runs over the registered frame.",
    classificationOnlyNoteTemplate: "The backend limits semi-supervised training to classification datasets and refuses others with its own 422 (\"semi-supervised training is a classification surface\"); this dataset's task is {0} — the card stays disabled rather than firing a request the backend will refuse.",
    methodSelfTrainingOption: "self-training",
    methodLabelSpreadingOption: "label spreading",
    methodLabelPropagationOption: "label propagation",
    baseEstimatorLabel: "base estimator",
    baseDefaultOption: "backend default (LogisticRegression)",
    trainButton: "Train semi-supervised",
    introNote: "The unlabeled pool arrives the way the backend understands it: leave mask_fraction empty when the target column already carries the unlabeled marker (-1), or carve a seeded fraction of labels out. The fitted model registers in the session's model store (task classification), so its predictions run through the single /api/v1/ml/predict path — select it in Evaluate.",
    labelsPreviewTemplate: "labels preview (first {0} of {1}): {2}",
    registeredSuffixTemplate: " — registered as {0}; predictions run through /api/v1/ml/predict",
    noModelSuffix: " — this method fits without a scikit-learn predict surface; no model registered",
    heldoutTitle: "Held-out evaluation",
    engineBadge: "the real evaluate_semi_supervised engine",
    evalSpecNoteTemplate: "method {0} · 3 seeded repeats · test_size 0.25 · random_state 42",
    evaluateButton: "Evaluate vs the labelled-only baseline",
    evaluatingLabel: "Submitting…",
    evalNote: "The semi-supervised method's held-out accuracy/F1 against the labelled-only baseline over seeded repeats of a test split — the honest evidence the unlabeled pool helped or did not.",
    heldoutAccuracyLabel: "held-out accuracy:",
    heldoutF1Label: "held-out F1 (macro):",
    baselineAccuracyLabel: "baseline accuracy:",
    baselineF1Label: "baseline F1 (macro):",
    deltaVsBaselineLabel: "delta vs baseline:",
    repeatsLabel: "repeats:",
    negativeDeltaNote: "A negative delta is a result, not a failure — the unlabeled pool did not help this method on this split; the seeded repeats make the number reproducible, not a promise.",
    selectFirstRegressionNote: "Select a dataset first — the semi-supervised regression lane runs over the registered frame.",
    regressionRefusalNoteTemplate: "The part26 R21 regression lane refuses classification datasets by design — its ensemble-agreement self-training fits CONTINUOUS targets only; this dataset's task is {0} — the classification card above is the one for it (each surface refuses the other's datasets, never a request the backend will 422).",
    regressionTitle: "Semi-supervised regression (part26 R21)",
    regressionBaseDefaultOption: "backend default (ridge)",
    regressionTrainButton: "Train semi-supervised regression",
    regressionTrainingLabel: "training…",
    regressionIntroNote: "Bootstrap clones vote per unlabeled row; a row joins the labeled pool only when the ensemble's per-row standard deviation falls under the quantile threshold (the ensemble-mean becomes its pseudo-label). The holdout carves from the LABELED pool BEFORE pseudo-labeling and the answer reports MAE/RMSE/R2 for BOTH the supervised baseline and the semi-supervised fit on the same rows — the comparison is the deliverable, never a promise the unlabeled pool helps.",
    labeledRowsTemplate: "labeled rows: {0} → {1} (+{2} pseudo)",
    stoppingTemplate: "stopping: {0}",
    fitSecondsTemplate: "fit: {0}s",
    holdoutRowsTemplate: "holdout: {0} rows",
    auditCaption: "the per-iteration pseudo-label audit",
    headerIter: "iter",
    headerCandidates: "candidates",
    headerAccepted: "accepted",
    headerRejected: "rejected",
    headerMeanSigma: "mean σ",
    headerThreshold: "threshold",
    baselineCaption: "the supervised-baseline comparison on the same holdout",
    headerModel: "model",
    headerMae: "MAE",
    headerRmse: "RMSE",
    headerR2: "R²",
    rowSupervisedBaseline: "supervised baseline",
    rowSemiSupervisedRow: "semi-supervised",
  },

  mlExplainability: {
    selectFirstNote: "Select a trained model in Evaluate or Compare — the SHAP explanation runs over that model's own training dataset's feature matrix (a bounded, explicitly reported sample).",
    maxRowsLabel: "max rows",
    figureArtifactsLabel: "figure artifacts",
    explainButton: "Run the SHAP explanation",
    explainingLabel: "Explaining…",
    modelDatasetLineTemplate: "model {0} · dataset {1}",
    introNote: "The explain lane rides POST /api/v1/ml/explain — the real pharmaml.ml.explain.shap_summary engine (the tree-family SHAP lane) over the first max_rows rows of the model's dataset: the per-feature mean |SHAP| ranking, the bounded beeswarm preview, and the optional importance + beeswarm figure artifacts (digest-verified downloads below). Non-tree estimators are refused honestly with the engine's own message naming the permutation-importance sibling. The uncertainty surface that also runs today is the Applicability Domain stage's bootstrap ensemble (stage 10): per-row prediction_sd, the uncertainty_threshold cut and the reliable verdict.",
    workflowArtifactsTitle: "ML workflow artifacts",
    conformalTitle: "Conformal calibration",
    conformalDescription: "the distribution-free interval / label-set lane over the selected trained model — the model-evaluation family's conformal-regression and conformal-classification routes",
    conformalSelectFirstNote: "Select a trained model in Evaluate or Compare — the conformal lane calibrates that model's own intervals or label sets over a bounded slice of its dataset.",
    alphaLabel: "alpha",
    calibrationRowsLabel: "calibration rows",
    testRowsLabel: "test rows",
    smilesColumnLabel: "SMILES column (scaffold coverage)",
    smilesNoneOption: "(none — no coverage table)",
    conditionalLabel: "conditional mode",
    conditionalSplitOption: "split (marginal)",
    conditionalLabelOption: "label (label-conditional)",
    conformalButton: "Run the conformal calibration",
    calibratingLabel: "Calibrating…",
    conformalIntroNote: "The calibration and test slices ride the bounded column bridge over the model's own dataset (the AD stage's lane — the first N rows calibrate, the next M score). Honest caveat: when the model trained on the full frame these rows overlapped training — the finite-sample guarantee needs exchangeable held-out rows; train with a split carve (the Configure Split/CV stage) and calibrate on rows the model never saw.",
    catalogErrorTemplate: "the family catalog could not be fetched: {0}",
    sliceLineTemplate: "slice assembled: {0} calibration rows · {1} test rows · skipped {2} non-numeric/label-less rows · dataset {3} rows",
    sliceTruncatedSuffix: " (column fetches truncated)",
    sliceSmilesSuffixTemplate: " · SMILES column \"{0}\"",
    regLineTemplate: "split-conformal intervals — alpha {0} · radius {1} · mean width {2} · {3} calibration rows · rank {4}",
    intervalPlotTitle: "interval plot — the prediction per test row with the conformal lower/upper bounds",
    noIntervalsNote: "the answer carries no per-row intervals — no interval plot is possible; the aggregate blocks below stay the honest summary",
    perRowNote: "the response carries per-row lower/prediction/upper but no per-row actual labels — no actual points are drawn; the empirical coverage line below stays the aggregate answer, never a per-row verdict",
    headerRow: "row",
    headerPrediction: "prediction",
    headerLower: "lower",
    headerUpper: "upper",
    first20IntervalsTemplate: "first 20 of {0} interval rows rendered",
    empiricalCoverageTemplate: "empirical coverage (never the guarantee): {0}{1} covered{2}",
    headerScaffoldGroup: "scaffold/group",
    headerNTest: "n_test",
    headerNCovered: "n_covered",
    headerCoverage: "coverage",
    headerMeanSize: "mean size",
    clsLineTemplate: "conformal label sets — alpha {0} · conditional {1} · {2} calibration rows · classes {3}{4}",
    thresholdSuffixTemplate: " · threshold {0}",
    labelThresholdsTemplate: "label-conditional thresholds: {0}",
    headerPredictionSet: "prediction_set",
    headerSetSize: "set_size",
    headerCovered: "covered",
    first20LabelSetsTemplate: "first 20 of {0} label-set rows rendered",
    clsNoPlotNote: "label sets are categorical — no numeric lower/upper per row, so no interval plot exists for this lane; the empirical coverage line and the per-class table stay the honest summary",
    clsEmpiricalTemplate: "empirical coverage (never the guarantee): {0}{1} covered{2} · mean set size {3}",
    headerClass: "class",
  },

  mlMultiresponse: {
    introNote: "The part17 §5 (M1) lane over the REAL in-tree backend (ml/multiresponse.py): the generic multi-target supervised pipeline the domain lanes (drug-response, response models, multi-objective HPO) never were — the strategy registry with each mechanism STATED (native 2-D Y: PLS2 / MultiTaskElasticNet / Ridge / KNN / trees / MLP; wrapper: MultiOutputRegressor per-target clones — the only honest route for SVR/GBR; chain: RegressorChain's predicted-target feed), the split-first leakage-safe trainer (feature preprocessing and per-target scalars fit on the train partition only), the per-target evaluation surface (R2 / RMSE / MAE / MSE / explained variance per target — never hidden behind the uniform/weighted aggregates reported alongside), the bounded residual samples, the target correlation matrix, k-fold CV over the same full procedure, the §5.6 persistence contract riding every model, ordered multi-column predictions with per-target inverse scaling, and the joblib export through the REAL save_model lane. The per_target missing lane rides the wrapper mechanism only — the masked multi-task approach, implemented and tested; the seeded demo frame is SYNTHETIC and labelled so wherever it travels.",
    baseEstimatorLabel: "base estimator (per-target clone source)",
    missingStrategyLabel: "missing-value strategy",
    completeCaseOption: "complete_case (drop rows missing any target)",
    perTargetOption: "per_target (masked multi-task, wrapper only)",
    datasetLabel: "dataset (empty = the seeded SYNTHETIC demo frame)",
    demoOption: "demo (synthetic, 240x5+3)",
    cvFoldsLabel: "cv folds",
    testSizeLabel: "test size",
    randomSeedLabel: "random seed",
    groupColumnLabel: "group column (optional — group-aware split)",
    groupColumnPlaceholder: "e.g. batch",
    targetWeightsLabel: "target weights (optional, comma-separated, one per target)",
    targetWeightsPlaceholder: "e.g. 3, 1, 1",
    featurePreprocessLabel: "feature preprocessing (impute + scale)",
    targetScalingLabel: "per-target scaling (train-fit, inverse on predict)",
    featureColumnsTemplate: "feature columns ({0} selected)",
    targetColumnsTemplate: "target columns ({0} selected, ≥ 2 required — the stable order is the selection order)",
    trainButton: "Train the multi-response model",
    trainingLabel: "Training…",
    mechanismLineTemplate: "mechanism {0} · {1}",
    sampleWeightsSupportedPhrase: "sample weights supported",
    noSampleWeightsPhrase: "no sample weights in its fit",
    registryLoadingPhrase: "the registry loads on mount",
    demoProvenancePhrase: "the seeded SYNTHETIC demo frame — every number is a model estimate over generated data, never an experimental fact",
    datasetProvenanceTemplate: "dataset {0}",
    metaLineTemplate: "· split {0} ({1} train / {2} test) · usable rows per target {3} · fit {4}s · model {5} · run {6}",
    mseLabel: "MSE",
    explainedVarLabel: "explained var",
    testRowsSuffixTemplate: "{0} test rows",
    aggregatesLineTemplate: "aggregates — uniform: R2 {0} RMSE {1} · weighted: R2 {2} RMSE {3} · CV {4}",
    aggregatesSuffix: " (the aggregate rides alongside, never instead — a weak target cannot hide)",
    correlationTitle: "target correlation matrix (complete-case Pearson)",
    residualsTitle: "predicted vs actual (residual analysis, per target)",
    residualSampleTemplate: "{0}: {1} of {2} test rows sampled (the bound is {3}, reported — never silent)",
    exportButton: "Export the model (joblib artifact)",
    exportArtifactTemplate: "artifact {0} · {1} · {2} bytes (digest-verified download below)",
    predictionsTitle: "predictions (the STABLE contract target order, raw units) — rows as a JSON array",
    predictModelIdPlaceholder: "model id (a train above fills it)",
    predictButton: "Predict",
    predictingLabel: "Predicting…",
    modelsListTitle: "the session's multi-response models — the comparison surface (per-target R2 side by side)",
    headerModel: "model",
    headerStrategy: "strategy",
    headerTargets: "targets",
    headerPerTargetR2: "per-target R2",
    headerUniformR2: "uniform R2",
  },

  mlExperimentalDesign: {
    introNote: "The part17 §6 (R1) lane over the REAL in-tree backend (ml/rsm.py): the design generators (the CCD with its rotatable alpha disclosed — the axial runs sit OUTSIDE the declared ranges, stated never hidden; Box-Behnken; the full 2^k factorial), the coded/actual run tables with blocks and seeded randomisation, the second-order fit with its ANOVA partition (pure error / lack-of-fit only where replicated design points exist — nulls elsewhere, never invented), the diagnostics (R2 / adj R2 / pred R2 / PRESS / leverage / studentised residuals / Cook's distance with STATED thresholds), hierarchy notes (flagged, never auto-removed), the aliasing disclosure, the contour and desirability grids, the Derringer-Suich multi-response optimiser (confined to the declared ranges — it cannot extrapolate by construction), and the joblib export through the REAL save_model lane. The seeded demo experiment is SYNTHETIC with KNOWN noise-free surfaces — labelled so wherever it travels.",
    registryLineTemplate: "registry: {0} — goals: {1} · the demo frame: {2} ({3} runs, {4}, synthetic)",
    factorsTitle: "factors (the declared ranges drive the coded transform)",
    headerName: "name",
    headerLow: "low",
    headerHigh: "high",
    headerUnit: "unit",
    removeButton: "remove",
    addFactorButton: "add factor",
    alphaTypeLabel: "alpha type (CCD)",
    alphaRotatableOption: "rotatable — (2k)^(1/4)",
    alphaFacedOption: "faced — alpha = 1",
    alphaCustomOption: "custom",
    centerPointsLabel: "center points",
    seedLabel: "seed",
    randomizeLabel: "randomize within blocks",
    blocksLabel: "two-block CCD split",
    generateButton: "Generate design",
    generatingLabel: "Generating…",
    designLineTemplate: "{0} · {1} runs · centers {2} · replicates {3} · blocks {4}",
    blocksYesPhrase: "yes (2)",
    blocksNoPhrase: "no",
    alphaSuffixTemplate: " · alpha {0}",
    censusSuffixTemplate: " · census {0}",
    headerOrder: "order",
    headerRun: "run",
    headerType: "type",
    headerBlock: "block",
    observedLabel: "observed results (empty = the seeded SYNTHETIC demo experiment)",
    demoExperimentOption: "demo (synthetic, 17 runs, KNOWN surfaces)",
    confidenceLabel: "confidence",
    responseColumnsTemplate: "response columns ({0} selected — the factor columns must ALSO be present in the dataset)",
    fitButton: "Fit response surface",
    fittingLabel: "Fitting…",
    exportBundleButton: "Export the bundle (joblib)",
    artifactLineTemplate: "artifact {0} · {1} B · digest {2}…",
    fitLineTemplate: "{0} → {1} · {2} runs{3} · {4} terms · df {5} · {6}",
    droppedSuffixTemplate: " · {0} dropped (complete-case, reported)",
    syntheticDemoPhrase: "SYNTHETIC demo (labelled)",
    datasetPhraseTemplate: "dataset {0}",
    aliasingTemplate: "aliasing disclosure: {0}",
    responseStatsTemplate: "{0} (R2 {1} · adj {2} · pred {3} · RMSE {4} · outliers {5} · influential {6})",
    headerTerm: "term",
    headerEstimate: "estimate",
    headerStdError: "std error",
    headerT: "t",
    headerP: "p",
    headerCi95: "CI (95%)",
    anovaLineTemplate: "ANOVA — regression F {0} · pure error {1} · lack-of-fit {2} (nulls where the data cannot support the test — never invented)",
    pureErrorNullPhrase: "null (no replicates)",
    lackOfFitNullPhrase: "null (no replicated design points)",
    presentPhrase: "present",
    diagnosticsLineTemplate: "fitted-vs-observed: {0} rows — the first residual {1} · leverage {2} · Cook's {3}",
    headerModel: "model",
    headerFactors: "factors",
    headerResponses: "responses",
    headerRuns: "runs",
    headerRank: "rank",
    predictModelIdLabel: "model id (a fit above fills it)",
    pointsLabel: "points (JSON array of factor rows, ACTUAL units)",
    predictSurfaceButton: "Predict the surface",
    predictingSurfaceLabel: "Predicting the surface…",
    headerZone: "zone",
    extrapolationTemplate: "extrapolation flagged on {0} point(s) — {1}",
    factorXLabel: "factor x",
    factorYLabel: "factor y",
    responseSurfaceOption: "one response's surface",
    desirabilityOverlayOption: "combined desirability overlay",
    gridPointsLabel: "grid points",
    contourResponseLabel: "response",
    exploreButton: "Explore the surface",
    griddingLabel: "Gridding…",
    fixedFactorsTemplate: "other factors held fixed: {0}",
    goalsTitle: "desirability goals (one per response — the bounds fall back to the OBSERVED design min/max when left empty, stated per goal)",
    headerResponse: "response",
    headerGoal: "goal",
    headerTarget: "target",
    headerWeight: "weight",
    goalMaximizeOption: "maximize",
    goalMinimizeOption: "minimize",
    goalTargetOption: "target",
    goalRangeOption: "in range",
    optimiseButton: "Optimise the responses",
    optimisingLabel: "Optimising…",
    combinedDesirabilityTemplate: "combined desirability {0}",
    headerPrediction: "prediction",
    headerD: "d",
    headerBounds: "bounds",
    sensitivityTemplate: "sensitivity: {0}",
    headerAlternative: "alternative",
    headerDAlternative: "D",
    headerSettings: "settings",
    headerPredictions: "predictions",
  },

  mlExport: {
    exportButton: "Export the predictions",
    exportingLabel: "Exporting…",
    downloadButtonTemplate: "Download {0}",
    exportNote: "Exports the LAST predictions block from Evaluate — the prediction column plus one probability column per class — as a real registered table artifact (POST /api/v1/visualization/table), then downloads it through the token-header lane with the served digest verified.",
    artifactLineTemplate: "artifact {0} · {1} bytes · sha256 {2}… — the download rides the token-header lane and verifies the served digest.",
  },
  /**
   * part27 Phase 6 (flight 54 — the Statistical Distributions annex lane,
   * the Machine Learning workspace continuing, round r532) — the stage's
   * own prose rides the live locale through this branch: the card title,
   * the two-slot description with the family counts, the catalog-failure
   * banner lead, the family-kind select with its optgroup labels, the
   * item-78 family badges with the units lead, the four gating pointers
   * (points/probabilities/size/seed), the evaluation/quantiles/sample
   * buttons with their busy labels, the sr-only caption with the item-78
   * measure words, and the moments/sample/GoF report templates. Every
   * VALUE stays machine — the kind option tokens, the parameter keys
   * with their backend rules, the units strings, the math column headers
   * (x, CDF P(X ≤ x), P(X = x), f(x)  (density)), the q(·) quantile
   * line, and the honest-null phrases ("not defined", "n/a", "no
   * statistic") stay page-local verbatim. The English values are
   * byte-identical to the lane's pre-flight literals (the frozen anchors
   * in the twin); the Persian is a real translation under the flight-1
   * rules (scipy, PDF/PMF, CDF, PPF, [0, 1], [2, 100000], p stay Latin
   * inside the Persian prose).
   */
  mlDistributions: {
    title: "Statistical Distributions",
    headerNoteTemplate: "The nine scipy-backed families (part25 Phase 13): {0} continuous densities + {1} discrete masses — the PDF/PMF + CDF, the PPF quantiles, seeded sampling and the goodness-of-fit diagnostics, each against the real backend.",
    catalogErrorTemplate: "The distribution catalog failed to load: {0}",
    familyKindLabel: "Family kind",
    continuousGroupLabel: "Continuous (density)",
    discreteGroupLabel: "Discrete (probability mass)",
    familyBadgeContinuous: "continuous · PDF",
    familyBadgeDiscrete: "discrete · PMF",
    unitsLeadTemplate: "— units/scale: {0}",
    needPointsError: "Provide at least one finite evaluation point.",
    needProbsError: "Provide at least one probability in [0, 1].",
    sizeError: "The sample size must be an integer in [2, 100000].",
    seedError: "The seed must be a non-negative integer.",
    measureWordDensity: "density",
    measureWordMass: "probability mass",
    captionTemplate: "The {0} and the CDF at the evaluation points",
    pointsLabel: "Evaluation points",
    evaluateButton: "Evaluate",
    evaluatingLabel: "Evaluating…",
    probabilitiesLabel: "Probabilities (PPF input)",
    quantilesButton: "Quantiles",
    computingLabel: "Computing…",
    sampleSizeLabel: "Sample size",
    seedLabel: "Seed",
    sampleButton: "Draw sample",
    drawingLabel: "Drawing…",
    momentsTemplate: "Moments — mean {0}, std {1}, median {2}, skew {3}, excess kurtosis {4} (a missing moment is \"not defined\", never fabricated)",
    sampleLineTemplate: "n {0} · seed {1} · first 12: {2}",
    sampleMomentsTemplate: "Sample mean {0} (population {1}) · sample std {2} (population {3})",
    goodnessOfFitTemplate: "Goodness of fit — {0}: {1}, p {2}, verdict {3}",
  },
  /**
   * part27 Phase 6 (flight 55 — the Data Cleaning & Sampling annex lane,
   * the Machine Learning workspace continuing, round r533) — the two
   * cards' chrome rides the live locale through this branch: the
   * cleaning card's title, the catalog line's template with its loading
   * phrase, the failure banner lead, the chain label with its
   * malformed-JSON pointer, the three buttons with their busy labels,
   * the audit lines' words and templates (dry run/applied, the fit-scope
   * lead, changed/dropped, the rows-out suffix, the learned suffix, the
   * per-row reason, the frozen-params lead, the registration lead and
   * tail, the derived-registry title and record line); and the sampling
   * card's title, the designs' catalog template with its loading phrase,
   * the design label, the nine design display names, the n/seed labels
   * with the seed suffixes, the Draw button with its busy label, and
   * the drawn/inclusion lines' words and templates. Every VALUE stays
   * machine — the op kind tokens, the request vocabulary, the backend's
   * own rules/splits note/reasons/statement/JSON rendered verbatim, the
   * design ids, the counts. The English values are byte-identical to the
   * lane's pre-flight literals (the frozen anchors in the twin); the
   * Persian is a real translation (kind + params, JSON, n, N, k stay
   * Latin inside the Persian prose).
   */
  mlCleaningSampling: {
    cleaningTitle: "Data cleaning (auditable, dry-run first)",
    cleaningCatalogTemplate: "{0} operation kinds · {1} learn from data (fit on the training table, frozen everywhere else)",
    loadingCatalog: "loading the catalog…",
    catalogFailedTemplate: "catalog failed: {0}",
    chainLabel: "Operation chain (kind + params, applied top to bottom)",
    chainMalformed: "the chain JSON is malformed — not applied",
    previewingLabel: "previewing…",
    previewButton: "Preview (dry run)",
    applyingLabel: "applying…",
    applyButton: "Apply + register derived",
    undoingLabel: "undoing…",
    undoButton: "Undo last step",
    dryRunWord: "dry run",
    appliedWord: "applied",
    fitScopeLead: "fit scope:",
    changedWord: "changed",
    droppedWord: "dropped",
    rowsOutSuffixTemplate: " · {0} rows out",
    learnedSuffix: " · learned from the fit table",
    rowReasonTemplate: "row {0}: {1}",
    frozenParamsTemplate: "frozen: {0}",
    registeredDerivedLead: "registered derived dataset",
    registeredTailTemplate: "({0}, {1} rows)",
    derivedRegistryTitleTemplate: "Derived-dataset registry ({0})",
    derivedRecordTemplate: "{0} — {1} · {2} rows · from {3}",
    samplingTitle: "Sampling designs (probability vs non-probability)",
    samplingCatalogTemplate: "{0} probability designs (inclusion probabilities + weights) · {1} non-probability designs (honestly not representative)",
    loadingDesigns: "loading the designs…",
    designLabel: "Design",
    designSimpleRandom: "Simple random (n of N)",
    designSystematic: "Systematic (every k-th)",
    designStratified: "Stratified (proportional)",
    designCluster: "Cluster (whole wards)",
    designMultistage: "Multistage (two-stage)",
    designConvenience: "Convenience (non-probability)",
    designSnowball: "Snowball (non-probability)",
    designQuota: "Quota (non-probability)",
    designPurposive: "Purposive (non-probability)",
    nLabel: "n (target size)",
    seedLabel: "Seed",
    seedRequiredSuffix: "(required, reproducible)",
    seedUnusedSuffix: "(unused)",
    drawButton: "Draw sample",
    drawingLabel: "drawing…",
    drawnLineTemplate: "{0} of {1} rows drawn",
    probabilityDesignWord: "probability design",
    nonProbabilityDesignWord: "non-probability design",
    inclusionLead: "inclusion probabilities:",
    weightsLead: "weights:",
  },
  /**
   * part27 Phase 6 (flight 56 — the Algorithm Catalog annex lane, the
   * Machine Learning workspace continuing, round r534) — the stage's own
   * prose rides the live locale through this branch: the title template
   * with its {0} card count, the policy note, the failure banner lead,
   * the nine category chips' display labels, the search placeholder,
   * the search/clear buttons with the busy label, the loading-category
   * phrase, the empty-query pointer, and the model card's eight field
   * labels. Every VALUE stays machine — the entry names, the status
   * vocabulary, the tags, the hyperparameter names, the whole card
   * prose, the machine category keys riding ?category=, the typed query,
   * and the backend's own error strings stay page-local verbatim. The
   * English values are byte-identical to the lane's pre-flight literals
   * (the frozen anchors in the twin); the Persian is a real translation
   * (native / external / reference, visualization, mode collapse stay
   * Latin inside the Persian prose).
   */
  mlAlgorithmCatalog: {
    titleTemplate: "Algorithm catalog ({0} cards)",
    headerNote: "Every requested algorithm categorised and carded — the seven model-card fields plus the engine audit (native / external / reference: a reference card ships no engine and says so).",
    catalogFailedTemplate: "catalog failed: {0}",
    needQuery: "the search query must not be empty",
    categorySupervisedClassification: "Supervised classification",
    categorySupervisedRegression: "Supervised regression",
    categoryClustering: "Clustering (unsupervised)",
    categoryDimensionalityReduction: "Dimensionality reduction",
    categoryAnomalyDetection: "Anomaly detection",
    categoryReinforcementLearning: "Reinforcement learning",
    categoryEvolutionaryOptimization: "Evolutionary optimization",
    categoryNeuralArchitecture: "Neural architectures",
    categoryFramework: "Frameworks",
    searchPlaceholder: "search name, task, engine, limitations — e.g. visualization, mode collapse",
    searchingLabel: "searching…",
    searchButton: "Search",
    clearButton: "Clear",
    loadingCategoryLabel: "loading the category…",
    fieldTask: "Task:",
    fieldSchema: "Schema:",
    fieldHyperparameters: "Hyperparameters",
    fieldValidation: "Validation:",
    fieldResources: "Resources:",
    fieldLimitations: "Limitations:",
    fieldPersistence: "Persistence:",
    fieldEngine: "Engine:",
  },
  /**
   * part27 Phase 6 (flight 57 — the Feature Selection annex lane, the
   * Machine Learning workspace continuing, round r535) — the stage's own
   * prose rides the live locale through this branch: the card title with
   * its policy note, the method options' prose halves, the cv control's
   * prose half, the run button with its busy label, the three
   * client-side gating pointers (dataset/k/cv), the empty state, the
   * report lead's {0}/{1} template with its two scope phrases, the
   * no-survivor note, the frequency table's three headers, the
   * never-fallback, and the no-predictive-relevance honesty claim.
   * Every VALUE stays machine — the method family tokens (f_classif,
   * mutual_info, variance, redundancy), the request vocabulary (k, cv,
   * the — method · k · cv · engine echo tail), the selected column
   * names, the per-fold sets, the 5/5-style counts, the variance scores,
   * and the host's own selection note and fewer-than-k reason stay
   * page-local verbatim. The English values are byte-identical to the
   * lane's pre-flight literals (the JSX &rsquo; entity rendered — the
   * frozen anchors in the twin); the Persian is a real translation
   * (Top-K, part25, f_classif, |r|, [2, 10], fold stay Latin inside the
   * Persian prose).
   */
  mlFeatureSelection: {
    title: "Feature selection — the leakage-safe Top-K lane",
    headerNote: "part25 Phase 3 over the registered dataset: supervised methods select INSIDE each CV fold (the held-out rows never influence the selection); unsupervised methods never claim predictive relevance. The report carries the per-fold selections, the frequency table and the engine version.",
    methodLabel: "Method",
    methodOptionFClassif: "f_classif (supervised, fold-aware)",
    methodOptionMutualInfo: "mutual_info (supervised, fold-aware)",
    methodOptionVariance: "variance (unsupervised)",
    methodOptionRedundancy: "redundancy (unsupervised, |r| pruning)",
    cvLabel: "cv (supervised only)",
    runButton: "Run the selection (sync)",
    selectingLabel: "Selecting…",
    needDataset: "select a dataset first — the selection runs over the registered frame",
    kInvalid: "k must be a positive integer (the backend validates, never clamps)",
    cvInvalid: "cv must be an integer in [2, 10] (the route's own bound)",
    emptyState: "Select a dataset first — the selection runs over the registered frame’s numeric feature matrix.",
    selectedCountTemplate: "{0} column(s) selected in {1}",
    selectedInEveryFold: "every fold",
    selectedInFullFrame: "the full-frame pass",
    noColumnSurvived: "No column survived every fold — the frequency table below shows each column’s own count.",
    headerFeature: "Feature",
    headerFoldsSelected: "Folds selected",
    headerVarianceScore: "Variance score",
    headerPerFoldSets: "Per-fold sets",
    neverSelected: "never",
    noPredictiveRelevance: "No predictive relevance is claimed for this method — a high-variance or non-redundant feature is not an informative one.",
  },
  /**
   * part27 Phase 6 (flight 58 — the AD-method catalog annex lane, the
   * Machine Learning workspace continuing, round r536) — the stage's own
   * prose rides the live locale through this branch: the card title with
   * its description, the read button with its busy label, the table's
   * aria-label with its three column headers, the two column-list
   * captions, and the busy/empty states. Every VALUE stays machine —
   * the four AD entry-point routes, the backend engine names, the
   * default parameter keys, the shared result columns, the Williams
   * plot's own columns, and the backend's own error string rendered
   * verbatim, never localized. The English values are byte-identical to
   * the lane's pre-flight literals (the JSX &rsquo; entity rendered —
   * the frozen anchors in the twin); the Persian is a real translation
   * (AD and Williams stay Latin inside the Persian prose, and the
   * Persian title is the flight-4 stage vocabulary's own label).
   */
  mlAdMethodCatalog: {
    title: "The applicability-domain method catalog",
    description: "The registry’s own answer — the four AD entry points with their backend engines and default parameters, the shared result columns and the Williams plot’s own columns. The AD cards’ method pickers above are checked against this, never the other way round.",
    readButton: "Read the catalog",
    readingLabel: "Reading…",
    tableLabel: "The AD entry points",
    headerEntryPoint: "Entry point",
    headerBackendEngine: "Backend engine",
    headerDefaults: "Defaults",
    resultColumnsLabel: "Shared result columns",
    williamsColumnsLabel: "Williams plot columns",
    busyState: "Reading the AD catalog…",
    emptyState: "Read the catalog to see the four analyze lanes’ live registry answer (routes, engines, defaults, result columns).",
  },
  /**
   * part27 Phase 6 (r537 — the thirty-rounds firing continuing) — the
   * Datasets Validate stage lane rides the live locale through this
   * branch: the profile action's button label with its busy label, the
   * pre-run empty state, and the stage-local ProfileVariables evidence
   * table's eight column headers. The English values are byte-identical
   * to the stage's pre-flight literals (the JSX &apos; entity normalized
   * to the rendered apostrophe — the frozen anchors in the twin); every
   * VALUE stays machine — the profile_frame table-level keys (n, n_var,
   * n_cells, n_cells_missing, n_duplicates, memory_bytes), the
   * per-variable stats keys (kind, n, n_missing, n_distinct, mean, min,
   * max) and their numbers, the backend's own column names and kind
   * vocabulary, the profile_frame token, and the DataQualityCard's own
   * component-local chrome below (its own lane to come) — so only the
   * chrome localizes; the Persian is a real translation under the
   * flight-1 rules (the profile_frame token stays Latin inside the
   * Persian prose).
   */
  datasetsValidate: {
    profileButton: "Profile the dataset",
    profilingLabel: "Profiling…",
    emptyState: "profile_frame's table-level statistics and the per-variable profiles (missing values, distinct counts, constants, duplicate rows) render here after the run.",
    headerColumn: "column",
    headerKind: "kind",
    headerN: "n",
    headerMissing: "missing",
    headerDistinct: "distinct",
    headerMean: "mean",
    headerMin: "min",
    headerMax: "max",
  },
  /**
   * part27 Phase 6 (flight 60 — the Clean / Standardize / Select Columns
   * stage lane, the Datasets workspace closing, round r538) — the stage
   * body rides the live locale through this branch: the need-dataset
   * pointer, the Standardize workbench (the title, the SMILES-column
   * label, the three checkbox labels, the submit pair with its busy
   * label, the derived-registration note, the Select-the-derived-dataset
   * action), and the Prepare-endpoint workbench (the title, the four
   * field labels with the output column's aria name, the auto-detect
   * option, the prepare pair with its busy label). The English values
   * are byte-identical to the stage's pre-flight literals (the JSX
   * `&apos;` entity normalized to the rendered apostrophe — the frozen
   * anchors in the twin); every VALUE stays machine — the report lines
   * (rows → changed/unchanged/rejected, ops, the derived-dataset spans,
   * the endpoint conversion report), the unit vocabulary (nM…pM), the
   * aggregate rules (median/mean/first/keep), the column names, the
   * `select…` placeholders, and the endpoint note's −log10(value [M])
   * statement (the &nbsp;/&lt; entity forms) — so only the chrome
   * localizes; the Persian is a real translation under the flight-1
   * rules (REINVENT4, SMILES, pIC50/pKi, EC50/IC50, QSAR stay Latin
   * inside the Persian prose).
   */
  datasetsClean: {
    needDataset: "Select a dataset in Inspect to see the loader's column policy and arm the standardization action.",
    standardizeTitle: "Standardize — the Clean stage's verb (the REINVENT-style engine)",
    smilesColumnLabel: "SMILES column",
    tautomerCheck: "canonical tautomer pass (applied first)",
    chainCheck: "REINVENT4 chain (fragment → salts → uncharge → cleanup → gates)",
    unchargeCheck: "uncharge (the chain's step 4)",
    standardizeButton: "Standardize → derived dataset",
    submittingLabel: "Submitting…",
    standardizeNote: "The standardized frame registers as a NEW derived dataset (provenance — source id, column, ops — carried in its view); the source dataset is never modified. Rows the engine rejects are reported below, never silently dropped.",
    selectDerivedButton: "Select the derived dataset",
    endpointTitle: "Prepare endpoint — the pIC50/pKi target lane (the potency engine)",
    endpointColumnLabel: "Endpoint column",
    endpointAutoOption: "auto-detect (EC50 / IC50 candidates)",
    unitLabel: "Unit",
    outputColumnLabel: "Output column",
    outputColumnAria: "Output column name",
    duplicateSmilesLabel: "Duplicate SMILES",
    prepareButton: "Prepare → derived dataset",
    preparingLabel: "Preparing…",
    endpointNote: "The engine converts the magnitude column to −log10(value [M]) with the unit respected and registers a NEW derived dataset whose target IS the converted column (task: regression) — exactly the regression target every QSAR model expects. Censored </> magnitudes keep their value; every dropped row is bucketed in the report, never silently dropped; the source dataset is untouched.",
  },
  /**
   * part27 Phase 6 (flight 61 — the folded feature-selection prose lane,
   * the Datasets workspace closing, round r539) — the r444 BACT fold's
   * own prose rides the live locale through this branch: the registry
   * folds the standalone Feature Selection stage into the Clean /
   * Standardize / Select Columns stage, and the folded block's three
   * loader-policy chip titles plus the real load_dataset policy
   * paragraph localize here while the block stays mounted inside the
   * clean stage (the prose is localized, the page is not restructured).
   * The English values are byte-identical to the stage's pre-flight
   * literals (the frozen anchors in the twin); every VALUE stays
   * machine — the column names riding the chips, the chip counts, and
   * the load_dataset engine token (Latin inside the Persian prose too).
   */
  datasetsFeatureSelection: {
    chipsKeptTitle: "Numeric features (kept)",
    chipsCategoricalTitle: "Categorical (kept)",
    chipsDroppedTitle: "Dropped by the loader",
    loaderPolicyNote: "The real load_dataset policy: non-numeric, non-categorical columns (IDs, free text, dates) are dropped from the feature matrix; the target column is auto-detected and its task inferred. The full frame stays available to the backend — nothing is lost server-side.",
  },
  /**
   * part27 Phase 6 (flight 62 — the Descriptor / Fingerprint Generation
   * stage lane, the Datasets workspace closing, round r540) — the
   * stage's own chrome rides the live locale through this branch, AND
   * the delegated DescriptorCatalogPanel binds the same branch itself
   * (the DistributionsLane precedent): the page carries the SMILES
   * source toggle with its two options, the column pull pair, the
   * direct-input label with its cap note and the parsed-count line's
   * over/within-cap suffixes, the arming empty state, the Descriptors
   * and Fingerprints card titles with their scientific explanations,
   * the descriptor-set label with its preview template, the compute
   * pairs with their busy label, and the catalog-applied status with
   * its clear action; the panel carries its aria label, the search
   * chrome, the family/kind filter labels with all seven option
   * labels, the status line's busy/total/selected phrases, the sr-only
   * caption and select header, the four table headers, the row-select
   * template, the undocumented-unit fallback, the item-20 estimate
   * template, the honest rdkit-only note, and the Apply pair. The
   * English values are byte-identical to the page's and panel's
   * pre-flight literals (the JSX `&apos;` entity normalized — the
   * frozen anchors in the twin); every VALUE stays machine — the
   * catalog entry ids/labels/descriptions/units/costs, the SMILES
   * lines, the counts, the MiB/KiB byte formats, the fp kind options,
   * the SuggestedValueInput knobs, and the computed-frame export
   * chrome (its own lane to come) — so only the chrome localizes; the
   * Persian is a real translation under the flight-1 rules (SMILES,
   * RDKit, Mordred, Morgan, rdkit_2d, CSV/TSV/XLSX stay Latin inside
   * the Persian prose).
   */
  datasetsDescriptorGeneration: {
    smilesSourceLabel: "SMILES source",
    sourceOptionColumn: "Dataset column",
    sourceOptionDirect: "Direct SMILES input",
    smilesColumnLabel: "SMILES column",
    pullButton: "Pull the column",
    pullingLabel: "Pulling…",
    directInputLabel: "Direct SMILES input (one per line)",
    directNote: "Arbitrary SMILES, one per line — empty lines are ignored and the chemistry engines accept 1 to 500 lines per request (the engines' own cap, enforced here before any request is sent).",
    directCountTemplate: "{0} SMILES parsed (empty lines ignored)",
    overCapSuffixTemplate: " — over the engines' {0}-line cap; trim the list before computing.",
    withinCapSuffix: " — within the engines' 1-500 cap.",
    needSmiles: "Pull a SMILES column to arm the chemistry engines.",
    descriptorsTitle: "Descriptors",
    descriptorsNote: "One numeric feature vector per molecule over the chosen set — Morgan circular-count descriptors, the full RDKit property block, or Mordred's extended calculator — the continuous feature table the ML workspaces train on.",
    descriptorSetLabel: "descriptor set",
    computeDescriptorsButton: "Compute descriptors",
    submittingLabel: "Submitting…",
    descriptorSetPreviewTemplate: "Descriptor set: {0}",
    catalogAppliedTemplate: "{0} catalog column(s) applied to the next RDKit descriptors run",
    clearButton: "clear",
    fingerprintsTitle: "Fingerprints",
    fingerprintsNote: "Fixed-length bit vectors encoding each molecule's substructure content — the similarity and ML-ready binary features. The engine answers a rows × bits matrix plus the per-row reject accounting for SMILES it cannot parse.",
    generateFingerprintsButton: "Generate fingerprints",
    panelAria: "Descriptor catalog",
    searchLabel: "Search descriptors",
    searchPlaceholder: "e.g. molecular weight",
    familyLabel: "Family",
    familyAllOption: "All families",
    familyRdkit2dOption: "RDKit 2D descriptors",
    familyFingerprintOption: "Fingerprints",
    familyMordredOption: "Mordred suite",
    kindLabel: "Kind",
    kindBothOption: "Descriptors + fingerprints",
    kindDescriptorOption: "Descriptors only",
    kindFingerprintOption: "Fingerprints only",
    searchingLabel: "Searching…",
    totalEntriesTemplate: "{0} catalog entries",
    selectedSuffixTemplate: " — {0} selected",
    captionSrOnly: "Descriptor catalog entries with unit, cost and missing-value behavior",
    selectHeaderSrOnly: "Select",
    headerDescriptor: "Descriptor",
    headerFamily: "Family",
    headerUnit: "Unit",
    headerCost: "Cost",
    selectRowTemplate: "Select {0}",
    undocumentedUnit: "undocumented",
    estimateTemplate: "Estimate for {0} rows: {1} columns, {2}.",
    exactColumnNote: "Exact-column compute accepts RDKit 2D descriptor ids only — the fingerprint/Mordred families ride their own compute lanes.",
    applyIdleButton: "Apply selected columns",
    applyCountTemplate: "Apply {0} selected columns",
  },
  /**
   * part27 Phase 6 (flight 63 — the Split / Leakage Audit stage lane,
   * the Datasets workspace closing, round r541) — the stage's own
   * chrome rides the live locale through this branch: the strategy
   * label with the conditional SMILES/group column labels and the
   * scaffold auto-detect option, the three SuggestedValueInput
   * labels with their schema-anchored explanations, the stratify
   * toggle with its legacy-lane suffix, the run pair with its busy
   * label, the group-required pointer, the pre-run empty state, the
   * side cards' rows/groups templates, the diagnostics title with its
   * balance suffix, and the group-census verdict pair (the honest
   * zero-shared lead with its two strategy-carrying suffixes and the
   * counted leakage verdict). The English values are byte-identical
   * to the stage's pre-flight literals (the JSX `&apos;` entity
   * normalized — the frozen anchors in the twin); every VALUE stays
   * machine — the strategy option tokens (auto, random, stratified,
   * scaffold, group, kennard_stone, temporal), the column names, the
   * side names (train/validation/test), the strategy=/stratified=/
   * seed= echoes, the counts, and the diagnostics aria/empty hints —
   * so only the chrome localizes; the Persian is a real translation
   * under the flight-1 rules (scaffold, kennard_stone, temporal,
   * Bemis–Murcko, ML stay Latin inside the Persian prose).
   */
  datasetsSplitLeakageAudit: {
    strategyLabel: "strategy",
    smilesColumnLabel: "SMILES column",
    smilesAutoDetect: "auto-detect",
    groupColumnLabel: "group column",
    testSizeLabel: "Test size",
    testSizeExplanation: "The fraction of rows held out for the final unbiased estimate — 0.2 is the conventional 80/20 split.",
    valSizeLabel: "Validation size",
    valSizeExplanation: "Optional third side carved from the training rows for model selection; leave empty for a two-way split.",
    stratifyCheck: "stratify",
    stratifyLegacySuffix: " (legacy lane only)",
    randomSeedLabel: "Random seed",
    randomSeedExplanation: "The RNG seed behind the row assignment — fixing it makes the split reproducible.",
    splitButton: "Run the split",
    splittingLabel: "Splitting…",
    groupColumnRequiredNote: "The group strategy needs an explicit group column — group labels are never guessed.",
    emptyState: "The backend's split engine reports each side's row count and target balance — the leakage-safe structure (a seeded holdout the ML workspace will train against). Pick a strategy for scaffold/group-honest sides: the scaffold lane holds Bemis–Murcko families whole, the group lane holds labeled cohorts whole, kennard_stone spreads the feature space, and temporal cuts in given order.",
    sideRowsTemplate: "{0} rows",
    sideGroupsSuffixTemplate: " · {0} groups",
    diagnosticsTitle: "The split diagnostics — side sizes in rows",
    diagnosticsBalanceSuffix: " + the target balance per class",
    sharedGroupsZeroLead: "0 shared groups across sides — the honest holdout",
    scaffoldHoldoutSuffixTemplate: " (Bemis–Murcko families kept whole over “{0}”)",
    groupHoldoutSuffixTemplate: " (cohorts kept whole over “{0}”)",
    sharedGroupsLeakTemplate: "{0} shared groups across sides — a leakage verdict, not a warning.",
  },
  /**
   * part27 Phase 6 (flight 64 — the Visualize stage lane, the Datasets
   * workspace closing, round r542) — the stage's two cards ride the
   * live locale through this branch: the histogram card's numeric
   * column label, the compute pair with its busy label, the figure-
   * artifact template, the pre-run empty state, and the download
   * template; and the chemistry figures card's title with its long
   * description, the registered-dataset label with its empty option,
   * the three kind-conditional input labels with the comparison's
   * empty option, the render pair with its busy label, the route note,
   * and the no-datasets pointer. The English values are byte-identical
   * to the stage's pre-flight literals (the JSX `&apos;` entity
   * normalized — the frozen anchors in the twin); every VALUE stays
   * machine — the stats dict's keys and numbers, the column names, the
   * chem kind tokens (descriptor-distributions, similarity-heatmap,
   * table-comparison), the dataset names and row counts in the
   * options, the figure result line and its two answer sentences, the
   * artifact metadata (bytes, content_type, sha256), and the handler-
   * composed digest statuses — so only the chrome localizes; the
   * Persian is a real translation under the flight-1 rules (Tanimoto,
   * matplotlib, POST /api/v1/visualization/chem stay Latin inside the
   * Persian prose).
   */
  datasetsVisualize: {
    numericColumnLabel: "Numeric column",
    computeButton: "Histogram + stats",
    computingLabel: "Computing…",
    figureArtifactTemplate: "figure artifact registered: {0} ({1} bytes) — the download rides the token-header lane and verifies the served digest.",
    downloadTemplate: "Download {0}",
    emptyState: "The stat engine computes the distribution's statistics and registers a real figure artifact — the histogram's own bins render inline after the run.",
    chemTitle: "Chemistry figures",
    chemDescription: "The chem figure families over a registered dataset — descriptor distributions, the Tanimoto similarity heatmap, and the ligand-set comparison (a second dataset + an id column). The route answers the registered figure artifact plus its honest metadata; the engines render server-side (matplotlib), so no inline arrays ride the response — this lane routes to the digest-verified download instead of fabricating a preview.",
    chemDatasetLabel: "registered dataset",
    chemDatasetEmptyOption: "— pick a registered dataset —",
    chemSmilesLabel: "smiles column (similarity-heatmap)",
    chemColumnsLabel: "columns (comma separated, optional)",
    chemSecondDatasetLabel: "second dataset",
    chemSecondDatasetEmptyOption: "— pick the other dataset —",
    chemIdColumnLabel: "id column (both tables)",
    chemRenderButton: "Generate the figure",
    chemRenderingLabel: "Rendering figure…",
    chemRouteNote: "POST /api/v1/visualization/chem — the figure registers as a real artifact; the kind's own inputs mirror the route (a smiles column for the similarity heatmap, a columns subset for the descriptor distributions, a second dataset + id column for the comparison).",
    chemNoDatasets: "No datasets registered yet — import one in the Import stage to draw its chemistry figures.",
  },
  /**
   * part27 Phase 6 (flight 65 — the Export stage lane, the Datasets
   * workspace closing, round r543) — the stage's own small body rides
   * the live locale through this branch: the format label, the export
   * pair with its busy label, the download template, and the artifact
   * line's three-slot template. The English values are byte-identical
   * to the stage's pre-flight literals (the frozen anchors in the
   * twin); every VALUE stays machine — the format options (CSV, TSV,
   * XLSX), the artifact id, the byte count, the sha256 digest prefix,
   * the filename, and the handler-composed digest statuses — so only
   * the chrome localizes; the Persian is a real translation under the
   * flight-1 rules (CSV/TSV/XLSX, sha256, X-Artifact-SHA256 stay Latin
   * inside the Persian prose).
   */
  datasetsExport: {
    formatLabel: "format",
    exportButton: "Export the dataset",
    exportingLabel: "Exporting…",
    downloadButtonTemplate: "Download {0}",
    artifactLineTemplate: "artifact {0} · {1} bytes · sha256 {2}… — the download rides the token-header lane and verifies the served digest.",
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
