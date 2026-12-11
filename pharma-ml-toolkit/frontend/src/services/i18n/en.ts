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
