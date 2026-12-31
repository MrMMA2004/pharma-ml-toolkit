import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const utilityMocks = vi.hoisted(() => ({
  compare: vi.fn(),
  annotate: vi.fn(),
  approvedDrugs: vi.fn(),
}));
const artifactMocks = vi.hoisted(() => ({
  download: vi.fn(),
}));
const saveMocks = vi.hoisted(() => ({
  saveDownloadedBlob: vi.fn(),
}));

vi.mock("@/services/datasets/legacyTools", () => ({
  legacyDatasetToolsApi: {
    compare: utilityMocks.compare,
    annotate: utilityMocks.annotate,
    approvedDrugs: utilityMocks.approvedDrugs,
  },
}));
vi.mock("@/services/artifacts/client", () => ({
  artifactsApi: { download: artifactMocks.download },
}));
vi.mock("@/services/artifacts/download", () => ({
  saveDownloadedBlob: saveMocks.saveDownloadedBlob,
}));

import { LegacyDatasetUtilitiesPanel } from "@/features/datasets/LegacyDatasetUtilitiesPanel";
import type { DatasetView } from "@/services/datasets/client";
import type { ArtifactView } from "@/services/artifacts/client";

const SOURCE: DatasetView = {
  dataset_id: "ds-source",
  name: "screening.csv",
  source_filename: "screening.csv",
  size_bytes: 1024,
  shape: [3, 3],
  columns: ["Ligand", "Drug", "Approval"],
  target: "Approval",
  task: "classification",
  n_features: 2,
  feature_names: ["Ligand", "Drug"],
  classes: ["approved", "other"],
  class_counts: {},
  dropped_columns: [],
  categorical_columns: ["Ligand", "Drug", "Approval"],
  summary: {},
  created_at: "2026-12-31T00:00:00Z",
};
const REFERENCE: DatasetView = {
  ...SOURCE,
  dataset_id: "ds-reference",
  name: "reference.csv",
  source_filename: "reference.csv",
  shape: [2, 2],
  columns: ["Name", "SMILES"],
  target: null,
  task: null,
  feature_names: ["SMILES"],
};

const ARTIFACT: ArtifactView = {
  artifact_id: "art-1",
  kind: "table",
  filename: "screening-comparison.csv",
  content_type: "text/csv",
  size_bytes: 128,
  sha256: "a".repeat(64),
  created_at: "2026-12-31T00:00:00Z",
  meta: {},
  provenance: { workflow: "datasets" },
  download_url: "/api/v1/artifacts/art-1/download",
};

function renderPanel() {
  return render(
    <LegacyDatasetUtilitiesPanel
      datasets={[SOURCE, REFERENCE]}
      selected={SOURCE}
    />,
  );
}

beforeEach(() => {
  utilityMocks.compare.mockReset();
  utilityMocks.annotate.mockReset();
  utilityMocks.approvedDrugs.mockReset();
  artifactMocks.download.mockReset();
  saveMocks.saveDownloadedBlob.mockReset();
  utilityMocks.compare.mockResolvedValue({
    summary: { common: 1, only_in_a: 1, only_in_b: 1 },
    rows: {
      common: ["aspirin"],
      only_in_first: ["warfarin"],
      only_in_second: ["caffeine"],
    },
    truncated: {
      common: false,
      only_in_first: false,
      only_in_second: false,
    },
    identity_semantics: "normalized-name-set comparison; not chemical identity",
    artifact: ARTIFACT,
  });
  utilityMocks.annotate.mockResolvedValue({
    rows: 3,
    added_columns: ["Ligand_SMILES"],
    mapped_cells: 2,
    unmatched_cells: 1,
    source_dataset_id: SOURCE.dataset_id,
    reference_dataset_id: REFERENCE.dataset_id,
    artifact: ARTIFACT,
  });
  utilityMocks.approvedDrugs.mockResolvedValue({
    count: 2,
    drug_names: ["Aspirin", "Warfarin"],
    truncated: false,
    csv_artifact: ARTIFACT,
    docx_artifact: { ...ARTIFACT, artifact_id: "art-2", filename: "approved.docx" },
  });
});

describe("LegacyDatasetUtilitiesPanel", () => {
  it("compares name columns from two datasets and labels the result as metadata-only", async () => {
    const user = userEvent.setup();
    renderPanel();

    await waitFor(() => {
      expect(screen.getByLabelText("First name column")).toHaveValue("Ligand");
      expect(screen.getByLabelText("Second name column")).toHaveValue("Name");
    });
    const compareButtons = screen.getAllByRole("button", { name: "Compare tables" });
    await user.click(compareButtons[compareButtons.length - 1]!);

    await waitFor(() => {
      expect(utilityMocks.compare).toHaveBeenCalledWith(
        SOURCE.dataset_id,
        expect.objectContaining({
          secondDatasetId: REFERENCE.dataset_id,
          column: "Ligand",
          secondColumn: "Name",
          normalize: true,
          stripExtension: true,
          lowercase: true,
        }),
      );
    });
    expect(await screen.findByTestId("legacy-table-comparison-result")).toBeInTheDocument();
    expect(screen.getByText(/not chemical identity/)).toBeInTheDocument();
    expect(screen.getByText("aspirin")).toBeInTheDocument();
  });

  it("adds SMILES by selected name columns and reports unmatched cells without mutating inputs", async () => {
    const user = userEvent.setup();
    renderPanel();

    await user.click(screen.getByRole("button", { name: "Annotate with SMILES" }));
    await user.type(screen.getByLabelText("Source name columns (comma or newline separated)"), "Ligand");
    await user.click(screen.getByRole("button", { name: "Annotate and export" }));

    await waitFor(() => {
      expect(utilityMocks.annotate).toHaveBeenCalledWith(
        SOURCE.dataset_id,
        expect.objectContaining({
          referenceDatasetId: REFERENCE.dataset_id,
          nameColumns: ["Ligand"],
          referenceNameColumn: "Name",
          referenceSmilesColumn: "SMILES",
        }),
      );
    });
    expect(await screen.findByTestId("legacy-smiles-annotation-result")).toHaveTextContent("1 blank/unmatched cell(s)");
    expect(screen.getByRole("button", { name: /Download screening-comparison.csv/ })).toBeInTheDocument();
  });

  it("generates both CSV and DOCX artifacts for approved drugs", async () => {
    const user = userEvent.setup();
    renderPanel();

    await user.click(screen.getByRole("button", { name: "Approved drugs" }));
    await user.click(screen.getByRole("button", { name: "Generate approved-drug reports" }));

    await waitFor(() => {
      expect(utilityMocks.approvedDrugs).toHaveBeenCalledWith(
        SOURCE.dataset_id,
        expect.objectContaining({
          drugColumn: "Drug",
          approvalColumn: "Approval",
          approvalStatus: "approved",
        }),
      );
    });
    expect(await screen.findByTestId("legacy-approved-drugs-result")).toHaveTextContent("2 unique approved drug name(s)");
    expect(screen.getByRole("button", { name: /Download screening-comparison.csv/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Download approved.docx/ })).toBeInTheDocument();
  });
});
