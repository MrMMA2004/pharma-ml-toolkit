import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { StructureConverterPanel } from "../StructureConverterPanel";

const mocks = vi.hoisted(() => ({
  convertStructures: vi.fn(),
  saveArtifact: vi.fn(),
}));

vi.mock("@/services/chemistry/client", () => ({
  chemistryApi: { convertStructures: mocks.convertStructures },
}));

vi.mock("@/services/artifacts/download", () => ({
  saveArtifact: mocks.saveArtifact,
}));

const RESULT = {
  output: "smiles" as const,
  rows: [
    {
      index: 0,
      name: "ethanol",
      input: "CCO",
      output: "CCO",
      ok: true,
      error: null,
      conformers: 0,
      atoms: 0,
    },
    {
      index: 1,
      name: "ethylamine",
      input: "CCN",
      output: "CCN",
      ok: true,
      error: null,
      conformers: 0,
      atoms: 0,
    },
  ],
  nInput: 2,
  nValid: 2,
  nModels: 0,
  notes: [],
  rdkitVersion: "2026.09.4",
  seed: 65293,
  artifact: {
    artifact_id: "artifact-structures",
    kind: "table",
    filename: "structures.smi",
    content_type: "chemical/x-daylight-smiles; charset=utf-8",
    size_bytes: 24,
    sha256: "b".repeat(64),
    provenance: { workflow: "datasets", source: "structure-converter" },
  },
  scientificNote: "Canonical SMILES are normalized representations.",
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.convertStructures.mockResolvedValue(RESULT);
  mocks.saveArtifact.mockResolvedValue({
    saved: true,
    filename: "structures.smi",
    path: "C:/Exports/structures.smi",
    digest_verified: true,
  });
});

describe("StructureConverterPanel", () => {
  it("runs canonical SMILES conversion, preserves row results and saves the registered artifact", async () => {
    const user = userEvent.setup();
    render(<StructureConverterPanel />);

    await user.click(screen.getByRole("button", { name: "Run structure conversion" }));
    await waitFor(() => {
      expect(mocks.convertStructures).toHaveBeenCalledWith({
        smiles: ["CCO", "CCN", "c1ccccc1", "C1("],
        names: ["ethanol", "ethylamine", "benzene", "invalid-example"],
        output: "smiles",
        numConfs: 3,
        canonicalize: true,
        // trued r785: the non-3D lane rides the machine sentinel 0xF00D
        // (the ETKDGv3 seed only matters for the sdf3d conformer mode)
        seed: 0xF00D,
      });
    });

    expect(await screen.findByText("2/2")).toBeTruthy();
    expect(screen.getAllByText("Converted").length).toBe(2);
    expect(screen.getByText("Canonical SMILES are normalized representations.")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Download structures.smi" }));
    await waitFor(() => {
      expect(mocks.saveArtifact).toHaveBeenCalledWith({
        artifact_id: "artifact-structures",
        filename: "structures.smi",
        sha256: "b".repeat(64),
      });
    });
    expect(await screen.findByRole("status")).toHaveTextContent(
      "SHA-256 verification: passed.",
    );
  });

  it("passes deterministic ETKDGv3 options for 3D SDF conversion", async () => {
    const user = userEvent.setup();
    render(<StructureConverterPanel />);
    await user.selectOptions(screen.getByLabelText("Structure output format"), "sdf3d");
    await user.clear(screen.getByLabelText("Conformers per molecule"));
    await user.type(screen.getByLabelText("Conformers per molecule"), "2");
    await user.clear(screen.getByLabelText("ETKDGv3 random seed"));
    await user.type(screen.getByLabelText("ETKDGv3 random seed"), "42");

    await user.click(screen.getByRole("button", { name: "Run structure conversion" }));
    await waitFor(() => {
      expect(mocks.convertStructures).toHaveBeenCalledWith({
        smiles: ["CCO", "CCN", "c1ccccc1", "C1("],
        names: ["ethanol", "ethylamine", "benzene", "invalid-example"],
        output: "sdf3d",
        numConfs: 2,
        canonicalize: true,
        seed: 42,
      });
    });
  });

  it("shows all-invalid row details and does not offer an empty artifact download", async () => {
    const user = userEvent.setup();
    mocks.convertStructures.mockResolvedValueOnce({
      ...RESULT,
      rows: [
        {
          index: 0,
          name: "bad",
          input: "C1(",
          output: null,
          ok: false,
          error: "RDKit could not parse SMILES at row 1.",
          conformers: 0,
          atoms: 0,
        },
      ],
      nInput: 1,
      nValid: 0,
      nModels: 0,
      artifact: null,
    });
    render(<StructureConverterPanel />);
    fireEvent.change(screen.getByLabelText("Structure converter SMILES input"), {
      target: { value: "C1( bad" },
    });

    await user.click(screen.getByRole("button", { name: "Run structure conversion" }));
    expect(await screen.findByText("RDKit could not parse SMILES at row 1.")).toBeTruthy();
    expect(screen.getByText("No structure artifact was created because every input row failed conversion.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Download/ })).toBeNull();
  });

  it("prevents more than thirty rows from reaching the chemistry engine", () => {
    render(<StructureConverterPanel />);
    fireEvent.change(screen.getByLabelText("Structure converter SMILES input"), {
      target: { value: Array.from({ length: 31 }, () => "CCO").join("\n") },
    });

    expect(
      screen.getByRole("button", { name: "Run structure conversion" }),
    ).toBeDisabled();
    expect(
      screen.getByText("The structure converter accepts at most 30 molecules."),
    ).toBeTruthy();
    expect(mocks.convertStructures).not.toHaveBeenCalled();
  });
});
