import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const apiMocks = vi.hoisted(() => ({
  scoreTransformPreview: vi.fn(),
}));
vi.mock("@/services/generative/client", () => ({
  generativeApi: {
    scoreTransformPreview: apiMocks.scoreTransformPreview,
  },
}));

const saveMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/artifacts/download", () => ({
  saveArtifact: saveMock,
}));

import { ReinventScoreTransformPanel } from "@/features/generative/ReinventScoreTransformPanel";

const ARTIFACT = {
  artifact_id: "art-reinvent-score",
  kind: "table",
  filename: "reinvent-score-transform-preview.csv",
  content_type: "text/csv; charset=utf-8",
  size_bytes: 256,
  sha256: "b".repeat(64),
  created_at: "2026-12-30T12:00:00Z",
  meta: {},
  provenance: { workflow: "generative-ai" },
  download_url: "/api/v1/artifacts/art-reinvent-score/download",
};

const RESULT = {
  component: "molecular_weight",
  component_label: "Molecular weight",
  component_unit: "Da",
  transform: "doublesigmoid",
  params: { low: 100, high: 300, k: 100 },
  alerts: ["[N+](=O)[O-]"],
  components: [
    { key: "qed", label: "QED drug-likeness", unit: "" },
    { key: "molecular_weight", label: "Molecular weight", unit: "Da" },
    { key: "logp", label: "Crippen SlogP", unit: "" },
  ],
  transforms: [
    "doublesigmoid",
    "exponentialdecay",
    "leftstep",
    "reversesigmoid",
    "rightstep",
    "sigmoid",
    "step",
  ],
  rows: [
    {
      index: 0,
      smiles: "CCO",
      raw: 46.069,
      score: 0.00001,
      standardized: "CCO",
      changed: false,
      alerts: [],
      alertScore: 1,
      ok: true,
      error: null,
    },
    {
      index: 1,
      smiles: "Cc1ccc([N+](=O)[O-])cc1",
      raw: 137.116,
      score: 0.9,
      standardized: "Cc1ccc([N+](=O)[O-])cc1",
      changed: false,
      alerts: ["[N+](=O)[O-]"],
      alertScore: 0,
      ok: true,
      error: null,
    },
    {
      index: 2,
      smiles: "C1(",
      raw: null,
      score: 0,
      standardized: null,
      changed: false,
      alerts: [],
      alertScore: null,
      ok: false,
      error: "RDKit could not parse this SMILES.",
    },
  ],
  rdkitVersion: "2025.03.1",
  artifact: ARTIFACT,
  scientific_note: "Invalid SMILES receive a zero score and are marked. Custom alerts are rule-based SMARTS flags.",
};

beforeEach(() => {
  vi.clearAllMocks();
  apiMocks.scoreTransformPreview.mockResolvedValue(RESULT);
  saveMock.mockResolvedValue({
    saved: true,
    channel: "tauri-save-dialog",
    filename: ARTIFACT.filename,
    path: "C:\\Users\\runner\\Downloads\\reinvent-score-transform-preview.csv",
    size_bytes: ARTIFACT.size_bytes,
    sha256: ARTIFACT.sha256,
    actual_sha256: ARTIFACT.sha256,
    digest_verified: true,
    read_back_verified: true,
    cancelled: false,
  });
});

describe("ReinventScoreTransformPanel", () => {
  it("previews RDKit values, transformed scores, alerts and standardization, then saves the artifact", async () => {
    const user = userEvent.setup();
    render(<ReinventScoreTransformPanel />);

    await user.click(screen.getByRole("button", { name: "Score and standardize" }));
    await waitFor(() => {
      expect(apiMocks.scoreTransformPreview).toHaveBeenCalledWith(
        expect.objectContaining({
          component: "molecular_weight",
          transform: "DoubleSigmoid",
          params: { low: 100, high: 300, k: 100 },
          smiles: expect.arrayContaining(["CCO", "CC(=O)Oc1ccccc1C(=O)O"]),
          alerts: ["O=C1C=CC(=O)C=C1", "[N+](=O)[O-]"],
        }),
      );
    });

    expect(await screen.findByText(/Molecular weight \(Da\)/)).toBeInTheDocument();
    expect(screen.getAllByText(/CCO/).length).toBeGreaterThan(0);
    expect(screen.getByText("RDKit 2025.03.1")).toBeInTheDocument();
    expect(screen.getByText(/RDKit could not parse this SMILES/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Download CSV" }));
    await waitFor(() => {
      expect(saveMock).toHaveBeenCalledWith({
        artifact_id: ARTIFACT.artifact_id,
        filename: ARTIFACT.filename,
        sha256: ARTIFACT.sha256,
      });
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      /Digest verification: passed/,
    );
  });

  it("updates transform parameters when the transform changes", async () => {
    const user = userEvent.setup();
    render(<ReinventScoreTransformPanel />);
    await user.selectOptions(screen.getByLabelText("REINVENT score transform"), "RightStep");
    expect(screen.getByLabelText("Score transform parameters JSON")).toHaveValue(
      '{"high": 1}',
    );
  });

  it("fails closed on malformed parameter JSON before submitting", () => {
    render(<ReinventScoreTransformPanel />);
    fireEvent.change(screen.getByLabelText("Score transform parameters JSON"), {
      target: { value: "{bad json" },
    });
    expect(screen.getByRole("button", { name: "Score and standardize" })).toBeDisabled();
    expect(screen.getByText(/invalid JSON/i)).toBeInTheDocument();
    expect(apiMocks.scoreTransformPreview).not.toHaveBeenCalled();
  });

  it("enforces the 50-SMILES client-side bound", () => {
    render(<ReinventScoreTransformPanel />);
    fireEvent.change(screen.getByLabelText("Score transform SMILES"), {
      target: { value: Array.from({ length: 51 }, () => "CCO").join("\n") },
    });
    expect(screen.getByRole("button", { name: "Score and standardize" })).toBeDisabled();
    expect(screen.getByText(/at most 50 SMILES/)).toBeInTheDocument();
    expect(apiMocks.scoreTransformPreview).not.toHaveBeenCalled();
  });
});
