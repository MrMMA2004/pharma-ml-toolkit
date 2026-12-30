import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mdMocks = vi.hoisted(() => ({
  importGromacsStudy: vi.fn(),
}));
vi.mock("@/services/md/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/md/client")>();
  return {
    ...actual,
    mdApi: {
      ...actual.mdApi,
      importGromacsStudy: mdMocks.importGromacsStudy,
    },
  };
});

const saveMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/artifacts/download", () => ({
  saveArtifact: saveMock,
}));

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: { readonly ariaLabel: string; readonly data: readonly unknown[] }) => (
    <div data-testid="plotly-figure" aria-label={props.ariaLabel}>
      {props.data.length} trace(s)
    </div>
  ),
}));

import { GromacsStudyImportPanel } from "@/features/md/GromacsStudyImportPanel";

const ARTIFACT = {
  artifact_id: "art-md-campaign",
  kind: "table",
  filename: "md-gromacs-study-summary.csv",
  content_type: "text/csv; charset=utf-8",
  size_bytes: 128,
  sha256: "a".repeat(64),
  created_at: "2026-12-30T12:00:00Z",
  meta: {},
  provenance: { workflow: "md" },
  download_url: "/api/v1/artifacts/art-md-campaign/download",
};

const RESULT = {
  study_name: "campaign",
  ligand_count: 2,
  file_count: 3,
  total_bytes: 240,
  point_count: 9,
  smooth_hbonds: true,
  metric_keys: ["ligand_rmsd", "hbnum_intermolecular"],
  ligands: [
    {
      name: "Ligand A",
      metric_keys: ["ligand_rmsd", "hbnum_intermolecular"],
      series: {
        ligand_rmsd: {
          time: [0, 1, 2],
          values: [0.1, 0.2, 0.3],
          source: "ligand_rmsd.xvg",
          label: "Ligand RMSD",
          stats: { mean: 0.2, std: 0.0816, cv: 0.408 },
        },
        hbnum_intermolecular: {
          time: [0, 1, 2],
          values: [1, 2, 1.666667],
          source: "hbnum_intermolecular.ndx",
          label: "Intermolecular H-bonds",
          stats: { mean: 1.55556, std: 0.416, cv: 0.267 },
        },
      },
      correlations: {
        labels: ["ligand_rmsd", "hbnum_intermolecular"],
        matrix: [[1, 0.5], [0.5, 1]],
      },
    },
    {
      name: "Ligand B",
      metric_keys: ["ligand_rmsd"],
      series: {
        ligand_rmsd: {
          time: [0, 1, 2],
          values: [0.3, 0.9, 1.5],
          source: "ligand_rmsd.xvg",
          label: "Ligand RMSD",
          stats: { mean: 0.9, std: 0.4899, cv: 0.544 },
        },
      },
      correlations: null,
    },
  ],
  warnings: ["Skipped unrecognised metric file notes.txt."],
  summary_csv_artifact: ARTIFACT,
  scientific_note: "Correlations are descriptive; ligand time axes are not interpolated.",
};

function directoryFile(name: string, relativePath: string): File {
  const file = new File(["# time value\n0 0.1\n1000 0.2\n"], name, {
    type: "text/plain",
  });
  Object.defineProperty(file, "webkitRelativePath", { value: relativePath });
  return file;
}

beforeEach(() => {
  vi.clearAllMocks();
  mdMocks.importGromacsStudy.mockResolvedValue(RESULT);
  saveMock.mockResolvedValue({
    saved: true,
    channel: "tauri-save-dialog",
    filename: ARTIFACT.filename,
    path: "C:\\Users\\runner\\Downloads\\md-gromacs-study-summary.csv",
    size_bytes: ARTIFACT.size_bytes,
    sha256: ARTIFACT.sha256,
    actual_sha256: ARTIFACT.sha256,
    digest_verified: true,
    read_back_verified: true,
    cancelled: false,
  });
});

describe("GromacsStudyImportPanel", () => {
  it("imports a selected folder, compares real metric series and saves the digest-verified summary", async () => {
    const user = userEvent.setup();
    render(<GromacsStudyImportPanel />);

    const validA = directoryFile(
      "ligand_rmsd.xvg",
      "campaign/Ligand A/ligand_rmsd.xvg",
    );
    const validB = directoryFile(
      "ligand_rmsd.xvg",
      "campaign/Ligand B/ligand_rmsd.xvg",
    );
    const unsupported = directoryFile(
      "notes.txt",
      "campaign/Ligand A/notes.txt",
    );
    const picker = screen.getByLabelText("Choose GROMACS campaign directory");
    fireEvent.change(picker, {
      target: { files: [validA, validB, unsupported] },
    });

    expect(screen.getByText(/2 supported file\(s\)/)).toBeInTheDocument();
    expect(screen.getByText(/1 unsupported\/non-metric file\(s\) ignored/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Import GROMACS study" }));
    await waitFor(() => {
      expect(mdMocks.importGromacsStudy).toHaveBeenCalledWith({
        files: [validA, validB],
        smoothHbonds: true,
      });
    });

    expect(await screen.findByText("Imported 2 ligand(s), 3 metric file(s) and 9 points.")).toBeInTheDocument();
<<<<<<< HEAD
    expect(screen.getAllByTestId("plotly-figure").length).toBeGreaterThan(0);
    expect(screen.getAllByTestId("plotly-figure")[0]).toHaveAttribute(
=======
    expect(screen.getByLabelText("ligand_rmsd comparison across GROMACS ligands")).toHaveAttribute(
>>>>>>> origin/feat/windows-md-gromacs-multiligand-import-2026-12-30
      "aria-label",
      "ligand_rmsd comparison across GROMACS ligands",
    );
    expect(screen.getByText("Import warnings")).toBeInTheDocument();
    expect(screen.getByText(/Skipped unrecognised metric file/)).toBeInTheDocument();

    const ligandSelect = screen.getByLabelText("Ligand");
    await user.selectOptions(ligandSelect, "Ligand B");
    expect(screen.getAllByText("0.9").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/needs at least two metric series/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Download global summary CSV" }));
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

  it("allows H-bond smoothing to be disabled and sends the selected value", async () => {
    const user = userEvent.setup();
    render(<GromacsStudyImportPanel />);
    const picker = screen.getByLabelText("Choose GROMACS campaign directory");
    const file = directoryFile(
      "hbnum_intermolecular.ndx",
      "campaign/Ligand A/hbnum_intermolecular.ndx",
    );
    fireEvent.change(picker, { target: { files: [file] } });
    await user.click(screen.getByLabelText("Apply the legacy 3-point H-bond smoothing"));
    await user.click(screen.getByRole("button", { name: "Import GROMACS study" }));
    await waitFor(() => {
      expect(mdMocks.importGromacsStudy).toHaveBeenCalledWith({
        files: [file],
        smoothHbonds: false,
      });
    });
  });

  it("blocks oversize files before a network request", () => {
    render(<GromacsStudyImportPanel />);
    const oversized = new File(
      [new Uint8Array(1024 * 1024 + 1)],
      "ligand_rmsd.xvg",
      { type: "text/plain" },
    );
    Object.defineProperty(oversized, "webkitRelativePath", {
      value: "campaign/Ligand A/ligand_rmsd.xvg",
    });
    fireEvent.change(screen.getByLabelText("Choose GROMACS campaign directory"), {
      target: { files: [oversized] },
    });
    expect(screen.getByRole("button", { name: "Import GROMACS study" })).toBeDisabled();
    expect(screen.getByText(/exceeds the 1 MiB per-file limit/)).toBeInTheDocument();
    expect(mdMocks.importGromacsStudy).not.toHaveBeenCalled();
  });

  it("shows a clear error if the browser did not provide directory-relative paths", () => {
    render(<GromacsStudyImportPanel />);
    const file = new File(["0 1\n1 2\n"], "ligand_rmsd.xvg");
    fireEvent.change(screen.getByLabelText("Choose GROMACS campaign directory"), {
      target: { files: [file] },
    });
    expect(screen.getByRole("button", { name: "Import GROMACS study" })).toBeDisabled();
    expect(screen.getByText(/select the directory itself/)).toBeInTheDocument();
  });
});
