/**
 * The workspace registry — part11 §10.1 (the nine §10.1 workspaces,
 * order EXACT and never changing) + the part24 tenth workspace
 * (bacteriology-amr; part26 R03 moves it to sit IMMEDIATELY BEFORE
 * Visualization — the ten IDs stay stable, only the presentation
 * order changes).
 *
 * Introduction is selected at startup and the initial page is
 * Introduction ONLY. All §10.1 rows are `workflow` state — each
 * workspace's sequential workflow is connected to the real backend
 * API; the tenth workspace is `workflow` over its implemented lanes
 * (the AMR-ML lane inside it reports its honest queued state on the
 * module board).
 */

export type WorkspaceId =
  | "introduction"
  | "datasets"
  | "machine-learning"
  | "deep-learning"
  | "generative-ai"
  | "molecular-docking"
  | "pkpd"
  | "molecular-dynamics"
  | "bacteriology-amr"
  | "visualization";

export interface WorkspaceEntry {
  readonly id: WorkspaceId;
  /** The navigation label (the exact §10.1 wording). */
  readonly label: string;
  /** One-line purpose (the Introduction page summarizes these). */
  readonly summary: string;
  /**
   * Build state of the workspace row, stated honestly: `shell` means
   * only the workspace route exists; `workflow` means the §11
   * sequential workflow is connected to the real backend API.
   */
  readonly state: "shell" | "workflow";
}

export const WORKSPACES: readonly WorkspaceEntry[] = [
  {
    id: "introduction",
    label: "Introduction",
    summary:
      "What PharmaML Studio is, the scientific areas it covers, and the offline local-backend architecture.",
    state: "workflow",
  },
  {
    id: "datasets",
    label: "Datasets",
    summary:
      "Import → Inspect → Validate → Clean/Standardize/Select Columns → Descriptor/Fingerprint Generation → Split/Leakage Audit → Visualize → Export.",
    state: "workflow",
  },
  {
    id: "machine-learning",
    label: "Machine Learning",
    summary:
      "Select Dataset → Target & Features → Preprocess → Configure Split/CV → Select Algorithm → Configure Hyperparameters → Train → Evaluate → Compare → Applicability Domain → Explainability & Uncertainty → Export — with the specialist modeling lanes (ADMET, DTI, repurposing, drug response, pharmacogenomics, multi-objective, workflow builder, semi-supervised, multi-response, experimental design) and the catalog annexes.",
    state: "workflow",
  },
  {
    id: "deep-learning",
    label: "Deep Learning",
    summary:
      "Select Dataset → Validate → Preprocess → Select Architecture → Configure Model → Configure Training → Train → Monitor → Evaluate → Visualize → Save Checkpoint / Export — with the representation annexes (GNN/MPNN, D-MPNN, Sequence CNN, the tabular autoencoder).",
    state: "workflow",
  },
  {
    id: "generative-ai",
    label: "Generative AI",
    summary:
      "Select Generation Method → Define Starting Molecules → Configure Constraints/Objectives → Generate → Validate → Calculate Properties → Filter → Rank → Visualize → Export — with the generative annexes (SELFIES robustness, the feature-space GAN & diffusion lanes).",
    state: "workflow",
  },
  {
    id: "molecular-docking",
    label: "Molecular Docking",
    summary:
      "Select Ligands → Prepare Ligands → Prepare Receptor → Define Binding Site/Grid → Configure Engine → Run Docking → Inspect Poses → Analyze Interactions → Visualize → Export.",
    state: "workflow",
  },
  {
    id: "pkpd",
    label: "PK/PD",
    summary:
      "Import Data → Inspect → Model → Parameters → Fit/Simulate → Diagnostics → Exposure/Response → Export.",
    state: "workflow",
  },
  {
    id: "molecular-dynamics",
    label: "Molecular Dynamics Analysis",
    summary:
      "Load Topology/Trajectory → Validate → Select Analysis → Run Selected Analysis → Inspect → Visualize → Export. Trajectory analysis, distinct from simulation.",
    state: "workflow",
  },
  {
    id: "bacteriology-amr",
    label: "Bacteriology & AMR",
    summary:
      "Organisms → Isolates → Antibiotics → AST/MIC → Breakpoint Interpretation → Resistance (MDR/XDR/PDR) → Genomics → Epidemiology → ML → Reports.",
    state: "workflow",
  },
  {
    id: "visualization",
    label: "Visualization",
    summary:
      "Select Dataset/Analysis Result → Choose Visualization → Variables → Generate → Inspect → Compare → Export.",
    state: "workflow",
  },
] as const;

/** The exact §10.1 order as plain labels (the drift-guarded contract). */
export const WORKSPACE_ORDER: readonly string[] = WORKSPACES.map(
  (w) => w.label,
);

export const INITIAL_WORKSPACE: WorkspaceId = "introduction";
