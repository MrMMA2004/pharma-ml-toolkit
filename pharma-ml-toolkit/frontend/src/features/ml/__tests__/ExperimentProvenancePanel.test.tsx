import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { DatasetView } from "@/services/datasets/client";
import { ExperimentProvenancePanel } from "@/features/ml/ExperimentProvenancePanel";

const mocks = vi.hoisted(() => ({
  environmentCard: vi.fn(),
  declaredManifest: vi.fn(),
  compareManifests: vi.fn(),
  compareTrainingRecords: vi.fn(),
  saveArtifact: vi.fn(),
}));

vi.mock("@/services/ml/provenance", () => ({
  mlProvenanceApi: {
    environmentCard: mocks.environmentCard,
    declaredManifest: mocks.declaredManifest,
    compareManifests: mocks.compareManifests,
    compareTrainingRecords: mocks.compareTrainingRecords,
  },
}));

vi.mock("@/services/artifacts/download", () => ({
  saveArtifact: mocks.saveArtifact,
}));

const DATASET = {
  dataset_id: "ds-1",
  name: "assay.csv",
  source_filename: "assay.csv",
  size_bytes: 512,
  sha256: "b".repeat(64),
  shape: [24, 3],
  columns: ["smiles", "activity", "scaffold"],
  target: "activity",
  task: "regression",
  n_features: 2,
  feature_names: ["smiles", "scaffold"],
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: [],
  summary: {},
  created_at: "2026-12-31T10:00:00Z",
} as unknown as DatasetView;

const ENVIRONMENT = {
  schema: "pharmaml-environment-card/1",
  app_version: "1.2.314",
  git_revision: null,
  python: { version: "3.12.10", implementation: "CPython" },
  platform: { system: "Windows", release: "11", machine: "AMD64" },
  cpu: { count: 8, machine: "AMD64" },
  gpu: { available: null, device_name: null },
  packages: { numpy: "2.3.0", rdkit: null },
  requirements_sha256: null,
  collected_at: "2026-12-31T10:00:00Z",
};

const MANIFEST = {
  schema: "pharmaml-experiment-manifest/1",
  dataset: { name: "assay.csv", sha256: "b".repeat(64), size_bytes: 512 },
  parameters: { model: "ridge" },
  split_strategy: "scaffold-grouped",
  environment: { toolkit: "1.2.314" },
  notice: "User-declared metadata; not proof of a run.",
};

const ARTIFACT = {
  artifact_id: "art-1",
  filename: "declared-experiment-manifest.json",
  sha256: "c".repeat(64),
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.environmentCard.mockResolvedValue(ENVIRONMENT);
  mocks.declaredManifest.mockResolvedValue({
    manifest: MANIFEST,
    artifact: ARTIFACT,
    scientificNote: "This is an unsigned user declaration.",
  });
  mocks.compareManifests.mockResolvedValue({
    same_dataset_sha256: true,
    same_parameters: false,
    same_split_strategy: true,
    same_environment: true,
    notice: "Differences are descriptive; matching records do not prove reproducibility.",
  });
  mocks.compareTrainingRecords.mockResolvedValue({
    same_dataset_sha256: true,
    same_input_processing: true,
    same_split: false,
    same_training: true,
    same_model_artifact_sha256: false,
    same_environment: true,
    held_out_metrics: { first: { rmse: 0.2 }, second: { rmse: 0.3 } },
    notice: "Unsigned records; matching metadata is not proof.",
  });
  mocks.saveArtifact.mockResolvedValue({
    saved: true,
    channel: "tauri-save-dialog",
    filename: "declared-experiment-manifest.json",
    path: "C:\\Users\\runner\\Downloads\\declared-experiment-manifest.json",
    size_bytes: 320,
    sha256: "c".repeat(64),
    actual_sha256: "c".repeat(64),
    digest_verified: true,
    read_back_verified: true,
    cancelled: false,
  });
});

describe("ExperimentProvenancePanel", () => {
  it("shows the runtime card, creates a declared manifest and saves its registered artifact", async () => {
    const user = userEvent.setup();
    render(<ExperimentProvenancePanel datasets={[DATASET]} />);

    expect(await screen.findByText("1.2.314")).toBeInTheDocument();
    expect(screen.getByText("Observed package versions")).toBeInTheDocument();

    await user.clear(screen.getByLabelText("Declared split strategy"));
    await user.type(screen.getByLabelText("Declared split strategy"), "scaffold-grouped");
    await user.clear(screen.getByLabelText("Declared parameters JSON"));
    await user.type(
      screen.getByLabelText("Declared parameters JSON"),
      '{"model":"ridge","seed":"42"}',
    );
    await user.click(screen.getByRole("button", { name: "Create declared manifest" }));

    await waitFor(() => expect(mocks.declaredManifest).toHaveBeenCalledWith({
      dataset_id: "ds-1",
      split_strategy: "scaffold-grouped",
      parameters: { model: "ridge", seed: "42" },
    }));
    expect(await screen.findByText(/unsigned user declaration/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Save manifest JSON" }));
    await waitFor(() => expect(mocks.saveArtifact).toHaveBeenCalledWith(ARTIFACT));
    expect(await screen.findByText(/file read-back verified/i)).toBeInTheDocument();
  });

  it("compares two declared manifest files through the local comparison API", async () => {
    const user = userEvent.setup();
    render(<ExperimentProvenancePanel datasets={[DATASET]} />);

    const first = new File([JSON.stringify({ schema: "pharmaml-experiment-manifest/1", marker: "a" })], "first.json", {
      type: "application/json",
    });
    const second = new File([JSON.stringify({ schema: "pharmaml-experiment-manifest/1", marker: "b" })], "second.json", {
      type: "application/json",
    });
    fireEvent.change(screen.getByLabelText("First JSON record"), { target: { files: [first] } });
    fireEvent.change(screen.getByLabelText("Second JSON record"), { target: { files: [second] } });

    await user.click(screen.getByRole("button", { name: "Compare records" }));

    await waitFor(() => expect(mocks.compareManifests).toHaveBeenCalledWith(
      { schema: "pharmaml-experiment-manifest/1", marker: "a" },
      { schema: "pharmaml-experiment-manifest/1", marker: "b" },
    ));
    expect(await screen.findByText("Different")).toBeInTheDocument();
    expect(screen.getByText(/do not prove reproducibility/i)).toBeInTheDocument();
  });

  it("routes training records to their own comparator and preserves held-out metrics", async () => {
    const user = userEvent.setup();
    render(<ExperimentProvenancePanel datasets={[DATASET]} />);

    await user.selectOptions(screen.getByLabelText("JSON record type"), "training");
    const first = new File([JSON.stringify({ schema: "pharmaml-cli-training-run/1", dataset: { sha256: "a" } })], "run-a.json");
    const second = new File([JSON.stringify({ schema: "pharmaml-cli-training-run/1", dataset: { sha256: "b" } })], "run-b.json");
    fireEvent.change(screen.getByLabelText("First JSON record"), { target: { files: [first] } });
    fireEvent.change(screen.getByLabelText("Second JSON record"), { target: { files: [second] } });

    await user.click(screen.getByRole("button", { name: "Compare records" }));

    await waitFor(() => expect(mocks.compareTrainingRecords).toHaveBeenCalled());
    expect(await screen.findByText(/held out metrics/i)).toBeInTheDocument();
  });

  it("rejects oversized local JSON before calling the backend comparator", async () => {
    const user = userEvent.setup();
    render(<ExperimentProvenancePanel datasets={[DATASET]} />);
    const oversized = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "large.json");
    const valid = new File(["{}"], "valid.json");
    fireEvent.change(screen.getByLabelText("First JSON record"), { target: { files: [oversized] } });
    fireEvent.change(screen.getByLabelText("Second JSON record"), { target: { files: [valid] } });

    await user.click(screen.getByRole("button", { name: "Compare records" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/limited to 5 MiB/i);
    expect(mocks.compareManifests).not.toHaveBeenCalled();
  });
});
