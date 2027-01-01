import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { IntroductionPage } from "@/features/introduction/IntroductionPage";

/**
 * part27 Phase 5 (r457) — the Introduction workspace rides the shared
 * WorkflowShell: this suite pins the shell mount (the boundary banner,
 * the four-section stage rail, the overviewExtra content that must
 * survive the migration) and the global-search stage-request plumbing
 * (the exact-section pair honored once, a non-stage id degrading to
 * the Overview, the nonce re-fire) — the r450 DockingPage pattern
 * carried to the ninth migrated workspace.
 *
 * Services are mocked at the network boundary only; the page
 * component, its state machine, the shell and the DOM are real. The
 * heavy sibling cards are stubbed at the module boundary exactly the
 * way the page's own suite stubs them (their lanes live in their own
 * suites) — the page's real StudioDatabaseSection stays live over the
 * mocked databaseApi.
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

beforeEach(() => {
  vi.clearAllMocks();
  databaseMocks.status.mockResolvedValue(DURABLE_STATUS);
  databaseMocks.jobHistory.mockResolvedValue([]);
});

describe("the Introduction shell mount (part27 Phase 5, r457)", () => {
  it("renders the boundary banner, the stage rail, and the overview content that survives the migration", () => {
    render(<IntroductionPage />);

    // the research-tools boundary banner rides the shell on every
    // stage (the workspace introduction's own honest limitation).
    // Scoped to the shell's boundary banner at r459: the registry
    // introduction's limitation line renders the same honest
    // statement on the Overview (the r459 exit-gate catch — the
    // five-line introduction finally renders).
    const boundary = document.querySelector("[data-workflow-boundary]");
    expect(boundary).not.toBeNull();
    expect(
      within(boundary as HTMLElement).getByText(
        /research tools, not clinical or regulatory software/i,
      ),
    ).toBeInTheDocument();
    expect(
      within(boundary as HTMLElement).getByText(
        /interpreted by a domain scientist before it informs any decision/i,
      ),
    ).toBeInTheDocument();

    // the stage rail: Overview + the four number-prefixed sections
    for (const label of [
      "Overview",
      "1 · The Ten Workspaces",
      "2 · Live Capability Census",
      "3 · Design Directions Evidence",
      "4 · The Studio Database",
    ]) {
      expect(
        screen.getByRole("button", { name: label }),
      ).toBeInTheDocument();
    }

    // the registry cards render the trued stage vocabulary (the
    // Overview's own card grid — the shell's Overview is this page's
    // "What PharmaML Studio Is")
    expect(
      screen.getByRole("heading", { name: "The Ten Workspaces" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Live Capability Census" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "The Studio Database" }),
    ).toBeInTheDocument();

    // the overviewExtra slot: the offline badge, the lead paragraph,
    // the three architecture cards, and the global demo-data entry
    // point (dropping real overview content was never an option)
    expect(
      screen.getByText(/Fully offline — your data never leaves this machine/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/An offline desktop workbench for computational pharmacy/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText("The scientific backend stays Python"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Sequential workflows, real jobs"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Local, durable, yours"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "demo data stub" }),
    ).toBeInTheDocument();
  });

  it("the database section rides its own stage — the system quartet with it", async () => {
    render(<IntroductionPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "4 · The Studio Database" }),
    );
    // the live database card (the real StudioDatabaseSection over the
    // mocked databaseApi) — the durable status line
    expect(
      await screen.findByText(/Durable — pharmaml\.sqlite3/),
    ).toBeInTheDocument();
    // the system quartet rides the same stage
    expect(
      screen.getByRole("region", { name: "preferences stub" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "job center stub" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "audit trail stub" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "diagnostics stub" }),
    ).toBeInTheDocument();
    // the workspaces directory does NOT render outside its stage
    expect(screen.queryByText("The ten workspaces")).not.toBeInTheDocument();
    await waitFor(() => expect(databaseMocks.status).toHaveBeenCalled());
  });
});

describe("the global-search stage-request plumbing (part27 Phase 5, r457)", () => {
  it("routes a known stage id to that exact stage and consumes the request once", async () => {
    const onConsumed = vi.fn();
    render(
      <IntroductionPage
        stageRequest={{ stageId: "census", nonce: 1 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    // the Live Capability Census stage is active: the nav button
    // carries aria-current and the census card renders (the stub at
    // this file's module boundary)
    expect(
      screen.getByRole("button", { name: "2 · Live Capability Census" }),
    ).toHaveAttribute("aria-current", "step");
    expect(
      screen.getByRole("region", { name: "capability census stub" }),
    ).toBeInTheDocument();
    expect(onConsumed).toHaveBeenCalledTimes(1);
  });

  it("degrades a non-stage id to the Overview — never a wrong-section jump", async () => {
    const onConsumed = vi.fn();
    render(
      <IntroductionPage
        stageRequest={{ stageId: "diagnostics", nonce: 2 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    // "diagnostics" is a SYSTEM-CARD vocabulary id (the diagnostics
    // stub's own lane, rendered inside the database stage), never a
    // stage id — a plausible confusion the registry guard must not
    // honor: the Overview stands
    expect(
      screen.getByRole("button", { name: "Overview" }),
    ).toHaveAttribute("aria-current", "step");
    await waitFor(() => expect(onConsumed).toHaveBeenCalledTimes(1));
  });

  it("a null request is a no-op (no consumption, overview stands)", () => {
    const onConsumed = vi.fn();
    render(
      <IntroductionPage stageRequest={null} onStageRequestConsumed={onConsumed} />,
    );
    expect(
      screen.getByRole("button", { name: "Overview" }),
    ).toHaveAttribute("aria-current", "step");
    expect(onConsumed).not.toHaveBeenCalled();
  });

  it("repeated requests to the same stage re-fire through the nonce", async () => {
    const onConsumed = vi.fn();
    const view = render(
      <IntroductionPage
        stageRequest={{ stageId: "database", nonce: 3 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    expect(
      screen.getByRole("button", { name: "4 · The Studio Database" }),
    ).toHaveAttribute("aria-current", "step");
    // the database stage's own live content renders (the durable
    // status line over the mocked databaseApi)
    expect(
      await screen.findByText(/Durable — pharmaml\.sqlite3/),
    ).toBeInTheDocument();
    // a second request with the same stage id but a new nonce re-routes
    // (the user navigated away in between; the pair re-consumes)
    view.rerender(
      <IntroductionPage
        stageRequest={{ stageId: "database", nonce: 4 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    expect(
      screen.getByRole("button", { name: "4 · The Studio Database" }),
    ).toHaveAttribute("aria-current", "step");
    expect(onConsumed).toHaveBeenCalledTimes(2);
  });
});
