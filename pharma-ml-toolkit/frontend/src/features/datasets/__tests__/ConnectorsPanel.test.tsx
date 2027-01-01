import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ConnectorsPanel } from "@/features/datasets/ConnectorsPanel";
import { ApiError, api } from "@/services/api/client";
import { en, fmtN } from "@/services/i18n";

/**
 * part35 Phase 4 queue item 8 — the connector panel contract: the
 * multipart body sent to the PubChem import route, the mapped preview
 * and cached-artifact summary, the optional dataset registration, and
 * the route's typed refusals shown verbatim.
 */

const saveArtifact = vi.fn();

vi.mock("@/services/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/client")>();
  return { ...actual, api: { ...actual.api, postForm: vi.fn() } };
});

vi.mock("@/services/artifacts/download", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/artifacts/download")>();
  return { ...actual, saveArtifact: (...args: unknown[]) => saveArtifact(...args) };
});

const DATASET = {
  dataset_id: "ds-pubchem",
  name: "pubchem (pubchem)",
  source_filename: "pubchem-pubchem-mapped.csv",
  size_bytes: 512,
  shape: [3, 3],
  columns: ["smiles", "pubchem_cid", "molecular_weight"],
  target: "molecular_weight",
  task: "regression",
  n_features: 1,
  feature_names: ["pubchem_cid"],
  classes: null,
  class_counts: null,
  dropped_columns: ["smiles"],
  categorical_columns: [],
  summary: {},
  created_at: "2026-12-31T00:00:00Z",
};

const ANSWER = {
  connector: "pubchem-csv",
  source_filename: "pubchem.csv",
  rows_in: 4,
  rows_out: 3,
  rows_dropped_missing_smiles: 1,
  columns: ["smiles", "pubchem_cid", "name"],
  mapping: { smiles: "SMILES", pubchem_cid: "CID", name: "IUPACName" },
  preview: [{ smiles: "CCO", pubchem_cid: 702, name: "ethanol" }],
  artifact: {
    artifact_id: "art-pubchem",
    filename: "pubchem-pubchem-mapped.csv",
    content_type: "text/csv",
    size_bytes: 120,
    sha256: "a".repeat(64),
    download_url: "/api/v1/artifacts/art-pubchem/download",
  },
  dataset: DATASET,
  target: "molecular_weight",
  note: "mapped table cached as an artifact and registered as a dataset",
  engine: "pharmaml.connectors",
};

function pickFile() {
  const input = screen.getByLabelText(
    en.datasetsConnectors.fileLabel,
  ) as HTMLInputElement;
  const file = new File(["SMILES,CID\nCCO,702\n"], "pubchem.csv", {
    type: "text/csv",
  });
  fireEvent.change(input, { target: { files: [file] } });
  return file;
}

describe("ConnectorsPanel (part35 Phase 4 item 8)", () => {
  beforeEach(() => {
    vi.mocked(api.postForm).mockReset();
    saveArtifact.mockReset();
  });

  it("sends the multipart body and renders the mapped preview and dataset", async () => {
    vi.mocked(api.postForm).mockResolvedValue(ANSWER);
    const onImported = vi.fn();
    render(<ConnectorsPanel onImported={onImported} />);
    pickFile();
    fireEvent.click(
      screen.getByRole("button", { name: en.datasetsConnectors.importButton }),
    );
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe(
        fmtN(en.datasetsConnectors.summaryTemplate, ["4", "3", "1"]),
      );
    });
    expect(api.postForm).toHaveBeenCalledTimes(1);
    const firstCall = vi.mocked(api.postForm).mock.calls[0];
    if (firstCall === undefined) throw new Error("postForm was not called");
    const [path, form] = firstCall;
    expect(path).toBe("/api/v1/connectors/pubchem/import");
    expect(form).toBeInstanceOf(FormData);
    const sent = form as unknown as FormData;
    expect((sent.get("file") as File).name).toBe("pubchem.csv");
    expect(sent.get("smiles_column")).toBe("SMILES");
    expect(sent.get("cid_column")).toBe("CID");
    expect(sent.get("target")).toBe("");
    expect(screen.getByText("ethanol")).toBeTruthy();
    expect(screen.getByText(/ds-pubchem/)).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", {
        name: en.datasetsConnectors.selectDatasetButton,
      }),
    );
    expect(onImported).toHaveBeenCalledWith("ds-pubchem");
  });

  it("shows the cache-only note and downloads the cached artifact", async () => {
    vi.mocked(api.postForm).mockResolvedValue({
      ...ANSWER,
      dataset: null,
      target: null,
      note: "mapped table cached as an artifact; no dataset registered",
    });
    saveArtifact.mockResolvedValue({
      saved: true,
      channel: "browser-anchor",
      filename: "pubchem-pubchem-mapped.csv",
      path: null,
      cancelled: false,
      read_back_verified: null,
    });
    render(<ConnectorsPanel />);
    pickFile();
    fireEvent.click(
      screen.getByRole("button", { name: en.datasetsConnectors.importButton }),
    );
    await screen.findByText(en.datasetsConnectors.noDatasetNote);
    fireEvent.click(
      screen.getByRole("button", {
        name: en.datasetsConnectors.downloadButton,
      }),
    );
    await waitFor(() => {
      expect(saveArtifact).toHaveBeenCalledWith({
        artifact_id: "art-pubchem",
        filename: "pubchem-pubchem-mapped.csv",
        sha256: "a".repeat(64),
      });
    });
  });

  it("surfaces the engine's typed validation error verbatim", async () => {
    vi.mocked(api.postForm).mockRejectedValue(
      new ApiError(422, "the PubChem frame has no SMILES column"),
    );
    render(<ConnectorsPanel />);
    pickFile();
    fireEvent.click(
      screen.getByRole("button", { name: en.datasetsConnectors.importButton }),
    );
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("API 422");
    expect(alert.textContent).toContain("no SMILES column");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("disables the import button until a file is chosen", () => {
    render(<ConnectorsPanel />);
    const button = screen.getByRole("button", {
      name: en.datasetsConnectors.importButton,
    }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
  });
  it("clears a previous import result when a new file is chosen", async () => {
    vi.mocked(api.postForm).mockResolvedValue(ANSWER);
    render(<ConnectorsPanel />);
    pickFile();
    fireEvent.click(
      screen.getByRole("button", { name: en.datasetsConnectors.importButton }),
    );
    const summary = fmtN(en.datasetsConnectors.summaryTemplate, ["4", "3", "1"]);
    await screen.findByText(summary);
    pickFile();
    expect(screen.queryByText(summary)).toBeNull();
  });

  it("imports a ChEMBL CSV through the chembl route with its own mapping defaults", async () => {
    vi.mocked(api.postForm).mockResolvedValue({
      ...ANSWER,
      connector: "chembl-csv",
      columns: ["smiles", "chembl_id", "name"],
      mapping: {
        smiles: "canonical_smiles",
        chembl_id: "molecule_chembl_id",
        name: "pref_name",
      },
    });
    render(<ConnectorsPanel />);
    fireEvent.change(screen.getByLabelText(en.datasetsConnectors.sourceLabel), {
      target: { value: "chembl" },
    });
    expect(
      screen.getByLabelText(en.datasetsConnectors.chemblIdColumnLabel),
    ).toBeTruthy();
    pickFile();
    fireEvent.click(
      screen.getByRole("button", { name: en.datasetsConnectors.importButton }),
    );
    const summary = fmtN(en.datasetsConnectors.summaryTemplate, ["4", "3", "1"]);
    await screen.findByText(summary);
    const call = vi.mocked(api.postForm).mock.calls[0];
    if (call === undefined) throw new Error("postForm was not called");
    const [path, form] = call;
    expect(path).toBe("/api/v1/connectors/chembl/import");
    const sent = form as unknown as FormData;
    expect(sent.get("smiles_column")).toBe("canonical_smiles");
    expect(sent.get("chembl_id_column")).toBe("molecule_chembl_id");
    expect(sent.get("cid_column")).toBeNull();
  });

});
