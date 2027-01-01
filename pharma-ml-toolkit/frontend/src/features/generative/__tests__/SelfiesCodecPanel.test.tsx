import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SelfiesCodecPanel } from "../SelfiesCodecPanel";

const mocks = vi.hoisted(() => ({
  selfiesRoundtrip: vi.fn(),
  saveArtifact: vi.fn(),
}));

vi.mock("@/services/generative/client", () => ({
  generativeApi: { selfiesRoundtrip: mocks.selfiesRoundtrip },
}));

vi.mock("@/services/artifacts/download", () => ({
  saveArtifact: mocks.saveArtifact,
}));

const RESULT = {
  nInput: 2,
  nParsed: 2,
  nEncoded: 2,
  nDecoded: 2,
  nCanonicalMatch: 2,
  fidelity: 1,
  alphabetSize: 4,
  maxSelfiesLen: 5,
  meanSelfiesLen: 3.5,
  encodeErrors: [],
  mismatchExamples: [],
  rows: [
    {
      index: 0,
      smiles: "CCO",
      selfies: "[C][C][O]",
      decoded: "CCO",
      canonicalMatch: true,
      ok: true,
      error: null,
    },
    {
      index: 1,
      smiles: "CCN",
      selfies: "[C][C][N]",
      decoded: "CCN",
      canonicalMatch: true,
      ok: true,
      error: null,
    },
  ],
  rdkitVersion: "2026.09.4",
  artifact: {
    artifact_id: "artifact-selfies-audit",
    kind: "table",
    filename: "selfies-roundtrip-audit.csv",
    content_type: "text/csv; charset=utf-8",
    size_bytes: 128,
    sha256: "a".repeat(64),
    provenance: { workflow: "generative", source: "selfies-roundtrip-audit" },
  },
  scientific_note: "Canonical round-trip fidelity note.",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.selfiesRoundtrip.mockResolvedValue(RESULT);
  mocks.saveArtifact.mockResolvedValue({
    saved: true,
    filename: "selfies-roundtrip-audit.csv",
    path: "C:/Exports/selfies-roundtrip-audit.csv",
    digest_verified: true,
  });
});

describe("SelfiesCodecPanel", () => {
  it("runs the production codec audit, renders the fidelity table and saves the registered CSV", async () => {
    const user = userEvent.setup();
    render(<SelfiesCodecPanel />);

    await user.click(screen.getByRole("button", { name: "Run codec and audit" }));
    await waitFor(() => {
      expect(mocks.selfiesRoundtrip).toHaveBeenCalledWith({
        smiles: [
          "CCO",
          "CCN",
          "CC(=O)Oc1ccccc1C(=O)O",
          "c1ccccc1",
          "C1CC",
        ],
      });
    });

    expect(await screen.findByText("100.0%")).toBeTruthy();
    expect(screen.getAllByText("Canonical match").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("[C][C][O]")).toBeTruthy();
    expect(screen.getByText("Canonical round-trip fidelity note.")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Download CSV" }));
    await waitFor(() => {
      expect(mocks.saveArtifact).toHaveBeenCalledWith({
        artifact_id: "artifact-selfies-audit",
        filename: "selfies-roundtrip-audit.csv",
        sha256: "a".repeat(64),
      });
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Digest verification: passed.",
    );
  });

  it("disables execution when more than fifty SMILES are entered", () => {
    render(<SelfiesCodecPanel />);
    const textarea = screen.getByLabelText("SELFIES audit SMILES");
    fireEvent.change(textarea, {
      target: { value: Array.from({ length: 51 }, () => "CCO").join("\n") },
    });

    expect(screen.getByRole("button", { name: "Run codec and audit" })).toBeDisabled();
    expect(
      screen.getByText("The SELFIES round-trip audit accepts at most 50 SMILES."),
    ).toBeTruthy();
    expect(mocks.selfiesRoundtrip).not.toHaveBeenCalled();
  });
});
