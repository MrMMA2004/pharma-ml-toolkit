import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { VinaFolderScanPanel } from "@/components/docking/VinaFolderScanPanel";

const scanMock = vi.hoisted(() => ({
  pick: vi.fn(),
}));
const exportMock = vi.hoisted(() => vi.fn());
const saveMock = vi.hoisted(() => vi.fn());

vi.mock("@/services/docking/vinaFolderScan", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/docking/vinaFolderScan")>();
  return { ...actual, pickVinaFolderLogs: scanMock.pick };
});
vi.mock("@/services/docking/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/docking/client")>();
  return {
    ...actual,
    dockingApi: { ...actual.dockingApi, exportTable: exportMock },
  };
});
vi.mock("@/services/artifacts/download", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/artifacts/download")>();
  return { ...actual, saveArtifact: saveMock };
});

const scan = {
  selected: true,
  rootLabel: "results",
  scannedEntries: 5,
  logCount: 3,
  skippedLinks: 1,
  totalBytes: 4096,
  files: [
    {
      relativePath: "run-a/weak.log",
      byteLength: 120,
      content: "weak log text",
    },
    {
      relativePath: "run-b/crashed.log",
      byteLength: 80,
      content: "crashed log text",
    },
    {
      relativePath: "run-c/best.log",
      byteLength: 130,
      content: "best log text",
    },
  ],
};
const artifact = {
  artifact_id: "art-vina-scan",
  filename: "vina-folder-scan.csv",
  sha256: "a".repeat(64),
};

beforeEach(() => {
  scanMock.pick.mockReset();
  exportMock.mockReset();
  saveMock.mockReset();
  scanMock.pick.mockResolvedValue(scan);
  exportMock.mockResolvedValue(artifact);
  saveMock.mockResolvedValue({
    saved: true,
    cancelled: false,
    filename: "vina-folder-scan.csv",
    size_bytes: 2048,
  });
});

describe("VinaFolderScanPanel", () => {
  it("ranks scored logs, keeps crashed runs, and loads an individual log in the parser", async () => {
    const user = userEvent.setup();
    const onSelectLog = vi.fn();
    scanMock.pick.mockResolvedValue({
      ...scan,
      files: [
        {
          relativePath: "run-a/weak.log",
          byteLength: 120,
          content: [
            "mode | affinity | dist from best mode",
            "-----+------------+----------+----------",
            "    1       -7.2          0          0",
          ].join("\n"),
        },
        {
          relativePath: "run-b/crashed.log",
          byteLength: 80,
          content: "Vina interrupted before scoring.",
        },
        {
          relativePath: "run-c/best.log",
          byteLength: 130,
          content: [
            "mode | affinity | dist from best mode",
            "-----+------------+----------+----------",
            "    1       -8.35          0          0",
          ].join("\n"),
        },
      ],
    });

    render(<VinaFolderScanPanel onSelectLog={onSelectLog} />);
    await user.click(screen.getByRole("button", { name: "Choose folder and scan recursively" }));

    expect(await screen.findByText("-8.35")).toBeInTheDocument();
    expect(screen.getByText("crashed")).toBeInTheDocument();
    expect(screen.getByText("Unscored")).toBeInTheDocument();
    expect(screen.getByText(/1 unscored log\(s\) are retained at the bottom/)).toBeInTheDocument();

    const parserButtons = screen.getAllByRole("button", { name: "Load in parser" });
    await user.click(parserButtons[parserButtons.length - 1]!);
    expect(onSelectLog).toHaveBeenCalledWith(expect.stringContaining("-8.35"));
  });

  it("exports ranked summaries through the registered artifact and digest-verified save path", async () => {
    const user = userEvent.setup();
    const onSelectLog = vi.fn();
    scanMock.pick.mockResolvedValue({
      ...scan,
      files: [{
        relativePath: "ligand.log",
        byteLength: 64,
        content: [
          "mode | affinity | dist from best mode",
          "-----+------------+----------+----------",
          "    1       -8.1          0          0",
        ].join("\n"),
      }],
    });
    render(<VinaFolderScanPanel onSelectLog={onSelectLog} />);
    await user.click(screen.getByRole("button", { name: "Choose folder and scan recursively" }));
    await user.click(await screen.findByRole("button", { name: "Export ranked CSV" }));

    await waitFor(() => expect(exportMock).toHaveBeenCalledWith({
      rows: [{ ligand: "ligand", log: "ligand.log", best_affinity: -8.1, n_poses: 1 }],
      format: "csv",
      filename: "vina-folder-scan.csv",
      workflow: "docking",
    }));
    expect(saveMock).toHaveBeenCalledWith({
      artifact_id: "art-vina-scan",
      filename: "vina-folder-scan.csv",
      sha256: "a".repeat(64),
    });
    expect(await screen.findByText(/Saved vina-folder-scan\\.csv/)).toBeInTheDocument();
  });

  it("keeps the folder scan usable when the user cancels the native picker", async () => {
    const user = userEvent.setup();
    scanMock.pick.mockResolvedValue({
      selected: false,
      rootLabel: null,
      scannedEntries: 0,
      logCount: 0,
      skippedLinks: 0,
      totalBytes: 0,
      files: [],
    });
    render(<VinaFolderScanPanel onSelectLog={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Choose folder and scan recursively" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Export ranked CSV" })).not.toBeInTheDocument();
  });
});
