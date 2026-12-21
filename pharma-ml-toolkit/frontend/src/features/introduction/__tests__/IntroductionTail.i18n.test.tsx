import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { gotoStage, renderAtStage } from "./introStageNav";
import { ApiError } from "@/services/api/client";
import type { ArtifactView } from "@/services/artifacts/client";
import type { JobHistoryRow } from "@/services/database/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r585 — the aria-label long tail, the thirty-rounds
 * firing r562-r591 continuing, wave 3, the Introduction tail lane) —
 * the page's studio database section rides its two chrome literals
 * through the ``systemLedger.studioDatabase`` sub-branch (the r582
 * auditTrail nested-append precedent for the cluster's growth; the
 * section binds the cluster's most-local member — the startup-recovery
 * notice rendered inside it already rides systemLedger):
 *
 *   * ``sectionAria`` — the section's own aria label
 *     ("Studio database");
 *   * ``restoreIdPlaceholder`` — the restore input's prose placeholder
 *     ("backup artifact id" — a noun-phrase hint naming what to type,
 *     never a value example).
 *
 * The English values are byte-identical to the page's pre-flight
 * literals; the Persian is a real translation whose sectionAria
 * matches the stage vocabulary's own Persian stage label
 * (پایگاه‌دادهٔ استودیو — the phrase the fa nav button carries).
 * Every VALUE stays machine — the database path/name/schema/journal/
 * integrity tokens, the table counts, the persisted job rows (the
 * operations, workspaces, states, timestamps), the backup artifact
 * id/size/sha256 — so only the two lane literals localize.
 *
 * HONEST SCOPE: the section's REMAINING prose (the status line, the
 * status table labels, the card titles, the buttons, the sr-only
 * restore label) is NOT this lane's — it stays page-local English
 * until its own lane lands, and this twin pins that state honestly
 * (the sr-only label renders identically in both locales) instead of
 * pretending it rode. Services are mocked at the network boundary
 * only; the page, the section, the StartupRecoveryNotice, and the DOM
 * are the real ones (the sibling cards are stubbed at the module
 * boundary — their own lanes live beside them).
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
  return {
    ...actual,
    ApiError: actual.ApiError,
    api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
  };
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

const PERSISTED_JOBS: readonly JobHistoryRow[] = [
  {
    job_id: "job-77",
    operation: "upload_dataset",
    workspace: "datasets",
    state: "COMPLETED",
    created_at: "2026-12-01T09:30:00Z",
    started_at: "2026-12-01T09:30:01Z",
    completed_at: "2026-12-01T09:30:09Z",
    progress: 1,
    error: null,
  },
  {
    job_id: "job-78",
    operation: "compute_descriptors",
    workspace: "datasets",
    state: "FAILED",
    created_at: "2026-12-01T10:00:00Z",
    started_at: "2026-12-01T10:00:01Z",
    completed_at: null,
    progress: 0.4,
    error: "engine offline",
  },
];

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

/** The restore input by its page-local sr-only label (a label this
 * lane does NOT ride — it stays identical in both locales). */
function restoreField(): HTMLInputElement {
  return screen.getByLabelText("Artifact id to restore");
}

describe("the r585 studio-database chrome lane under the live locale", () => {
  beforeEach(() => {
    databaseMocks.status.mockReset().mockResolvedValue(DURABLE_STATUS);
    databaseMocks.jobHistory.mockReset().mockResolvedValue(PERSISTED_JOBS);
    databaseMocks.backup.mockReset();
    databaseMocks.restore.mockReset();
    artifactsMocks.download.mockReset();
    window.localStorage.clear();
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
    getSettingsStore().reset();
    window.localStorage.clear();
  });

  it("renders the section aria and the restore placeholder from the dictionary with the machine values verbatim", async () => {
    await renderAtStage("The Studio Database");

    // the lane's two literals ride the dictionary (the frozen English
    // anchors — byte-identical to the pre-flight literals)
    expect(
      screen.getByRole("region", {
        name: en.systemLedger.studioDatabase.sectionAria,
      }),
    ).toBeInTheDocument();
    expect(restoreField()).toHaveAttribute(
      "placeholder",
      en.systemLedger.studioDatabase.restoreIdPlaceholder,
    );
    expect(en.systemLedger.studioDatabase.sectionAria).toBe("Studio database");
    expect(en.systemLedger.studioDatabase.restoreIdPlaceholder).toBe(
      "backup artifact id",
    );

    // every VALUE stays machine: the status line's own tokens, the
    // table counts, the persisted job rows (the operations, the state
    // chips, the timestamps — the table carries no id column)
    expect(
      await screen.findByText(
        /Durable — pharmaml\.sqlite3 in \/app\/pharmaml\/data \(schema v3, wal journal, integrity: ok\)\./,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("COMPLETED")).toBeInTheDocument();
    expect(screen.getByText("FAILED")).toBeInTheDocument();
    expect(screen.getByText("upload_dataset")).toBeInTheDocument();
    expect(screen.getByText("compute_descriptors")).toBeInTheDocument();
    expect(screen.getByText("2026-12-01T09:30:00Z")).toBeInTheDocument();
  });

  it("a successful backup registers the machine artifact and prefills the restore id", async () => {
    databaseMocks.backup.mockResolvedValueOnce({ artifact: BACKUP_ARTIFACT });
    await renderAtStage("The Studio Database");
    await screen.findByText(/Durable — pharmaml\.sqlite3/);

    await userEvent.click(
      screen.getByRole("button", { name: "Create backup" }),
    );
    // the registered backup line: the machine artifact id + the sha256
    // prefix (the 'c' digest's own first 16 characters)
    expect(
      await screen.findByText(/art-backup-0001 · sha256 c{16}…/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Download 4,096 B/ }),
    ).toBeInTheDocument();
    // the prefill rides the machine artifact id
    expect(restoreField()).toHaveValue("art-backup-0001");
    expect(databaseMocks.backup).toHaveBeenCalledTimes(1);
  });

  it("switches to Persian at runtime: the two lane literals follow, the machine payload and the page-local prose stay", async () => {
    await renderAtStage("The Studio Database");
    await screen.findByText(/Durable — pharmaml\.sqlite3/);

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the lane's two literals follow the live locale
    expect(
      screen.getByRole("region", {
        name: fa.systemLedger.studioDatabase.sectionAria,
      }),
    ).toBeInTheDocument();
    expect(restoreField()).toHaveAttribute(
      "placeholder",
      fa.systemLedger.studioDatabase.restoreIdPlaceholder,
    );
    // the English aria is gone
    expect(
      screen.queryByRole("region", {
        name: en.systemLedger.studioDatabase.sectionAria,
      }),
    ).not.toBeInTheDocument();

    // every VALUE stays machine under the Persian chrome
    expect(
      screen.getByText(
        /Durable — pharmaml\.sqlite3 in \/app\/pharmaml\/data \(schema v3, wal journal, integrity: ok\)\./,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("12")).toBeInTheDocument();
    expect(screen.getByText("COMPLETED")).toBeInTheDocument();
    expect(screen.getByText("upload_dataset")).toBeInTheDocument();
    // the page-local sr-only label stays English (not this lane's)
    expect(restoreField()).toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("renders the lane from the start in Persian: the stage nav and the section aria carry the same phrase", async () => {
    await renderAtStage();
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    await gotoStage(fa.stageVocabulary.introduction.database.label);

    // the Persian section aria is the same phrase the fa stage label
    // carries (the branch's own Persian register)
    expect(
      screen.getByRole("region", {
        name: fa.systemLedger.studioDatabase.sectionAria,
      }),
    ).toBeInTheDocument();
    expect(fa.systemLedger.studioDatabase.sectionAria).toBe(
      fa.stageVocabulary.introduction.database.label,
    );
    expect(restoreField()).toHaveAttribute(
      "placeholder",
      fa.systemLedger.studioDatabase.restoreIdPlaceholder,
    );
    // the machine values render under the Persian chrome
    expect(
      await screen.findByText(/Durable — pharmaml\.sqlite3/),
    ).toBeInTheDocument();
    expect(screen.getByText("COMPLETED")).toBeInTheDocument();
    // the English aria never rendered in this drive
    expect(
      screen.queryByRole("region", {
        name: en.systemLedger.studioDatabase.sectionAria,
      }),
    ).not.toBeInTheDocument();
  });

  it("a failed restore surfaces the machine error string and keeps the typed id", async () => {
    databaseMocks.restore.mockRejectedValueOnce(
      new ApiError(409, { detail: "backup artifact not restorable" }),
    );
    await renderAtStage("The Studio Database");
    await screen.findByText(/Durable — pharmaml\.sqlite3/);

    await userEvent.type(restoreField(), "art-backup-0001");
    await userEvent.click(screen.getByRole("button", { name: "Restore…" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Confirm replace" }),
    );
    const banners = await screen.findAllByRole("alert");
    expect(
      banners.some((b) =>
        b.textContent?.includes("backup artifact not restorable"),
      ),
    ).toBe(true);
    expect(restoreField()).toHaveValue("art-backup-0001");
    expect(databaseMocks.restore).toHaveBeenCalledWith("art-backup-0001");
  });
});

describe("the r585 dictionaries (the data guards)", () => {
  it("carries the identical two-key studioDatabase sub-branch in both locales", () => {
    expect(Object.keys(fa.systemLedger.studioDatabase).sort()).toEqual(
      Object.keys(en.systemLedger.studioDatabase).sort(),
    );
    expect(Object.keys(en.systemLedger.studioDatabase)).toHaveLength(2);
    // the frozen English anchors (the pre-flight literals verbatim)
    expect(en.systemLedger.studioDatabase.sectionAria).toBe("Studio database");
    expect(en.systemLedger.studioDatabase.restoreIdPlaceholder).toBe(
      "backup artifact id",
    );
  });

  it("keeps the Persian real Persian (both values carry Arabic-script)", () => {
    for (const key of Object.keys(fa.systemLedger.studioDatabase)) {
      expect(
        fa.systemLedger.studioDatabase[
          key as keyof typeof fa.systemLedger.studioDatabase
        ],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian anchor pinned literally (the section aria — the same
    // phrase the fa stage vocabulary's own label carries)
    expect(fa.systemLedger.studioDatabase.sectionAria).toBe(
      "پایگاه‌دادهٔ استودیو",
    );
  });
});
