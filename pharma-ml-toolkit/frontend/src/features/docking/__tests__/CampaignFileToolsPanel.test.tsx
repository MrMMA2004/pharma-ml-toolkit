import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const campaignMocks = vi.hoisted(() => ({ run: vi.fn() }));
const artifactMocks = vi.hoisted(() => ({ download: vi.fn() }));
const saveMocks = vi.hoisted(() => ({ saveDownloadedBlob: vi.fn() }));

vi.mock("@/services/docking/campaignFiles", () => ({
  campaignFilesApi: { run: campaignMocks.run },
}));
vi.mock("@/services/artifacts/client", () => ({
  artifactsApi: { download: artifactMocks.download },
}));
vi.mock("@/services/artifacts/download", () => ({
  saveDownloadedBlob: saveMocks.saveDownloadedBlob,
}));

import { CampaignFileToolsPanel } from "@/features/docking/CampaignFileToolsPanel";
import type { ArtifactView } from "@/services/artifacts/client";

const ARTIFACT: ArtifactView = {
  artifact_id: "art-zip",
  kind: "export-bundle",
  filename: "campaign-tools-delete_named.zip",
  content_type: "application/zip",
  size_bytes: 256,
  sha256: "b".repeat(64),
  created_at: "2026-12-31T00:00:00Z",
  meta: {},
  provenance: { workflow: "molecular-docking" },
  download_url: "/api/v1/artifacts/art-zip/download",
};

const PREVIEW = {
  operation: "collect" as const,
  action: "preview" as const,
  source_filename: "campaign.zip",
  source_bytes: 512,
  extracted_files: 3,
  summary: "2 matching file(s) ready to collect.",
  rows: [{ source: "ligand_a/r.dlg", destination: "collected/ligand_a.dlg" }],
  metrics: { matched_files: 2, truncated: false },
};
const EXECUTED = {
  operation: "delete_named" as const,
  action: "execute" as const,
  source_filename: "campaign.zip",
  source_bytes: 512,
  extracted_files: 3,
  summary: "2 file(s) deleted from the working copy.",
  rows: [],
  metrics: { matched_files: 2, filename: "r.gpf" },
  artifact: ARTIFACT,
};

beforeEach(() => {
  campaignMocks.run.mockReset();
  artifactMocks.download.mockReset();
  saveMocks.saveDownloadedBlob.mockReset();
  campaignMocks.run.mockResolvedValue(PREVIEW);
});

function uploadZip() {
  const file = new File(["zip bytes"], "campaign.zip", { type: "application/zip" });
  return userEvent.upload(screen.getByLabelText("Campaign ZIP archive"), file);
}

describe("CampaignFileToolsPanel", () => {
  it("previews an operation before creating any output archive", async () => {
    const user = userEvent.setup();
    render(<CampaignFileToolsPanel />);
    await user.upload(
      screen.getByLabelText("Campaign ZIP archive"),
      new File(["zip bytes"], "campaign.zip", { type: "application/zip" }),
    );
    await user.click(screen.getByRole("button", { name: "Preview operation" }));

    await waitFor(() => {
      expect(campaignMocks.run).toHaveBeenCalledWith(
        expect.objectContaining({
          operation: "collect",
          action: "preview",
          file: expect.objectContaining({ name: "campaign.zip" }),
          options: expect.objectContaining({
            filename: "r.dlg",
            rename_by_folder: true,
          }),
        }),
      );
    });
    expect(await screen.findByTestId("campaign-file-result")).toHaveTextContent("2 matching file(s)");
    expect(screen.getByText(/Preview only — no archive was changed/)).toBeInTheDocument();
  });

  it("requires an explicit confirmation before deleting and downloads the resulting ZIP", async () => {
    const user = userEvent.setup();
    campaignMocks.run.mockResolvedValueOnce(EXECUTED);
    const file = new File(["zip bytes"], "campaign.zip", { type: "application/zip" });
    render(<CampaignFileToolsPanel />);
    await user.upload(screen.getByLabelText("Campaign ZIP archive"), file);
    await user.selectOptions(screen.getByLabelText("Operation"), "delete_named");

    const execute = screen.getByRole("button", { name: "Apply to ZIP copy and build output" });
    expect(execute).toBeDisabled();
    const acknowledgement = screen.getByRole("checkbox");
    await user.click(acknowledgement);
    expect(execute).toBeEnabled();
    await user.click(execute);

    await waitFor(() => {
      expect(campaignMocks.run).toHaveBeenCalledWith(
        expect.objectContaining({
          operation: "delete_named",
          action: "execute",
          options: { filename: "r.gpf" },
        }),
      );
    });
    expect(await screen.findByRole("button", { name: "Download campaign-tools-delete_named.zip" })).toBeInTheDocument();
    expect(screen.getByText(/original ZIP and all files outside it remain untouched/i)).toBeInTheDocument();
  });

  it("also requires confirmation when distribution overwrites existing copies", async () => {
    const user = userEvent.setup();
    render(<CampaignFileToolsPanel />);
    await user.upload(
      screen.getByLabelText("Campaign ZIP archive"),
      new File(["zip bytes"], "campaign.zip", { type: "application/zip" }),
    );
    await user.selectOptions(screen.getByLabelText("Operation"), "distribute");
    await user.click(screen.getByLabelText("Overwrite existing copies inside the archive"));

    expect(screen.getByRole("button", { name: "Apply to ZIP copy and build output" })).toBeDisabled();
    expect(screen.getByText(/delete files or overwrite existing copies/i)).toBeInTheDocument();
  });
});
