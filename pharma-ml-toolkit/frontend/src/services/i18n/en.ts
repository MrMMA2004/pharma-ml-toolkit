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
      familyLegend: "Theme family (the design canvas's three documented directions)",
      familyActiveAria: "active theme family",
      familySwatchesAria: "family swatches",
      familyDocumentedOnly:
        "Documented design direction — no full token set, so not a switchable theme.",
      familyNote:
        "Mineral is the selected family and the only full theme (light + dark token sets). Spectral and Catalyst are documented alternatives — the canvas gives them direction cards, not token sets — so they are shown as evidence, never as switches. Light/Dark/System and the chart palettes apply to the active family immediately.",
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
      title: "Performance Monitoring",
      interval: "Monitor update interval (ms)",
      showOnLaunch: "Show on launch",
      cpuThreshold: "CPU warning threshold (%)",
      memoryThreshold: "Memory warning threshold (%)",
      thresholdHint:
        "Your own thresholds, clearly labeled as user-set — never a hardware or vendor claim; leave empty to keep them off.",
      hint: "Consumed by the floating performance-monitoring panel (formerly the resource monitor); persisted here so the choice survives restarts.",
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
        "offline application: no telemetry, no automatic external network calls; the backend runs locally with session-token auth (the opt-in, button-triggered update check in Software updates is the only exception)",
    },
    update: {
      title: "Software updates",
      checkButton: "Check for updates",
      checking: "Checking…",
      currentVersion: "Installed version",
      latestVersion: "Latest published version",
      releasedOn: "released",
      upToDate: "You are running the latest published release.",
      available: "A newer release is available.",
      unavailable: "The update manifest could not be reached. This machine may be offline; every scientific feature keeps working.",
      invalid: "The update manifest is not valid.",
      openRelease: "Open the release page",
      note: "Runs only when you press the button; nothing is checked or sent automatically.",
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
    "theme-family-enum": "themeFamily must be one of \"mineral\" | \"spectral\" | \"catalyst\"",
    "density-enum": "density must be \"comfortable\" | \"compact\"",
    "group-object": "{0} must be an object",
    "unknown-group-key": "unknown setting \"{0}\"",
    "charts-colorblindSafe-type": "charts.colorblindSafe must be a boolean",
    "charts-format-enum": "charts.defaultExportFormat must be \"png\" | \"svg\"",
    "notifications-toasts-type": "notifications.jobCompletionToasts must be a boolean",
    "parallelism-range": "execution.defaultParallelism must be an integer in {0}",
    "interval-range": "resourceMonitor.updateIntervalMs must be an integer in {0}",
    "monitor-visible-type": "resourceMonitor.visible must be a boolean",
    "monitor-threshold-range":
      "the warning thresholds must be empty (off) or integers in 1..100",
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
      "The workflow this workspace implements, connected to the real backend API:",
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
      "semi-supervised-learning": { label: "Semi-supervised Learning", description: "The classification lane + the semi-supervised regression lane — each refuses the other's datasets by design." },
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
      "save-checkpoint": { label: "Save Checkpoint / Export", description: "Save or import a portable tabular-model bundle, apply a compatible imported model to a registered dataset, and export the stage's digest-verified results." },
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
      "feature-generative": { label: "Feature-space GAN & diffusion — the generative model lanes", description: "FEATURE-space GAN and diffusion models over the selected dataset's feature matrix — synthetic feature-space rows, never molecular structures." },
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
      "visualize": { label: "Exposure/Response Visualization", description: "REAL figure artifacts through the four-format export stack." },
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
      "Clean/Standardize applies chemically-aware fixes, then Descriptor/Fingerprint Generation turns each structure into numeric feature vectors (the application lane), and Feature Selection trims them to the informative few.",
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
    loadingWorkspace: "Loading workspace…",
    jobToast: "Job {0} {1}",
    jobCompleted: "completed",
    jobFailed: "failed",
    jobCancelled: "cancelled",
  },
  resourceMonitor: {
    title: "Performance Monitoring",
    panelAria: "Performance Monitoring",
    moveAria: "Move panel (drag or arrow keys)",
    resizeAria: "Resize panel (drag or arrow keys)",
    toggleAria: "Toggle detail",
    closeAria: "Close performance monitoring",
    snapshotUnavailable: "Performance snapshot unavailable",
    compactAria: "Compact summary",
    compactJobs: "Jobs",
    fetching: "fetching the first snapshot…",
    healthyTitle: "backend live",
    failingTitle: "snapshot failing",
    systemSection: "System — host",
    applicationSection: "Application — backend process",
    computeSection: "Compute budget — central lane",
    computeWorkers: "Worker budget (in use / max)",
    computeNativeThreads: "Native threads (in use / max)",
    computeRam: "RAM budget (in use / total)",
    computeLiveJobs: "Jobs holding budgets",
    computeLastAdvisory: "Latest clamp advisory",
    computeDisabled:
      "the central compute lane is not wired on this backend — the per-job policy governs",
    rows: {
      cpuCores: "CPU cores",
      cpuUtilization: "CPU utilization",
      cpuTemperature: "CPU temperature",
      cpuTemperatureUnavailableHost:
        "CPU temperature not available on this host",
      cpuTemperatureUnavailableHostTemplate:
        "CPU temperature not available on this host — {0}",
      cpuTemperatureStale:
        "stale reading — the sensor did not answer the last probe; the value is the last real one",
      aboveYourThreshold: "above your threshold",
      cpuThresholdMarker: "your CPU threshold",
      memoryThresholdMarker: "your memory threshold",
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
      resultEvicted: "Result payload was evicted from the in-memory retention budget; job history remains available.",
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
      subjectIdPlaceholder: "e.g. ds-abc123",
      eventTypePlaceholder: "e.g. artifact.download",
    },
    startupRecovery: {
      recoveredTemplate: "last session recovered: {0}",
      droppedSingular: "{0} persisted row honestly dropped (version drift or corruption — reported, never silently skipped)",
      droppedPlural: "{0} persisted rows honestly dropped (version drift or corruption — reported, never silently skipped)",
      fullReport: "the full recovery report",
    },
    studioDatabase: {
      sectionAria: "Studio database",
      restoreIdPlaceholder: "backup artifact id",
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
    detailRouteNote: "GET /api/v1/capabilities/{capability_id} — the FULL registry record for one id: backend/frontend implementation references, public API symbols and engines.",
    detailLabel: "The capability id to inspect",
    detailPlaceholder: "e.g. ml.scaffold-split",
    detailEmptyId: "name a capability_id first (the census rows above carry them)",
    detailReading: "Reading…",
    detailAction: "Read the detail lane",
    backendWord: "backend",
    frontendOnly: "frontend-only implementation",
    frontendModulePrefix: "frontend source: ",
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
    description: "The diagnostics surface: dependency and scientific-tool availability, storage health, crash diagnostics, logs, recoverable job state — and the safe cache cleanup.",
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
    cleanupGuarantee: "The engine's own rule: \"Do not delete user data during diagnostic or cleanup operations.\" The cleared list is the complete inventory of the backend's derived caches — datasets, models, priors, artifacts, preferences, the job history, and the run lineage are preserved.",
    copyReportButton: "Copy diagnostic report",
    copyReportAria: "Copy the full diagnostic report (JSON) to the clipboard",
    copyReportDone: "Diagnostic report copied to the clipboard.",
    exportButton: "Download diagnostic bundle",
    exportAria: "Download the full diagnostics bundle as a local JSON file",
    exportDone: "Diagnostic bundle downloaded.",
    recentLogsTitle: "Recent log records",
    recentLogsEmpty:
      "No recent warnings, slow requests or failed requests recorded.",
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
    rowCardTemplate: "Export dataset card for {0}",
    cardButton: "Card",
    cardFormatLabel: "Card format",
    cardFormatMd: "Markdown",
    cardFormatHtml: "HTML",
    cardFormatJson: "JSON",
    cardFormatPdf: "PDF",
    cardNoticeTemplate: "Exported dataset card {0} ({1} B).",
    cardErrorPrefix: "Card export failed:",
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
    previewTitle: "What this action will do (the pre-execution preview)",
    previewBusy: "loading the names + dependencies preview…",
    previewLoadFailed: "the preview could not be loaded — the confirm buttons below still state the action's own rules",
    previewUnknown: "(unknown id)",
    previewDepsTemplate: "{0} of {1} selected id(s) are actionable in this mode — the dependencies column counts what SURVIVES",
    previewSoftVerdict: "Reversible:",
    previewPurgeVerdict: "Irreversible:",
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
    controlPlaneNote: "The registered dataset's own view — the training, prediction and applicability-domain lanes below all reference this dataset_id; the authoritative frame stays server-side (the control-plane rule).",
    requestFailedPrefix: "Request failed:",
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
    requestFailedPrefix: "Request failed:",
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
    loaderPolicy: "The validation view comes from the registered dataset's own loader policy — target auto-detection, task inference, non-numeric column dropping — this frame does not re-derive or override any of it; the training matrix itself never crosses the JSON boundary (the control-plane rule).",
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
    transformerNote: "The tabular Transformer rides the same tabular train lane with its OWN architecture keys — d_model/heads/n_blocks/dim_feedforward compose the request; the MLP-only keys never ride it (the backend validates per-network and 422s an unknown key honestly). From scratch, every time: no pretrained molecular transformer is claimed anywhere.",
    mlpNote: "The overrides validate BEFORE any request fires — an invalid body never leaves the page. The activation tokens are the backend's own accepted vocabulary (`relu`, `tanh`, `gelu`, `sigmoid`); the estimator validates `dropout` in [0, 1) with its own actionable error — surfaced verbatim, never pre-faked.",
    transformerDModelAria: "transformer d_model",
    transformerHeadsAria: "transformer heads",
    transformerBlocksAria: "transformer blocks",
    transformerFeedforwardAria: "transformer feedforward",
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
    tuneToggleAria: "arm the hyperparameter search",
    searchBlockAria: "the tune search block",
    tuneSamplerAria: "the tune sampler",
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
    figureNote: "The artifact preserves the fit's own diagnosis — the train versus validation loss curves — as a publication figure. It registers the Monitor stage's actual series as a REAL figure artifact — `POST /api/v1/artifacts/figure` with the per-epoch points, built through the four-format export stack (lossless TIFF codecs included), then downloaded through the token-header lane with the served digest verified.",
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
    exportNote: "Exports the LAST predictions block from Evaluate — the prediction column plus one probability column per class — as a real registered table artifact (POST /api/v1/visualization/table with the backend's own {0}-row cap mirrored client-side), then IMMEDIATELY saves it through the verified lane (r734 part31 §4.8: one click — register, save, verify; a cancelled dialog resolves neutral and the Download button retries).",
    savedLineTemplate: "saved {0} · {1} bytes via the {2} lane — the digest was verified before the write",
    saveCancelledLine: "the save dialog was cancelled — nothing was written; the artifact stays registered, so the Download button can retry any time",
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
    exportSourceAria: "export source",
    efficiencyModeAria: "the efficiency mode",
    pruningScopeAria: "the pruning scope",
  },
  dlGnn: {
    lineageNote: "The REAL GraphClassifier (conv stack → pool → linear head) over inline graphs or the synthetic motif fixture",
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
    gnnSourceAria: "gnn source",
    gnnConvAria: "gnn conv",
    gnnPoolAria: "gnn pool",
    explainMethodAria: "the explain method",
    graphsToExplainAria: "the graphs to explain",
    itersLabel: "iters (optimizer methods)",
    labelsInputLabel: "labels (pgexplainer only — JSON list)",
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
    molecularDatasetAria: "the molecular lane's dataset",
    smilesColumnAria: "the SMILES column",
    smilesPredictAria: "the SMILES to predict",
  },
  dlSequence: {
    lineageNote: "The REAL 1-D temporal conv (kernel → batch-norm → ReLU, avg+max pool) over 3-D sequences or the motif fixture",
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
    trainNote: "The lane rides `POST /api/v1/dl/cnn-train` in job mode — the REAL `SequenceCNN` fit with the estimator's own per-epoch `training.metrics` telemetry (the same `on_epoch` contract as the tabular lane). The convolution is scientifically meaningful ONLY over real sequence representations: a tabular matrix is refused up front (the no-fake-images rule, on the wire).",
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
    cnnSourceAria: "cnn source",
    cnnTaskAria: "cnn task",
    workflowArtifactsTitle: "Deep-learning workflow artifacts",
  },
  dlAutoencoder: {
    lineageNote: "The REAL encoder/decoder pair — latent representation, reconstruction, dimensionality reduction, anomaly ranking by reconstruction error",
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
    latentDimAria: "autoencoder latent dim",
  },
  mlUnsupervised: {
    title: "Unsupervised Learning",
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
    clusteringMethodAria: "the clustering method",
    kmeansKAria: "the k-means k",
    gmmComponentsAria: "the GMM components",
    gmmCovarianceTypeAria: "the GMM covariance type",
    gmmCriterionAria: "the GMM criterion",
    hierarchicalLinkageAria: "the hierarchical linkage",
    pcaComponentsAria: "the PCA components",
  },
  mlReinforcement: {
    title: "Reinforcement Learning — experimental",
    headerNote: "The reinforcement-learning lane over the REAL engine: Q-learning · SARSA · a compact DQN (NumPy MLP + replay + frozen target) · REINFORCE · actor-critic on the deterministic grid world — NOT supervised registry entries and NOT pharmaceutical models (the scientific honesty the lane carries)",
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
    suggestedSectionAria: "suggested hyperparameter values",
    suggestedTitle: "Suggested values — the registry's own default search grid",
    suggestedNote: "One row per parameter of the selected model, with the registry's own default search grid as the suggestions (the same grid the tune lane searches; a single value is the default). Picking or typing a value pins it as an override in the JSON below — empty keeps the registry's defaults in force, and the raw JSON stays the escape hatch.",
    suggestedRowExplanation: "the registry's own default search grid for this estimator parameter",
    suggestedUnsetOption: "(registry default — not pinned)",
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
    probabilityUnavailableNote: "This fitted model does not expose predict_proba, so the request stays prediction-only — the control is off and disabled instead of provoking the backend's own 422 refusal. SVR and the deep MLP regressor have no probability lane; an SVC carries one only when its probability hyperparameter was enabled at train time (a fitted model is never silently retrained to gain it).",
    selectDatasetFirstNote: "select a dataset first — Inspect Predictions needs the model's dataset pairing: the model's own training dataset when its view carries one, or a dataset you pick in the Select Dataset stage. An imported bundle carries none (its dataset_id is null by design), so the pick is yours.",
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
    assemblingButton: "Assembling x_test…",
    cancelAssemblyButton: "Cancel assembly",
    modelLineTemplate: "model {0} · {1} features · dataset {2}",
    unpairedModelNote: "This imported model has no attached training dataset. AD analysis needs the original training frame as its reference; selecting a new prediction batch is not a valid substitute.",
    adUnsupportedModelNote: "This model does not expose the scalar tabular estimator contract required by this AD lane. Use the model's dedicated inference workflow instead.",
    williamsNoTrainingDatasetNote: "Williams leverage and residual bands require a scalar regression model with its registered training dataset and tabular feature schema; this model does not satisfy that contract, so the analysis is unavailable.",
    driftImportedModelNote: "Imported models have no attached training dataset and cannot be used as a model-based drift reference. Choose the original registered training dataset explicitly instead.",
    assemblyLineTemplate: "{0} of {1} dataset rows assembled server-side from the registered dataset (exact model feature order preserved; no 500-row cap)",
    assemblyTruncatedNote: " (the bridge clipped the dataset's full height)",
    assemblySkippedSuffixTemplate: " · {0} rows skipped for non-numeric values",
    uncertaintyToggleLabel: "bootstrap uncertainty",
    figureToggleLabel: "figure artifact",
    analyzeButton: "Run the AD analysis",
    submittingLabel: "Submitting…",
    analyzeNoteTemplate: "The analyze lane runs as a managed job: the kNN distance domain over the fitted AD space (the full standardized features within the {0} method cap, else a leakage-safe PCA projection fitted on training rows only), and — with bootstrap uncertainty on — the n_models ensemble whose per-member fits drive the live progress; the model's own predictions keep the full feature matrix whatever its width. The figure toggle registers the real plot_applicability_domain artifact.",
    williamsHeader: "Leverage / Williams lane",
    williamsBadge: "scalar regression models only",
    williamsNotRegressionNote: "Williams leverage and residual bands require a scalar regression estimator with a tabular feature schema. Classification, multi-response and specialist models do not satisfy that contract; use the model's dedicated analysis workflow.",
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
    knnTrainMatrixAria: "the x_train matrix",
    knnTestMatrixAria: "the x_test matrix",
    knnMetricAria: "the kNN metric",
    boxMetadataAria: "the persisted bundle's metadata JSON",
    boxRowsAria: "the rows to check",
    boxBridgeDatasetAria: "the box-bridge dataset",
    driftReferenceKindAria: "the drift reference kind",
    driftReferenceModelAria: "the drift reference model",
    driftReferenceDatasetAria: "the drift reference dataset",
    driftCurrentDatasetAria: "the drift current dataset",
  },

  // (part27 Phase 6, flights 27/31/35/41/43 — the thirty-rounds firing
  // continuing) the ML page-body's six specialist lanes: the ADMET
  // scorecard, the drug–target interaction lane, the drug repurposing
  // lane, the cancer cell-line drug-response lane, the pharmacogenomics
  // lane, and the multi-objective optimization lane.
  mlAdmet: {
    introNote: "The ADMET lane over the REAL vendored backend (ml/admet.py — swansonk14/admet_ai's own registry): the 11-property physicochemical panel with the three structural-alert counters, the five-axis radial summary on the DrugBank percentile grid, and the low-confidence warnings. Predicted values are model estimates, never experimental facts; the 41 learned ensembles are not shipped — the radial axes use the honest offline stand-ins.",
    registryLineTemplate: "Registry: {0} endpoints across {1} categories ({2}); {3} endpoints below the vendor's 0.6 quality threshold.",
    smilesLabelTemplate: "SMILES (one per line, up to {0})",
    scoreButton: "Score ADMET",
    scoringLabel: "Scoring…",
    resultLineTemplate: "{0} valid · {1} invalid (invalid rows report themselves) · provenance {2} — {3} shipped ensembles (the honest absence, stated)",
    smilesBatchAria: "ADMET SMILES batch",
  },

  mlDta: {
    introNote: "The drug-target-affinity lane over the REAL in-tree backend (ml/dta.py — DeepDTA's own alphabets and rm2 metric, the toolkit's 2048-bit ECFP pairing): the per-pair protein composition cards, the kept/dropped row accounting, and the ordinary feature matrix any in-tree regressor can train on. The DeepDTA CNN and the DeepPurpose/DGL-LifeSci/ TorchDrug checkpoints are NOT shipped — this route never invents affinity predictions.",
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
    pairsBatchAria: "DTA pairs batch",
  },

  mlRepurposing: {
    introNote: "The response-model lane over the REAL in-tree backend (ml/response_model.py — CaDRReS's matrix-factorisation recommender with the paper's update order and stop-before-diverging guard, DeepResponse's metric contract and RepurposingInferenceEngine ranking): the seeded screen, the fit, the predicted IC50 matrix, and the ranked candidates per profile. The SELFormer/CNN/FiLM hybrid is NOT shipped; the screen is SYNTHETIC — never real pharmacology, never a clinical recommendation.",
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
    introNote: "The drug-response lane over the REAL in-tree backend (ml/drugresponse.py — the CaDRReS-style bilinear factorisation with its sigmoid link, the per-cell sensitivity ranking, the composed W w_d biomarker readout, and the cross-cell-line validation folds): the seeded screen, the fit, the predicted response-score matrix, the metric contract on the observed entries, and the ranked drugs per cell profile. No pretrained checkpoints ship; the screen is SYNTHETIC — one response scale only, never real pharmacology, never a clinical recommendation.",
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
    introNote: "The pharmacogenomics lane over the REAL in-tree backend (ml/pharmacogenomics.py — the classic GDSC ANOVA with its design matrix and feasibility gates, the Storey-Tibshirani q-values, the volcano verdicts, the guarded metric family and the additive mean-effects ruler): the seeded screen, the full association table, the top drug × feature rows, and the ruler's guarded + normalized scores. No real GDSC/CCLE/CTRP/DepMap table ships; the screen is SYNTHETIC — one response scale only (the natural-log µM scale), never real pharmacology, never a clinical recommendation.",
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

  mlMpo: {
    cardTitle: "Molecule multi-parameter optimization (MPO)",
    introNote: "Rank a molecule table against several property goals at once over the REAL in-tree backend (ml/mpo.py — Derringer-Suich desirabilities combined by a weighted geometric mean, with optional required acceptance gates). A property present as a column is used verbatim; otherwise it is computed from SMILES through the RDKit physchem panel. Invalid rows are counted and reported verbatim — never dropped silently.",
    registryLineTemplate: "Registry: {0} goals · {1} physchem properties · schema {2} — frame columns are used verbatim when present, otherwise the RDKit physchem panel computes the property.",
    smilesLabelTemplate: "Molecules — SMILES (one per line, up to {0})",
    smilesAria: "MPO SMILES batch",
    constraintsTitle: "Property constraints",
    addConstraintButton: "Add constraint",
    removeConstraintAriaTemplate: "remove MPO constraint {0}",
    propertyAriaTemplate: "MPO constraint {0} property",
    goalAriaTemplate: "MPO constraint {0} goal",
    lowAriaTemplate: "MPO constraint {0} low bound",
    highAriaTemplate: "MPO constraint {0} high bound",
    targetAriaTemplate: "MPO constraint {0} target",
    weightAriaTemplate: "MPO constraint {0} weight",
    colProperty: "property",
    colGoal: "goal",
    colLow: "low",
    colHigh: "high",
    colTarget: "target",
    colWeight: "weight",
    colRequired: "required",
    colActions: "actions",
    scoreButton: "Score MPO",
    scoringLabel: "Scoring…",
    resultLineTemplate: "{0} rows · {1} valid · {2} invalid (invalid rows report themselves) · {3} feasible · provenance {4} — {5} shipped models (the honest absence, stated)",
    invalidTitle: "Invalid rows",
    invalidRowTemplate: "row {0} ({1}): {2}",
    rankingTitleTemplate: "Ranked molecules — top {0} of {1} valid{2}",
    truncatedSuffix: " (truncated at the route's row cap)",
    colRank: "rank",
    colSmiles: "SMILES",
    colScore: "MPO score",
    colFeasible: "feasible",
    colViolations: "violations",
    bestLineTemplate: "Best feasible: {0} (score {1})",
    noFeasible: "No feasible molecule — every valid row violates a required gate.",
    emptySmilesError: "the MPO lane needs at least one SMILES line",
    tooManySmilesErrorTemplate: "the route caps a batch at {0} SMILES; got {1}",
    invalidConstraintErrorTemplate: "constraint {0} needs finite numeric bounds for its goal",
    constraintsAria: "MPO constraints",
  },

  mlMultiobjective: {
    introNote: "The multi-objective lane over the REAL in-tree backend (ml/multiobjective.py — the optuna minimize convention and the Pareto order, the exact 2-D hypervolume staircase, NSGA-II's crowding, the MOEA/D Tchebycheff decomposition driving both samplers): the seeded 80×6 SYNTHETIC frame, the cross-validated study over the sklearn registry model, the non-dominated front with its aligned crowding, the per-objective trade-off corners and the crowding-pruned shortlist. No real dataset ships with this route; every objective value is a cross-validated statistic — front members are model estimates for triage, never experimental facts.",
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
    paretoChartTitleTemplate: "Pareto front scatter — {0} against {1} over {2} non-dominated trials",
    paretoChartAxisNote: "every point is a completed trial; each axis is the minimized objective value (the engine's own convention)",
    cornersTitle: "Trade-off corners (the front member minimizing each objective)",
    bestForLineTemplate: "best {0}: trial #{1} ( {2} ) — {3}",
    shortlistTitleTemplate: "Shortlist — keep {0} by full-front crowding ( {1} rows)",
    provenanceLineTemplate: "provenance {0} — {1} shipped checkpoints (the honest absence, stated) · the served dataset: {2} · {3}",
    modelAria: "multiobjective model",
    taskAria: "multiobjective task",
    samplerAria: "multiobjective sampler",
    weightModeAria: "multiobjective weight_mode",
    objectiveAriaTemplate: "multiobjective objective {0}",
  },

  // (part27 Phase 6, flights 45/47/49/51/53 — the thirty-rounds firing
  //  continuing) the ML page-body's LAST six lanes ride the live locale
  //  through their own branches (``mlWorkflowBuilder``/
  //  ``mlSemiSupervised``/``mlExplainability``/``mlMultiresponse``/
  //  ``mlExperimentalDesign``/``mlExport``): the workflow builder lane,
  //  the semi-supervised twin cards, the explainability + conformal
  //  cards, the multi-response regression lane, the experimental-design
  //  (RSM) lane, and the export lane.
  multitaskPanel: {
    title: "Multi-task learning",
    intro: "One dataset, sparse labels per task. Missing labels are never imputed; each task trains on its own rows.",
    noDatasets: "No datasets available.",
    datasetLabel: "Dataset",
    featureColumnsLegend: "Feature columns",
    noFeatures: "No features.",
    taskColumnsLabel: "Task columns (comma separated, at least two)",
    testSizeLabel: "Test size",
    randomStateLabel: "Random state",
    trainButton: "Train multi-task",
    trainBusyLabel: "Running…",
    analyzeButton: "Analyze masked labels",
    analyzeBusyLabel: "Analyzing…",
    tableTask: "Task",
    tableType: "Type",
    tableTrainLabeled: "Train labelled",
    tableTestLabeled: "Test labelled",
    tableMetrics: "Metrics",
    downloadJsonButton: "Download JSON",
    analyzeMaskTitle: "Label-mask verdict",
    analyzeRowsTemplate: "{0} rows × {1} tasks — {2} rows complete / {3} any / {4} none",
    analyzeSplitTemplate: "split — test size {0} · seed {1} · {2} train rows / {3} test rows",
    analyzePerTaskTask: "Task",
    analyzePerTaskLabelled: "Labelled",
    analyzePerTaskMissing: "Missing",
    analyzePerTaskRate: "Label rate",
    analyzeNotesTitle: "Notes",
  },
  mlWorkflowBuilder: {
    introNote: "The workflow lane over the REAL in-tree engine (pharmaml.workflow — the lightweight layer the toolkit's own assessment ordered: no external engine adopted, every step delegating to a REAL backend that already existed, zero new dependencies; job-mode runs ride the EXISTING JobManager for progress, cooperative cancellation between nodes, and the SQLite history).",
    registryLineTemplate: "The registry: {0} steps · {1} port kinds ({2}) — two ports compatible only when their kinds are EQUAL, never an implicit conversion.",
    syntheticNote: "The default dataset is the route's own seeded SYNTHETIC stand-in — every metric a statistic over it, never an experimental fact.",
    templateLineTemplate: "{0} — {1} nodes ({2})",
    leakageSuffix: "· the honest leakage reorder: the split runs BEFORE feature selection (the toolkit's own rule, stated in the template's metadata — the illustrative order lists selection first, the leakage contract wins)",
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
    batchSeedsLabel: "batch seeds (comma-separated)",
    batchSeedsAria: "workflow batch seeds",
    batchItemsLabel: "per-batch JSON (optional — array of {label?, seed?, n_synthetic?, records?, param_overrides?}; replaces the seeds)",
    batchItemsAria: "workflow batch items JSON",
    batchRunButton: "Run the batch",
    batchRunningLabel: "Running the batch…",
    batchResultTemplate: "batch result — {0} batch(es)",
    batchSyncRowTemplate: "{0} · seed {1} · {2} · {3} completed nodes",
    batchJobRowTemplate: "{0} · seed {1} · job {2} · {3}",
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
    templateAria: "workflow template",
    runModeAria: "workflow run mode",
    seedAria: "workflow seed",
    syntheticRecordsAria: "workflow synthetic records",
    specAria: "workflow spec",
    runAriaTemplate: "workflow run {0}",
    runNodeRecordsAria: "The run's node records",
    inspectButton: "Inspect result",
    inspectBusyLabel: "Inspecting…",
    inspectorTitleTemplate: "Result Inspector — {0} · {1} · artifact schema {2}",
    inspectorTablesTitleTemplate: "scalar tables ({0})",
    inspectorProvenanceTitleTemplate: "step provenance ({0})",
    inspectorLimitationsTitleTemplate: "limitations ({0}) — step notes, determinism scope and node failures verbatim",
    headerSelect: "compare",
    selectRunAriaTemplate: "select run {0} for comparison",
    compareButtonTemplate: "Compare selected ({0})",
    compareBusyLabel: "Comparing…",
    compareLineTemplate: "{0} — {1} run(s) over spec digest {2}… — arithmetic facts only",
    compareHeaderMetric: "metric",
    compareHeaderDirection: "direction",
    compareHeaderRunTemplate: "seed {0}",
    compareHeaderBest: "best",
    compareNoDirection: "unranked",
    preflightButton: "Preflight (can this run here?)",
    preflightBusyLabel: "Checking…",
    preflightReadyLine: "ready — {0} node(s) pass the readiness checks",
    preflightNotReadyLine: "not ready — {0} node(s) need attention (the server checks name each gap)",
    assetLabel: "upload an input file (returns an asset:<id> ref for the receptor/ligand/topology/trajectory params; ≤ 64 MiB)",
    assetAria: "workflow input file upload",
    assetReadyTemplate: "asset ready — {0} · sha256 {1}…",
    specNameLabel: "saved spec name",
    specNameAria: "workflow spec name",
    specSaveButton: "Save spec",
    specsRefreshButton: "Refresh saved specs",
    specLoadButton: "Load",
    replayButton: "Replay this run",
    replayBusyLabel: "Replaying…",
    replaySeedLabel: "seed override (optional)",
    replaySeedPlaceholder: "seed {0}",
    replaySyntheticLabel: "records ({0}–{1}, optional)",
    replaySyntheticPlaceholder: "30",
    replayNote: "Replay re-executes run {0}'s stored spec — the same chain, validated again; the seed/records overrides are optional.",
    replayResultTemplate: "replayed → run {0} · {1} · {2} · seed {3} · {4} completed / {5} failed",
    replayJobResultLabel: "the replayed run record",
    rawDownloadButton: "Download raw",
    rawDownloadBusyLabel: "Saving…",
    rawDownloadSavedTemplate: "saved {0}",
    rawDownloadCancelled: "save cancelled",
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
    regressionRefusalNoteTemplate: "The semi-supervised regression lane refuses classification datasets by design — its ensemble-agreement self-training fits CONTINUOUS targets only; this dataset's task is {0} — the classification card above is the one for it (each surface refuses the other's datasets, never a request the backend will 422).",
    regressionTitle: "Semi-supervised regression",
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
    regressionBaseEstimatorAria: "the semi-supervised regression base estimator",
    regressionMaskFractionAria: "the semi-supervised regression mask fraction",
    regressionEnsembleSizeAria: "the semi-supervised regression ensemble size",
    regressionAcceptQuantileAria: "the semi-supervised regression accept quantile",
    regressionMaxIterationsAria: "the semi-supervised regression max iterations",
    regressionHoldoutFractionAria: "the semi-supervised regression holdout fraction",
    regressionRandomStateAria: "the semi-supervised regression random state",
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
    conformalDescription: "Distribution-free interval and label-set calibration for a selected model, evaluated only on a separate registered dataset distinct from its training data — through the model-evaluation family's conformal-regression and conformal-classification routes.",
    conformalSelectFirstNote: "Select a trained model first. Then choose a separate registered dataset containing the ordered model features and an observed target; the model's training dataset is never offered for conformal calibration.",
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
    conformalIntroNote: "The calibration and test slices ride a separate registered dataset, not the model's training dataset. After incomplete rows are excluded, a seeded shuffle partitions the complete rows into disjoint calibration and test subsets. The dataset-ID exclusion and user attestation cannot detect duplicates or indirect selection leakage. The finite-sample guarantee still requires exchangeable observations; empirical test coverage is not itself the conformal guarantee. For final generalization assessment, use a separate untouched test set after model selection (the Configure Split/CV stage).",
    independentDatasetLabel: "Independent calibration/test dataset",
    independentDatasetAria: "Independent calibration dataset",
    targetColumnLabel: "Observed target column",
    targetColumnAria: "Conformal target column",
    randomSeedLabel: "Random seed",
    randomSeedAria: "Conformal random seed",
    independenceAttestation: "I confirm this dataset was not used for model fitting, tuning, feature selection, or prior model selection, and does not duplicate training observations.",
    noIndependentDatasetNote: "No independent dataset is available. Register a separate dataset containing the ordered model features and an observed target; the model's training dataset is excluded.",
    modelFeatureContractTemplate: "Feature contract: {0} ordered model features · target: {1} · independent source: {2}",
    coverageDiagnosticsTitle: "Scaffold / group coverage diagnostics",
    perClassCoverageTitle: "Per-class coverage diagnostics",
    targetNoneOption: "Select target",
    notSelectedLabel: "not selected",
    wilsonConfidenceTemplate: "Wilson confidence level: {0}% · grouping mode: {1}",
    scaffoldDiagnosticsOmittedTemplate: "Scaffold diagnostics omitted because one or more test SMILES values were missing.",
    intervalPlotEmptyHint: "No interval rows to chart.",
    intervalXAxisTitle: "independent test row",
    intervalYAxisTitle: "prediction and interval bounds",
    conformalRegressionResultAria: "Conformal regression result",
    conformalClassificationResultAria: "Conformal classification result",
    yesLabel: "Yes",
    noLabel: "No",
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
    alphaAria: "conformal alpha",
    calibrationRowsAria: "conformal calibration rows",
    testRowsAria: "conformal test rows",
    smilesColumnAria: "conformal smiles column",
    conditionalModeAria: "conformal conditional mode",
    intervalRowsAria: "conformal interval rows",
    coverageTableAria: "conformal coverage table",
    labelSetRowsAria: "conformal label-set rows",
    perClassCoverageTableAria: "conformal per-class coverage table",
    maxRowsAria: "SHAP max rows",
    figureArtifactsAria: "SHAP figure artifacts",
  },

  mlMultiresponse: {
    introNote: "The multi-response lane over the REAL in-tree backend (ml/multiresponse.py): the generic multi-target supervised pipeline the domain lanes (drug-response, response models, multi-objective HPO) never were — the strategy registry with each mechanism STATED (native 2-D Y: PLS2 / MultiTaskElasticNet / Ridge / KNN / trees / MLP; wrapper: MultiOutputRegressor per-target clones — the only honest route for SVR/GBR; chain: RegressorChain's predicted-target feed), the split-first leakage-safe trainer (feature preprocessing and per-target scalars fit on the train partition only), the per-target evaluation surface (R2 / RMSE / MAE / MSE / explained variance per target — never hidden behind the uniform/weighted aggregates reported alongside), the bounded residual samples, the target correlation matrix, k-fold CV over the same full procedure, the persistence contract riding every model, ordered multi-column predictions with per-target inverse scaling, and the joblib export through the REAL save_model lane. The per_target missing lane rides the wrapper mechanism only — the masked multi-task approach, implemented and tested; the seeded demo frame is SYNTHETIC and labelled so wherever it travels.",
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
    strategyAria: "multiresponse strategy",
    baseEstimatorAria: "multiresponse base estimator",
    missingStrategyAria: "multiresponse missing strategy",
    datasetAria: "multiresponse dataset",
    cvFoldsAria: "multiresponse cv folds",
    testSizeAria: "multiresponse test size",
    randomSeedAria: "multiresponse random seed",
    groupColumnAria: "multiresponse group column",
    targetWeightsAria: "multiresponse target weights",
    preprocessAria: "multiresponse preprocess",
    targetScalingAria: "multiresponse target scaling",
    residualTargetAria: "multiresponse residual target",
    predictRowsAria: "multiresponse predict rows",
    predictModelIdAria: "multiresponse predict model id",
    featureColumnAriaTemplate: "feature column {0}",
    targetColumnAriaTemplate: "target column {0}",
  },

  mlExperimentalDesign: {
    introNote: "The response-surface lane over the REAL in-tree backend (ml/rsm.py): the design generators (the CCD with its rotatable alpha disclosed — the axial runs sit OUTSIDE the declared ranges, stated never hidden; Box-Behnken; the full 2^k factorial), the coded/actual run tables with blocks and seeded randomisation, the second-order fit with its ANOVA partition (pure error / lack-of-fit only where replicated design points exist — nulls elsewhere, never invented), the diagnostics (R2 / adj R2 / pred R2 / PRESS / leverage / studentised residuals / Cook's distance with STATED thresholds), hierarchy notes (flagged, never auto-removed), the aliasing disclosure, the contour and desirability grids, the Derringer-Suich multi-response optimiser (confined to the declared ranges — it cannot extrapolate by construction), and the joblib export through the REAL save_model lane. The seeded demo experiment is SYNTHETIC with KNOWN noise-free surfaces — labelled so wherever it travels.",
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
    designAria: "rsm design",
    alphaTypeAria: "rsm alpha type",
    centerPointsAria: "rsm center points",
    seedAria: "rsm seed",
    randomizeAria: "rsm randomize",
    blocksAria: "rsm blocks",
    datasetAria: "rsm dataset",
    confidenceAria: "rsm confidence",
    predictModelIdAria: "rsm predict model id",
    predictPointsAria: "rsm predict points",
    contourFactorXAria: "rsm contour factor x",
    contourFactorYAria: "rsm contour factor y",
    contourModeAria: "rsm contour mode",
    contourGridAria: "rsm contour grid",
    contourResponseAria: "rsm contour response",
    factorNameAriaTemplate: "rsm factor {0} name",
    factorLowAriaTemplate: "rsm factor {0} low",
    factorHighAriaTemplate: "rsm factor {0} high",
    factorUnitAriaTemplate: "rsm factor {0} unit",
    removeFactorAriaTemplate: "rsm remove factor {0}",
    responseColumnAriaTemplate: "rsm response column {0}",
    goalForAriaTemplate: "rsm goal for {0}",
    lowForAriaTemplate: "rsm low for {0}",
    highForAriaTemplate: "rsm high for {0}",
    targetForAriaTemplate: "rsm target for {0}",
    weightForAriaTemplate: "rsm weight for {0}",
  },

  mlExport: {
    exportButton: "Export the predictions",
    exportingLabel: "Exporting…",
    downloadButtonTemplate: "Download {0}",
    exportNote: "Exports the LAST predictions block from Evaluate — the prediction column plus one probability column per class — as a real registered table artifact (POST /api/v1/visualization/table), then immediately saves it: the native save dialog inside the desktop host, a browser download otherwise, with the served digest verified before any byte is written.",
    savedLineTemplate: "saved {0} · {1} bytes via the {2} lane — the digest was verified before the write",
    saveCancelledLine: "the save dialog was cancelled — nothing was written; the artifact stays registered, so the Download button can retry any time",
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
    headerNoteTemplate: "The nine scipy-backed families: {0} continuous densities + {1} discrete masses — the PDF/PMF + CDF, the PPF quantiles, seeded sampling and the goodness-of-fit diagnostics, each against the real backend.",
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
    familyKindAria: "Distribution kind",
    evaluationPointsAria: "Evaluation points",
    quantileProbabilitiesAria: "Quantile probabilities",
    sampleSizeAria: "Sample size",
    randomSeedAria: "Random seed",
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
    laneSectionAria: "Data cleaning and sampling",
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
    laneSectionAria: "Algorithm catalog",
    searchInputAria: "Search algorithms",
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
    headerNote: "Over the registered dataset: supervised methods select INSIDE each CV fold (the held-out rows never influence the selection); unsupervised methods never claim predictive relevance. The report carries the per-fold selections, the frequency table and the engine version.",
    methodLabel: "Method",
    methodOptionFClassif: "f_classif (supervised, fold-aware)",
    methodOptionMutualInfo: "mutual_info (supervised, fold-aware)",
    methodOptionVariance: "variance (unsupervised)",
    methodOptionRedundancy: "redundancy (unsupervised, |r| pruning)",
    cvLabel: "cv (supervised only)",
    runModeLabel: "Execution mode",
    runModeJob: "Managed job (recommended)",
    runModeSync: "Synchronous",
    runButton: "Run selection",
    kExceedsFeatureCount: "k cannot exceed the number of available feature columns.",
    needSupervisedTarget: "A supervised method requires a registered target and task.",
    headerMeanScore: "Mean score",
    headerScoreSpread: "Score spread",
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
    selectionMethodAria: "The selection method",
    topKAria: "The top-k bound",
    cvFoldsAria: "The cross-validation fold count",
    frequencyTableAria: "The selection frequency table",
    jobTracking: "Tracking feature-selection job…",
    jobProgressAria: "Feature-selection progress",
    jobProgressTemplate: "{0}% complete",
    jobCancelButton: "Cancel job",
    jobFailed: "Top-K feature-selection job failed.",
    jobCancelled: "Top-K feature-selection job was cancelled.",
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
    exactColumnNote: "RDKit 2D exact-column selection only accepts rdkit.* descriptor IDs. Fingerprint entries must use their matching registration route; mixed routes cannot be applied together.",
    catalogControlsTitle: "Catalog-declared controls",
    catalogControlRadius: "Radius",
    catalogControlNBits: "Fingerprint bits",
    catalogControlCounts: "Count representation",
    catalogControlChirality: "Include chirality",
    catalogControlNConformers: "3D conformers",
    fingerprintCatalogNeedsDataset: "Select a registered dataset and its SMILES column before applying fingerprint entries.",
    catalogMixedRoutesNote: "Choose entries supported by the same registration route. The quick fingerprint route applies one fingerprint kind at a time.",
    catalogSelectionReadyNote: "The selected catalog IDs and their declared controls will be stored in the derived dataset provenance.",
    applyCatalogCountTemplate: "Apply {0} catalog entries",
    applyIdleButton: "Apply selected columns",
    applyCountTemplate: "Apply {0} selected columns",
    morganRadiusLabel: "Morgan radius",
    morganRadiusExplanation: "The connectivity diameter (in bonds) of each atom environment the Morgan bits encode — radius 2 is the ECFP4 convention; larger radii see rarer substructures. Only the Morgan kind reads it (the other kinds take the width alone).",
    fingerprintBitsLabel: "Fingerprint bits",
    fingerprintBitsExplanation: "The vector width — wider vectors collide fewer distinct substructures onto the same bit, at a linear memory cost.",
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
  /**
   * part27 Phase 6 (flight 66 — the Select Ligands + Prepare Ligands
   * stages' prose, the Docking workspace opening, round r544) — the
   * two opening stages' page bodies ride the live locale through this
   * branch: the ligand-list card (title, description, the textarea's
   * aria label, the three count badges' templates, the request-cap
   * note) and the ligand PDBQT card (title with its route-bounds
   * description, the ligand picker with its empty option, the
   * name/charge/seed labels, the prepare pair with its busy label,
   * the route note, and the artifact card's empty-state pair with the
   * download action). Every VALUE stays machine — the SMILES lines and
   * the parsed counts inside the badge slots, the artifact identity
   * line (smiles · bytes · sha256… · artifact id), the ethanol/0
   * example placeholders, and the digest span — so only the chrome
   * localizes. The English values are byte-identical to the stages'
   * pre-flight literals (the JSX &apos; entity normalized to the
   * rendered apostrophe — the frozen anchors in the twin); the Persian
   * is a real translation under the flight-1 rules (SMILES, PDBQT,
   * sha256, POST /api/v1/docking/ligand/pdbqt stay Latin inside the
   * Persian prose).
   */
  dockingLigands: {
    ligandListTitle: "Ligand list",
    ligandListDescription: "One SMILES per row. Duplicates collapse into the deduplicated list — the count badges state both numbers, never a silent edit.",
    ligandListAria: "the ligand SMILES list",
    rowsBadgeTemplate: "{0} rows",
    uniqueBadgeTemplate: "{0} unique",
    duplicatesBadgeTemplate: "{0} duplicates",
    capNote: "— the route caps the request at 2000 SMILES, its own bound.",
    ligandPdbqtTitle: "Ligand PDBQT",
    ligandPdbqtDescription: "The `LigandPdbqtRequest` bounds, verbatim from the route (name ≤ 80 chars, charge −10…10, seed 0…2³¹−1).",
    ligandToPrepareLabel: "the ligand to prepare",
    pasteFirstOption: "paste ligands above first…",
    nameLabel: "name (blank = route default)",
    chargeLabel: "charge (blank = auto)",
    seedLabel: "seed",
    embeddingLabel: "embedding…",
    prepareLigandButton: "Prepare ligand PDBQT",
    ligandRouteNote: "POST /api/v1/docking/ligand/pdbqt — an invalid SMILES is the route's own honest 422, surfaced verbatim",
    downloadButton: "Download",
    ligandArtifactTitle: "The ligand artifact",
    ligandArtifactDescription: "The prepared ligand PDBQT registers here — size in bytes, sha256, and the digest-verified download lane.",
  },
  /**
   * part27 Phase 6 (flight 67 — the Prepare Receptor stage's prose, the
   * Docking workspace opening, round r545) — the receptor stage's page
   * body rides the live locale through this branch: the Import files
   * card (title, description, the two drop-zone labels, the import
   * pair with its busy label, the route note, the two note aria
   * labels, the rejected-rows toggle's lead/noun/template), the
   * receptor paste card (title, description, the textarea's aria
   * label, the filename/format/chain labels, the pdbqt/pdb format
   * options, the three cleanup checkboxes, the audited bad-residue
   * checkbox with its two conditional tooltips, the prepare pair with
   * its busy label, the route note), the near-site confirmation block
   * (title, the {0}-slot body, the confirm/cancel pair), and the
   * report card's empty-state pair. Every VALUE stays machine — the
   * PDBQT/PDB example text, the chain example, the report lines
   * (mode · atoms · chains · residues · bytes, the bad-residue
   * records and their NEAR-the-site verdicts), the staged-file line,
   * and the digest span — so only the chrome localizes. The English
   * values are byte-identical to the stage's pre-flight literals (the
   * JSX &apos;/&lt;/&gt; entities normalized — the frozen anchors in
   * the twin); the Persian is a real translation under the flight-1
   * rules (pdbqt, pdb, Meeko, HETATM, AD4, Gasteiger,
   * POST /api/v1/docking/receptor/prepare stay Latin inside the
   * Persian prose).
   */
  dockingReceptor: {
    importFilesTitle: "Import files",
    importFilesDescription: "Real receptor (.pdb / .pdbqt / .cif / .mmcif) and ligand (.sdf / .mol / .mol2 / .smi) files, uploaded and validated server-side — the receptor through the SAME prepare_protein this stage serves, the ligand parsed by RDKit into canonical SMILES (the .mol2 lane rides RDKit’s own MolFromMol2Block with the file’s-own-tables cross-check served as mol2_provenance); the originals register as digest-verified structure artifacts.",
    receptorStructureLabel: "receptor structure",
    ligandStructuresLabel: "ligand structures",
    importingLabel: "importing…",
    importStructuresButton: "Import structures",
    importRouteNote: "POST /api/v1/docking/import (multipart) — sync by design; a wrong suffix is the route's own 415, an unparseable molecule its 422, both surfaced verbatim",
    receptorImportNoteAria: "receptor import note",
    ligandImportNoteAria: "ligand import note",
    rejectedShowLead: "Show",
    rejectedHideLead: "Hide",
    rejectedRowNoun: "row",
    rejectedRowsTemplate: "the {0} rejected {1}",
    receptorPdbqtTitle: "Receptor PDBQT text",
    receptorPdbqtDescription: "Paste the receptor PDBQT; the preparation runs server-side and registers the cleaned receptor as a downloadable artifact.",
    receptorTextAria: "the pasted receptor text",
    filenameLabel: "filename",
    formatLabel: "format",
    receptorFormatAria: "receptor format",
    formatOptionPdbqt: "pdbqt — passthrough re-filter",
    formatOptionPdb: "pdb — the Meeko lane",
    chainLabel: "chain (blank = all)",
    removeWatersCheck: "remove waters",
    keepHetatmCheck: "keep HETATM",
    stripHydrogensCheck: "strip hydrogens",
    badResiduesCheck: "auto-remove bad residues (audited)",
    badResiduesTooltipPdb: "Opt-in: residues Meeko's templates cannot match are deleted and the retry continues. OFF by default -- every removal is named and atom-counted in the report; removals near the stage-4 grid center require an explicit confirmation.",
    badResiduesTooltipOther: "Only the pdb (Meeko) lane can hit broken residue templates.",
    preparingLabel: "preparing…",
    prepareReceptorButton: "Prepare receptor",
    receptorRouteNote: "POST /api/v1/docking/receptor/prepare — the request fields are the route's own `ReceptorPrepareRequest` fields, verbatim; `format: pdb` writes the text as <stem>.pdb so the engine's Meeko pipeline runs (AD4 typing, Gasteiger charges)",
    badResConfirmTitle: "Confirm removal near the binding site",
    badResConfirmBodyTemplate: "The bad-residue fallback would remove residues whose centroid falls inside the stage-4 grid box ({0}). Deleting structure inside the docking site changes the physics of every pose scored there.",
    badResConfirmButton: "Confirm removal and prepare",
    cancelButton: "Cancel",
    downloadButton: "Download",
    receptorArtifactTitle: "The receptor report + artifact",
    receptorArtifactDescription: "The preparation audit (input/output atoms, removed waters/hydrogens, chains) and the cleaned receptor artifact register here.",
  },
  /**
   * part27 Phase 6 (flight 67 — the Define Binding Site/Grid stage's
   * prose, the Docking workspace opening, round r545) — the grid
   * stage's page body rides the live locale through this branch (the
   * page wiring landed by the concurrent r545 session; this flight
   * absorbs it and repairs the missing dictionary gap): the manual
   * grid box card (title, description, the six axis fields' label +
   * explanation templates with the axis letter the machine {0} slot,
   * the provenance readout's lead), the DOCKSTRING target box card
   * (title, description, the search placeholder, the three table
   * headers, the catalog's loading/failed/no-match empty states, the
   * fetching note, the filled-grid template), and the auto-grid card
   * (title, description, the three source-input labels + the ligand
   * placeholder, the margin/scan-step/max-pockets fields, the preview
   * pair with its busy label, the needs-receptor note, the ambiguity
   * and no-candidates templates, the apply pair with its aria
   * template, the candidate dl terms, and the notes summary). Every
   * VALUE stays machine — the GRID_SITE_METHODS engine/grid
   * vocabulary, the six numbers + suggestions + Å units, the target
   * rows and the six-key config text, the provenance state, the
   * coverage/confidence numbers, and the honesty notes; the two
   * sr-only aria-labels ("grid provenance", "auto grid source") stay
   * page-local machine literals (the part25 drift guard pins them in
   * the page source). The English values are byte-identical to the
   * stage's pre-flight literals (the JSX &apos;/&ldquo;/&rdquo;/&lt;
   * entities normalized — the frozen anchors in the twin); the
   * Persian is a real translation under the flight-1 rules (DOCKSTRING,
   * HETATM, PDBQT, Å, LIGSITE stay Latin inside the Persian prose).
   */
  dockingBindingSiteGrid: {
    manualBoxTitle: "Manual grid box",
    manualBoxDescription: "The search space the engine explores: center the box on the pocket and size each edge to hold the ligand plus a few Å of padding — too tight and poses clip the wall, too loose and the search budget spreads over bulk solvent. The route declares no numeric bounds on either (any finite Å value is accepted); its defaults, verbatim, are center 0, 0, 0 and size 22.5, 22.5, 22.5.",
    centerAxisLabelTemplate: "Center {0}",
    centerAxisExplanationTemplate: "The search box's center along the receptor's {0} axis — set it to the pocket centroid; a DOCKSTRING pick or the 3D view below locates it.",
    sizeAxisLabelTemplate: "Size {0}",
    sizeAxisExplanationTemplate: "The search box's {0} edge length: it must enclose the ligand plus a few Å of padding — 18 Å focuses a small pocket, 30 Å is the DOCKSTRING standard.",
    provenanceLead: "Grid provenance (rides the dock run):",
    dockstringTitle: "DOCKSTRING target box",
    dockstringDescription: "The 58-target catalog — picking a row loads its box + config text (a GET per target; the route's own 422 for unknown names).",
    targetSearchPlaceholder: "search the target catalog…",
    targetHeader: "Target",
    targetCenterHeader: "Center (x, y, z)",
    targetSizeHeader: "Size (x, y, z)",
    targetCatalogLoading: "loading the target catalog…",
    targetCatalogFailed: "the catalog failed to load — its error is surfaced above",
    targetNoMatch: "no target matches the search",
    targetFetchingBox: "fetching the target box…",
    targetFilledTemplate: "{0} — the box filled the manual grid inputs above; the six-key config text below is the target's own:",
    autoGridTitle: "Auto grid — the four valid sources",
    autoGridDescription: "A previewable box with a real source and a scientific basis: the co-crystal ligand's experimental position, known ligand coordinates, curated site residues, or the documented pocket detector. The protein centroid of an apo structure is never offered — it is a geometric average, not a pocket.",
    referenceLigandLabel: "Co-crystal ligand records (PDB/PDBQT text)",
    referenceLigandPlaceholder: "HETATM ... the reference ligand's own ATOM/HETATM records",
    ligandCoordinatesLabel: "Known ligand coordinates — one “x, y, z” row per line (Å, the receptor's frame)",
    siteResiduesLabel: "Site residues — <chain>:<number> ids, comma-separated",
    marginLabel: "Margin (padding)",
    marginExplanation: "The symmetric margin added around the source's bounding box on every axis (Å).",
    scanStepLabel: "Scan step",
    scanStepExplanation: "The pocket detector's lattice spacing (Å) — coarser is faster and blinder; 0.375-1 Å covers the useful range.",
    maxPocketsLabel: "Max pockets",
    maxPocketsExplanation: "The candidate cap — pockets are ranked by buried-cell volume, largest first.",
    detectingLabel: "Detecting…",
    previewButton: "Preview the box",
    needsReceptorNote: "needs the receptor (stage 3) — the coverage census and the pocket scan read its atoms",
    ambiguityNoteTemplate: "{0} candidate pockets were found — pick one to apply (the ambiguity is yours to resolve; the manual inputs stay editable either way).",
    noCandidatesTemplate: "No candidates — {0}",
    applyAriaTemplate: "apply {0}",
    applyButton: "Apply",
    appliedButton: "Applied",
    candidateCenterTerm: "Center (Å)",
    candidateSizeTerm: "Size x/y/z (Å)",
    candidateMarginTerm: "Margin",
    candidateChainTerm: "Chain",
    candidateConfidenceTerm: "Confidence",
    candidateAtomsInBoxTerm: "Atoms in box",
    candidateLiningResiduesTerm: "Lining residues",
    candidateBuriedCellsTerm: "Buried cells",
    candidateCavityVolumeTerm: "Cavity volume (Å³)",
    candidateNotesSummary: "the candidate's own notes (method, confidence derivation, limits)",
    gridProvenanceAria: "grid provenance",
    autoGridSourceAria: "auto grid source",
  },
  /**
   * part27 Phase 6 (flight 68 — the Configure Engine + Run Docking
   * stages' prose, the Docking workspace opening, round r546) — the
   * two mid-workflow stages' page bodies ride the live locale through
   * this branch: the engine catalog table (five column headers, the
   * loading/empty states), the benchmark objective evaluator card
   * (title, description, the objective/scores/QED labels, the
   * evaluate pair with its busy label, the route note), the no-engine
   * boundary note (lead + body), the docking-parameters card (title,
   * description, the engine/mode labels with their prose-bearing
   * options, the spacing field with its suggested lead, the
   * AutoGrid-classic chip title, the set-spacing title template and
   * the npts note, the five SuggestedValueInput fields with their
   * explanations, the dock pair with its busy label, the
   * spacing-blocked pointer, the job-mode honesty paragraph, the
   * relay label, the progress empty note, the needs-inputs pointer),
   * and the campaign card (title, description, the id label + aria,
   * the ligand-blocks label split around the machine marker span, the
   * blocks' aria, the skip-existing checkbox, the submit/census pair
   * with the busy label, the heuristic note, the relay label). Every
   * VALUE stays machine — the engine names and boundary notes, the
   * vina/autodock4 and job/sync option tokens, the yes/no cells, the
   * platform · DOCKSTRING · objectives line, the box/route report
   * lines, the job.progress envelope line, the census and result
   * lines, the campaign table headers, and the spacing validator's
   * messages — so only the chrome localizes. The English values are
   * byte-identical to the stages' pre-flight literals (the JSX
   * &apos; entity normalized — the frozen anchors in the twin); the
   * Persian is a real translation under the flight-1 rules (vina,
   * autodock4, job, sync, DOCKSTRING, run_vina_batch, campaign_id,
   * kcal/mol, npts, POST /api/v1/docking/... stay Latin inside the
   * Persian prose).
   */
  dockingEngineDock: {
    headerEngine: "Engine",
    headerBundled: "Bundled",
    headerBinary: "Binary",
    headerLaunchable: "Launchable",
    headerBoundaryNote: "Boundary note",
    enginesCatalogLoading: "loading the engine catalog…",
    enginesCatalogEmpty: "the engine catalog carried no entries",
    objectiveTitle: "Benchmark objective evaluator",
    objectiveDescription: "The DOCKSTRING original objectives over precomputed docking scores — the objective's own required score keys are the route's honest 422 to state (never guessed here).",
    objectiveLabel: "objective",
    objectiveScoresLabel: "scores — one KEY value per line (e.g. F2 -9.5)",
    objectiveQedLabel: "QED (0–1)",
    evaluatingLabel: "evaluating…",
    objectiveButton: "Evaluate objective",
    objectiveRouteNote: "POST /api/v1/docking/dockstring/objective — stays fully usable whatever the engine boundary says",
    noEngineLead: "No docking engine launches on this host.",
    noEngineBody: "The catalog's own boundary notes, verbatim from the engines endpoint — never a hardcoded client guess. The dock button below still submits: the route pre-validates the launch and answers its honest 422, whose detail this stage surfaces as its error state. A docking result is never faked.",
    dockParamsTitle: "Docking parameters",
    dockParamsDescription: "The engine, search depth, and run limits for one dock request — every pose's affinity comes from the chosen engine's own scoring function (Vina reports kcal/mol; AutoDock4 scores through its grid maps). The numeric bounds are the `DockRequest` route's, mirrored verbatim.",
    engineLabel: "engine",
    modeLabel: "mode",
    modeOptionJob: "job (tracked)",
    modeOptionSync: "sync (direct answer)",
    spacingLabel: "spacing (Å) — AutoDock4 grids",
    spacingAria: "grid spacing",
    suggestedLead: "suggested:",
    spacingClassicTitle: "the AutoGrid classic default",
    spacingSetTitleTemplate: "set spacing to {0} Å",
    nptsNote: "npts = round(size / spacing) + 1 per axis — vina ignores this (its box is sized in Å directly)",
    exhaustivenessLabel: "Exhaustiveness",
    exhaustivenessExplanation: "How many independent docking searches run per ligand; higher values explore more poses at proportional runtime.",
    numModesLabel: "Num modes",
    numModesExplanation: "Docking poses to keep per ligand; the ranked list feeds the score table and the PLIF analysis.",
    workersLabel: "Workers",
    workersExplanation: "Parallel dock processes; the backend's own parallelism policy clamps the effective count to the machine.",
    seedLabel: "Seed",
    seedExplanation: "The docking RNG seed; fixing it makes pose ranking reproducible across runs.",
    timeoutLabel: "Timeout s",
    timeoutExplanation: "Wall-clock ceiling per dock run; the run aborts honestly instead of hanging the job queue.",
    runningLabel: "running…",
    dockButton: "Dock ligands",
    spacingBlockedNote: "the dock request is blocked until the grid spacing is valid — the value is never silently discarded",
    jobModeNote: "Job mode is the default — the COMPLETED job's REST result is authoritative; the WS job.progress envelopes drive the progress bar per ligand only. The route also declares a sync mode: it answers the same rows directly, no pretend job tracking. Cancelling is native — the job lands CANCELLED, never FAILED, partial results preserved.",
    dockRelayLabel: "the dock rows relay",
    progressEmptyNote: "the backend's own progress callback drives one job.progress envelope per finished ligand",
    diagnosticsTitle: "Engine failure report",
    diagnosticsStage: "failed stage",
    diagnosticsEngine: "engine",
    diagnosticsEngineVersion: "engine version (its own --version answer)",
    diagnosticsExecutable: "resolved executable",
    diagnosticsReturncode: "return code",
    diagnosticsCommand: "command (shell-quoted)",
    diagnosticsReceptor: "receptor",
    diagnosticsLigand: "ligand",
    diagnosticsExpectedOutput: "expected output",
    diagnosticsExistsTrue: "exists",
    diagnosticsExistsFalse: "does not exist",
    diagnosticsStderr: "stderr",
    diagnosticsStdout: "stdout",
    diagnosticsStreamEmpty: "(the engine produced no text on this stream)",
    diagnosticsPreservedLog: "preserved failure log",
    diagnosticsNotAvailable: "not available",
    qualityPositiveWarning: "every pose affinity is zero-or-positive — no favorable pose in the engine's own numbers",
    qualitySinglePoseWarning: "only one pose reported — no ranking spread to compare against",
    dockNeedsNote: "The dock lane needs the ligand list (stage 1) and the receptor PDBQT text (stage 3) — the box comes from stage 4 and the engine from stage 5.",
    campaignTitle: "The durable, resumable campaign (DOCK-2)",
    campaignDescription: "POST /api/v1/docking/campaign — the REAL run_vina_batch with skip-existing resume over a durable per-campaign folder: cancel at ligand N and every completed pose survives on disk; re-submit with the same campaign_id to skip the completed ligands.",
    campaignIdLabel: "campaign id (blank = mint a new durable campaign)",
    campaignIdAria: "the campaign id",
    campaignLigandsLead: "the campaign ligands (one",
    campaignLigandsTail: "-marked PDBQT block per ligand)",
    campaignLigandsAria: "the campaign ligand PDBQT blocks",
    campaignSkipExistingCheck: "skip existing (the resume lane)",
    campaignButton: "Run the campaign",
    campaignCensusButton: "read the census",
    campaignNote: "The campaign rides the same box + spacing the dock lane carries (the conf is Vina's own vocabulary — the box sized in Å directly). The engine's own file-presence heuristic decides the skip: it does not match ligand content, configuration, engine, or seed — its stated caveat.",
    campaignRelayLabel: "the campaign result relay",
  },
  /**
   * part27 Phase 6 (flight 69 — the Inspect Poses + Analyze
   * Interactions + Visualize + Export stages' prose, the Docking
   * workspace opening, round r547) — the four closing stages' page
   * bodies ride the live locale through this branch: the Vina-log
   * card (title, description, the parse pair with its busy label, the
   * sample loader, the pose-scores caption, the energy-figure pair,
   * the figure-format label + aria, the route note) and the
   * poses-vs-control lane (the three labels with their aria names and
   * placeholders, the plot pair, the route note), the AutoDock4 DLG
   * card (title, description, the parse pair), the contact-atoms card
   * (title, description, the two CSV labels with their parse pairs,
   * the two editor labels, the cutoff label, the compute pair, the
   * route note, the PLIF caption, the two figure buttons, the figures
   * route note), the RMSD card (title, description, the reference/
   * poses labels, the compute pair), the ligand-efficiency card
   * (title, description, the affinity/heavy-atoms labels, the
   * use-best/compute pair), the consensus card (title, description,
   * the three table headers, the direction options, the weights
   * label, the score pair, the route note), the Visualize stage (the
   * format label, the register pair, the route note, the empty note,
   * the 3D lane's buttons/notes/titles), and the Export stage (the
   * rows/format labels with their option prose, the export pair, the
   * route template, the empty note, the workflow artifacts card
   * title). Every VALUE stays machine — the engine-log examples and
   * placeholder table lines, the mode/affinity/rmsd and
   * rank/lowest_energy/mean_energy/num_in_cluster headers, the
   * ligand_efficiency/consensus_breakdown route spans and report
   * lines, the serial/residue/atom contact columns, the PLIF matrix
   * headers, the SMILES label, the e.g. 1, 1 example, the artifact
   * identity lines, and the digest spans — so only the chrome
   * localizes. The English values are byte-identical to the stages'
   * pre-flight literals (the JSX &apos; entity normalized — the
   * frozen anchors in the twin); the Persian is a real translation
   * under the flight-1 rules (Vina, AutoDock4, DLG, PDBQT, PLIF, RMSD,
   * kcal/mol, CSV, sha256, POST /api/v1/... stay Latin inside the
   * Persian prose).
   */
  dockingResultsExport: {
    vinaLogTitle: "Vina log",
    vinaLogDescription: "Paste a Vina output log (or output PDBQT REMARKs); the mode table is parsed server-side — a log with no pose table is the route's honest 422.",
    parsingLabel: "parsing…",
    parseVinaButton: "Parse Vina log",
    loadSampleButton: "Load sample",
    poseScoresCaption: "pose scores — affinity per mode (kcal/mol)",
    energyButton: "Plot energy distribution",
    topLigandsButton: "Plot top ligands",
    consensusRankingButton: "Plot consensus ranking",
    receptorAtomTypesButton: "Plot receptor atom types",
    extraFigureRouteNote: "POST /api/v1/docking/figures/top-ligands + /consensus-ranking + /receptor-atom-types — the REAL viz/docking_plots.py engines; the format is the page-level choice for every docking figure",
    renderingLabel: "rendering…",
    figureFormatLabel: "figure format",
    figuresFormatAria: "docking figures format",
    energyRouteNote: "POST /api/v1/docking/figures/energy-distribution — the REAL viz/docking_plots.py engine (DOCK-4); the format is the page-level choice for every docking figure",
    posesLigandLabel: "ligand label",
    posesLigandAria: "the poses-vs-control ligand label",
    controlScoreLabel: "control score (kcal/mol)",
    controlScoreAria: "the poses-vs-control reference score",
    controlScorePlaceholder: "required",
    controlSourceLabel: "control source",
    controlSourceAria: "the poses-vs-control control source",
    controlSourcePlaceholder: "control ligand / run id",
    posesControlButton: "Plot poses vs control",
    posesControlRouteNote: "POST /api/v1/docking/figures/poses-vs-control — the two-panel engine; a ligand is “better” only when its best score is strictly lower than the control (lower = more favorable, never proof of binding)",
    dlgLogTitle: "AutoDock4 DLG log",
    dlgLogDescription: "Paste a DLG; the CLUSTERING histogram table + the summary (top / most-populated cluster) are parsed server-side — a run that stopped before clustering 422s honestly.",
    parseDlgButton: "Parse DLG log",
    contactsTitle: "Contact atoms (CSV)",
    contactsDescription: "Paste the two atom lists — columnar text in the route's `ContactAtomSpec` order (serial name element resname chain resseq x y z [type]); the parsed rows stay editable below.",
    ligandAtomsLabel: "ligand atoms",
    parseLigandRowsButton: "Parse ligand rows",
    ligandEditorLabel: "ligand",
    receptorAtomsLabel: "receptor atoms",
    parseReceptorRowsButton: "Parse receptor rows",
    receptorEditorLabel: "receptor",
    cutoffLabel: "cutoff Å (0–20)",
    computingLabel: "computing…",
    contactsButton: "Compute contacts + PLIF",
    contactsRouteNote: "POST /api/v1/docking/contacts — the interaction classes legend and the PLIF matrix are the backend's own",
    plifCaption: "PLIF matrix — per-residue interaction counts (the backend's own classes + total)",
    contactMapButton: "Plot contact map",
    plifHeatmapButton: "Plot PLIF heatmap",
    contactsFigureRouteNote: "POST /api/v1/docking/figures/contact-map + /plif-heatmap — the contacts recomputed server-side over the same atom rows (an empty contact set is the engine's own honest 422); the format rides the Inspect Poses figure select",
    rmsdTitle: "Pose RMSD (symmetry-aware)",
    rmsdDescription: "The reference coords (one x y z row per atom) and the poses (blocks separated by a blank line) — every pose must carry the reference's atom count, the route's own rule.",
    rmsdRefLabel: "reference coords",
    rmsdPosesLabel: "poses (blank line between poses)",
    rmsdButton: "Compute pose RMSD",
    leTitle: "Ligand efficiency",
    leDescription: "The REAL `ligand_efficiency` — affinity ÷ heavy atoms.",
    leAffinityLabel: "affinity (kcal/mol)",
    leHeavyAtomsLabel: "heavy atoms (1–500)",
    useBestButton: "Use best parsed affinity",
    leButton: "Compute ligand efficiency",
    consensusTitle: "Consensus scoring",
    consensusDescription: "The REAL `consensus_breakdown` over the parsed Vina poses — columns default to affinity (lower is better, the honest default), weights optional and must align (the route's own 422).",
    consensusHeaderColumn: "column",
    consensusHeaderInclude: "include",
    consensusHeaderDirection: "direction",
    consensusLowerOption: "lower is better",
    consensusHigherOption: "higher is better",
    consensusWeightsLabel: "weights (blank = none; must align with the columns)",
    scoringLabel: "scoring…",
    consensusButton: "Score consensus",
    consensusRouteNote: "POST /api/v1/docking/scoring/consensus over the stage-7 pose table",
    visualizeFormatLabel: "format",
    poseFigureButton: "Register pose figure",
    figureRouteNote: "POST /api/v1/artifacts/figure — the four-format export stack; the lane needs at least one parsed Vina pose",
    poseFigureEmptyNote: "The figure artifact registers from the stage-7 pose table — one bar per parsed mode, the affinity the parser actually read out of the log.",
    downloadButton: "Download",
    ligand3dLoadButton: "Load the prepared ligand in 3D",
    loadingLabel: "loading…",
    ligand3dNote: "the stage-2 ligand PDBQT artifact — ball-and-stick, click an atom to inspect it",
    ligand3dEmptyNote: "The ligand 3D view draws only after the stage-2 preparation registers its PDBQT artifact and the text is loaded here — never before, and never from a guessed structure.",
    ligand3dTitle: "Ligand structure (3D)",
    receptor3dEmptyNote: "The receptor 3D view renders the pasted stage-3 PDBQT text — paste ATOM/HETATM records and the ball-and-stick scene draws from exactly those records.",
    receptor3dTitle: "Receptor structure (3D)",
    exportRowsLabel: "rows",
    exportOptionPoses: "parsed Vina poses",
    exportOptionDockRows: "dock rows",
    exportFormatLabel: "format",
    exportingLabel: "exporting…",
    exportButton: "Export rows",
    exportRouteTemplate: "POST /api/v1/visualization/table — {0} rows · the backend's own 5000-row cap mirrored client-side",
    exportEmptyNote: "The export rides the stage-7 pose table (or the stage-6 dock rows) — the artifact downloads through the token-header lane with digest verification.",
    artifactsCardTitle: "Docking workflow artifacts",
    consensusWeightsPlaceholder: "e.g. 1, 1",
  },

  /**
   * part27 Phase 6 (r547 — the thirty-rounds firing continuing) — the
   * Molecular Dynamics page-body's Inspect stage lane rides the live
   * locale through this branch: the stage card's title and description,
   * the metric-bundle summary template with its first/last-suffixed row
   * templates, the contact-map & PCA block's title and unavailable
   * fallback, the rmsf curve card with its note, the g(r) card's
   * five-slot header with its normalization note, the dihedral card
   * with its table headers, the `.xvg` stats card, the ANM card, the
   * standalone-PCA card with its preview note and the two chart
   * titles, the H-bond card's six-slot header with its zero-timeline
   * note and pairs empty verdict, the PLIF card with its census
   * headers and honest-zero verdict, the CV card with its COLVAR
   * reveal, the study block's title templates, and the pre-run empty
   * state. The English values are byte-identical to the stage's
   * pre-flight literals (the JSX `&apos;`/`&amp;` entities normalized
   * to the rendered characters — the frozen anchors in the twin);
   * every VALUE stays machine — the analysis names
   * (trajectory-metrics, xvg-stats, enm, pca, hbond, plif, cv, study),
   * the trajectory vocabulary (the rmsd/rmsf/Rg/native-contact series
   * names, the counts, the cutoffs in Å and deg, the source-lane
   * tokens, the chart axis labels), the backend's own route paths
   * (/analyze, /xvg, /enm, /pca, /hbond, /plif, /cv, /study) and
   * metric keys (n_frames, n_atoms, rmsf_max, contact_map.n_pairs,
   * pca.explained_variance_ratio[i], mean/std/cv, the PLIF
   * interaction families) — so only the chrome localizes; the Persian
   * is a real translation under the flight-1 rules (RMSD, RMSF, Rg,
   * PCA, ANM, g(r), r_max, `.xvg`, H-bond, salt-bridge, hbond, COLVAR,
   * PLUMED, PRINT, CV, MD-4 stay Latin inside the Persian prose).
   */
  mdInspect: {
    title: "Analysis results",
    description: "Every number below is the backend's own verdict — RMSD / RMSF / Rg / native-contact series, the contact-map occupancy summary, the PCA explained variance; the study lane adds its own summary block. Nothing is client-side imputed.",
    bundleSummaryTemplate: "metric bundle summary ({0} lane)",
    firstLastRowTemplate: "{0} first / last",
    lastRowTemplate: "{0} last",
    contactPcaTitle: "contact map & PCA",
    pcaUnavailableFallback: "unavailable for this trajectory",
    rmsfCurveTitleTemplate: "RMSF per atom (Å) — {0} atoms",
    rmsfCurveNote: "the engine's rmsf is per-atom (the synthetic lane carries N/CA/C per residue) — the x axis is the atom index, the flexible-loop amplification the trajectory was built with is the curve's own verdict",
    rdfTitleTemplate: "g(r) — time-averaged over {0} frames · groups {1}/{2} atoms · {3} bins · r_max {4} Å",
    rdfNote: "the engine's own finite-system normalization (the r_max reference sphere, no periodic box); the groups may overlap — a self g(r) honestly includes its zero-distance pairs.",
    dihedralTitleTemplate: "dihedral distributions — {0} selected torsion(s), per-frame series + histograms",
    dihedralAtomsHeader: "atoms",
    dihedralFirstLastHeader: "first / last (deg)",
    dihedralMinMaxHeader: "min / max",
    xvgTitleTemplate: "`.xvg` series — {0} · {1} points",
    anmTitleTemplate: "ANM fluctuations — {0} atoms · cutoff {1} Å · gamma {2}",
    anmAtomHeader: "atom",
    anmFluctuationHeader: "fluctuation",
    pcaTitleTemplate: "trajectory PCA — {0} · {1} frames × {2} components",
    pcaFrameHeader: "frame",
    pcaPreviewNoteTemplate: "{0} rows total · the first {1} shown (the export carries every row)",
    pcaProjectionTitle: "PC1 × PC2 projection — one marker per frame",
    pcaVarianceTitle: "explained variance ratio per component",
    hbondTitleTemplate: "H-bond / salt-bridge timeline — {0} lane · {1} frames × {2} atoms · cutoffs {3} Å / {4} deg / {5} Å",
    hbondMeanMinMaxLabel: "hbond mean / min / max",
    saltBridgeMeanLabel: "salt-bridge mean",
    donorHeader: "donor",
    acceptorHeader: "acceptor",
    framesHeader: "frames",
    occupancyHeader: "occupancy",
    hbondZeroNoteTemplate: "the engine honestly answers a zero timeline — no donor-acceptor pair satisfies the {0} Å / {1} deg criterion in any frame (the flat zero line is the verdict, never an error)",
    hbondEmptyState: "no donor-acceptor pair held a bond under the cutoffs — the engine's own verdict",
    plifTitleTemplate: "interaction fingerprint — {0} frames · {1} ligand rows × {2} protein rows ({3} lane, the engine's own order)",
    plifLigandHeader: "ligand row",
    plifProteinHeader: "protein row",
    plifInteractionHeader: "interaction",
    plifEmptyState: "no interaction family registered in any frame — the engine's own honest zero verdict",
    cvTitleTemplate: "collective variables — {0} CVs over {1} frames ({2} declarations, {3} lane)",
    cvColvarSummary: "the COLVAR text (PLUMED's own PRINT output)",
    studyTitleTemplate: "study “{0}” · seed {1}",
    studyRdfTitleTemplate: "the study's g(r) (MD-4 include, {0} frames averaged)",
    studyDihedralTitle: "the study's dihedral histograms (MD-4 include)",
    emptyState: "run an analysis first (stage four)",
    artifactsCardTitle: "Molecular-dynamics workflow artifacts",
  },

  /**
   * part27 Phase 6 (r550 — the thirty-rounds firing continuing) — the
   * Generative page-body's Generate stage lane rides the live locale
   * through this branch: the stage's four method bodies (the
   * prior-sample train/sample pair, the RL-optimize lane, the
   * MCTS-optimize lane, and the GA-optimize lane) localize their chrome
   * — the run pairs with their busy labels, the five route notes, the
   * four job-relay result labels, the three verdict titles with their
   * step-curve titles, the twelve SuggestedValueInput labels with their
   * schema-anchored explanations, the prior/tree-policy/prefix/tree-
   * policy-rule labels, the engine's-own prior option, the placeholder,
   * the loss-curve honest notes, the no-prior empty state, the SELFIES
   * working-set suffix, the round-trip accounting template, and the
   * shared working-set template. The English values are byte-identical
   * to the stage's pre-flight literals (the JSX `&apos;` entity
   * normalized to the rendered apostrophe — the frozen anchors in the
   * twin); every VALUE stays machine — the backend's own route paths
   * (POST /api/v1/generative/rnn/train, /rnn/sample, /rl-optimize,
   * /mcts-optimize, /optimize), the engine names (SmilesRnn.train_prior,
   * REINVENT-style, ChemTSv2-style, GeneticOptimizer, UCB1/PUCT,
   * DEFAULT_CORPUS, SELFIES, RDKit), the request vocabulary (top_k,
   * temperature, training.metrics, iteration.update, CANCELLED), the
   * measured report lines (the trained-prior card, the sampled/unique/
   * temperature/top_k line, the verdict descriptions, the iteration
   * telemetry), the table headers mirroring the backend's top-row
   * fields, the select options (UCT (v2)/PUCT (v1)), and the chart
   * instrumentation (trace names, hovertemplates, axis titles, aria
   * labels) — so only the chrome localizes; the Persian is a real
   * translation under the flight-1 rules (the routes, the engine
   * names, SELFIES, SMILES, MCTS, RL, training.metrics,
   * iteration.update, DEFAULT_CORPUS stay Latin inside the Persian
   * prose).
   */
  generativeGenerate: {
    trainPriorButton: "Train prior",
    trainingBusyLabel: "training…",
    trainRouteNote: "POST /api/v1/generative/rnn/train (job mode) — the REAL SmilesRnn.train_prior over the corpus",
    priorResultLabel: "the prior view relay",
    trainingMetricsPendingNote: "the prior lane publishes its loss curve as ONE training.metrics envelope when training ends — the live per-epoch values arrive with the authoritative REST relay below",
    curveTooFewPointsNote: "the curve draws only from the epochs that actually arrived — two epochs of loss telemetry is the honest minimum",
    noPriorEmptyState: "Train a prior above (or select one from the session registry in the Configure stage) — the sample lane opens with the registered prior view.",
    sampleCountLabel: "Sample count",
    sampleCountExplanation: "How many molecules to draw from the prior — the uniqueness count beside the list is the honest diversity readout.",
    temperatureLabel: "Temperature",
    temperatureExplanation: "Divides the token logits before the softmax — below 1 sharpens toward the training distribution, above 1 spreads into rarer chemistry (log-spaced suggestions, freely typeable).",
    topKLabel: "Top k",
    topKExplanation: "Restricts each token draw to the k most likely candidates — leave empty for the untruncated distribution.",
    sampleSeedLabel: "Sample seed",
    sampleSeedExplanation: "The sampler's RNG seed — leave empty for a random draw; fixing it reproduces the exact sample list.",
    maxLengthLabel: "Max length",
    maxLengthExplanation: "The generated SMILES character budget — drug-like strings rarely exceed ~100 characters.",
    sampleMoleculesButton: "Sample molecules",
    samplingBusyLabel: "sampling…",
    sampleRouteNote: "POST /api/v1/generative/rnn/sample — this lane is sync by design: the route declares no job mode (honest, no pretend tracking)",
    selfiesWorkingSetSuffix: " · SELFIES genomes decoded for the working set",
    roundtripTemplate: "round-trip: {0}/{1} genomes decoded · {2} rejected (the honest accounting — a genome that fails to decode, or decodes to a molecule RDKit refuses, is counted, never silently dropped)",
    priorSelectLabel: "prior",
    engineOwnPriorOption: "the engine's own (on-the-fly, DEFAULT_CORPUS)",
    rlIterationsLabel: "RL iterations",
    rlIterationsExplanation: "Policy-gradient fine-tuning steps against the objective — the step curve shows when the mean score stops climbing.",
    rlBatchSizeLabel: "RL batch size",
    rlBatchSizeExplanation: "Molecules sampled per policy step — the gradient estimate's sample size.",
    rlSeedLabel: "RL seed",
    rlSeedExplanation: "The RNG seed behind the prior, sampling, and replay — fixing it makes the run reproducible.",
    rlTopNLabel: "RL top n",
    rlTopNExplanation: "How many ranked molecules the verdict table keeps from the run.",
    submittingLabel: "submitting…",
    runRlButton: "Run the RL optimization",
    rlRouteNote: "POST /api/v1/generative/rl-optimize (job mode) — the REAL REINVENT-style engine: the policy-gradient fine-tuning of the prior against the objective spec, with the prior-drift anchor and the experience-replay buffer; cancellation lands BETWEEN iterations (the population-route precedent).",
    rlResultLabel: "the RL optimization view relay",
    rlVerdictTitle: "The RL run's verdict",
    rlStepCurveTitle: "the per-iteration step curve (mean + best score)",
    treePolicyLabel: "tree policy",
    prefixLabel: "prefix (extension mode)",
    prefixPlaceholder: "e.g. CC(=O)O — root the tree here",
    treePolicyRuleLabel: "tree policy rule",
    mctsCyclesLabel: "MCTS cycles",
    mctsCyclesExplanation: "Tree-search cycles — each one expands, simulates, and backs up a batch of nodes; the same seed answers the same ranked tree.",
    mctsSeedLabel: "MCTS seed",
    mctsSeedExplanation: "The deterministic budget's RNG seed — the same seed answers the same ranked tree.",
    mctsTopNLabel: "MCTS top n",
    mctsTopNExplanation: "How many ranked molecules the tree-search verdict table keeps.",
    runTreeSearchButton: "Run the tree search",
    mctsRouteNote: "POST /api/v1/generative/mcts-optimize (job mode) — the REAL ChemTSv2-style engine: UCB1/PUCT over SMILES prefixes with the expansion threshold's adaptive branching and the dedup cache scoring every distinct canonical molecule once; the same seed answers the same ranked tree (deterministic budget); cancellation lands BETWEEN cycles (the RL lane's own precedent).",
    mctsResultLabel: "the MCTS optimization view relay",
    mctsVerdictTitle: "The tree search's verdict",
    mctsStepCurveTitle: "the per-cycle step curve (mean + best score, unique molecules)",
    runEvolutionButton: "Run evolution",
    gaRouteNote: "POST /api/v1/generative/optimize (job mode) — the REAL GeneticOptimizer over the objective spec; cancelling is native (the job lands in CANCELLED, never FAILED)",
    gaResultLabel: "the optimization view relay",
    gaProgressPendingNote: "the optimizer's own progress callback drives one iteration.update envelope per generation",
    gaVerdictTitle: "The evolution's verdict",
    workingSetTemplate: "Working set: {0} — continue to Validate below.",
    rlPriorAria: "the RL lane's prior",
    mctsPriorAria: "the MCTS lane's prior (the tree policy)",
    mctsPrefixAria: "the MCTS lane's prefix",
    mctsTreePolicyRuleAria: "the MCTS tree policy rule",
    requestFailedPrefix: "Request failed:",
    artifactsCardTitle: "Generative workflow artifacts",
  },

  /**
   * part27 Phase 6 (r553 — the thirty-rounds firing continuing) — the
   * PK/PD page-body's Diagnostics stage lane rides the live locale
   * through this branch: the model-diagnostics card's title with its
   * long description and pre-run empty state, the terminal-phase
   * regression header with its four-slot fit template and the SPAN_LOW
   * span verdict pair, the steady-state interval header with its
   * metrics template and the R_accum note, the population envelope
   * header with the grid-midpoint and seed templates; the DDI card's
   * title with its long description, the mode label with its aria,
   * the sample pair, the eight scalar labels with their hints, the
   * include-network toggle (both mode branches), the observed/
   * predicted paste lanes, the assess pair with its busy label, the
   * two mode notes, the inhibition verdict's AUC-lead + R-line +
   * Guest-window conditional templates + the observed-category lead
   * + the no-observed note, the qualification scorecard + GMFE
   * templates, the network lead template and the network table's
   * seven headers; and the NLME card's title with its long
   * description, the source/mode selects with their options, the
   * three demo knobs with their explanations, the records paste lane,
   * the run pair with its busy label, the cancellation note, the fit
   * relay label, the fit header / eta-shrinkage / counts templates,
   * the theta table's four headers, the pre-run empty state, the
   * poppk sub-card's title and paste labels with their arias, the
   * compute pair with its busy label, and the computed line's lead +
   * the two shrinkage suffix templates. The English values are
   * byte-identical to the stage's pre-flight literals (the JSX
   * `&apos;` entity normalized — the frozen anchors in the twin);
   * every VALUE stays machine — the model names (NLME, Adam), the
   * AIC/BIC-class metric keys (ofv, AIC, BIC, GMFE, fluctuation,
   * swing, Cmax_ss, Cmin_ss, Ctrough, CL_ss, R_accum, clast_pred,
   * lambda_z, half_life, r², τ, p5, mean, p95, eta_ka, eta_cl,
   * eta_v, Ω condition number, PRED/IPRED/CWRES, theta), the
   * backend's own route paths (POST /api/v1/pkpd/ddi, POST
   * /api/v1/pkpd/nlme/fit, POST /api/v1/pkpd/nlme/diagnostics) and
   * plot vocabulary, the option tokens (inhibition, qualification,
   * demo, records, job, sync), the classification strings, the
   * ki_source verdicts, and the network's own perpetrator/route
   * rows and counts — so only the chrome localizes; the Persian is a
   * real translation under the flight-1 rules (POST /api/v1/pkpd/ddi,
   * FDA-2020, GMFE, Cheng-Prusoff, Ki, [I], fm, IC50, [S], Km,
   * SPAN_LOW, digoxin P-gp, ID, TIME_H, CONC_MG_L, DOSE_MG,
   * WEIGHT_KG, NCA, AUC, theta, eta_ka, eta_cl, eta_v, PRED/IPRED/
   * CWRES stay Latin inside the Persian prose).
   */
  pkpdDiagnostics: {
    title: "Model diagnostics",
    description: "The backend's own verdicts rendered verbatim: the terminal-phase r² and the span_half_lives warning (span_low means the terminal slope covers under one half-life — a sampling-design limitation, not an error we hide), the steady-state fluctuation/swing, and the population envelope width.",
    emptyState: "run the NCA (stage two), the steady-state lane or the population simulation — the diagnostics are their own honest outputs, nothing is invented here.",
    terminalHeader: "terminal-phase regression (nca lane)",
    terminalFitTemplate: "r² {0} (adjusted {1}) over {2} tail points — the backend's own fit, method {3}",
    spanLeadTemplate: "span {0} half-lives",
    spanLowNote: "— SPAN_LOW: the tail covers under one half-life (the backend's own warning, rendered verbatim)",
    spanAdequateNote: "(span adequate)",
    ssIntervalHeaderTemplate: "steady-state interval (τ = {0})",
    ssMetricsTemplate: "fluctuation {0} · swing {1} — the backend's own interval verdicts",
    rAccumNote: "(null — not computable without dose/lambda_z — when the inputs were not supplied)",
    popEnvelopeTemplate: "population envelope ({0} subjects)",
    gridMidpointTemplate: "the grid midpoint (t = {0}): p5 {1} · mean {2} · p95 {3} — the real simulated spread at one point, stated",
    popSeedTemplate: "seed {0} — the same seed reproduces the same population (the backend's own seeded simulation, never re-randomized client-side)",
    ddiTitle: "DDI risk assessment",
    ddiDescription: "POST /api/v1/pkpd/ddi — the REAL DDI stack: the inhibition lane answers the FDA-2020 basic-model AUC ratio 1/(fm/R + 1 - fm) over the engine's own R = 1 + I/Ki (Ki direct, or derived through the Cheng-Prusoff triple) with the FDA classification and — against an optional observed ratio — the Guest et al. window verdict; the qualification lane answers the GMFE scorecard over the pasted ratio pairs; include-network serves the real 34-record digoxin P-gp group table. The either/or Ki conflict and the missing scalars are the route's own honest 422s.",
    ddiModeLabel: "mode",
    ddiModeAria: "the DDI mode",
    ddiSampleButton: "Load the strong-inhibition sample",
    ddiSampleNote: "the sample: ki 1 · [I] 10 · the observed anchor 11 — a strong inhibitor inside the Guest cone",
    ddiKiLabel: "Ki (direct)",
    ddiKiHint: "either Ki or the Cheng-Prusoff triple below, never both",
    ddiInhibitorConcLabel: "[I] inhibitor conc",
    ddiFmLabel: "fm (fraction metabolized)",
    ddiFmHint: "blank = the engine's own 1.0 default",
    ddiIcLabel: "IC50 (Cheng-Prusoff)",
    ddiIcHint: "the engine derives Ki when Ki is blank",
    ddiSubstrateLabel: "substrate conc [S]",
    ddiKmLabel: "Km",
    ddiObservedRatioLabel: "observed AUC ratio (optional)",
    ddiObservedRatioHint: "the Guest et al. window anchor",
    ddiIncludeNetworkAria: "the DDI include-network toggle",
    ddiIncludeNetworkLabel: "include the digoxin P-gp network block",
    ddiObservedListLabel: "the observed AUC-ratio list (one value per line)",
    ddiObservedListAria: "the DDI observed ratio list",
    ddiPredictedListLabel: "the predicted AUC-ratio list (one value per line)",
    ddiPredictedListAria: "the DDI predicted ratio list",
    ddiAssessButton: "Assess DDI",
    ddiAssessingLabel: "assessing…",
    ddiInhibitionModeNote: "the FDA-2020 basic model over the engine's own R",
    ddiQualificationModeNote: "the GMFE scorecard over the pasted ratio pairs",
    ddiAucLeadTemplate: "the predicted AUC ratio {0} — ",
    ddiRLineTemplate: "R = 1 + I/Ki {0} · CLint multiplier {1} · Ki {2} ({3}) · [I] {4} · fm {5}",
    ddiKiDerivedNote: "derived through the engine's Cheng-Prusoff lane",
    ddiKiDirectNote: "direct",
    ddiGuestWindowTemplate: "the Guest et al. window for the observed {0}: {1}–{2} — {3} · {4}",
    ddiGuestInsideNote: "the prediction lands INSIDE the Guest window",
    ddiGuestOutsideNote: "the prediction lands OUTSIDE the Guest window",
    ddiTwofoldWithinNote: "within the 2-fold band",
    ddiTwofoldOutsideNote: "outside the 2-fold band",
    ddiObservedCategoryLead: "the observed anchor's own category: ",
    ddiNoObservedNote: "no observed ratio given — no Guest-window verdict (the observed input is optional)",
    ddiScorecardTemplate: "the qualification scorecard ({0} pairs)",
    ddiGmfeTemplate: "GMFE {0} · {1} within the 2-fold band · {2} within the Guest window — the engine's own `qualification_metrics` scorecard",
    ddiNetworkLeadTemplate: "the real {0}-record digoxin P-gp network (victim {1}, {2} perpetrator groups — the engine's own `ddi_network_summary` aggregation)",
    ddiNetworkHeaderPerpetrator: "perpetrator",
    ddiNetworkHeaderRoute: "route",
    ddiNetworkHeaderN: "n",
    ddiNetworkHeaderMedianAuc: "median AUC ratio",
    ddiNetworkHeaderMin: "min",
    ddiNetworkHeaderMax: "max",
    ddiNetworkHeaderMedianCmax: "median Cmax ratio",
    nlmeTitle: "NLME population estimation",
    nlmeDescription: "POST /api/v1/pkpd/nlme/fit — the joint-likelihood fit over the demo ground-truth population (the recovery verdict measured, never asserted) or your own observation rows; eta-shrinkage + the Omega condition number ride every fit.",
    nlmeSourceAria: "nlme data source",
    nlmeSourceDemoOption: "demo ground truth",
    nlmeSourceRecordsOption: "records paste",
    nlmeModeAria: "nlme mode",
    nlmeModeJobOption: "job mode",
    nlmeSeedLabel: "Seed",
    nlmeSeedExplanation: "The RNG seed behind the simulated population — fixing it makes the recovery experiment reproducible.",
    nlmeSubjectsLabel: "Subjects",
    nlmeSubjectsExplanation: "Simulated subjects in the demo population — more subjects pin the random effects tighter.",
    nlmeIterationsLabel: "Iterations",
    nlmeIterationsExplanation: "Adam steps over the joint likelihood — more iterations refine the theta/eta estimates at a linear cost.",
    nlmeRecordsLabel: "records — one row per observation (ID, TIME_H, CONC_MG_L, DOSE_MG, WEIGHT_KG; ≥ 6 rows)",
    nlmeRecordsAria: "nlme records paste",
    nlmeRunButton: "Run estimation",
    nlmeEstimatingLabel: "estimating…",
    nlmeCancelNote: "cancellation lands between Adam steps (CANCELLED, never FAILED)",
    nlmeFitRelayLabel: "the fit body relay",
    nlmeFitHeaderTemplate: "the fit (ofv {0} · AIC {1} · BIC {2} · {3} iterations)",
    nlmeTableHeaderTheta: "theta",
    nlmeTableHeaderFit: "fit",
    nlmeTableHeaderTruth: "truth",
    nlmeTableHeaderDelta: "|Δ|",
    nlmeEtaShrinkageTemplate: "η-shrinkage: eta_ka {0}% · eta_cl {1}% · eta_v {2}% · Ω condition number {3}",
    nlmeCountsTemplate: "{0} subjects · {1} observations · the first {2} PRED/IPRED/CWRES rows in the answer",
    nlmeEmptyState: "run the estimation — the demo lane answers the ground truth + the measured recovery (the pre-registered acceptance), the paste lane fits your rows with no fabricated truth.",
    poppkTitle: "poppk diagnostics over your parameter tables",
    poppkEtasLabel: "etas (one row per subject)",
    poppkEtasAria: "poppk etas",
    poppkOmegaLabel: "omega variances (one per eta column)",
    poppkOmegaAria: "poppk omega",
    poppkListsLabel: "observed / predicted / IWRES (one list each)",
    poppkObservedAria: "poppk observed",
    poppkPredictedAria: "poppk predicted",
    poppkIwresAria: "poppk iwres",
    poppkComputeButton: "Compute diagnostics",
    poppkComputingLabel: "computing…",
    poppkComputedLead: "computed: ",
    poppkEtaSuffixTemplate: " · η-shrinkage {0}",
    poppkEpsilonSuffixTemplate: " · ε-shrinkage {0}%",
    bridgeDatasetAria: "the registered dataset",
    bridgeTimeColumnAria: "the times column",
    bridgeConcColumnAria: "the concentration column",
  },

  /**
   * part27 Phase 6 (r556 — the thirty-rounds firing continuing) — the
   * Bacteriology & AMR page-body's Genomics stage lane rides the live
   * locale through this branch: the AMR genomics import card (its
   * title, its description, the format label with the two tool option
   * labels, the tool-output label, the import pair with its busy
   * label and isolate-carrying template, the not-assessed lead, and
   * the gene-calls / discordance tables' captions, headers and empty
   * states), the genome assembly upload lane (its title and
   * description, the no-isolates note, the demo loader pair, the
   * isolate/file labels with the select's empty option, the upload
   * pair, the duplicate banner, and the provenance / summary /
   * records tables' captions and row labels), and the two figure
   * cards the stage carries — their call-site titles, descriptions
   * and seed labels, plus the shared figure card's own chrome (the
   * family/format/title labels, the render/seed/download pairs with
   * their busy labels, the seeded note, the artifact line, the route
   * note, and the per-family display labels + honesty captions). The
   * English values are byte-identical to the stage's pre-flight
   * literals; every VALUE stays machine — the gene/amr-marker
   * vocabulary (the gene symbols, the resistance classes, the
   * AMRFinderPlus/ResFinder tokens, the demo isolate id, the tool
   * version, the not-assessed reason, the discordance rows), the
   * FASTA/QC vocabulary (the FASTA/FA/FNA, GenBank/GBK/GBFF and
   * FASTQ tokens, sha256, N50, GC, bp, the counts and record
   * details, the stats-companion headline), and the backend's own
   * route paths (POST /api/v1/amr/figures/{0} and the family tokens
   * that ride it) — so only the chrome localizes; the Persian is a
   * real translation under the flight-1 rules (AMRFinderPlus,
   * ResFinder, TSV/JSON, AST, OPEN, NOT ASSESSED, FASTA/FA/FNA,
   * GenBank/GBK/GBFF, FASTQ, sha256, N50, GC, bp, 422,
   * Wilson 95% CI, genome-qc, gene-phenotype-concordance, the
   * family tokens, S/I/R, NO_BREAKPOINT, MIC, ROC/PR, AUROC and
   * viz/amr_plots.py stay Latin inside the Persian prose).
   */
  amrGenomics: {
    importTitle: "AMR genomics import",
    importDescription: "Paste an AMRFinderPlus result table (TSV) or ResFinder result JSON. Tool + database versions are captured as provenance. Genotype calls are separate evidence — never shown as laboratory AST; discordance is reported with both sides and stays OPEN for expert review.",
    formatLabel: "Format",
    formatAmrfinderOption: "AMRFinderPlus TSV",
    formatResfinderOption: "ResFinder JSON",
    toolOutputLabel: "Tool output",
    demoFixtureButton: "Load the demo AMRFinder fixture (3 genes, synthetic)",
    importButtonTemplate: "Import against {0} (demo cohort)",
    importingLabel: "Importing…",
    notAssessedTemplate: "NOT ASSESSED — {0}",
    geneCallsCaption: "Imported gene calls",
    geneHeader: "Gene",
    classHeader: "Class",
    geneCallsEmpty: "No gene calls parsed.",
    discordanceCaption: "Genotype–phenotype discordance (open, never auto-resolved)",
    antimicrobialHeader: "Antimicrobial",
    phenotypeHeader: "Phenotype",
    genotypeHeader: "Genotype",
    discordanceHeader: "Discordance",
    discordanceEmpty: "No discordance in the current evidence set.",
    uploadTitle: "Genome assembly upload (FASTA / GenBank)",
    uploadDescription: "Upload a real genome-assembly file for a selected isolate — FASTA/FA/FNA or GenBank/GBK/GBFF, validated magic, alphabet, length and record count; the original is hashed (sha256) and retained immutably beside its parsed summary with full provenance. FASTQ is honestly refused — no validated read-processing workflow ships. Research use only — never a clinical diagnosis surface.",
    noIsolatesNote: "No isolates registered in this session yet — the upload lane links every file to a selected isolate.",
    loadingLabel: "Loading…",
    loadDemoButton: "Load the demo cohort (synthetic)",
    isolateLabel: "Isolate",
    selectIsolateOption: "Select an isolate…",
    assemblyFileLabel: "Assembly file",
    uploadingLabel: "Uploading…",
    uploadButton: "Upload genome assembly",
    duplicateFlaggedTemplate: "Duplicate flagged — identical to upload {0} for the same isolate. Both records are retained, nothing was merged.",
    provenanceCaption: "Upload provenance",
    fieldHeader: "Field",
    valueHeader: "Value",
    uploadIdLabel: "Upload id",
    fileRowLabel: "File",
    sizeRowLabel: "Size",
    shaRowLabel: "sha256",
    parserRowLabel: "Parser",
    uploadedAtLabel: "Uploaded at",
    originalRetainedLabel: "Original retained",
    retainedYes: "yes (immutable)",
    retainedNo: "no",
    bytesTemplate: "{0} bytes",
    summaryCaption: "Parsed assembly summary (normalized representation)",
    metricHeader: "Metric",
    recordsLabel: "Records",
    totalLengthLabel: "Total length",
    bpTemplate: "{0} bp",
    n50Label: "N50",
    gcLabel: "GC (unambiguous bases)",
    ambiguousFractionLabel: "Ambiguous fraction",
    recordsTruncatedCaption: "First 50 records",
    recordHeader: "Record",
    lengthBpHeader: "Length (bp)",
    gcPercentHeader: "GC %",
    ambiguousHeader: "Ambiguous",
    accessionHeader: "Accession",
    qcTitle: "Genome assembly QC figure",
    qcDescription: "The genome-qc family over this session's validated assembly uploads — length, N50, GC and ambiguous bases per retained record. No uploads yet answers with the honest 422; the demo seed below registers the demo cohort and uploads one small synthetic assembly through the REAL validation lane.",
    qcSeedLabel: "Upload the demo synthetic assembly (first demo isolate)",
    concordanceTitle: "Gene–phenotype concordance figure",
    concordanceDescription: "The gene-phenotype-concordance family joins this session's imported gene-call sets (their resistance classes) to the called AST interpretations through the import lane's coarse class matching — concordant and discordant pairs per isolate, the session concordance with its Wilson 95% CI, and every single-sided isolate stated, never dropped. Available only when at least one isolate carries BOTH an imported gene-call set and a called interpretation; anything else answers with the honest 422 — no fabricated panel.",
    concordanceSeedLabel: "Import the demo AMRFinder panel (first demo isolate)",
    figureFamilyLabel: "Figure family",
    titleLabel: "Title (optional)",
    titlePlaceholder: "the engine's default title",
    renderButton: "Render figure",
    renderingLabel: "Rendering…",
    seedingLabel: "Seeding…",
    seededNote: "Seeded into this session — render the figure. Every click of a demo-seed button appends its records again (the session keeps both; nothing is merged or replaced).",
    downloadButton: "Download",
    saveSavedTauriTemplate: "saved {0} -> {1}",
    saveSavedBrowserTemplate: "downloaded {0}",
    saveDigestVerifiedTemplate: "digest verified {0}…",
    saveDigestUnverifiedNote: "route digest received; local re-computation unavailable",
    saveDigestMismatchNote: "DIGEST MISMATCH — the bytes differ from the registry's promise; the save was refused",
    saveCancelledNote: "the save was cancelled (the dialog was closed)",
    saveReadBackVerifiedNote: "(read-back verified — the broker re-read the file it wrote and the byte count matches)",
    saveReadBackMismatchNote: "(READ-BACK MISMATCH — the broker re-read a different byte count than it wrote)",
    artifactLineTemplate: "{0} · {1} B · sha256 {2}… · artifact {3}",
    routeNoteTemplate: "POST /api/v1/amr/figures/{0} — the REAL viz/amr_plots.py engine, the shared four-format export stack; the artifact download is digest-verified. {1}.",
    familyLabelAstHeatmap: "AST S/I/R heatmap",
    familyLabelMicDistribution: "MIC distribution",
    familyLabelAntibiogramStacked: "Antibiogram (stacked)",
    familyLabelResistancePrevalence: "Resistance prevalence",
    familyLabelSurveillanceTrend: "Surveillance trend",
    familyLabelGenomeQc: "Genome QC",
    familyLabelAmrMlRoc: "AMR ML ROC / PR",
    familyLabelGenePhenotypeConcordance: "Gene–phenotype concordance",
    familyCaptionAstHeatmap: "the S/I/R matrix over every interpreted cell — NO_BREAKPOINT drawn, never imputed",
    familyCaptionMicDistribution: "the MIC value distribution by agent (exact and censored reports kept apart; zone diameters excluded)",
    familyCaptionAntibiogramStacked: "the stacked susceptible / increased-exposure / resistant antibiogram over the interpreted cells",
    familyCaptionResistancePrevalence: "resistance prevalence by agent with Wilson 95% CI — proportions among tested cells only",
    familyCaptionSurveillanceTrend: "the imported aggregate surveillance proportions as reported (no incidence derived)",
    familyCaptionGenomeQc: "the uploaded assemblies' QC — length, N50, GC, ambiguous bases (every retained record drawn)",
    familyCaptionAmrMlRoc: "the ROC/PR curves from the latest training run's REAL per-row evaluation scores — never a fabricated curve from the aggregate AUROC",
    familyCaptionGenePhenotypeConcordance: "the genotype-phenotype concordance from the imported gene-call sets joined to the called interpretations (the import lane's coarse class matching — expert-review candidates, never auto-resolved; single-sided isolates stated, never dropped)",
  },

  /**
   * part27 Phase 6 (r559 — the thirty-rounds firing continuing) — the
   * Visualization page-body's Variables stage lane rides the live
   * locale through this branch: the configuration card's title and
   * description, the stat family's six §6.4 kind notes (the former
   * module-level STAT_KIND_NOTES map — flattened into keyed lookups),
   * the bins/whis/n_boot/seed/color scalar labels with their
   * schema-anchored explanations, the interactive lane's source pair
   * with its traces field and the express dataset/kind/column labels
   * with the empty option, the four title labels, the template label,
   * the x/y log toggles, the table filename label, the report
   * title/subtitle/theme templates with the three section toggles and
   * the two mode labels, and the registered-dataset column bridge card
   * (title, description, the two aria labels, the two empty options,
   * the three-slot option template, the empty state, the pull pair
   * with its busy label, and the 500-row cap note). The English
   * values are byte-identical to the stage's pre-flight literals (the
   * JSX `&apos;`/`&quot;`/`&#8211;` entities normalized to the
   * rendered characters — the frozen anchors in the twin); every VALUE
   * stays machine — the chart kind vocabulary (box, histogram, ecdf,
   * regression, clustermap, pairgrid, scatter, line, bar), the
   * column names from the backend, the request keys (bins, whis,
   * n_boot, seed, color, PNG/SVG, csv/tsv/xlsx/md/json/html,
   * job/sync, the plotly template tokens), and the backend's own
   * route paths — so only the chrome localizes; the Persian is a real
   * translation under the flight-1 rules (the machine tokens stay
   * Latin inside the Persian prose).
   */
  vizVariables: {
    configTitle: "The configuration",
    configDescription: "The scalar fields carry the route's own ranges (the StatRequest contract) with suggested starting points; an out-of-range entry is an honest error, never a silent discard, and the pre-flight mirrors the list bounds the page can see coming.",
    statKindNoteBox: "Tukey five-number summary of one variable — median, hinges and whisker fences at q1/q3 ± whis·IQR; points beyond the fences are the outliers.",
    statKindNoteHistogram: "Counts the values into bins to expose distribution shape (modality, skew, gaps); the bin rule sets the resolution.",
    statKindNoteEcdf: "Plots the fraction of values below each point — the whole empirical distribution with no binning parameter.",
    statKindNoteRegression: "Ordinary-least-squares line over the (x, y) pairs with a seeded percentile-bootstrap confidence band — the trend and its uncertainty at a glance.",
    statKindNoteClustermap: "Hierarchically clusters the matrix rows and columns by similarity, drawn as a reordered heatmap with dendrograms.",
    statKindNotePairgrid: "All pairwise scatter panels across the descriptor columns (with regression margins) — the correlation structure of the whole matrix in one figure.",
    statBinsLabel: "bins (auto or int)",
    statBinsExplanation: "Histogram bin count — an integer fixes the width; \"auto\" uses numpy's max(Freedman–Diaconis, Sturges) rule.",
    statWhisLabel: "whis (whisker span)",
    statWhisExplanation: "Box-kind Tukey fences at q1/q3 ± whis·IQR — 1.5 is the classic convention; must stay positive.",
    statBootLabel: "n_boot (bootstrap replicates)",
    statBootExplanation: "Resample count behind the regression kind's percentile-bootstrap confidence band — 0 disables the band.",
    statSeedLabel: "seed",
    statSeedExplanation: "Fixes the bootstrap's resampling so a figure and its stats dict reproduce exactly across runs.",
    statColorLabel: "color (optional)",
    statColorExplanation: "A matplotlib color for the figure elements — cosmetic, never a data transform.",
    interactiveTracesOption: "pasted traces (scatter / bar / heatmap)",
    interactiveExpressOption: "express over a registered dataset",
    interactiveTracesFieldLabel: "traces (a JSON array — the engine validates each through its own constructors; hovertext per point)",
    expressDatasetLabel: "dataset",
    expressDatasetEmptyOption: "— pick a registered dataset —",
    expressXColumnLabel: "x column",
    expressYColumnLabel: "y column",
    expressColorColumnLabel: "color column (optional)",
    interactiveHtmlTitleLabel: "html page title",
    interactiveLayoutTitleLabel: "layout title",
    interactiveXTitleLabel: "x title",
    interactiveYTitleLabel: "y title",
    interactiveTemplateLabel: "template",
    interactiveXLogLabel: "x log",
    interactiveYLogLabel: "y log",
    tableFilenameLabel: "filename",
    reportTitleLabel: "title",
    reportSubtitleLabel: "subtitle (optional)",
    reportThemeLabelTemplate: "theme ({0})",
    reportMetricsToggle: "metrics (from the last stat run)",
    reportTablesToggle: "tables (the pasted series + values)",
    reportStatToggle: "stat figure",
    reportModeJobLabel: "Managed job (default)",
    reportModeSyncLabel: "Synchronous",
    bridgeTitle: "Registered dataset column bridge",
    bridgeDescription: "A registered dataset's own numeric column — the same bounded column() bridge every other workspace rides (VIZ-1); the pull fills the values textarea verbatim so the stat request rides the paste lane's own parser (one code path, two entry points). A non-numeric column is the backend's own 422, surfaced verbatim; a null cell is a row-labeled error, never a silent zero.",
    bridgeDatasetAriaLabel: "the registered dataset",
    bridgeDatasetEmptyOption: "select a registered dataset…",
    bridgeDatasetOptionTemplate: "{0} · {1} rows · {2} columns",
    bridgeColumnAriaLabel: "the dataset column",
    bridgeColumnEmptyOption: "select the column…",
    bridgeEmptyState: "No datasets registered yet — import one in the Datasets workspace to plot its columns.",
    bridgePullButton: "Pull column",
    bridgePullingLabel: "Pulling column…",
    bridgeCapNote: "the column rides the bounded bridge (the 500-row cap); the pulled values fill the values textarea below stage 1",
    bridgePairXAriaLabel: "the regression x column",
    bridgePairXEmptyOption: "select the x column…",
    bridgePairYAriaLabel: "the regression y column",
    bridgePairYEmptyOption: "select the y column…",
    bridgePairPullButton: "Pull aligned x/y",
    bridgePairPullingLabel: "Pulling aligned x/y…",
    bridgeMatrixAriaLabel: "the matrix columns (multi-select)",
    bridgeMatrixEmptyOption: "multi-select 2–9 numeric columns, then pull the aligned matrix — rows with a missing cell are excluded from the whole matrix at once and the chart cap is disclosed",
    bridgeMatrixPullButton: "Pull aligned matrix",
    bridgeMatrixPullingLabel: "Pulling aligned matrix…",
    validationDiagnosticsSummary: "Validation diagnostics — the raw refusal detail",
    validationDiagnosticsLane: "Blamed lane",
    validationDiagnosticsStatus: "HTTP status",
    validationDiagnosticsRaw: "Raw detail",
  },

  /**
   * part27 Phase 6 (r548 — the thirty-rounds firing continuing) — the
   * Molecular Dynamics page-body's Select Analysis stage lane rides the
   * live locale through this branch: the analysis catalog card (its
   * title, its GET /api/v1/md/catalog description, the loading state,
   * and the eight analysis-selection buttons), the enm/pca/study
   * configuration bodies (the SuggestedValueInput labels with their
   * schema-anchored explanations, the ENM coordinate paste
   * placeholder, the study title label and the job/sync mode pair),
   * the MD-1 H-bond / salt-bridge selections card (its description,
   * the two timeline checkboxes with their labels and aria labels, the
   * four typed-selection labels with their aria labels and "e.g."
   * placeholders, the three cutoff fields, the demo-fixture note and
   * the unchecked-verdict note), the MD-2 PLIF card, the MD-3 CV
   * declarations card (its description split around the machine
   * md/cv and plumed.dat code tokens, the plumed/structured mode
   * pair, the definitions textarea's aria label and placeholder), and
   * the MD-4 structure-selections card (its description split around
   * the machine include/rdf/radial_distribution_function/dihedrals
   * code tokens, the include checkboxes, the group/bins fields, the
   * dihedral-quadruples paste, and the normalization note). The
   * English values are byte-identical to the stage's pre-flight
   * literals (the JSX `&apos;` entities normalized to the rendered
   * apostrophe; the two code-interleaved descriptions split around
   * their machine `<code>` tokens with each segment's own
   * leading/trailing spaces — the frozen anchors in the twin); every
   * VALUE stays machine — the analysis names (trajectory-metrics,
   * xvg-stats, enm, pca, hbond, plif, cv, study), the trajectory
   * vocabulary (the donor:hydrogen / index:TYPE / charged-atom
   * selections, the cutoff numbers, the sample coordinate paste), the
   * backend's own route paths (GET /api/v1/md/catalog, POST
   * /api/v1/md/hbond, /plif, /cv, /analyze) and request keys (include,
   * rdf, dihedrals, radial_distribution_function, md/cv, plumed.dat),
   * the catalog's own group/routes/backend rows, the JSON spec
   * example placeholder, and the backend error strings — so only the
   * chrome localizes; the Persian is a real translation under the
   * flight-1 rules (RMSD/RMSF/Rg/Q/PCA, `.xvg`, ANM, H-bond,
   * salt-bridge, PLIF, PLUMED, CV, gmx hbond, donor:hydrogen,
   * index:TYPE, HBD/HBA/HYD/POS/NEG/PI, g(r), r_max, Cα, kT/γ, Å,
   * MD-1/MD-2/MD-3/MD-4 stay Latin inside the Persian prose).
   */
  mdSelectAnalysis: {
    catalogTitle: "Analysis catalog",
    catalogDescription: "GET /api/v1/md/catalog — six groups, each row naming the backend functions it wraps; the selection below only picks which of THOSE routes the Execute stage calls.",
    catalogLoading: "loading the catalog…",
    analysisTrajectoryMetricsLabel: "Trajectory metrics (RMSD/RMSF/Rg/Q/PCA)",
    analysisXvgStatsLabel: "`.xvg` series stats + moving average",
    analysisEnmLabel: "Elastic-network ANM fluctuations",
    analysisPcaLabel: "Standalone trajectory PCA",
    analysisHbondLabel: "H-bond / salt-bridge timeline (interactions)",
    analysisPlifLabel: "Protein–ligand interaction fingerprint (PLIF)",
    analysisCvLabel: "Collective variables (PLUMED-style)",
    analysisStudyLabel: "Full study job (metrics + 2 figure artifacts)",
    enmCoordsPlaceholder: "one x y z triple per line (a single frame)",
    enmCutoffLabel: "Cutoff distance",
    enmCutoffExplanation: "Cα pairs within this distance join the elastic network; 10 Å is the engine's ProDy-default constant, 13 Å the route default.",
    enmGammaLabel: "Spring constant (gamma)",
    enmGammaExplanation: "Uniform network spring constant; fluctuations are reported in kT/γ units, so γ rescales the amplitudes, not the mode shapes.",
    pcaComponentsLabel: "Principal components",
    pcaComponentsExplanation: "Components projected from the coordinate covariance; the PC1 × PC2 scatter needs at least two.",
    studyTitleLabel: "title",
    studyModeJobLabel: "Managed job (default)",
    studyModeSyncLabel: "Synchronous",
    hbondCardTitle: "H-bond / salt-bridge timeline",
    hbondCardDescription: "POST /api/v1/md/hbond — the REAL `gmx hbond` criterion (the donor–acceptor distance + the angle at the hydrogen) per frame over the SAME trajectory source stage one loaded: the donor pairs as `donor:hydrogen`, the acceptor indices, the charged-atom lists for the salt lane (both or neither), and the three cutoffs at the engine's own defaults. The index ranges and the donor≠hydrogen rule stay the engine's own honest 422s — surfaced verbatim.",
    hbondTimelineCheckLabel: "H-bond timeline",
    hbondTimelineCheckAria: "the H-bond timeline checkbox",
    saltTimelineCheckLabel: "Salt-bridge timeline",
    saltTimelineCheckAria: "the salt-bridge timeline checkbox",
    hbondDonorsLabel: "donor pairs (donor:hydrogen, comma/space separated)",
    hbondDonorsAria: "the H-bond donor pairs",
    hbondDonorsPlaceholder: "e.g. 0:1, 3:4",
    hbondAcceptorsLabel: "acceptors (indices, comma/space separated)",
    hbondAcceptorsAria: "the H-bond acceptor indices",
    hbondAcceptorsPlaceholder: "e.g. 2, 5",
    saltPositiveLabel: "positive charged atoms (the salt lane)",
    saltPositiveAria: "the salt-bridge positive charged-atom indices",
    saltPositivePlaceholder: "e.g. 6",
    saltNegativeLabel: "negative charged atoms (the salt lane)",
    saltNegativeAria: "the salt-bridge negative charged-atom indices",
    saltNegativePlaceholder: "e.g. 7",
    hbondDistanceCutoffLabel: "H-bond distance cutoff",
    hbondDistanceCutoffExplanation: "Maximum donor–acceptor distance (the gmx hbond criterion); a frame counts only when the distance and angle criteria both hold.",
    hbondAngleCutoffLabel: "H-bond angle cutoff",
    hbondAngleCutoffExplanation: "Minimum donor–H···acceptor angle measured at the hydrogen; larger values demand more linear H-bonds.",
    saltCutoffLabel: "Salt-bridge distance cutoff",
    saltCutoffExplanation: "Maximum distance between oppositely charged atoms for the salt-bridge timeline; 4 Å is the classic criterion.",
    hbondDemoButton: "Load the MD-1 demo fixture",
    hbondDemoNote: "the roadmap's fail-first fixture rides the inline source: six frames of eight atoms — the persistent triple (0/1/2), the decaying triple (3/4/5), the salt pair (6/7); expected timeline [2, 2, 2, 1, 1, 1]",
    hbondUncheckedNote: "an unchecked H-bond timeline sends an empty selection (the engine's own honest zero verdict); the salt lists ride the request only when the salt-bridge checkbox is on.",
    plifCardTitle: "Protein–ligand interaction fingerprint",
    plifCardDescription: "POST /api/v1/md/plif — the REAL ProLIF-style typed-geometry engine per frame over the SAME trajectory source stage one loaded: one selection row per interaction-capable atom (the index + its ProLIF type — HBD/HBA/HYD/POS/NEG/PI), the engine's own cutoffs (hydrophobic 4.5 Å, H-bond 3.5 Å, ionic 4.0 Å, π 5.5 Å). The selections must be non-empty, duplicate-free, in-range and disjoint — the route's own honest 422s, surfaced verbatim.",
    plifLigandLabel: "ligand selection (index:TYPE, comma/space separated)",
    plifLigandAria: "the PLIF ligand typed selection",
    plifLigandPlaceholder: "e.g. 0:HBD, 1:PI, 2:POS",
    plifProteinLabel: "protein selection (index:TYPE, comma/space separated)",
    plifProteinAria: "the PLIF protein typed selection",
    plifProteinPlaceholder: "e.g. 2:HBA, 3:PI, 5:NEG",
    plifDemoButton: "Load the MD-2 demo fixture",
    plifDemoNote: "the roadmap's fail-first fixture rides the inline source: six frames of eight atoms — the persistent H-bond (0/2), the π stack (1/3), the ionic pair (4/5), the far control (6/7); expected codes [0,1,0,1,1] then [0,0,0,1,0]",
    plifAnswerNote: "the answer carries the per-frame fingerprint matrix (bits + counts in the engine's own order), the per-residue census (which selection row interacted with which, how long) and the frames-with-any totals; a zero row is the engine's own verdict, never an error.",
    cvCardTitle: "Collective variables (PLUMED-style)",
    cvDescriptionLead: "POST /api/v1/md/cv — the REAL ",
    cvDescriptionMid: " engine over the SAME trajectory source stage one loaded: the CVs come EITHER as a pasted ",
    cvDescriptionTail: "-style definitions text (1-based PLUMED atom numbering — the engine's own parser, its malformed-definition errors surfaced verbatim) OR as structured JSON spec rows (the toolkit's 0-based indices — an honest, documented difference). Both at once and neither are the route's own honest 422s.",
    cvModePlumedLabel: "PLUMED definitions paste (1-based)",
    cvModeStructuredLabel: "Structured specs JSON (0-based)",
    cvDefinitionsAria: "the PLUMED CV definitions text",
    cvDefinitionsPlaceholder: "label: ACTION KEY=VALUE ... (one per line)",
    cvSpecsAria: "the structured CV spec rows as JSON",
    cvDemoButton: "Load the MD-3 demo fixture",
    cvDemoNote: "a distance + a radius-of-gyration CV over the seeded demo stack; the answer carries the engine's own CVTable (time + names + series), the per-CV stats, and the COLVAR text PLUMED's PRINT would have written",
    structureCardTitle: "Structure selections (g(r) + dihedrals)",
    structureDescriptionLead: "MD-4 — the ",
    structureDescriptionMid1: " selections on POST /api/v1/md/analyze (and the study job): ",
    structureDescriptionMid2: " adds the time-averaged g(r) curve over two atom groups (the REAL",
    structureDescriptionMid3: " engine; the groups may overlap — a self g(r) is the gmx rdf default, its zero-distance self pairs honestly included),",
    structureDescriptionTail: " the per-dihedral series + histogram (the REAL praxeolitic dihedral engine). Both unchecked keeps the answer byte-identical to the pre-MD-4 bundle — the roadmap's own regression clause.",
    rdfIncludeCheckLabel: "g(r) curve (rdf)",
    rdfIncludeCheckAria: "the g(r) include checkbox",
    dihedralsIncludeCheckLabel: "dihedral distributions",
    dihedralsIncludeCheckAria: "the dihedral-distributions include checkbox",
    rdfGroupALabel: "g(r) group A (indices)",
    rdfGroupAAria: "the g(r) group A indices",
    rdfGroupBLabel: "g(r) group B (indices)",
    rdfGroupBAria: "the g(r) group B indices",
    rdfRMaxLabel: "g(r) r_max",
    rdfRMaxExplanation: "Outer radius of the g(r) shells; keep it inside the system's linear extent so the pair counts stay meaningful.",
    rdfBinsLabel: "g(r) bins",
    rdfBinsExplanation: "Histogram bins over 0…r_max; more bins sharpen the curve but thin each bin's pair count.",
    dihedralBinsLabel: "Dihedral bins",
    dihedralBinsExplanation: "Histogram bins over the −180°…180° torsion range; 36 bins gives 10° per bin.",
    dihedralQuadruplesLabel: "dihedral quadruples — one per line (four indices each)",
    dihedralQuadruplesAria: "the dihedral quadruples",
    rdfNormalizationNote: "the g(r) normalization is the engine's own finite-system convention (the r_max reference sphere, no periodic box) — a flat ideal-gas level rides V_sphere/V_box with the honest boundary decay at larger r.",
  },

  /**
   * part27 Phase 6 (r551 — the thirty-rounds firing continuing) — the
   * Generative page-body's Configure Constraints/Objectives stage lane
   * rides the live locale through this branch: the stage's two method
   * bodies (the prior-sample architecture/registry pair and the
   * optimize objective/evolution pair) localize their chrome — the four
   * card titles with their descriptions, the shared representation
   * label, the two SELFIES hints, the prior-name explanation, the
   * eighteen knob labels with their schema-anchored explanations, the
   * mutation/crossover mode labels with their option glosses, the
   * registry's empty option, and the objective-param explanation
   * template. The English values are byte-identical to the stage's
   * pre-flight literals (the JSX `&apos;` entities normalized to the
   * rendered apostrophes — the frozen anchors in the twin); every VALUE
   * stays machine — the objective-kind names (the catalog's own nine
   * kinds), the catalog's own description strings, the objective-param
   * field names and the prior-name field, the prior registry's own
   * option text and measured report lines, the representation tokens
   * (SMILES/SELFIES), the GA operator-mode values (uniform, scaffold,
   * topology, bioisostere, splice, scaffold_hop), the request schema
   * names (generative.py `PriorTrainRequest`, `OptimizeRequest`), the
   * spec echo, the suggestion numbers/bounds/defaults, and the mode
   * selects' aria-labels — so only the chrome localizes; the Persian is
   * a real translation under the flight-1 rules (generative.py,
   * PriorTrainRequest, OptimizeRequest, GEN-5, SELFIES, SMILES, RNN,
   * LSTM, RNG, QED, BREED-style, and the operator-mode values stay
   * Latin inside the Persian prose).
   */
  generativeConstraints: {
    priorArchCardTitle: "Prior architecture + training",
    priorArchCardDescription: "The character-level RNN prior learned over the corpus — its embedding/LSTM capacity and the optimization knobs. Every bound below is the route's own (generative.py `PriorTrainRequest`), mirrored verbatim.",
    representationLabel: "representation",
    selfiesPriorHint: "GEN-5: the corpus is encoded through the SELFIES codec before training — the symbol vocabulary makes every sample a grammatical genome (decoded for the working set; invalidity collapses toward zero)",
    priorNameExplanation: "The label the trained prior registers under in the session registry.",
    embeddingDimLabel: "Embedding dim",
    embeddingDimExplanation: "The dimensionality of the token embeddings — the vocabulary's learned representation.",
    hiddenDimLabel: "Hidden dim",
    hiddenDimExplanation: "The LSTM's hidden state width — the model's memory capacity per SMILES position.",
    nLayersLabel: "LSTM layers",
    nLayersExplanation: "Stacked recurrent layers — depth composes longer-range dependencies at a training cost.",
    epochsLabel: "Epochs",
    epochsExplanation: "Full passes over the corpus — the per-epoch loss curve reports when the prior has learned enough.",
    batchSizeLabel: "Batch size",
    batchSizeExplanation: "Sequences per optimization step — larger batches smooth the gradient estimates.",
    lrLabel: "Learning rate",
    lrExplanation: "The optimizer's step size — sampled on a log scale because its effect is multiplicative.",
    gradClipLabel: "Grad clip",
    gradClipExplanation: "The gradient-norm ceiling — recurrent nets diverge without it; 5 is the standard guard.",
    priorSeedLabel: "Prior seed",
    priorSeedExplanation: "The RNG seed behind weight initialisation and shuffling — fixing it makes the trained prior reproducible.",
    priorRegistryCardTitle: "The session prior registry",
    priorRegistryCardDescription: "A trained prior can be selected here directly — the sample lane rides any prior the session registered.",
    registryEmptyOption: "train a new prior below…",
    objectiveCardTitle: "Objective spec",
    objectiveCardDescription: "The scoring oracle the engines optimize against — drug-likeness (QED), synthetic accessibility, property bands, similarity, or a weighted mix. A missing required param is the route's honest 422, surfaced verbatim at Generate.",
    objectiveParamExplanationTemplate: "e.g. {0} · freeform entry; the backend's honest 422 is the validation",
    evolutionCardTitle: "Evolution parameters",
    evolutionCardDescription: "The genetic optimizer's knobs — population, selection, and variation budget over the corpus's genomes. Every bound is the route's own (generative.py `OptimizeRequest`), mirrored verbatim.",
    selfiesEvolutionHint: "the evolution runs over SELFIES genomes — symbol-level mutation + token splice (the structural operators need the SMILES grammar); the ranked working set comes back decoded",
    populationSizeLabel: "Population size",
    populationSizeExplanation: "Genomes alive per generation — larger pools keep more chemistry diversity before selection squeezes it.",
    generationsLabel: "Generations",
    generationsExplanation: "Selection/variation cycles — the per-generation telemetry shows when the best score plateaus.",
    mutationRateLabel: "Mutation rate",
    mutationRateExplanation: "The per-genome probability of a mutation move — the engine's exploration dial, linear in [0, 1].",
    crossoverRateLabel: "Crossover rate",
    crossoverRateExplanation: "The per-pair probability of recombination — how often parent genomes splice instead of passing through.",
    elitismLabel: "Elitism",
    elitismExplanation: "Top genomes copied unchanged into the next generation — protects the best chemistry found so far.",
    mutationModeLabel: "mutation mode",
    mutationModeUniformOption: "uniform (character moves)",
    mutationModeScaffoldOption: "scaffold (decoration resampling)",
    mutationModeTopologyOption: "topology (ring-size moves)",
    mutationModeBioisostereOption: "bioisostere (matched pairs)",
    crossoverModeLabel: "crossover mode",
    crossoverModeSpliceOption: "splice (single-point)",
    crossoverModeScaffoldHopOption: "scaffold_hop (BREED-style hop)",
    minHeavyAtomsLabel: "Min heavy atoms",
    minHeavyAtomsExplanation: "The scaffold-hop child gate — hops below this atom count are rejected as degenerate (1 = off, the engine's own default).",
    tournamentKLabel: "Tournament k",
    tournamentKExplanation: "The tournament selection size — larger k sharpens selection pressure toward the current best.",
    maxSmilesLengthLabel: "Max SMILES length",
    maxSmilesLengthExplanation: "The genome length ceiling — drug-like SMILES rarely exceed ~100 characters; longer caps admit bigger but less drug-like molecules.",
    evolutionSeedLabel: "Evolution seed",
    evolutionSeedExplanation: "The RNG seed behind sampling and operator draws — fixing it makes the evolution reproducible.",
    topNLabel: "Top n",
    topNExplanation: "How many of the ranked working set survive to the verdict table and the export lanes.",
    registryPriorAria: "the session registry's prior",
    objectiveKindAria: "the objective kind",
    gaMutationModeAria: "ga mutation mode",
    gaCrossoverModeAria: "ga crossover mode",
  },

  /**
   * part27 Phase 6 (r554 — the thirty-rounds firing continuing) — the
   * PK/PD page-body's Configure Parameters stage lane rides the live
   * locale through this branch: the model-parameter card's six model
   * titles with its value-bounds description, the shared grid trio
   * with its unusable note and grid-points template, the per-model
   * scalar labels (c0, dose per volume, tau, the PBPK route label
   * with the ka/bioavailability/unbound/blood-plasma/Kp-organ set,
   * the PD concentration-grid label with e0 and the Hill
   * coefficient's label and explanation, the population omega hint
   * with its mode label and the job-default note); and the
   * parameter-sensitivity card's title with its long description, the
   * model label with its aria, the pk_parameter aria, the optional-F
   * label with its blank-default hint, the run pair with its busy
   * label, the supported-parameters template, the verdict meta-line
   * template, the tornado's x-axis template with the y-axis label
   * and the aria template, the ranking table's three headers, the
   * cumulative-0.9 template, and the registry's show/hide pair with
   * its four table headers. The English values are byte-identical to
   * the stage's pre-flight literals (the JSX `&apos;`/`&lt;`/`&gt;`
   * entities normalized to the rendered characters — the frozen
   * anchors in the twin); every VALUE stays machine — the parameter
   * names (the CL/V/ka-class keys, the theta[0..2] keys,
   * omega_diag[0], n_subjects, seed, n_profiles, sigma_add,
   * sigma_prop, n_doses, dose_mg, bw, CLint, emax, ec50, the
   * pk_parameter/dose labels), the model names (iv-bolus, bateman and
   * the iv/oral route tokens), the job/sync mode tokens, the request
   * vocabulary (model/params/pkParameter/dose, variationRange 0.1,
   * numberOfSteps 2), the backend's own route paths (POST
   * /api/v1/pkpd/sensitivity), and the answer's own rows/registry
   * (the parameter names, PKParameter, the elasticities, the
   * output_path, and the registry's own name/displayName/mode/
   * dimension rows) — so only the chrome localizes; the Persian is a
   * real translation under the flight-1 rules (IV bolus, Bateman,
   * Superposition, PBPK, Emax, c0, tau, ka, f, fu, bp, Kp, e0, Hill,
   * theta, CL, V, iv, oral, job, sync, AUC_inf, OSP-Suite, sa.csv,
   * cumulative-0.9, ±10%, d ln(PK)/d ln(p), COMPLETED, REST, 422
   * and POST /api/v1/pkpd/sensitivity stay Latin inside the Persian
   * prose).
   */
  pkpdConfigure: {
    titleIvBolus: "IV bolus parameters",
    titleBateman: "Bateman parameters",
    titleSuperposition: "Superposition parameters",
    titlePbpk: "Minimal PBPK parameters",
    titlePd: "Sigmoid Emax parameters",
    titlePopulation: "Population simulation parameters",
    description: "The value bounds are the backend's own honest 422s — a scientific verdict, surfaced verbatim, never a client-side guess.",
    gridStartLabel: "grid start (h)",
    gridStopLabel: "grid stop (h)",
    gridStepLabel: "grid step (h)",
    gridUnusableNote: "the time grid is not usable — start < stop and step > 0",
    gridPointsTemplate: "{0} grid points (the shared simulation grid)",
    initialConcLabel: "c0 (initial conc)",
    dosePerVolumeLabel: "dose per volume",
    tauLabel: "tau (dosing interval)",
    routeLabel: "route",
    kaOralLabel: "ka (oral, 1/h)",
    fBioavailabilityLabel: "f (bioavailability)",
    fuLabel: "fu (unbound fraction)",
    bpLabel: "bp (blood:plasma)",
    kpLungLabel: "Kp lung",
    kpLiverLabel: "Kp liver",
    kpKidneyLabel: "Kp kidney",
    kpRestLabel: "Kp rest",
    pdGridLabel: "concentration grid (whitespace separated)",
    baselineLabel: "e0 (baseline)",
    hillLabel: "Hill coefficient",
    hillExplanation: "The sigmoidicity exponent of the Emax curve — 1 is the plain hyperbola, higher values steepen the switch (the route accepts up to 20).",
    omegaHint: ">= 0 — the route's own 422 otherwise",
    modeLabel: "mode:",
    popModeNote: "job is the default — the COMPLETED job's REST result is authoritative",
    sensTitle: "Parameter sensitivity",
    sensDescription: "POST /api/v1/pkpd/sensitivity — the REAL OSP-Suite sensitivity workflow: every parameter varies symmetrically at ±10% (2 steps, the OSP defaults) and the engine answers the elasticity d ln(PK)/d ln(p) per parameter in its own sa.csv schema, the cumulative-0.9 tornado ranking, and the 31-entry standard-PK-parameter registry. The value bounds stay the backend's own honest 422s.",
    sensModelLabel: "model",
    sensModelAria: "the sensitivity model",
    sensPkParameterAria: "the sensitivity PK parameter",
    fOptionalLabel: "F (optional)",
    fHint: "blank = the route's own 1.0 default",
    sensRunButton: "Run sensitivity",
    sensRunningLabel: "running…",
    sensSupportedTemplate: "{0} supported PK parameters for {1} · the registry rides the answer",
    sensMetaTemplate: "{0} · {1} parameters · output {2} · POST /api/v1/pkpd/sensitivity",
    sensXAxisTemplate: "elasticity d ln({0}) / d ln(p) — dimensionless",
    sensYAxisLabel: "parameter",
    sensTornadoAriaTemplate: "the {0} sensitivity tornado over {1} parameters (signed elasticity on X, zero baseline at 0)",
    sensTableHeaderParameter: "Parameter",
    sensTableHeaderPkParameter: "PKParameter",
    sensTableHeaderValue: "Value (elasticity)",
    cumulativeTemplate: "the cumulative-0.9 filter keeps {0} of {1} rows: {2}",
    registryHideButton: "Hide the PK-parameter registry",
    registryShowTemplate: "Show the PK-parameter registry ({0} entries)",
    registryHeaderName: "name",
    registryHeaderDisplayName: "displayName",
    registryHeaderMode: "mode",
    registryHeaderDimension: "dimension",
    ssTauLabel: "Dosing interval (tau)",
    ssTauExplanation: "The fixed dosing interval the steady-state interval extrapolates — q8h, q12h, and once-daily are the standard regimens.",
    clintLabel: "CLint (L/h)",
    sensClLabel: "CL (L/h)",
    sensVLabel: "V (L)",
  },

  /**
   * part27 Phase 6 (r557 — the thirty-rounds firing continuing) — the
   * Bacteriology & AMR page-body's ML stage lane rides the live locale
   * through this branch: the leakage-controlled training card (its
   * title and description, the task label over the machine task
   * options, the features lead with its machine gene list, the
   * generate/train button pairs with their busy labels, the
   * loaded-cohort headline with its five subject-count labels, the
   * per-split metrics table's caption, seven headers and empty state,
   * the seven-slot leakage-report template with its six verdict
   * wordings, and the amr-ml-roc figure card's call-site title,
   * description and demo-seed label — the shared figure card's own
   * chrome keeps its ``amrGenomics`` ride from r556). The English
   * values are byte-identical to the stage's pre-flight literals (the
   * JSX multi-line prose normalized to the rendered characters — the
   * frozen anchors in the twin); every VALUE stays machine — the
   * model/metric vocabulary (the task registry's organism +
   * antimicrobial names and feature gene symbols, the
   * train/holdout/external-site-B split names, the measured
   * accuracy/balanced-accuracy/sensitivity/specificity/AUROC numbers,
   * the subject counts and the train-calibrated decision threshold),
   * the honest queued-state wording the backend itself answers (the
   * SYNTHETIC cohort note, the run caveat, and the routes' own honest
   * refusal strings — verbatim), and the backend's own route paths
   * (GET /api/v1/amr/ml/tasks, POST /api/v1/amr/ml/cohort, POST
   * /api/v1/amr/ml/train, and POST /api/v1/amr/figures/{family} with
   * the amr-ml-roc family token) — so only the chrome localizes; the
   * Persian is a real translation under the flight-1 rules (SYNTHETIC,
   * site-B, train, holdout, external site-B, external, AUROC, ROC/PR,
   * amr-ml-roc, 422, Escherichia coli, ceftriaxone and the feature
   * gene symbols stay Latin inside the Persian prose).
   */
  amrMl: {
    title: "AMR machine learning — leakage-controlled training",
    description: "The organism-gated genotype→phenotype prediction lane: the split is grouped by subject (repeat isolates never span sides), the external site-B cohort is held out of training, and the decision threshold is calibrated on the training split only. Cohorts are clearly-labelled SYNTHETIC demo data — no clinical claim.",
    taskLabel: "Task",
    featuresTemplate: "features: {0}",
    generatingLabel: "Generating…",
    generateCohortButton: "Generate the synthetic cohort",
    trainingLabel: "Training…",
    trainButton: "Train the model",
    cohortLoadedTemplate: "{0} — SYNTHETIC cohort loaded",
    isolatesLabel: "Isolates",
    subjectsLabel: "Subjects",
    internalLabel: "Internal",
    externalLabel: "External",
    discordantLabel: "Discordant",
    metricsCaption: "Per-split model metrics (train / holdout / external site-B)",
    splitHeader: "Split",
    isolatesHeader: "Isolates",
    accuracyHeader: "Accuracy",
    balancedAccHeader: "Balanced acc.",
    sensHeader: "Sens.",
    specHeader: "Spec.",
    aurocHeader: "AUROC",
    metricsEmpty: "no metrics",
    leakageReportTemplate: "Leakage report — train/holdout subject overlap: {0}; external site in training: {1}; repeat isolates grouped: {2}; subjects train/holdout/external: {3}/{4}/{5}; decision threshold (train-calibrated): {6}.",
    overlapNone: "none (verified)",
    overlapLeaked: "LEAKED",
    externalYesLeak: "yes (LEAK)",
    externalNoHeldOut: "no (held out)",
    repeatYesVerified: "yes (verified)",
    repeatNo: "no",
    rocTitle: "AMR ML ROC / PR figure",
    rocDescription: "The amr-ml-roc family over this session's latest training run: the ROC and precision-recall curves plus the calibration context, drawn from the run's REAL per-row evaluation scores (holdout + external site-B — train rows are deliberately not an evaluation surface). No trained run yet answers with the honest 422; the demo seed below generates the synthetic cohort and trains the model.",
    rocSeedLabel: "Train the demo model (Escherichia coli + ceftriaxone, synthetic)",
  },

  /** part30 Phase 8 — the Reports stage card chrome (was hardcoded
   * English until this round). The report's own payload values
   * (report_type, sha256, generated_at, the boundary sentence) stay
   * machine strings; only the chrome is localized. */
  amrReports: {
    title: "Reports & export",
    description:
      "The session analysis export with its manifest (row counts, exclusions, engine versions, config hash) and the sha256 digest over the canonical JSON.",
    generateButton: "Generate the session report",
    exporting: "Exporting…",
    generatedTemplate: "— generated {0}",
    isolatesHeader: "Isolates",
    interpretationsHeader: "Interpretations",
    sha256Header: "sha256",
    downloadButton: "Download PDF report",
    savedNoteTemplate: "Saved the PDF report ({0}, digest verified).",
    cancelledNote: "Save cancelled.",
  },

  /**
   * part27 Phase 6 (r549 — the thirty-rounds firing continuing) — the
   * Molecular Dynamics page-body's Load Topology/Trajectory stage lane
   * rides the live locale through this branch: the trajectory-source
   * card (its title and its three-route description), the three
   * source chips (the seeded demo, the inline coordinate stack, the
   * MD-5 trajectory file), the synthetic lane's five generator fields
   * (the four SuggestedValueInput labels with their schema-anchored
   * explanations, the seed paste with its machine range, and the
   * flexible-residues selection with its "e.g." placeholder), the
   * MD-5 file lane (its honest-degrade note, the topology/trajectory
   * file pair with their span labels and aria labels, the
   * Load-and-analyze button with its busy label, and the three-slot
   * session-trajectory template), the inline lane (the
   * coordinate-stack textarea placeholder and the masses paste
   * label), the `.xvg` series lane with its moving-average window,
   * the Load & validate button, the Load samples button, and the
   * loaded-template prefix. The English values are byte-identical to
   * the stage's pre-flight literals (the JSX `&apos;` entities
   * normalized to the rendered apostrophes — the frozen anchors in
   * the twin); every VALUE stays machine — the topology/trajectory
   * formats (.pdb / .gro / .psf / .tpr / .xtc / .dcd / .trr), the
   * QC vocabulary (the seed range, the engine's own suggestion
   * numbers and defaults, the sample coordinate/`.xvg`/masses
   * pastes), the backend's own route paths (POST
   * /api/v1/md/synthetic, /analyze, /xvg, /api/v1/md/load, and the
   * /api/v1/system/diagnostics probe) and request keys (the multipart
   * topology/trajectory pair, the session trajectory_id with its
   * frame/atom counts, frames x atoms x 3), and the loaded shape
   * compositions — so only the chrome localizes; the Persian is a
   * real translation under the flight-1 rules (`.xvg`, MD-5, .pdb /
   * .gro / .psf / .tpr, .xtc / .dcd / .trr, MDAnalysis, 64 MiB, 415,
   * 422, pip, hbond / PLIF / CV, x y z, x/y/z, N, CA, C, Å, rad,
   * 0…2³¹−1 stay Latin inside the Persian prose).
   */
  mdLoadTopology: {
    title: "Trajectory source",
    description: "One trajectory source feeds every analysis lane below — pick the seeded demo to explore, an inline stack or `.xvg` paste for exact control, or a real trajectory file (MD-5). POST /api/v1/md/synthetic reads the seeded demo trajectory; POST /api/v1/md/analyze reads the inline `frames x atoms x 3` stack (one x/y/z triple per line, a blank line between frames); POST /api/v1/md/xvg reads the pasted `.xvg` text — the backend's own parsers stay the authority.",
    sourceSyntheticLabel: "Seeded demo trajectory",
    sourceInlineLabel: "Inline coordinate stack",
    sourceFileLabel: "Trajectory file (MD-5)",
    framesLabel: "Frames",
    framesExplanation: "Conformers the seeded generator emits — an alpha-helix with a flexible loop, per-frame drift, thermal noise.",
    seedLabel: "seed (0…2³¹−1)",
    residuesLabel: "Residues",
    residuesExplanation: "Chain length of the synthetic helix + loop model (three backbone atoms per residue: N, CA, C).",
    noiseLabel: "Thermal noise",
    noiseExplanation: "Per-atom Gaussian positional noise (Å), amplified on the flexible-loop residues; 0 keeps the helix rigid.",
    driftLabel: "Rotational drift",
    driftExplanation: "Rigid-body rotation about z accumulated per frame (radians); 0 keeps the helix stationary.",
    flexibleLabel: "flexible residues (optional, comma/space separated)",
    flexiblePlaceholder: "e.g. 4, 5, 6",
    fileNote: "POST /api/v1/md/load (MD-5): a multi-model .pdb alone, or an .xtc / .dcd / .trr WITH its topology file (.pdb / .gro / .psf / .tpr) — decoded server-side by the OPTIONAL MDAnalysis wheel (the datasets lane's own 64 MiB cap and the 415 whitelist rule). Without the wheel the lane answers the honest 422 with the pip hint — never a silent failure; the probe rides /api/v1/system/diagnostics.",
    topologyFileLabel: "topology file",
    topologyFileAria: "the trajectory topology file",
    trajectoryFileLabel: "trajectory file (optional for a multi-model .pdb)",
    trajectoryFileAria: "the trajectory coordinate file",
    uploadButton: "Load and analyze",
    uploadBusyLabel: "loading…",
    uploadResultTemplate: "session trajectory {0} · {1} frame(s) · {2} atoms — the hbond / PLIF / CV lanes re-analyze it via the file source (stage four)",
    uploadTimeAxisAbsentNote: "this reader carried no time axis — the decoded frames are reported without one, never fabricated",
    uploadSourcesTemplate: "preserved sources: {0} (each digest-verified and linked to the trajectory id)",
    coordsPlaceholder: "x y z\nx y z\n\n(blank line = next frame)",
    massesLabel: "masses (optional, one per atom, space/comma separated)",
    xvgLaneTitle: "The `.xvg` series lane (stages four and six both read it)",
    windowLabel: "Moving-average window",
    windowExplanation: "Centered moving average over the pasted series (the engine's own smoother); window 1 keeps the raw values.",
    loadValidateButton: "Load & validate",
    loadSamplesButton: "Load samples",
    loadedTemplate: "loaded: {0}",
    trajectory3dTitle: "Trajectory playback (3D)",
  },

  /**
   * part27 Phase 6 (r552 — the thirty-rounds firing continuing) — the
   * Generative page-body's Validate stage lane rides the live locale
   * through this branch: the blank-SMILES accounting note (the
   * descriptor request's own contract dropping the blanks before the
   * fire; the backend's own blank-as-invalid verdict, counted in the
   * invalid lane, never hidden), the validate pair with its busy label
   * and the descriptor route note, the job relay's result label, the
   * valid/invalid verdict cards with their count templates and
   * descriptions, the verdict empty state, the MOSES generation
   * metrics card with its description, the reference-corpus label
   * with its three options (the inline starting-molecules template
   * included), the compute pair with its busy label, the working-set
   * count note, the novelty not-measured note, the IntDiv truncation
   * note, the property-shifts title with the property-shift table's
   * four headers, the reference lead with its none-supplied note, and
   * the metrics empty state. The English values are byte-identical to
   * the stage's pre-flight literals (the JSX `&apos;`/`&quot;`
   * entities normalized to the rendered characters, the typographic
   * apostrophes of the blank note kept as typed — the frozen anchors
   * in the twin); every VALUE stays machine — the MOSES
   * validity/uniqueness/novelty/IntDiv1/scaffold-diversity headline
   * labels (the validity/QED/SA-class vocabulary, together with the
   * property-shift rows' own MW/MolLogP/TPSA/QED names), the SMILES
   * tokens (the verdict lists' own molecule strings, the working-set
   * label the generate stage composed, the reference source line, the
   * descriptor request's own list), the backend's own route paths
   * (POST /api/v1/chemistry/descriptors, rdkit_all, chemistry.py),
   * the computed percentages and counts, the reference select's
   * machine values (none/inline/dataset), the aria labels (metrics
   * reference source, moses headline metrics, moses property shifts),
   * the descriptor.progress telemetry, the em-dash null readouts, and
   * the property-shift chart's own instrumentation — so only the
   * chrome localizes; the Persian is a real translation under the
   * flight-1 rules (POST /api/v1/chemistry/descriptors, rdkit_all,
   * chemistry.py, MOSES, IntDiv1, SMILES, none, null stay Latin
   * inside the Persian prose).
   */
  generativeValidate: {
    blankCountNoteTemplate: "{0} blank sampled SMILES — the descriptor request’s own contract (chemistry.py’s non-empty-string validator) drops them before the request fires; they count in the invalid lane below, the backend’s own blank-as-invalid verdict, never hidden.",
    validatingBusyLabel: "validating…",
    validateButton: "Validate generated molecules",
    descriptorRouteNote: "POST /api/v1/chemistry/descriptors (rdkit_all) over the working set — the backend drops every SMILES it cannot parse, so the frame's own index is the validity verdict, never a client-side guess",
    descriptorResultLabel: "the descriptor frame relay",
    validCardTitleTemplate: "Valid — {0}",
    validCardDescription: "the molecules the descriptor engine actually parsed",
    invalidCardTitleTemplate: "Invalid — {0}",
    invalidCardDescription: "dropped by the backend's own parse — stated, never hidden",
    verdictEmptyState: "The verdict arrives with the descriptor frame — run the lane above (needs a working set from Generate).",
    metricsCardTitle: "MOSES generation metrics",
    metricsCardDescription: "How good the generated set is, the MOSES way — validity, uniqueness, internal diversity, and property shifts against a chosen reference corpus. Novelty needs that reference; without one it renders the honest \"not measured\", never a fake 1.0.",
    referenceCorpusLabel: "reference corpus",
    referenceNoneOption: "none (novelty not measured)",
    referenceInlineOptionTemplate: "the inline starting molecules ({0})",
    referenceDatasetOption: "the selected dataset column",
    auditingBusyLabel: "auditing…",
    computeMetricsButton: "Compute MOSES metrics",
    workingSetCountNote: "{0} molecules in the working set",
    noveltyNotMeasuredNote: "not measured (no reference)",
    pairwiseTruncatedNote: "the IntDiv loops ran on the first 2000 canonical-sorted unique molecules (the engine's own deterministic head, flagged honestly)",
    propertyShiftsTitle: "property shifts — generated vs reference means",
    propertyHeader: "property",
    generatedMeanHeader: "generated mean",
    referenceMeanHeader: "reference mean",
    shiftHeader: "shift",
    referenceLead: "the reference:",
    referenceNoneNote: "none supplied — novelty and the reference means are honestly not measured (the engine's own null, never a fake 1.0)",
    metricsEmptyState: "The metrics card rides the working set from Generate — validity confirmed against the parse verdict, uniqueness, novelty vs your reference corpus, the internal diversity and the property-shift table.",
    referenceSourceAria: "metrics reference source",
    headlineMetricsAria: "moses headline metrics",
    propertyShiftsTableAria: "moses property shifts",
    selfiesDatasetAria: "the SELFIES robustness dataset",
    selfiesSmilesColumnAria: "the SELFIES robustness smiles column",
    lowerBoundPlaceholder: "no lower bound",
    upperBoundPlaceholder: "no upper bound",
  },

  /**
   * part27 Phase 6 (r555 — the thirty-rounds firing continuing) — the
   * PK/PD page-body's Fit/Simulate stage lane rides the live locale
   * through this branch: the run-model card's title with its three
   * model-branch descriptions (the population lane, the PD
   * effect_table, the analytic template), the simulate pair with its
   * busy label, the population mode/grid-point meta templates, the
   * population job relay's label with its progress template and idle
   * note, the five analytic lanes' report templates (IV bolus,
   * bateman, superposition, PBPK, PD) with the population report
   * template and its p5/p95-envelope + subject-profile headers, the
   * seven CurveFigure call-sites' axis labels (time, concentration,
   * C_plasma, effect, the subject-1 profile, the ODE column
   * template), the PBPK frame table's headers with the population
   * summary table's, and the PK-2 custom compartmental card's chrome
   * (its title and description, the model-source and event-list
   * labels with their arias, the NCA-column label with its aria, the
   * run pair with its busy label, the grid note, the states/outputs/
   * points report leads, and the NCA readout's lead). The English
   * values are byte-identical to the stage's pre-flight literals (the
   * JSX `&apos;` entity and the multi-line prose normalized to the
   * rendered characters — the frozen anchors in the twin); every
   * VALUE stays machine — the parameter names (the c0/ka/ke/dose/V/τ
   * class, e0/emax/ec50/hill, the measured report values), the model
   * names (iv-bolus/bateman/superposition/pbpk/pd/population and the
   * iv/oral route tokens), the response's own column names (the
   * PBPK compartments, C_plasma, the ODE states/outputs and the NCA
   * summary's metric keys, the population summary's mean/p5/p95
   * series names), the request vocabulary, and the backend's own
   * route paths (POST /api/v1/pkpd/iv-bolus, /bateman,
   * /superposition, /pbpk, /pd, /population and /ode) — so only the
   * chrome localizes; the Persian is a real translation under the
   * flight-1 rules (IV bolus, bateman, superposition, PBPK, Emax, c0,
   * ka, ke, e0, emax, ec50, hill, τ, dose/V, C_plasma, job.progress,
   * RK4, NCA, ODE, ODEModel, solve_ode, d/dt(...), ii, addl, amt,
   * rate, cmt, simulate_population, IIV, CANCELLED, FAILED,
   * effect_table, mean, p5, p95, seed, mg/L, 1/h, (h), (model units)
   * and the POST /api/v1/pkpd/* route paths stay Latin inside the
   * Persian prose).
   */
  pkpdFit: {
    title: "Run the model",
    descriptionPopulation: "POST /api/v1/pkpd/population — the seeded simulate_population with IIV on ka; job mode batches 50 subjects per progress envelope, cancelling is native (CANCELLED, never FAILED).",
    descriptionPd: "POST /api/v1/pkpd/pd — the sigmoid Emax effect_table (the response curve is the engine's own verdict).",
    descriptionAnalyticTemplate: "POST /api/v1/pkpd/{0} — the analytical model curve over the configured grid.",
    simulateButton: "Simulate",
    runningLabel: "running…",
    popMetaTemplate: "{0} subjects · {1} mode",
    gridPointsTemplate: "{0} grid points",
    popRelayLabel: "the population body relay",
    popProgressTemplate: "{0} job.progress envelopes · last: {1}% · {2}",
    popProgressIdleNote: "the backend's own progress callback drives one job.progress envelope per 50-subject batch",
    ivReportTemplate: "one-compartment IV bolus · c0 {0} mg/L · ke {1} 1/h · {2} points · time (h) → concentration (mg/L) · POST /api/v1/pkpd/iv-bolus",
    batReportTemplate: "one-compartment oral (bateman) · dose/V {0} mg/L · ka {1} 1/h · ke {2} 1/h · {3} points · time (h) → concentration (mg/L) · POST /api/v1/pkpd/bateman",
    supReportTemplate: "oral superposition · τ {0} h · {1} doses · {2} points · time (h) → concentration (mg/L) · POST /api/v1/pkpd/superposition",
    pbReportTemplate: "minimal PBPK ({0}) · {1} mg · {2} + C_plasma · {3} rows · time (h) → C_plasma (mg/L) · POST /api/v1/pkpd/pbpk",
    pdReportTemplate: "sigmoid Emax · e0 {0} · emax {1} · ec50 {2} · hill {3} · {4} points · concentration (mg/L) → effect (model units) · POST /api/v1/pkpd/pd",
    popReportTemplate: "population simulation · {0} subjects · {1} grid points · seed {2} · mean/p5/p95 + {3} subject profiles · time (h) → concentration (mg/L)",
    xTimeLabel: "time (h)",
    concLabel: "concentration (mg/L)",
    yCplasmaLabel: "C_plasma (mg/L)",
    yEffectLabel: "effect (model units)",
    ySubjectOneConcLabel: "subject 1 concentration (mg/L)",
    yModelUnitsTemplate: "{0} (model units)",
    tableHeaderTime: "time",
    tableHeaderCPlasma: "C_plasma",
    popEnvelopeHeader: "the p5/p95 envelope (the first/last third of the grid)",
    tableHeaderP5: "p5",
    tableHeaderMean: "mean",
    tableHeaderP95: "p95",
    subjectProfilesTemplate: "subject profiles ({0} shown)",
    odeTitle: "Custom compartmental model",
    odeDescription: "POST /api/v1/pkpd/ode — the REAL `ODEModel` + `solve_ode` engines over the engine's own model grammar (`d/dt(...)` lines, parameter assignments, declared outputs) and its event table (bolus, infusion, `ii`/`addl` regimens, missed doses as zero-`amt` rows); the NCA-on-top rides the column you name.",
    odeModelLabel: "the model source (the engine's own grammar)",
    odeModelAria: "the ODE model source",
    odeEventsLabel: "the dosing event list (one record per line: time amt [rate= cmt= ii= addl=])",
    odeEventsAria: "the ODE dosing event list",
    odeNcaLabel: "NCA column (blank = none)",
    odeNcaAria: "the ODE NCA column",
    odeRunButton: "Simulate ODE",
    odeSimulatingLabel: "simulating…",
    odeGridTemplate: "the grid rides the stage-4 time grid ({0} points) · RK4",
    odeStatesLeadTemplate: "states {0}",
    odeOutputsSuffixTemplate: " · outputs {0}",
    odePointsSuffixTemplate: "· {0} points · POST /api/v1/pkpd/ode",
    ncaLeadTemplate: "NCA over {0} — ",
    artifactsCardTitle: "PK/PD workflow artifacts",
  },

  /**
   * part27 Phase 6 (r558 — the thirty-rounds firing continuing) — the
   * Bacteriology & AMR page-body's Organisms stage lane rides the live
   * locale through this branch: the catalog card (its title and its
   * description), the search lane (the sr-only search label, the
   * placeholder with its Latin species examples, the search button,
   * the busy loading label, the result-count caption template, the
   * six column headers, and the empty state), the seed-catalog note,
   * and the r426 detail drill-down (its title, the GET
   * /api/v1/amr/organisms/{tax_id} route note, the TaxID label and
   * placeholder, the read pair with its busy label, the numeric-TaxID
   * guard wording, the detail record's eight field labels, and the
   * two provenance tails — the taxonomy import/history cards the
   * stage carries keep their part25 chrome, a neighboring lane). The
   * English values are byte-identical to the stage's pre-flight
   * literals (the JSX entities normalized to the rendered
   * characters — the frozen anchors in the twin); every VALUE stays
   * machine — the organism/species vocabulary (the scientific names,
   * the synonyms, the lineage and morphology metadata, the
   * gram/oxygen/group values, the WHO BPPL tier with its context),
   * the tax_id tokens (the TaxID column, the numeric detail request),
   * the provenance block values (provider, version, license,
   * attribution, synthetic_demo), and the backend's own route paths
   * (GET /api/v1/amr/organisms and GET /api/v1/amr/organisms/
   * {tax_id}) — so only the chrome localizes; the Persian is a real
   * translation under the flight-1 rules (NCBI, TaxID, WHO, BPPL,
   * part24 §2.2, NCBI Taxonomy, BacDive, aureus, Enterobacterales,
   * gonorrhoeae, 1280, Staphylococcus aureus, tax_id and the GET
   * /api/v1/amr/organisms/{tax_id} route stay Latin inside the
   * Persian prose).
   */
  amrOrganisms: {
    title: "Organism & taxonomy catalog",
    description: "Searchable seed catalog — every row carries NCBI TaxID, lineage, gram/morphology metadata and provenance. The WHO BPPL tier is a public-health priority label, never an isolate susceptibility result.",
    searchLabel: "Search organisms",
    searchPlaceholder: "e.g. aureus, Enterobacterales, gonorrhoeae",
    searchButton: "Search",
    loadingLabel: "Loading the organism catalog…",
    catalogCaptionTemplate: "Organism catalog — {0} result(s)",
    scientificNameHeader: "Scientific name",
    taxIdHeader: "TaxID",
    gramHeader: "Gram",
    oxygenHeader: "Oxygen",
    groupHeader: "Group",
    bpplHeader: "BPPL tier",
    catalogEmpty: "No organisms matched — try a shorter query.",
    seedNote: "Seed summary catalog — every row is provenance-tagged; the data-driven import lane below re-verifies against NCBI Taxonomy / BacDive extracts. Not an exhaustive taxonomy.",
    detailTitle: "Read one organism’s record (the detail lane)",
    detailRouteNote: "GET /api/v1/amr/organisms/{tax_id} — the authoritative single-organism read: the full lineage (family / genus / species), the morphology and oxygen metadata, the synonyms, the WHO BPPL tier with its context, and the provenance block (provider, license, attribution, checksum).",
    detailTaxIdLabel: "The NCBI TaxID to read",
    detailTaxIdPlaceholder: "e.g. 1280 (Staphylococcus aureus)",
    detailButton: "Read the detail lane",
    detailBusyLabel: "Reading…",
    numericTaxIdFirst: "name a numeric NCBI TaxID first (the rows above carry them)",
    detailScientificNameLabel: "scientific name",
    detailTaxIdField: "tax_id",
    detailLineageLabel: "family / genus / species",
    detailMorphologyLabel: "gram · oxygen · morphology",
    detailBpplLabel: "WHO BPPL tier",
    detailSynonymsLabel: "synonyms",
    detailSourceLabel: "taxonomy source",
    detailProvenanceLabel: "provenance",
    detailDemoTail: "· synthetic demo row",
    detailLicensedTail: "· licensed import",
  },

  /**
   * part27 Phase 6 (r560 — the thirty-rounds firing continuing) — the
   * Visualization page-body's Compare stage lane rides the live locale
   * through this branch: the Filter & compare card's title and
   * description, the kind-filter chips (the "all" chip with its count,
   * the per-kind chip template, the refresh button), the compare pair's
   * latest/previous header template with the four record-field row
   * labels and the digest-verified download button, the two honest
   * empty states, and the Cross-workflow card (title and description,
   * the empty state, the sr-only caption, the six table headers, the
   * unowned row template over the machine ownership token, the
   * select/deselect pair with the aria template and the two button
   * labels, the comparison-set heading with the two-slot gate note, the
   * per-workflow picker with its busy and no-rows notes, its label and
   * aria template, the empty option and the filename/kind option
   * template, the compare button, the build-a-set empty state, and the
   * comparison view's two-slot heading and record-caption templates with
   * the nine field row labels and the not-stated fallback). The English
   * values are byte-identical to the stage's pre-flight literals (the
   * JSX `&apos;`/`&quot;`/`&amp;` entities normalized to the rendered
   * characters — the frozen anchors in the twin); every VALUE stays
   * machine — the chart kind vocabulary (the registry's own artifact
   * kinds), the column names from the backend, the request keys
   * (unowned, workflow, limit), and the backend's own route paths — so
   * only the chrome localizes; the Persian is a real translation under
   * the flight-1 rules (the machine tokens stay Latin inside the
   * Persian prose).
   */
  vizCompare: {
    filterCompareTitle: "Filter & compare",
    filterCompareDescription: "This pane compares THIS page's own generated (unowned) artifacts — the registry filter narrows the session's unowned set by kind and the compare pane is honest: only the artifacts that actually arrived, side by side, with the backend's own sha256 promises. It is not the cross-workflow comparison — stage 7 owns that lane (and its two-distinct-workflows gate).",
    allKindsChipTemplate: "all ({0})",
    kindChipTemplate: "{0} ({1})",
    refreshButton: "Refresh",
    latestLabel: "latest",
    previousLabel: "previous",
    pairRoleKindTemplate: "{0} — {1}",
    filenameLabel: "filename",
    sizeLabel: "size",
    shaRowLabel: "sha256",
    createdLabel: "created",
    downloadVerifiedButton: "Download (digest-verified)",
    needOneMoreEmptyState: "generate one more artifact to compare (two are needed)",
    needTwoEmptyState: "generate artifacts first — the compare pane needs two",
    crossWorkflowTitle: "Cross-workflow comparison",
    crossWorkflowDescription: "Workflow-owned artifacts live under their producing workflows' result cards (the ML, deep-learning, docking and MD pages); this rollup compares them across families. Unowned artifacts (this page's own outputs) roll up under \"unowned\" and are never classified as cross-workflow. The comparison requires artifacts from at least TWO distinct workflow IDs — select workflows in the table, pick one artifact each, and compare.",
    noWorkflowArtifactsEmptyState: "no workflow-owned artifacts yet — train a model, run a dock or load a trajectory, and its outputs appear in that workflow's card and in this rollup.",
    rollupCaption: "The cross-workflow artifact rollup",
    headerWorkflow: "Workflow",
    headerArtifacts: "Artifacts",
    headerKinds: "Kinds",
    headerBytes: "Bytes",
    headerNewest: "Newest",
    headerCompare: "Compare",
    unownedRowTemplate: "{0} (this page)",
    selectWord: "select",
    deselectWord: "deselect",
    selectWorkflowAriaTemplate: "{0} the {1} workflow for comparison",
    selectButton: "Select",
    selectedButton: "Selected",
    comparisonSetHeading: "The comparison set — one artifact per selected workflow",
    gateNoteTemplate: "the gate: {0} artifact(s) picked across {1} workflow(s) — the comparison requires artifacts from at least TWO distinct workflow IDs",
    loadingWorkflowArtifactsLabel: "loading this workflow's artifacts…",
    noRowsLoadedNote: "no rows loaded (deselect and reselect to retry)",
    workflowOwnsNothingNote: "this workflow owns no registered artifacts yet — run a computation there and refresh",
    artifactToCompareLabel: "the artifact to compare",
    artifactToCompareAriaTemplate: "the {0} artifact to compare",
    pickOneOption: "— pick one —",
    artifactOptionTemplate: "{0} ({1})",
    compareAcrossWorkflowsButton: "Compare across workflows",
    buildSetEmptyState: "select one or more workflows in the table above to build a comparison set — the comparison itself needs at least two distinct workflow IDs",
    comparisonHeadingTemplate: "The comparison — {0} artifacts across {1} workflows",
    comparisonRecordCaptionTemplate: "The {0} comparison record",
    sourceIdLabel: "source id",
    runIdLabel: "run id",
    kindLabel: "kind",
    familyLabel: "family",
    unitsLabel: "units",
    notStatedLabel: "not stated",
  },

  /**
   * part27 Phase 6 (r561 — the thirty-rounds firing continuing, the
   * firing's final lane) — the Visualization page-body's Inspect
   * stage lane rides the live locale through this branch: the
   * verdict card's title and description, the stat verdict's
   * two-slot summary template, the VIZ-4 echo's one-slot aria
   * template, the interactive branch's three-slot summary template
   * with the sha256 digest template, the express row-cap note and
   * the exported-figure aria, the table branch's one-slot summary
   * template, the report branch's title/figures summary template
   * with the stages template, and the honest empty state. The
   * English values are byte-identical to the stage's pre-flight
   * literals (the JSX `&apos;` entities and the multi-line prose
   * normalized to the rendered characters — the frozen anchors in
   * the twin); every VALUE stays machine — the figure/trace
   * vocabulary (the stat kind, the trace_types, the traces/express
   * source), the stats dict's own keys and numbers (the column
   * names from the backend), the sha256 fingerprint and the byte
   * count, the 5000-row cap number, the report's own title, stages
   * and figure count, the request keys, and the backend's own route
   * paths — so only the chrome localizes; the Persian is a real
   * translation under the flight-1 rules (the machine tokens stay
   * Latin inside the Persian prose).
   */
  vizInspect: {
    resultTitle: "The result",
    resultDescription: "Every number below is the backend's own verdict — the statplots stats dict (type-aware, bounded), the report's own stages and figure count. Nothing is client-side imputed.",
    statSummaryTemplate: "{0} stats — {1} points",
    statEchoAriaTemplate: "the {0} figure's own arrays, inline",
    interactiveSummaryTemplate: "interactive figure — {0} trace(s) · {1} · {2} lane",
    interactiveDigestTemplate: "sha256 {0}… · {1} B — byte-identical across identical requests (the engine's determinism pin)",
    rowCapNote: " · the express lane capped the frame at 5000 rows",
    interactiveExportAria: "the exported interactive figure's own traces, inline",
    tableSummaryTemplate: "table — {0} rows",
    reportSummaryTemplate: "report “{0}” · {1} figures",
    reportStagesTemplate: "stages: {0}",
    emptyState: "generate a figure first (stage four)",
  },

  /**
   * part27 Phase 6 (r577 — the thirty-rounds firing, wave 2, the
   * artifacts-card lane) — the workflow result card's chrome rides the
   * live locale through this NEW top-level component branch (the
   * BulkActionBar r490 binding precedent): the title/description
   * templates with the machine workflow token in the title slot, the
   * refresh button with its aria, the loading/unavailable status
   * words, the error template with the machine payload verbatim, the
   * busy/empty states, the summary template with the counted artifact
   * noun (countedNoun pluralizes the en morphology; the fa numeral
   * takes the singular noun), the table's sr-only caption with the
   * four column headers and the sr-only Actions, the provenance ref
   * templates with the machine run/job/dataset/model ids in the
   * slots, the per-row save-lane statuses (the verifying label, the
   * cancellation, the digest verified/unverified notes, the
   * saved/downloaded lines, the DIGEST MISMATCH refusal — the
   * machine pieces live in component state and the wording composes
   * at render time, the r485 stale-closure lesson), the download/view
   * aria templates with the machine filenames, the View/Hide labels,
   * and the metadata disclosure labels. The English values are
   * byte-identical to the card's pre-flight literals (the multi-line
   * JSX prose normalized to the rendered characters — the frozen
   * anchors in the twin); every VALUE stays machine — the artifact
   * filenames, kinds, MIME, sizes, sha256s, timestamps, the run/job +
   * dataset/model ids, the workflow token, the download routes, the
   * backend's error payload — so only the chrome localizes; the
   * Persian is a real translation under the flight-1 rules (the
   * machine tokens stay Latin inside the Persian prose).
   */
  workflowArtifactsCard: {
    titleTemplate: "Workflow artifacts — {0}",
    description: "Every artifact this workflow produced, with its run/job + dataset/model provenance, digest-verified downloads and metadata.",
    loadingStatus: "loading…",
    unavailableStatus: "unavailable",
    refreshAria: "Refresh the workflow artifacts",
    refreshButton: "Refresh",
    exportAllAria: "Export all workflow artifacts as a zip bundle",
    exportAllButton: "Export all",
    exportingAllLabel: "exporting all…",
    importBundleAria: "Import a results zip bundle",
    importBundleButton: "Import bundle",
    importingLabel: "importing…",
    importedTemplate: "imported {0} artifact(s) from the bundle",
    importFailedTemplate: "the bundle import failed: {0}",
    errorTemplate: "the workflow artifacts could not be loaded: {0}",
    busyLine: "loading the workflow's artifacts…",
    emptyState: "no artifacts recorded under this workflow yet — run a calculation and its outputs (charts, tables, exports) will appear here.",
    summaryTemplate: "{0} {1} · {2}",
    artifactNoun: "artifact",
    captionTemplate: "The artifacts produced by the {0} workflow",
    headerFile: "File",
    headerKind: "Kind",
    headerSize: "Size",
    headerCreated: "Created",
    headerActions: "Actions",
    runRefTemplate: "run {0}",
    jobRefTemplate: "job {0}",
    datasetRefTemplate: "dataset {0}",
    modelRefTemplate: "model {0}",
    unowned: "unowned",
    verifyingSavingLabel: "verifying + saving…",
    cancelledMessage: "save cancelled (the dialog was closed)",
    digestVerifiedTemplate: "digest verified {0}…",
    digestUnverifiedNote: "route digest received; local re-computation unavailable",
    readBackVerifiedNote: "(read-back verified — the broker re-read the file it wrote and the byte count matches)",
    readBackMismatchNote: "(READ-BACK MISMATCH — the broker re-read a different byte count than it wrote)",
    savedTauriTemplate: "saved {0} -> {1} ({2})",
    downloadedBrowserTemplate: "downloaded {0} ({1}, {2})",
    digestMismatchMessage: "DIGEST MISMATCH — the bytes differ from the registry's promise; the save was REFUSED",
    downloadButton: "Download",
    downloadAriaTemplate: "Download {0}",
    viewButton: "View",
    hideButton: "Hide",
    viewMetadataAriaTemplate: "View metadata for {0}",
    shaLabel: "sha256:",
    suggestedNameLabel: "suggested name:",
    downloadLabel: "download:",
  },
  /**
   * part27 Phase 6 (r578 — the thirty-rounds firing continuing, the
   * wave-2 registry lane) — the Model registry COMPONENT rides the
   * live locale through this branch: the card's title and
   * description, the catalog heading/count/filter chrome with the
   * show-unavailable toggle, the two tables' aria-labels with their
   * twelve column headers, the availability badges with the honest
   * requires template, the detail record's three section arias with
   * their labels and the best_params heading, the four row action
   * aria templates with the version cell template, the busy/empty
   * states, the delete-confirm label, the error banner prefix, the
   * export/report/queued/evicted status templates with the digest
   * verdict pair, and the two footnotes. The English values are
   * byte-identical to the component's pre-flight literals (the JSX
   * `&apos;` entities and the multi-line prose normalized to the
   * rendered characters — the frozen anchors in the twin); every
   * VALUE stays machine — the model ids and names, the backend's task
   * vocabulary, the requires tokens, the notes, the metrics, the
   * timestamps, the dataset ids, the filenames, the digest verdict
   * slots, the store bound, and the backend's own error strings — so
   * only the chrome localizes (the action status lines compose at
   * render time from the MACHINE payload state, the r488 lesson);
   * the Persian is a real translation under the flight-1 rules (the
   * machine tokens — GET /api/v1/ml/models, best_params, joblib, CV,
   * std, PDF, X-Artifact-SHA256, digest, v — stay Latin inside the
   * Persian prose).
   */
  modelRegistry: {
    requestFailedPrefix: "Request failed:",
    title: "Model registry",
    description: "The registry joined in one view — the catalog of trainable models with their availability, and the session's trained models with the derived versions, the on-demand record, the joblib export and the evict lane.",
    trainedCountAria: "trained model count",
    refreshAria: "refresh the model registry",
    trainedSectionAria: "Trained model registry",
    trainedHeading: "Trained models",
    trainedBoundAria: "trained count against the store bound",
    trainedTableAria: "Trained models",
    trainedBusyState: "loading the trained-model registry…",
    trainedEmptyState: "No trained models in this session yet — train one in stage 7 and the registry holds it here.",
    recordBusyState: "loading the registry record…",
    confirmButton: "Confirm",
    catalogSectionAria: "Registry catalog",
    catalogHeading: "Catalog",
    catalogCountAria: "catalog entry count",
    catalogFilterAria: "catalog task filter",
    showUnavailableAria: "include unavailable catalog entries",
    showUnavailableLabel: "show unavailable",
    catalogBusyState: "loading the registry catalog…",
    catalogTableAria: "Model registry catalog",
    catalogEmptyState: "No catalog entries under this filter.",
    availableBadge: "available",
    optionalBackendMissingTitle: "optional backend missing",
    headerProbability: "predict_proba",
    probabilityHintNote: "The predict_proba column is the family's static hint (native / conditional / none): svm needs its probability hyperparameter enabled at train time, and the fitted model's own capability block on the trained-model records stays the authoritative gate the Evaluate lane reads.",
    catalogFootnote: "The catalog is the backend registry's own projection — one source of truth (`GET /api/v1/ml/models`); the unavailable entries carry their missing dependency, never a silent omission.",
    filterAll: "All",
    filterClassification: "Classification",
    filterRegression: "Regression",
    filterDualTask: "Dual-task",
    headerModel: "Model",
    headerTask: "Task",
    headerAvailable: "Available",
    headerNotes: "Notes",
    headerVersion: "Version",
    headerDataset: "Dataset",
    headerCvMeanStd: "CV mean ± std",
    headerTrainRows: "Train rows",
    headerCreated: "Created",
    headerActions: "Actions",
    identitySectionAria: "registry identity",
    identityHeading: "Identity",
    detailDatasetLabel: "Dataset",
    detailTargetLabel: "Target",
    detailTrainRowsLabel: "Train rows",
    detailFitSecondsLabel: "Fit seconds",
    detailCreatedLabel: "Created",
    evaluationSectionAria: "registry evaluation",
    evaluationHeading: "Evaluation",
    detailCvMeanLabel: "CV mean",
    detailCvStdLabel: "CV std",
    detailCvScoresLabel: "CV scores",
    detailFeaturesLabel: "Features",
    configurationSectionAria: "registry configuration",
    configurationHeading: "Training configuration (best_params)",
    digestLocalUnavailable: "local digest unavailable (insecure context) — the route's X-Artifact-SHA256 was received",
    digestMismatch: "DIGEST MISMATCH — the downloaded bytes differ from the route's promise",
    catalogCountTemplate: "{0} of {1}",
    trainedCountTemplate: "{0} of {1}",
    requiresTemplate: "requires {0}",
    trainedRowAriaTemplate: "trained model {0}",
    reportAriaTemplate: "generate the PDF report for {0}",
    exportAriaTemplate: "export {0} as a joblib artifact",
    cardAriaTemplate: "export the model card for {0}",
    cardFormatLabel: "Card format",
    cardFormatMd: "Markdown",
    cardFormatHtml: "HTML",
    cardFormatJson: "JSON",
    cardFormatPdf: "PDF",
    deleteAriaTemplate: "delete {0} from the session registry",
    versionCellTemplate: "v{0} of {1}",
    exportStatusTemplate: "exported {0} ({1} B) — {2}",
    reportStatusTemplate: "report {0} ({1} B) — {2}",
    cardStatusTemplate: "model card {0} ({1} B) — {2}",
    digestVerifiedTemplate: "digest verified: {0}…",
    reportQueuedTemplate: "the report for {0} was submitted as job {1} — its artifact lands in the workflow artifacts card",
    evictedStatusTemplate: "evicted {0} ({1}) — {2} remaining in the session registry",
    trainedFootnoteTemplate: "The trained registry is the backend store's own projection — the newest {0} held, the oldest evicted first (the store's bound, not a UI choice). The version column is derived from the created_at order within each model+dataset identity; the export writes the toolkit's own backward-compatible joblib format (an independent copy that outlives the row); the delete evicts the session row only — the experiment lineage and the exported artifacts survive it.",
    importSectionAria: "Import model bundle",
    importHeading: "Import a model bundle",
    importNote: "POST /api/v1/ml/import — a .joblib/.pkl bundle saved by the toolkit's own save_model, loaded through the same engine and registered in the session's trained registry. The imported model carries no dataset pairing (the training dataset is not transported — the dataset stays your pick in the Apply lane), and a version-skewed bundle imports with an explicit caution, never silently.",
    importSecurityWarning: "Only import model bundles you created or fully trust. .joblib/.pkl uses pickle-based deserialization; a malicious file can execute code in the backend process.",
    importFileAria: "choose the .joblib/.pkl model bundle file",
    importButton: "Import",
    importBusyLabel: "Importing…",
    importStatusTemplate: "imported {0} — task {1} · {2} features · registered in the session's trained registry",
    importVersionWarningTemplate: "version caution — {0}",
    applySectionAria: "Apply model to dataset",
    applyHeading: "Apply to a dataset",
    applyNote: "POST /api/v1/ml/predict — the same predict lane the Evaluate stage rides: this model over the dataset picked above. The summary here is bounded (the row count and the first few predictions); the full table is the Evaluate stage's job. The imported model's dataset_id is null by design — the dataset above is the pick that pairs it.",
    applyDatasetLabel: "the dataset",
    applyDatasetPlaceholder: "select a dataset…",
    applyPredictButton: "Predict",
    applyPredictingLabel: "Predicting…",
    applyResultTemplate: "{0} rows predicted — first {1}: {2}",
    applyMultiresponseNote: "POST /api/v1/multiresponse/predict — applies the model's ordered feature contract and returns every target in its original output units. The selected dataset must contain all model features; the route refuses datasets above its 500-row limit instead of truncating silently.",
    applyMultiresponseResultTemplate: "{0} rows × {1} targets predicted — first row: {2}",
    applyUnsupportedNote: "This model family uses a dedicated inference workflow. Its predictions are intentionally not routed through the generic tabular apply action.",
  },
  /**
   * part27 Phase 6 (r579 — the thirty-rounds firing continuing, the
   * runs lineage's own lane) — the Experiment log card (part16 §15.2,
   * the Compare stage's query surface over the run store) rides the
   * live locale through this NEW top-level branch: the card header
   * (the title, the description, the counted-noun count phrase with
   * the run-count aria, the refresh aria), the lineage table (the
   * table aria, the sr-only bulk column + its visible twin, the seven
   * column headers, the row-aria and the checkbox-aria templates, the
   * busy/empty states, the note), the §15.2 record's nine section
   * titles and their row labels with the boolean words and the
   * n_jobs template and the honest no-artifact state, the G-9
   * environment-card lane (the title, the route-bearing description,
   * the read-button aria template, the busy/idle pair), the G-7
   * comparison lane (the note template, the button + aria, the busy
   * label, the table aria, the two summary templates + the two word
   * templates, the best-cv chip, the five column headers), the trash
   * lane (the heading template + the counted noun, the description,
   * the two mode buttons, the trash checkbox aria), and the error
   * banner's prefix. The English values are byte-identical to the
   * card's pre-flight literals (the JSX entities — &apos;, &#123;,
   * &#125;, &rsquo; — normalized to the rendered characters — the
   * frozen anchors in the twin); every VALUE stays machine — the run
   * ids, states, modes, timestamps and metric numbers, the backend's
   * error payloads, notices and comparison rows verbatim, the
   * record's own lowercase field-name labels (requested, best_params,
   * n_jobs, model_id), the sync-mode and unclamped fallback
   * vocabularies, the counts that fill the templates' slots, and the
   * whole G-9 environment card's own field vocabulary (its dt labels
   * and its "— (not captured)" honest-absence markers) — so only the
   * chrome localizes; the Persian is a real translation under the
   * flight-1 rules (the machine tokens — G-7, G-9, CV, Python, RUN,
   * the backend's route — stay Latin inside the Persian prose).
   */
  runLineage: {
    requestFailedPrefix: "Request failed:",
    cardTitle: "Experiment log",
    cardDescription: "Every training run's lineage record — the dataset, the configuration, the environment and the model artifact joined per run (the record writes itself when a model trains).",
    runCountAria: "run count",
    runsCountNoun: "run",
    refreshAria: "refresh the experiment log",
    loadingLogState: "loading the experiment log…",
    loadingRecordState: "loading the run record…",
    emptyState: "No runs recorded yet — train a model in stage 7 and the lineage records itself.",
    tableAria: "Experiment runs",
    selectBulkColumnSr: "Select for bulk actions",
    bulkColumn: "Bulk",
    headerStatus: "Status",
    headerModel: "Model",
    headerDataset: "Dataset",
    headerCvMean: "CV mean",
    headerMode: "Mode",
    headerSeed: "Seed",
    headerCreated: "Created",
    runRowAriaTemplate: "run {0}",
    selectRunAriaTemplate: "Select run {0} for bulk actions",
    tableNote: "The lineage table (newest first) — select a row for the run's full record; failed runs carry their typed error, and the fit-only fields stay honestly absent.",
    datasetLineageTitle: "Dataset lineage",
    algorithmTitle: "Algorithm",
    preprocessingTitle: "Preprocessing",
    hyperparametersTitle: "Hyperparameters",
    crossValidationTitle: "Cross-validation",
    evaluationTitle: "Evaluation",
    modelArtifactTitle: "Model artifact",
    environmentTitle: "Environment",
    jobReferenceTitle: "Job reference",
    labelName: "Name",
    labelShape: "Shape",
    labelTarget: "Target",
    labelSourceFile: "Source file",
    labelSize: "Size",
    labelFeatures: "Features",
    labelCreated: "Created",
    labelTask: "Task",
    labelToolkit: "Toolkit",
    labelEnabled: "Enabled",
    labelTuned: "Tuned",
    labelRandomSeed: "Random seed",
    labelFolds: "Folds",
    labelTuning: "Tuning",
    labelParallelism: "Parallelism",
    labelCvMean: "CV mean",
    labelCvStd: "CV std",
    labelCvScores: "CV scores",
    labelPrimaryMetric: "Primary metric",
    hpoReportTitle: "HPO report",
    labelScoreRole: "Score role",
    labelEvaluationProtocol: "Evaluation protocol",
    labelSearchAlgorithm: "Search algorithm",
    labelBestSelectionScore: "Best selection score",
    labelMetricDirection: "Metric direction",
    labelTrialsCompletedRequested: "Trials completed / requested",
    labelExactCheckpointResume: "Exact checkpoint resume",
    checkpointResumeAvailable: "available",
    checkpointResumeUnavailable: "unavailable",
    labelTrialsResumed: "Trials resumed",
    labelDatasetContentSha256: "Dataset content SHA-256",
    labelSplitSha256: "Split SHA-256",
    labelConfigurationSha256: "Configuration SHA-256",
    labelSearchSpace: "search_space",
    labelSelectionScore: "Selection score",
    labelTrainRows: "Train rows",
    labelFitSeconds: "Fit seconds",
    labelFetch: "Fetch",
    labelPython: "Python",
    labelPlatform: "Platform",
    labelMachine: "Machine",
    labelJob: "Job",
    labelHistory: "History",
    onWord: "on",
    offWord: "off",
    yesWord: "yes",
    noWord: "no",
    nJobsTemplate: "{0} requested → {1} effective",
    noArtifactState: "No model artifact — the run never produced one (never invented).",
    envCardTitle: "The G-9 environment card",
    envCardDescription: "GET /api/v1/runs/{run_id}/environment-card — provenance built FROM the stored record (the environment captured at training time, the seed, the hashed configuration echo): a card read years later describes the RUN’s environment, not the reader’s.",
    readEnvCardAriaTemplate: "Read the environment card for run {0}",
    readEnvCardButton: "Read the card",
    readingEnvCardLabel: "Reading…",
    compareSelectedNoteTemplate: "Compare the selected ({0}/8) — the G-7 cross-workflow comparison",
    compareButtonAria: "Compare the selected runs through the G-7 lane",
    compareButton: "Compare the selected",
    comparingLabel: "Comparing…",
    comparisonTableAria: "The G-7 run comparison",
    comparisonSummaryTemplate: "{0} — {1} runs · task {2} · metric {3}",
    comparisonDatasetPrefixTemplate: "dataset {0}",
    comparisonDatasetTargetTemplate: "target {0}",
    bestCvMeanChip: "best cv mean",
    comparisonHeaderRun: "run",
    comparisonHeaderModel: "model",
    comparisonHeaderCvMeanStd: "cv mean ± std",
    comparisonHeaderSeed: "seed",
    comparisonHeaderTuned: "tuned",
    trashHeadingTemplate: "Trash — {0} {1}",
    analysisResultNoun: "analysis result",
    trashDescription: "Bulk-deleted runs stay here, restorable; the permanent purge never touches the model artifact, the job history or the dataset they reference.",
    restoreModeButton: "Restore mode",
    purgeModeButton: "Permanently-delete mode",
    selectTrashRunAriaTemplate: "Select trashed run {0}",
  },

  /**
   * part27 Phase 6 (r580 — the thirty-rounds firing continuing, the
   * chart-family chrome lane) — the four SHARED chart-family
   * components (the EvaluationCharts wrapper, the LossCurveChart, the
   * Molecule3D viewer, the ShapResultViews) ride the live locale
   * through this one branch: the shared vocabulary is the point — the
   * same chart-panel title conventions, the same legend/axis words, the
   * same explanatory-state voice. The branch carries the six
   * ChartPanel titles with the composed heading and the sample-bound
   * templates, the residual summary template and the explanatory
   * states; the live-curve default aria, the two legend trace names,
   * the axis titles, the under-two-epochs note and the clicked-point
   * detail template with its best-val suffix; the no-atoms note, the
   * default description, the scene-failure title and fallback and the
   * Play/Pause buttons; and the SHAP ranking caption/aria/axis, the
   * beeswarm aria and caption, the ranking table headers, the
   * all-features note's singular/plural column forms, the download
   * button and the bytes/sha256 line. The six SHAP provenance badges
   * (engine:/model:/task:/explained-rows/features:/base value:) stay
   * MACHINE — the r525 explainability twin's adjudication ("the
   * shared result card renders the engine's own answer verbatim
   * (machine report lines, never dictionary chrome)", pinned under
   * the fa locale). The English
   * values are byte-identical to the components' pre-flight literals
   * (the JSX `&apos;` entities and the multi-line prose normalized to
   * the rendered characters — the frozen anchors in the twin); every
   * VALUE stays machine — the task word, the row counts, the residual
   * stats, the class labels, the epochs and losses, the feature names
   * and mean-|SHAP| figures, the engine/model/task identities, the
   * sha256 prefixes and byte counts, the caller-supplied labels (the
   * LossCurveChart aria prop, the Molecule3D title/description/
   * bond-note props, the artifact-status strings), the Plotly
   * hovertemplates (the %{…} substitution payloads), and the 3D
   * lane's own pinned machine chrome (the WebGL-unavailable card, the
   * trajectory-frame aria and frame counter, the atom/bond metadata
   * strip — the tests/test_molecular3d.py source pins) — so only the
   * chrome localizes; the Persian is a real translation under the
   * flight-1 rules (Plotly, SHAP, ROC, PR, Q–Q, sha256,
   * training.metrics, best_val, Ball-and-stick stay Latin inside the
   * Persian prose).
   */
  chartChrome: {
    noEvaluationNote: "No evaluation block in this answer — inline-row predictions carry no aligned actuals to chart (the dataset-mode lane plots them).",
    sharedHeadingTemplate: "Shared evaluation charts (Plotly) — {0}",
    regressionDiagnosticsWord: "regression diagnostics",
    classificationDiagnosticsWord: "classification diagnostics",
    noPlottablePairsWord: "no plottable pairs",
    boundSampleTemplate: " · {0} of {1} rows plotted (the route's own sample bound)",
    boundAllTemplate: " · {0} rows plotted",
    residualDistributionTitle: "Residual distribution (the sample's own residuals)",
    qqTitle: "Normal Q–Q of the residuals",
    residualSummaryTemplate: "Residual summary — mean {0} · median {1} · std {2} · range [{3}, {4}] over {5} numeric residuals",
    perClassMetricsTitle: "Per-class metrics over the sample",
    rocCurvesTitle: "ROC curves (one-vs-rest, per class)",
    prCurvesTitle: "Precision–Recall curves (one-vs-rest, per class)",
    calibrationTitle: "Reliability diagram (positive class)",
    noCurvesNote: "No ROC/PR/calibration charts — this answer carried no probability block (ask for probabilities on the predict call; the curves need the real class scores).",
    noPairsEmptyState: "No plottable numeric pairs in the evaluation sample — the parity lane needs numeric actual/predicted values.",
    liveCurveAria: "the live train and validation loss per epoch",
    legendTrainLoss: "train loss",
    legendValLoss: "validation loss",
    epochAxisTitle: "epoch",
    lossAxisTitle: "loss",
    tooFewPointsNote: "Waiting for at least two epochs of telemetry — the backend publishes one `training.metrics` envelope per epoch.",
    epochDetailTemplate: "epoch {0} · train loss {1} · val loss {2}",
    bestValNoteTemplate: " · best validation loss so far (the envelope's own best_val)",
    emptyStateNote: "Nothing to render yet — the 3D view draws only structures that actually arrived.",
    defaultDescription: "Ball-and-stick, interactive orbit / zoom / pan — click an atom to inspect it.",
    sceneFailedTitle: "The 3D scene failed to construct.",
    sceneFailedFallbackMessage: "the 3D scene could not be constructed",
    playButton: "Play",
    pauseButton: "Pause",
    rankingCaptionTemplate: "Mean |SHAP| ranking (Plotly) — top {0} of {1} features",
    rankingBarAriaTemplate: "the mean absolute SHAP value bar chart over the top {0} of {1} ranked features",
    rankingBarAxisTitle: "mean |SHAP|",
    beeswarmAria: "SHAP beeswarm preview: one dot per explained sample per top feature",
    beeswarmCaptionTemplate: "beeswarm preview: the top {0} features, one dot per explained sample (x = the SHAP value normalized per strip; colour = the feature's own value, amber = low → teal = high). The beeswarm artifact carries the true figure.",
    rankingHeaderFeature: "feature",
    rankingHeaderMeanAbsShap: "mean |SHAP|",
    rankingNoteOneColumnTemplate: "All {0} features ranked (descending mean |SHAP|) — the preview matrices below carry only the top {1} column (the route's own {2}-column bound)",
    rankingNoteColumnsTemplate: "All {0} features ranked (descending mean |SHAP|) — the preview matrices below carry only the top {1} columns (the route's own {2}-column bound)",
    downloadButtonTemplate: "Download {0}",
    artifactMetaTemplate: "{0} bytes · sha256 {1}…",
    samplePickerTitle: "Keyboard sample picker — the same rows as the parity points",
    samplePickerRowTemplate: "row {0} — actual {1} · predicted {2}",
  },
  /**
   * part27 Phase 6 (r581 — the shared-cards lane, the thirty-rounds
   * firing r562-r591 continuing): the shared Demo Data section (the
   * shared card the r532-r561 close's honest ledger named "a shared
   * lane for a future flight" — this is that flight) rides the live
   * locale through this branch: the heading default (the caller's
   * heading override stays caller-owned), the split description
   * around the machine examples/data code token, the refresh aria,
   * the catalog busy/failure/empty lines, the per-row kind labels,
   * the target micro-label template, the preview gate (the
   * Preview/Hide toggle, the busy label, the confirm note per payload
   * kind), the text/frame preview note templates with the +N more
   * header template, the per-kind load-result templates, the copy
   * button and its clipboard fallback, and the honest empty state.
   * The English values are byte-identical to the component's
   * pre-flight literals (the JSX whitespace normalized to the
   * rendered characters — the frozen anchors in the twin); every
   * VALUE stays machine — the catalog's own titles/filenames/
   * descriptions/targets/cleanup notes, the sample ids, the kind ids,
   * the shapes and row counts, the SMILES payloads, the raw preview
   * columns/rows/lines, the backend error strings, the byte units
   * (B/KiB/MiB) — so only the chrome localizes; the Persian is a
   * real translation under the flight-1 rules (the machine tokens
   * PK/PD, SMILES, sha256, examples/data stay Latin inside the
   * Persian prose; the numerals stay machine).
   */
  demoDataSection: {
    headingDefault: "Demo data",
    descriptionA: "Sample data shipped with the application (the backend's own ",
    descriptionB: " files) — preview first, then load one into this workflow. Nothing user-owned is ever replaced.",
    refreshAria: "refresh the demo catalog",
    catalogFailedTemplate: "catalog failed: {0}",
    loadingCatalog: "loading the demo catalog…",
    noDemoData: "no demo data",
    emptyWorkspace: "no sample data applies to this workspace yet",
    previewButton: "Preview",
    hidePreview: "Hide preview",
    loadingBusy: "loading…",
    confirmLoad: "Confirm load",
    cancelAria: "cancel the demo load",
    cancel: "Cancel",
    loadDemo: "Load demo",
    unavailable: "Unavailable",
    kindTabular: "table → dataset",
    kindSeries: "series → PK/PD arrays",
    kindLibrary: "library → SMILES list",
    kindTextFile: "file → content",
    targetTemplate: " · target {0}",
    confirmTabular: "Imports this file as a NEW dataset record through the backend's own import engine — nothing you own is replaced; loaded demo datasets are removable in the Datasets workspace.",
    confirmSeries: "Delivers the file's two numeric columns as the times/concentration arrays this workflow's forms take — nothing is registered or replaced.",
    confirmLibrary: "Delivers the file's name + SMILES columns as the list this workflow's inputs take — nothing is registered or replaced.",
    confirmTextFile: "Delivers the file's content verbatim (sha256-pinned) for this workflow's paste lanes — nothing is registered or replaced.",
    loadFailedTemplate: "load failed: {0}",
    previewFailedTemplate: "preview failed: {0}",
    resultTabularTemplate: "registered dataset {0}",
    resultSeriesTemplate: "delivered {0} time/concentration points",
    resultLibraryTemplate: "delivered {0} compounds (name + SMILES)",
    resultTextFileTemplate: "delivered {0} of {1} content ({2} lines)",
    copied: "copied",
    copyContent: "copy content to clipboard",
    clipboardUnavailable: "clipboard unavailable — select the text manually",
    loadingPreview: "loading the raw preview…",
    textPreviewTemplate: "{0} lines total; first {1}:",
    textPreviewTruncatedTemplate: "{0} lines total; first {1} (truncated):",
    framePreviewTemplate: "{0} rows × {1} columns — raw head:",
    framePreviewTruncatedTemplate: "{0} rows × {1} columns — raw head (first {2}):",
    moreColumnsTemplate: "+{0} more",
  },
  dataQualityCard: {
    title: "Data Quality — Scientific Validation",
    description: "The read-only scan: SMILES/structure validation, duplicate detection, the leakage family, class imbalance, the pinned unit ranges.",
    scanAria: "Run the data-quality scan",
    scanning: "Scanning…",
    scanButton: "Run data-quality scan",
    selectDatasetFirst: "Select a dataset first.",
    scanFailedPrefix: "Scan failed:",
    rowsColumnsTemplate: "{0} rows × {1} columns",
    targetLabel: "target:",
    smilesLabel: "SMILES:",
    cleanState: "No issues detected — every executed check returned clean.",
    executedChecksTemplate: "The executed checks ({0})",
    notScannedYet: "Not scanned yet — run the scan to see the report.",
    columnsLabel: "columns:",
  },
  gridBoxViewer: {
    title: "Grid box 3D view",
    description: "The synchronized protein + box + ligand visualization — orbit / zoom / pan; the numeric inputs stay the one mutation surface.",
    toggleProtein: "Protein",
    noneArrivedSuffix: " (none arrived)",
    toggleGridBox: "Grid box",
    toggleLigand: "Ligand",
    toggleBindingSite: "Binding-site highlight",
    webglUnavailable: "WebGL unavailable — the 2D box projection below stands in.",
    webglFallbackNote: "The numeric grid-box lane remains the scientific authority; this fallback draws the real box geometry rather than a blank canvas.",
    sceneFailed: "The grid-box scene failed to construct.",
    sceneErrorFallback: "the grid-box scene could not be constructed",
    centerTemplate: "center ({0}, {1}, {2}) Å",
    sizeTemplate: "size {0} × {1} × {2} Å",
    volumeTemplate: "volume {0} Å³",
    receptorCensusTemplate: "receptor atoms in box: {0} / {1}",
    ligandCensusTemplate: "ligand atoms in box: {0} / {1}",
    noReceptorNote: "No receptor atoms arrived yet — the box still renders from the numeric configuration; protein and ligand draw only when their atoms actually arrive, never an imagined structure.",
    receptorParseTemplate: "receptor parse: {0}",
    ligandParseTemplate: "ligand parse: {0}",
    malformedNote: "The box dimensions are malformed — nothing can be projected. The validation chips below state exactly why.",
    projectionAriaTemplate: "Grid box projection — center ({0}, {1}, {2}) Å, size {3} × {4} × {5} Å",
  },
  amrEpidemiology: {
    antibiogramCaption: "Antibiogram rows",
    antibiogramOrganismHeader: "Organism",
    antibiogramAgentHeader: "Agent",
    antibiogramTestedHeader: "n tested",
    antibiogramSusceptibleCountHeader: "S (n)",
    antibiogramSusceptiblePercentHeader: "S %",
    antibiogramCiHeader: "Wilson 95% CI",
    antibiogramEmpty: "No tested organism × agent cells in the current session.",
    auditLoadingLabel: "Running the workspace audit…",
    auditBoardCaption: "The items 93–102 audit board",
    auditItemHeader: "Item",
    auditVerdictHeader: "Verdict",
    auditFindingHeader: "Finding",
    auditBoardEmpty: "No findings — the audit lane returned nothing.",
    providerTablesCaption: "Provider tables",
    providerHeader: "Provider",
    providerVersionHeader: "Version",
    providerRowsHeader: "Rows (demo)",
    providerWindowHeader: "Effective window",
    providerLicenseHeader: "License",
    providerTablesEmpty: "No provider tables loaded.",
    surveillanceCsvLabel: "The aggregate surveillance CSV",
    surveillanceRecordsCaption: "Imported surveillance records",
    surveillanceSourceHeader: "Source",
    surveillanceRegionHeader: "Region",
    surveillancePeriodHeader: "Period",
    surveillanceOrganismHeader: "Organism",
    surveillanceAgentHeader: "Agent",
    surveillanceTestedHeader: "n tested",
    surveillanceNsHeader: "n NS",
    surveillanceAggregationHeader: "Aggregation",
    surveillanceRecordsEmpty: "No rows parsed.",
    importHistoryCaption: "Import history",
    importIndexHeader: "#",
    importSourceHeader: "Source",
    importRowsHeader: "Rows",
    importRejectedHeader: "Rejected",
    importConflictsHeader: "Conflicts",
    importLicenseHeader: "License",
    importHistoryEmpty: "No imports yet.",
  },
  vizChoose: {
    title: "The plot families",
    description: "The backend's own inventory, each row naming the module it wraps — never a client-side guess. The selection below offers this workspace's general-purpose families only; the workflow-specific rows — chem-figures, pharma-figures, md-series — render in the workspaces that own them (Datasets, PK/PD, MD).",
    headerFamily: "family",
    headerKindsFormats: "kinds / formats",
    headerBackend: "backend",
    headerOwner: "owner",
    headerPrerequisite: "prerequisite",
    headerEndpoint: "api / plot function",
    headerCost: "cost",
    catalogNoteTemplate: "palette: {0} · export formats: {1} · report themes: {2}",
    loadingLabel: "loading the catalog…",
    familyStatOption: "Statplots (box / histogram / ecdf / regression / clustermap / pairgrid)",
    familyInteractiveOption: "Interactive figure (traces / express → offline HTML)",
    familyTableOption: "Table export",
    familyReportOption: "HTML report (managed job)",
    familyNoteStat: "Descriptive-statistics figures (the matplotlib statplots engine) over pasted values, a pasted matrix or a registered dataset column; the computed stats dict echoes beside the figure.",
    familyNoteInteractive: "A self-contained offline HTML figure (Plotly) built from pasted traces or a registered dataset — hover, zoom and pan keep working outside the app.",
    familyNoteTable: "Writes the pasted x/y series as a real table artifact (CSV / TSV / XLSX / Markdown / JSON / HTML), registered like every other output.",
    familyNoteReport: "Assembles the session's metrics, tables and the stat figure into one self-contained HTML report — the reproducible record of a run.",
  },
  amrIsolates: {
    moduleBoardLoadingLabel: "Loading the module status board…",
    moduleBoardCaption: "The AMR module status board",
    moduleHeader: "Module",
    stateHeader: "State",
    scopeHeader: "Scope",
    moduleBoardEmpty: "No modules reported.",
    isolatesLoadingLabel: "Loading the isolate registry…",
    isolatesCaptionTemplate: "Isolate registry — {0} isolate(s)",
    isolateIdHeader: "Isolate ID",
    taxIdHeader: "TaxID",
    specimenHeader: "Specimen",
    subjectHeader: "Subject",
    collectedHeader: "Collected",
    isolatesEmpty: "No isolates registered yet — load the demo cohort or register isolates through the API.",
    antibioticsLoadingLabel: "Loading the antibiotic catalog…",
    antibioticsCaptionTemplate: "Antibiotic catalog — {0} agent(s)",
    agentHeader: "Agent",
    classHeader: "Class",
    mechanismHeader: "Mechanism",
    awareHeader: "AWaRe",
    ruleCategoriesHeader: "Rule categories",
    antibioticsEmpty: "The catalog is empty.",
    interpretingLabel: "Interpreting…",
    runDemoPanelButton: "Run the demo panel (EUCAST 16.1)",
    interpretedCaption: "Interpreted observations",
    astIsolateHeader: "Isolate",
    astAgentHeader: "Agent",
    reportedHeader: "Reported",
    categoryHeader: "Category",
    standardHeader: "Standard",
    rowHeader: "Row",
    explanationHeader: "Explanation",
    interpretedEmptyNoIsolates: "No isolates yet — load the demo cohort first (Isolates stage).",
    interpretedEmpty: "Run the demo panel to interpret a batch of raw observations.",
    phenotypeCallsCaption: "Resistance phenotype calls",
    phenotypeHeader: "Phenotype",
    statusHeader: "Status",
    coverageHeader: "Coverage",
    evidenceHeader: "Evidence",
    phenotypeCallsEmpty: "Run the classifier to see the honest calls with their evidence.",
  },
  /**
   * part29 Phase F — the OverviewStage's three guidance cards (the
   * neighboring lane the r589 comment recorded as untranslated): the
   * getting-started cards now ride the live locale; every VALUE stays
   * machine — the standards bodies (EUCAST/CLSI), the class tokens
   * (SYNTHETIC/NO_BREAKPOINT) and the counts render Latin.
   */
  bactGettingStarted: {
    catalogsTitle: "Start with the catalogs",
    catalogsDescription:
      "Browse the provenance-carrying organism taxonomy (WHO BPPL tiers as public-health labels) and the antibiotic catalog with AWaRe classes.",
    catalogsAction: "Browse organisms",
    demoTitle: "Load the demo cohort",
    demoDescription:
      "The clearly-labelled SYNTHETIC demo cohort (12 isolates + a 16-observation AST panel) makes every downstream stage explorable offline.",
    demoAction: "Go to isolates",
    standardsTitle: "Interpret with versioned standards",
    standardsDescription:
      "EUCAST I means Susceptible, increased exposure — never mapped to CLSI Intermediate. Missing rows are honest NO_BREAKPOINT; nothing falls back across standards.",
    standardsAction: "Open AST interpretation",
  },
  figureFamilyLane: {
    renderButton: "Render figure artifact",
    renderAllButton: "Render all families",
    rendering: "rendering…",
    downloadButton: "Download",
    digestVerified: "digest verified",
    digestMismatch: "digest mismatch",
    digestUnknown: "could not verify digest",
    lanes: {
      dlHpo: {
        title: "HPO diagnostic figures",
        description:
          "POST /api/v1/ml/figure over this search's trial rows — optimization history, slice, parallel coordinates, parameter importances, EDF, timeline, and intermediate values (the last needs per-fold trial scores).",
      },
      mlExtendedEvaluation: {
        title: "Extended evaluation figures",
        description:
          "POST /api/v1/ml/figure — decision curve and subgroup bars use the selected model + dataset; GP families need explicit arrays.",
      },
      unsupervisedDiagnostics: {
        title: "Unsupervised diagnostic figures",
      },
      shapExtended: {
        title: "Extended SHAP & importance panels",
        description:
          "POST /api/v1/ml/figure over this model's registered training dataset — waterfall/force use the same bounded max_rows sample; dependence uses the top-ranked feature.",
      },
      generativeRl: {
        title: "RL introspection figure",
        description:
          "POST /api/v1/generative/figure plot_rl_introspection over this run's own history rows.",
      },
      generativeMcts: {
        title: "MCTS introspection figure",
        description:
          "POST /api/v1/generative/figure plot_mcts_introspection over this run's own history rows.",
      },
      generativeExtra: {
        title: "Extra generative panels",
        description:
          "POST /api/v1/generative/figure over this evolution run — adaptive operator trajectory, multi-objective Pareto front, and the SA-score distribution of the returned top molecules.",
      },
    },
  },

  datasetsSar: {
    title: "Structure-activity relationships (SAR)",
    note: "Matched molecular pairs, activity cliffs and R-group decomposition over one dataset — the local SAR engine, no external service.",
    needColumns: "Select a dataset in the Import or Inspect stage to run SAR analytics.",
    smilesColumnLabel: "SMILES column",
    activityColumnLabel: "Activity column",
    selectColumnOption: "select…",
    minDeltaLabel: "Activity-cliff threshold (delta)",
    minSharedLabel: "Minimum shared molecules per context",
    minPairsLabel: "Minimum pairs per transformation",
    runMmpButton: "Run matched pairs",
    runRgroupsButton: "Decompose R-groups",
    runningLabel: "Running…",
    mmpNote: "Pure-Python matched molecular pairs, activity cliffs and transformation deltas; no RDKit needed.",
    rgroupsNote: "Matches the marked core to each molecule; requires RDKit on the backend (an absent RDKit returns a typed refusal).",
    coreLabel: "Core (SMARTS with marked attachments)",
    corePlaceholder: "c1ccccc1[*:1]",
    mmpSummaryTemplate: "{0} matched pair(s) · {1} activity cliff(s) · {2} transformation(s)",
    rgroupsSummaryTemplate: "{0} row(s) · {1} matched the core",
    cliffsTitle: "Activity cliffs (delta >= threshold)",
    deltasTitle: "Substituent-swap transformations",
    noRows: "No rows to show.",
    contextColumn: "Context",
    leftSubColumn: "Left substituent",
    rightSubColumn: "Right substituent",
    deltaColumn: "Delta",
    nPairsColumn: "Pairs",
    meanDeltaColumn: "Mean delta",
  },

  datasetsScaffold: {
    title: "Scaffold network",
    methodNote: "Bemis–Murcko scaffold network over one dataset: exact scaffolds and generic topologies with molecule counts, plus honest invalid and acyclic accounting.",
    needColumns: "Select a dataset in the Import or Inspect stage to build a scaffold network.",
    smilesColumnLabel: "SMILES column",
    selectColumnOption: "select…",
    runButton: "Build scaffold network",
    runningLabel: "Running…",
    rdkitNote: "Extracts scaffolds with RDKit; an absent RDKit returns a typed refusal.",
    summaryTemplate: "{0} valid · {1} acyclic · {2} invalid",
    nodesTemplate: "{0} scaffold node(s) · {1} edge(s)",
    nodesTitle: "Scaffolds",
    edgesTitle: "Scaffold edges (generic → exact)",
    invalidTitle: "Invalid rows",
    invalidNote: "Rows are not silently dropped; the first twelve are listed with their reason.",
    nodeColumn: "Scaffold",
    tierColumn: "Tier",
    moleculesColumn: "Molecules",
    parentColumn: "Parent (generic)",
    childColumn: "Child (exact)",
    noRows: "No rows to show.",
  },

  datasetsSimilarity: {
    title: "Similarity scan",
    methodNote: "Tanimoto similarity between query SMILES and one dataset's SMILES column — the local similarity engine, no external service.",
    needColumns: "Select a dataset in the Import or Inspect stage to scan similarity.",
    queryLabel: "Query SMILES (one per line)",
    queryPlaceholder: "CCO\nc1ccccc1",
    smilesColumnLabel: "Target SMILES column",
    selectColumnOption: "select…",
    thresholdLabel: "Minimum similarity (Tanimoto)",
    fingerprintLabel: "Fingerprint",
    fingerprintRdkitOption: "RDKit path",
    fingerprintMorganOption: "Morgan (ECFP-like)",
    nBitsLabel: "Fingerprint bits",
    radiusLabel: "Morgan radius",
    modeLabel: "Run mode",
    modeScanOption: "Direct scan",
    modeCampaignOption: "Chunked campaign",
    runButton: "Run similarity scan",
    runningLabel: "Running…",
    rdkitNote: "Computes fingerprints with RDKit; an absent RDKit returns a typed refusal.",
    summaryTemplate: "{0} pair(s) · {1} query molecule(s) against {2} target molecule(s)",
    pairsTitle: "Similar pairs (best first)",
    referenceColumn: "Query",
    targetColumn: "Target",
    similarityColumn: "Similarity",
    noRows: "No rows to show.",
  },

  datasetsActiveLearning: {
    title: "Active learning",
    methodNote: "Rank unlabeled pool molecules by a query strategy over a labeled dataset — the local active-learning loop, no external service.",
    needDatasets: "Register at least one labeled dataset and one pool dataset in the Import or Inspect stage to rank candidates.",
    labeledDatasetLabel: "Labeled dataset (with target)",
    poolDatasetLabel: "Pool dataset (unlabeled candidates)",
    selectDatasetOption: "select…",
    featureColumnsLabel: "Feature columns",
    noFeaturesNote: "Select a labeled dataset to list its numeric feature columns.",
    targetColumnLabel: "Target column",
    smilesColumnLabel: "Pool SMILES column (optional)",
    idColumnLabel: "Pool ID column (optional)",
    optionalNoneOption: "none",
    strategyLabel: "Query strategy",
    strategyUncertaintyOption: "uncertainty (least confident)",
    strategyMarginOption: "margin (smallest decision margin)",
    strategyEntropyOption: "entropy (largest predictive entropy)",
    strategyCommitteeOption: "committee (bootstrap disagreement)",
    strategyDiversityOption: "diversity (farthest from labeled)",
    strategyRepresentativeOption: "representative (dense pool regions)",
    nQueryLabel: "Batch size (n_query)",
    randomStateLabel: "Random seed",
    runButton: "Rank candidates",
    runningLabel: "Running…",
    noFabricationNote: "The route only ranks pool candidates and shows the per-molecule rationale. It does not invent experimental labels; the pool dataset's own target column is ignored.",
    summaryTemplate: "{0} candidate(s) selected · {1} labeled row(s) · {2} pool row(s)",
    candidatesTitle: "Ranked assay candidates",
    idColumn: "ID",
    smilesColumn: "SMILES",
    predictedClassColumn: "Predicted class",
    maxProbabilityColumn: "Max probability",
    uncertaintyColumn: "Uncertainty",
    rationaleColumn: "Rationale",
    noRows: "No rows to show.",
    runIdLabel: "Query run ID",
    importLabelsLabel: "Experimental labels (one id,value per line)",
    importLabelsPlaceholder: "pool-01,1",
    importButton: "Import experimental labels",
    importingLabel: "Importing…",
    importNote: "Only IDs exported by this query run are accepted. A missing value is skipped, never guessed.",
    importSummaryTemplate: "{0} label(s) imported · {1} skipped · {2} labeled row(s) · {3} pool row(s)",
    retrainButton: "Retrain model",
    retrainingLabel: "Retraining…",
    retrainNote: "Refits the stored query run on its imported labels. A run with no imported labels, or no new labels since the last retrain, is refused.",
    retrainSummaryTemplate: "Model retrained · round {0} · {1} labeled row(s) · {2} pool row(s) · {3}",
  },

  datasetsTableTools: {
    title: "Table tools",
    methodNote: "Browser-side table utilities over pasted or uploaded CSV/TSV text: data audit, row-wise merge, row-chunk split, column/row cleaning, activity to pIC50 conversion, and exact split-overlap audit. The source tables stay untouched; nothing is sent to the backend.",
    toolLabel: "Tool",
    toolAuditOption: "CSV data audit",
    toolMergeOption: "Merge tables",
    toolSplitOption: "Split into row chunks",
    toolCleanOption: "Clean columns and rows",
    toolActivityOption: "Activity to pIC50",
    toolOverlapOption: "Exact split-overlap audit",
    tableALabel: "Table A (CSV/TSV)",
    tableBLabel: "Table B (CSV/TSV)",
    tableAPlaceholder: "compound,smiles,IC50_nM\naspirin,CC(=O)Oc1ccccc1C(=O)O,120",
    tableBPlaceholder: "compound,smiles,IC50_nM\nnaproxen,COc1ccc2cc(C(C)C(=O)O)ccc2c1,85",
    fileUploadLabel: "Load a CSV/TSV file into Table A",
    tableBNote: "Table B is used by the merge tool (Table A then Table B), the exact split-overlap audit, and the key selector.",
    splitRowsLabel: "Rows per part",
    cleanDropNonNumericLabel: "Drop non-numeric columns",
    cleanDropMissingLabel: "Drop rows with missing cells",
    cleanDropDuplicateLabel: "Drop duplicate rows",
    sourceColumnLabel: "Source activity column",
    keyColumnALabel: "Key column in Table A",
    keyColumnBLabel: "Key column in Table B",
    outputColumnLabel: "Output column name",
    directionLabel: "Conversion",
    directionToPic50Option: "IC50 to pIC50",
    directionFromPic50Option: "pIC50 to IC50",
    unitLabel: "Concentration unit",
    selectColumnOption: "select…",
    runButton: "Run table tool",
    auditSummaryTemplate: "{0} rows × {1} columns · {2} numeric · {3} categorical · {4} missing cells · {5} duplicate rows",
    auditColumnsTitle: "Column audit",
    columnName: "Column",
    columnKind: "Kind",
    columnMissing: "Missing",
    columnUnique: "Unique",
    columnMin: "Min",
    columnMean: "Mean",
    columnMedian: "Median",
    columnMax: "Max",
    numericKind: "numeric",
    categoricalKind: "categorical",
    mergeSummaryTemplate: "{0} table(s) merged · {1} rows · {2} columns · added columns: {3}",
    addedNone: "none",
    splitSummaryTemplate: "{0} part(s) · at most {1} data rows each",
    partTitleTemplate: "Part {0}",
    partRowsTemplate: "{0} row(s)",
    cleanSummaryTemplate: "Dropped {0} row(s) and {1} column(s) · {2} rows × {3} columns remain",
    cleanRemovedColumnsTemplate: "Removed columns: {0}",
    activitySummaryTemplate: "{0} value(s) converted · {1} invalid · output column: {2}",
    overlapSummaryTemplate: "{0} shared key(s) · {1} overlapping row(s) from Table A · {2} from Table B",
    overlapNote: "A zero result rules out exact key overlap only; it does not prove the split is independent.",
    sharedKeysTitle: "Shared keys",
    sharedKeyColumn: "Key",
    sharedCountAColumn: "Rows in A",
    sharedCountBColumn: "Rows in B",
    noRows: "No rows to show.",
    previewTitle: "Result preview",
    downloadCsvButton: "Download CSV",
    needTable: "Paste or load Table A first.",
    errorPrefix: "Table tool error: ",
    addTableButton: "Add table",
    removeTableButton: "Remove table",
    mergeFilesLabel: "Load multiple CSV/TSV files for merge",
    mergeFilesNote:
      "Selected files fill Table A and add one extra table per file; all tables merge in order.",
    tableExtraLabelTemplate: "Table {0} (CSV/TSV)",
    tableExtraPlaceholder: "id,value\n1,0.5",
    toolCampaignOption: "Campaign file planner (dry run)",
    campaignFilesLabel: "File list (one relative path per line)",
    campaignOperationLabel: "Operation",
    campaignListOption: "List names",
    campaignCollectOption: "Collect into folder",
    campaignDistributeOption: "Distribute into subfolders",
    campaignDeleteOption: "Delete named files",
    campaignCleanupOption: "Cleanup temporary/log files",
    campaignExtensionLabel: "Extension filter",
    campaignPatternLabel: "Path substring / pattern",
    campaignPrefixLabel: "Target folder prefix",
    campaignSubfoldersLabel: "Subfolders (one per line or comma separated)",
    campaignNamedLabel: "Names to remove (comma or newline separated)",
    campaignRunButton: "Build dry-run plan",
    campaignSummaryTemplate:
      "{0} matched · {1} planned step(s) · {2} input file(s)",
    campaignPlanTitle: "Dry-run plan",
    campaignActionColumn: "Action",
    campaignSourceColumn: "Source",
    campaignTargetColumn: "Target",
    campaignReasonColumn: "Reason",
    campaignDownloadJsonButton: "Download plan JSON",
    campaignNote:
      "Dry run only — the browser never reads, copies, renames, or deletes local files. Apply the plan with the toolkit CLI or your file manager.",
    downloadDocxButton: "Download Word (.docx)",
  },

  vizHeatmap: {
    title: "Matrix heatmap explorer",
    methodNote: "Inspect a pasted or uploaded numeric matrix with a colormap, a draggable region of interest, region statistics, a value histogram, and ROI CSV export — the legacy Image Lab / heatmap explorer, rebuilt in the installable desktop surface.",
    matrixLabel: "Numeric matrix (CSV/TSV/whitespace)",
    matrixPlaceholder: "compound,A1,A2,A3\naspirin,0.91,0.82,0.41\ncaffeine,0.34,0.45,0.92",
    fileUploadLabel: "Load a CSV/TSV matrix file",
    colormapLabel: "Colormap",
    dragHint: "Drag across cells to select a region of interest, or type the 0-based bounds below.",
    summaryTemplate: "{0} rows × {1} columns · range {2} to {3}",
    hoverEmpty: "Hover a cell to read its value.",
    hoverTemplate: "{0} · {1} = {2}",
    roiTitle: "Region of interest (0-based)",
    roiRowStartLabel: "Start row",
    roiRowEndLabel: "End row",
    roiColStartLabel: "Start column",
    roiColEndLabel: "End column",
    roiStatsTitle: "Region statistics",
    roiCountLabel: "Cells",
    roiMeanLabel: "Mean",
    roiMinLabel: "Min",
    roiMaxLabel: "Max",
    roiMedianLabel: "Median",
    roiEmpty: "The selected region contains no numeric cells.",
    histogramTitle: "Value histogram (10 bins)",
    downloadRoiButton: "Download ROI CSV",
    ariaLabel: "Matrix heatmap explorer",
    heatmapAria: "Matrix heatmap grid",
    invalidMatrixPrefix: "Invalid matrix: ",
    noMatrix: "No valid matrix yet.",
  },

  mdBatch: {
    title: "Multi-ligand global figures",
    methodNote:
      "Client-side twin of the GROMACS MD post-processing script: group per-ligand .xvg/.ndx files by folder, apply the same conversions (binding energy kJ to kcal/mol, time ps to ns when needed), compute per-series Mean/Stdev/CV and per-ligand correlations, and produce summary CSV plus global overlay and multi-panel SVG figures. Nothing leaves the webview.",
    folderUploadLabel:
      "Load ligand folders (.xvg/.ndx files inside subfolders)",
    sampleButton: "Load sample batch",
    clearButton: "Clear loaded files",
    statusTemplate:
      "{0} ligand folder(s) · {1} metric series · {2} skipped file(s)",
    sampleNote:
      "The initial view is the built-in synthetic two-ligand sample batch; load a real folder to replace it.",
    emptyState:
      "Load a folder of ligand subfolders or the sample batch to build the global figures.",
    summaryTitle: "Global summary statistics",
    summaryPreviewTemplate: "Showing {0} of {1} summary row(s)",
    downloadSummaryButton: "Download summary CSV",
    summaryFolderColumn: "Folder",
    summaryFileColumn: "File",
    summaryMeanColumn: "Mean",
    summaryStdevColumn: "Stdev",
    summaryCvColumn: "Coefficient of variation",
    overlayTitle: "Global overlay figures",
    overlayNote:
      "One overlay SVG per metric that has at least one ligand series.",
    multiPanelTitle: "Multi-panel figures",
    heatmapTitle: "Global correlation heatmaps",
    noHeatmap:
      "No ligand has at least two metric series, so no correlation heatmap is drawn.",
    downloadFigureButton: "Download SVG",
    errorPrefix: "MD batch error: ",
  datasetsConnectors: {
    title: "External connectors (offline CSV)",
    sourceLabel: "Source dump",
    sourcePubchemOption: "PubChem compound CSV",
    sourceChemblOption: "ChEMBL molecule CSV",
    chemblIdColumnLabel: "ChEMBL ID column",
    methodNote: "Map a local compound CSV dump (PubChem or ChEMBL) to the canonical schema with the offline connector. No remote service is called; the mapped table is cached as a downloadable CSV.",
    fileLabel: "Local compound CSV file",
    mappingNote: "Source column names in the dump; standard PubChem headers are prefilled for PubChem and standard ChEMBL headers for ChEMBL. Optional columns that are not present in the file are skipped.",
    smilesColumnLabel: "SMILES column",
    cidColumnLabel: "CID column",
    nameColumnLabel: "Name column",
    molecularFormulaColumnLabel: "Formula column",
    molecularWeightColumnLabel: "Weight column",
    inchiColumnLabel: "InChI column",
    inchiKeyColumnLabel: "InChIKey column",
    targetLabel: "Target column (optional)",
    targetPlaceholder: "blank = cache only",
    taskLabel: "Task",
    taskAutoOption: "auto",
    taskClassificationOption: "classification",
    taskRegressionOption: "regression",
    importButton: "Map and cache CSV",
    importingLabel: "Mapping…",
    summaryTemplate: "{0} row(s) read · {1} mapped row(s) · {2} dropped (missing SMILES)",
    mappedColumnsLabel: "Mapped columns",
    artifactLabel: "Cached mapped CSV",
    downloadButton: "Download mapped CSV",
    downloadingLabel: "Saving…",
    datasetLabel: "Registered dataset",
    selectDatasetButton: "Select dataset",
    noDatasetNote: "No target column was chosen, so no dataset was registered. The mapped table is cached above; import again with a target to register a dataset.",
    previewTitle: "Mapped preview (first 10 rows)",
  },

  datasetsConnectors: {
    title: "External connectors (offline CSV)",
    sourceLabel: "Source dump",
    sourcePubchemOption: "PubChem compound CSV",
    sourceChemblOption: "ChEMBL molecule CSV",
    chemblIdColumnLabel: "ChEMBL ID column",
    methodNote: "Map a local compound CSV dump (PubChem or ChEMBL) to the canonical schema with the offline connector. No remote service is called; the mapped table is cached as a downloadable CSV.",
    fileLabel: "Local compound CSV file",
    mappingNote: "Source column names in the dump; standard PubChem headers are prefilled for PubChem and standard ChEMBL headers for ChEMBL. Optional columns that are not present in the file are skipped.",
    smilesColumnLabel: "SMILES column",
    cidColumnLabel: "CID column",
    nameColumnLabel: "Name column",
    molecularFormulaColumnLabel: "Formula column",
    molecularWeightColumnLabel: "Weight column",
    inchiColumnLabel: "InChI column",
    inchiKeyColumnLabel: "InChIKey column",
    targetLabel: "Target column (optional)",
    targetPlaceholder: "blank = cache only",
    taskLabel: "Task",
    taskAutoOption: "auto",
    taskClassificationOption: "classification",
    taskRegressionOption: "regression",
    importButton: "Map and cache CSV",
    importingLabel: "Mapping…",
    summaryTemplate: "{0} row(s) read · {1} mapped row(s) · {2} dropped (missing SMILES)",
    mappedColumnsLabel: "Mapped columns",
    artifactLabel: "Cached mapped CSV",
    downloadButton: "Download mapped CSV",
    downloadingLabel: "Saving…",
    datasetLabel: "Registered dataset",
    selectDatasetButton: "Select dataset",
    noDatasetNote: "No target column was chosen, so no dataset was registered. The mapped table is cached above; import again with a target to register a dataset.",
    previewTitle: "Mapped preview (first 10 rows)",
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
