import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { IntroductionPage } from "@/features/introduction/IntroductionPage";
import { renderAtStage } from "./introStageNav";
import { ApiError } from "@/services/api/client";
import type { ArtifactView } from "@/services/artifacts/client";

/**
 * part23 Stage D §6.1/§6.2/§6.4 — the Introduction page's width,
 * directory and live-surface lanes as a component-level flow:
 *
 *   §6.2 the width     — the main container is max-w-screen-2xl with
 *                        the fluid padding (px-4 sm:px-6 lg:px-8),
 *                        and the ten-workspace directory renders as
 *                        a responsive 1/2/3-column grid of compact
 *                        rows (never large duplicate cards — the
 *                        part11 §10.2 constraint), while the prose
 *                        lanes keep their readable max-w-3xl measure;
 *   §6.4 the directory — each of the ten workspaces carries its
 *                        one-line scientific purpose under the
 *                        lane-sequence summary;
 *   §6.1 the surfaces  — the studio database card keeps its honest
 *                        loading/error states, and a failed restore
 *                        keeps the typed artifact id (inputs are
 *                        preserved on failure, never silently reset).
 *
 * part27 Phase 5 (r457) — the page rides the shared WorkflowShell, so
 * only ONE section renders at a time: the directory lives behind its
 * "The Ten Workspaces" stage gate and the database card behind "The
 * Studio Database" — every lane below first opens the stage exactly
 * the way a user does (the introStageNav helper's number-prefixed
 * nav button; the r448 "select the registry row first then walk to
 * the annex" pattern, the honest user path post-migration).
 *
 * The heavy sibling cards (census, demo data, preferences, job
 * center, diagnostics) are stubbed at the module boundary — this file
 * tests the PAGE, their own lanes live beside them. Services are
 * mocked at the network boundary only.
 */

vi.mock("@/components/system/CapabilityCensusCard", () => ({
  CapabilityCensusCard: () => <section aria-label="capability census stub" />,
}));
vi.mock("@/components/demo/DemoDataSection", () => ({
  DemoDataSection: () => <section aria-label="demo data stub" />,
}));
vi.mock("@/components/system/DatabasePreferences", () => ({
  DatabasePreferences: () => <section aria-label="preferences stub" />,
}));
vi.mock("@/components/system/DiagnosticsCard", () => ({
  DiagnosticsCard: () => <section aria-label="diagnostics stub" />,
}));
vi.mock("@/components/system/JobCenterCard", () => ({
  JobCenterCard: () => <section aria-label="job center stub" />,
}));
// r426: the audit-trail browser joined the system area — its data
// source is stubbed like every sibling card's (the empty trail keeps
// the page's own error-banner lanes unambiguous)
vi.mock("@/components/system/AuditTrailCard", () => ({
  AuditTrailCard: () => <section aria-label="audit trail stub" />,
}));
vi.mock("@/features/introduction/DesignDirectionsCard", () => ({
  DesignDirectionsCard: () => <section aria-label="design directions stub" />,
}));

const databaseMocks = vi.hoisted(() => ({
  status: vi.fn(),
  jobHistory: vi.fn(),
  backup: vi.fn(),
  restore: vi.fn(),
}));
vi.mock("@/services/database/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/database/client")>();
  return {
    ...actual,
    databaseApi: {
      ...actual.databaseApi,
      status: databaseMocks.status,
      jobHistory: databaseMocks.jobHistory,
      backup: databaseMocks.backup,
      restore: databaseMocks.restore,
    },
  };
});

const artifactsMocks = vi.hoisted(() => ({ download: vi.fn() }));
vi.mock("@/services/artifacts/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/artifacts/client")>();
  return {
    ...actual,
    artifactsApi: {
      ...actual.artifactsApi,
      download: artifactsMocks.download, list: vi.fn(async () => []) },
  };
});

// the raw REST client — stubbed so no accidental fetch ever leaves
vi.mock("@/services/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/client")>();
  return { ...actual, ApiError: actual.ApiError, api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } };
});

const DURABLE_STATUS = {
  persistent: true,
  data_dir: "/app/pharmaml/data",
  database: "pharmaml.sqlite3",
  schema_version: 3,
  journal_mode: "wal",
  integrity: "ok",
  tables: {
    datasets: 4,
    trained_models: 2,
    generative_priors: 0,
    jobs: 7,
    artifacts: 12,
    user_preferences: 1,
  },
} as const;

const BACKUP_ARTIFACT: ArtifactView = {
  artifact_id: "art-backup-0001",
  kind: "database",
  filename: "pharmaml-backup.zip",
  content_type: "application/zip",
  size_bytes: 4096,
  sha256: "c".repeat(64),
  created_at: "2026-12-02T09:00:00Z",
  meta: {},
  provenance: {},
  download_url: "/api/v1/artifacts/art-backup-0001/download",
};

describe("part23 Stage D — the Introduction page's width, directory and live surfaces", () => {
  beforeEach(() => {
    databaseMocks.status.mockReset();
    databaseMocks.jobHistory.mockReset();
    databaseMocks.backup.mockReset();
    databaseMocks.restore.mockReset();
    artifactsMocks.download.mockReset();
    databaseMocks.status.mockResolvedValue(DURABLE_STATUS);
    databaseMocks.jobHistory.mockResolvedValue([]);
  });

  // §6.2 — the Mineral width and the responsive directory
  it("the main container is max-w-screen-2xl with the fluid padding", () => {
    // r457 — the shell mount: the WorkflowShell owns the container
    // (the same max-w-screen-2xl + fluid padding the page carried
    // pre-migration), and the Overview's prose lane keeps its
    // readable measure in the caller-owned overviewExtra
    const { container } = render(<IntroductionPage />);
    expect(container.firstChild).toHaveClass(
      "mx-auto",
      "max-w-screen-2xl",
      "sm:px-6",
      "lg:px-8",
    );
    expect(container.firstChild).not.toHaveClass("max-w-7xl");
    // the prose lane keeps its readable measure
    expect(container.querySelector(".max-w-3xl")).not.toBeNull();
  });

  it("the workspace directory is a responsive 1/2/3-column grid of ten entries", async () => {
    const { container } = await renderAtStage("The Ten Workspaces");
    const directory = container.querySelector("ol");
    expect(directory).not.toBeNull();
    expect(directory).toHaveClass(
      "grid",
      "grid-cols-1",
      "md:grid-cols-2",
      "xl:grid-cols-3",
    );
    // all ten registry entries render, numbered 1–10 (the part24
    // tenth appended after Visualization)
    const entries = directory?.querySelectorAll("li") ?? [];
    expect(entries).toHaveLength(10);
    expect(
      directory?.textContent?.includes("Molecular Dynamics Analysis"),
    ).toBe(true);
    expect(directory?.textContent?.includes("Bacteriology & AMR")).toBe(true);
  });

  // §6.4 — the one-line scientific purposes
  it("each workspace entry carries its one-line scientific purpose", async () => {
    await renderAtStage("The Ten Workspaces");
    // spot checks across the ten lanes (each lane's own line)
    expect(await screen.findByText(/Classical QSAR/)).toBeInTheDocument();
    expect(screen.getByText(/Neural-network QSAR/)).toBeInTheDocument();
    expect(screen.getByText(/De novo molecular design/)).toBeInTheDocument();
    expect(screen.getByText(/Pose prediction/)).toBeInTheDocument();
    expect(screen.getByText(/exposure metrics such as AUC and Cmax/)).toBeInTheDocument();
    expect(screen.getByText(/RMSD, RMSF, radius of gyration/)).toBeInTheDocument();
    expect(screen.getByText(/leakage-audited splits/)).toBeInTheDocument();
    expect(screen.getByText(/descriptive statistics, interactive HTML figures/)).toBeInTheDocument();
    expect(screen.getByText(/live system surfaces/)).toBeInTheDocument();
  });

  // §6.1 — the studio database card's honest states
  it("the database card surfaces the durable status and its table counts", async () => {
    await renderAtStage("The Studio Database");
    expect(
      await screen.findByText(/Durable — pharmaml\.sqlite3 in \/app\/pharmaml\/data/),
    ).toBeInTheDocument();
    expect(screen.getByText("Trained models")).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
  });

  it("a failing status fetch surfaces the error verbatim (never a silent blank)", async () => {
    databaseMocks.status.mockRejectedValueOnce(
      new ApiError(503, { detail: "database lane unavailable" }),
    );
    await renderAtStage("The Studio Database");
    const banner = await screen.findByRole("alert");
    expect(banner.textContent).toContain("database lane unavailable");
  });

  it("a failed restore keeps the typed artifact id (inputs preserved on failure)", async () => {
    databaseMocks.restore.mockRejectedValueOnce(
      new ApiError(409, { detail: "backup artifact not restorable" }),
    );
    await renderAtStage("The Studio Database");
    await screen.findByText(/Durable — pharmaml\.sqlite3/);

    const field = screen.getByLabelText("Artifact id to restore");
    await userEvent.type(field, "art-backup-0001");
    await userEvent.click(screen.getByRole("button", { name: "Restore…" }));
    // the confirm gate states the replace semantics before firing
    expect(
      screen.getByText(/Restoring replaces the session/),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Confirm replace" }));

    const banners = await screen.findAllByRole("alert");
    expect(
      banners.some((b) => b.textContent?.includes("backup artifact not restorable")),
    ).toBe(true);
    // §6.1 — the input survived the failure, never silently reset
    expect(screen.getByLabelText("Artifact id to restore")).toHaveValue(
      "art-backup-0001",
    );
    expect(databaseMocks.restore).toHaveBeenCalledWith("art-backup-0001");
  });

  it("a successful backup registers the artifact and prefills the restore id", async () => {
    databaseMocks.backup.mockResolvedValueOnce({ artifact: BACKUP_ARTIFACT });
    await renderAtStage("The Studio Database");
    await screen.findByText(/Durable — pharmaml\.sqlite3/);

    await userEvent.click(screen.getByRole("button", { name: "Create backup" }));
    // the registered backup line: the artifact id + the sha256 prefix
    expect(
      await screen.findByText(/art-backup-0001 · sha256/),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText("Artifact id to restore"),
    ).toHaveValue("art-backup-0001");
    expect(
      screen.getByRole("button", { name: /Download 4,096 B/ }),
    ).toBeInTheDocument();
  });
});
