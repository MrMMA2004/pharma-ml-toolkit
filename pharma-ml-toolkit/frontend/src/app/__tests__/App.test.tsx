import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { App } from "@/app/App";
import type { StartupInfo } from "@/services/api/startup";

/** Read a sibling source file — the width-guard's module-scope
 *  pattern (import.meta.url inside a vitest-collected test callback
 *  resolves through the vite runner's http URL, so the file-URL
 *  resolution must live at module scope, exactly the way
 *  stage_d_width_guard.test.tsx's readSource does). */
function readSource(specifier: string): string {
  return readFileSync(fileURLToPath(new URL(specifier, import.meta.url)), "utf8");
}

/**
 * part13 Phase 3 — the shell navigation lane.
 *
 * The App component's own contract is under test: the §10.1 workspace
 * rail renders the ten registry entries, Introduction is the first page,
 * clicking a nav entry mounts exactly that workspace's page, and the
 * active state follows aria-current. The nine workspace pages are
 * mocked as one-line stubs so this file tests the SHELL, not 5,000
 * lines of workspace internals (each page's own lane lives beside it).
 */

vi.mock("@/services/api/startup", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/startup")>();
  return { ...actual, initializeBackend: vi.fn() };
});

const idleStream = {
  status: { state: "idle", lastSequence: -1, attempts: 0, hello: null },
  onStateChange: () => () => undefined,
  // the toast lane's surface (the real EventStream exposes both)
  subscribe: () => () => undefined,
};
vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => idleStream,
}));

const systemResourcesMock = vi.hoisted(() => vi.fn());
vi.mock("@/services/system/client", () => ({
  // the INT-4 presets lane is unreachable in the test shell — the
  // panel renders its honest standalone-n_jobs state
  systemApi: {
    resources: () => systemResourcesMock(),
    presets: () => Promise.reject(new Error("unreachable")),
  },
}));

vi.mock("@/features/introduction/IntroductionPage", () => ({
  IntroductionPage: () => <div data-testid="page-introduction" />,
}));
vi.mock("@/features/datasets/DatasetsPage", () => ({
  DatasetsPage: () => <div data-testid="page-datasets" />,
}));
vi.mock("@/features/ml/MLPage", () => ({
  MLPage: () => <div data-testid="page-machine-learning" />,
}));
vi.mock("@/features/dl/DLPage", () => ({
  DLPage: () => <div data-testid="page-deep-learning" />,
}));
vi.mock("@/features/generative/GenerativePage", () => ({
  GenerativePage: () => <div data-testid="page-generative-ai" />,
}));
vi.mock("@/features/docking/DockingPage", () => ({
  DockingPage: () => <div data-testid="page-molecular-docking" />,
}));
vi.mock("@/features/pkpd/PKPDPage", () => ({
  PKPDPage: () => <div data-testid="page-pkpd" />,
}));
vi.mock("@/features/md/MDPage", () => ({
  MDPage: () => <div data-testid="page-molecular-dynamics" />,
}));
vi.mock("@/features/visualization/VisualizationPage", () => ({
  VisualizationPage: () => <div data-testid="page-visualization" />,
}));

const { initializeBackend } = await import("@/services/api/startup");
const READY_INFO: StartupInfo = {
  source: "dev-same-origin",
  version: "1.2.240",
  scientificCore: true,
};
vi.mocked(initializeBackend).mockResolvedValue(READY_INFO);

import type { ResourceSnapshot } from "@/services/system/types";

systemResourcesMock.mockResolvedValue({
  source: "psutil",
  backend: { name: "pharmaml", version: "1.2.240" },
  system: {
    cpu_count: 8,
    cpu_percent: 23.5,
    loadavg: [1.1, 0.8, 0.6],
    cpu_temperature: {
      available: false,
      celsius: null,
      label: null,
      reason: "no CPU sensor exposed by this provider",
      provider: "psutil",
      sensor_label: null,
      error_code: "sensor-table-empty",
      last_updated: null,
      stale: false,
    },
    memory: {
      total: 16_000_000_000,
      available: 6_200_000_000,
      used: 9_800_000_000,
      percent: 61.2,
    },
    swap: {
      total: 4_000_000_000,
      used: 500_000_000,
      free: 3_500_000_000,
      percent: 12.5,
    },
    disk: {
      path: "/app/pharma-ml-toolkit",
      total: 50_000_000_000,
      used: 28_000_000_000,
      free: 22_000_000_000,
    },
    notes: [],
  },
  process: {
    pid: 12345,
    cpu_percent: 4.2,
    memory_rss_bytes: 250_000_000,
    num_threads: 18,
  },
  jobs: {
    active: 2,
    by_state: {
      QUEUED: 1,
      RUNNING: 1,
      CANCELLATION_REQUESTED: 0,
      CANCELLED: 0,
      COMPLETED: 0,
      FAILED: 0,
    },
  },
  gpu: { available: false, note: "GPU monitoring is deliberately absent" },
} satisfies ResourceSnapshot);

describe("the application shell (§10)", () => {
  it("renders Introduction first with the ten-entry nav (§10.1 order + the part24 tenth)", async () => {
    render(<App />);

    await screen.findByTestId("page-introduction");
    const nav = screen.getByRole("navigation", { name: "Workspaces" });
    const entries = nav.querySelectorAll("button");
    expect(entries).toHaveLength(10);
    // part26 R03: bacteriology-amr sits immediately before Visualization
    expect(nav.className).toMatch(/\blg:w-60\b/);
    expect((nav.firstElementChild as HTMLElement).className).toMatch(/\blg:flex-col\b/);
    expect(screen.getByRole("main").className).toMatch(/\bmin-w-0\b/);
    expect([...entries].map((b) => b.textContent)).toEqual([
      "Introduction",
      "Datasets",
      "Machine Learning",
      "Deep Learning",
      "Generative AI",
      "Molecular Docking",
      "PK/PD",
      "Molecular Dynamics Analysis",
      "Bacteriology & AMR",
      "Visualization",
    ]);
    expect(screen.getByRole("button", { name: "Introduction" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("switches the mounted page on a nav click — one page at a time", async () => {
    render(<App />);
    await screen.findByTestId("page-introduction");

    await userEvent.click(screen.getByRole("button", { name: "Datasets" }));
    expect(await screen.findByTestId("page-datasets")).toBeInTheDocument();
    expect(screen.queryByTestId("page-introduction")).not.toBeInTheDocument();
    // the active state followed the selection
    expect(screen.getByRole("button", { name: "Datasets" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("button", { name: "Introduction" })).not.toHaveAttribute(
      "aria-current",
    );

    // and back — navigation is lossless in both directions
    await userEvent.click(screen.getByRole("button", { name: "Introduction" }));
    expect(await screen.findByTestId("page-introduction")).toBeInTheDocument();
    expect(screen.queryByTestId("page-datasets")).not.toBeInTheDocument();
  });

  it("reaches the last workspace in the responsive navigation (Visualization) through click", async () => {
    render(<App />);
    await screen.findByTestId("page-introduction");

    // the responsive rail preserves the final workspace destination
    const visualization = screen.getByRole("button", { name: "Visualization" });
    await userEvent.click(visualization);
    expect(await screen.findByTestId("page-visualization")).toBeInTheDocument();
  });

  it("keeps every workspace page in a lazy chunk outside the shell's static imports", () => {
    const appSource = readSource("../App.tsx");
    expect(appSource).not.toMatch(/from "@\/features\//);
    expect(appSource).toContain("<Suspense fallback={<WorkspaceLoading />}>");

    const pagesSource = readSource("../workspacePages.ts");
    const pageExports = [
      "IntroductionPage",
      "DatasetsPage",
      "MLPage",
      "DLPage",
      "GenerativePage",
      "DockingPage",
      "PKPDPage",
      "MDPage",
      "VisualizationPage",
      "BacteriologyPage",
    ];
    for (const name of pageExports) {
      expect(pagesSource).toContain(`export const ${name} = lazy(() =>`);
    }
    expect(pagesSource.match(/import\("@\/features\//g) ?? []).toHaveLength(10);
  });

  it("carries the part16 §10 settings entry in the header (every workspace's reach)", async () => {
    render(<App />);
    await screen.findByTestId("page-introduction");

    // the entry is present outside the workspace nav (the header lane)
    const entry = screen.getByRole("button", { name: "Settings" });
    expect(entry).toHaveAttribute("aria-haspopup", "dialog");
    expect(screen.queryByRole("navigation", { name: "Workspaces" })).not.toContain(entry);

    await userEvent.click(entry);
    expect(screen.getByRole("dialog", { name: "Application settings" })).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("carries the floating performance-monitoring entry in the header (every workspace's reach)", async () => {
    render(<App />);
    await screen.findByTestId("page-introduction");

    // the entry rides the header next to the settings gear, never the nav
    const entry = screen.getByRole("button", { name: "Performance Monitoring" });
    const nav = screen.getByRole("navigation", { name: "Workspaces" });
    expect(nav).not.toContainElement(entry);
    expect(entry).toHaveAttribute("aria-expanded", "true");

    // visible by the §10 default preference -> the floating panel mounts
    const panel = screen.getByRole("complementary", { name: "Performance Monitoring" });
    expect(nav).not.toContainElement(panel);
    // the compact summary carries the live snapshot values (the first
    // poll resolves async — findBy waits for it, never a race)
    await screen.findByText("CPU 23.5%");
    await screen.findByText("Jobs 2");

    // the entry closes it through the persisted preference
    await userEvent.click(entry);
    expect(
      screen.queryByRole("complementary", { name: "Performance Monitoring" }),
    ).not.toBeInTheDocument();
    expect(entry).toHaveAttribute("aria-expanded", "false");
  });
});

describe("the global-search exact-section routing coverage (part27 Phase 5, r458)", () => {
  it("the App routing condition covers every shell-migrated workspace — never a silently-dropped pair", () => {
    // r457's own catch, pinned so it can never fork again: the r455
    // and r456 migrations mounted MD + Datasets and wired their page
    // props, but this routing condition was never extended with their
    // ids — a search hit on an MD or Datasets stage switched the
    // workspace while the exact-section pair silently dropped (the
    // else branch nulled it). The vitest boundary is source-text (the
    // routing lane lives inside a useCallback the component tests
    // mock away), so this source pin is the honest guard: the
    // condition must carry exactly the TEN shell-migrated ids — r458
    // (Visualization, the last workspace) closes the set: every
    // workspace is shell-mounted and pair-routed now.
    const source = readSource("../App.tsx");
    for (const id of [
      "pkpd",
      "machine-learning",
      "bacteriology-amr",
      "deep-learning",
      "generative-ai",
      "molecular-docking",
      "molecular-dynamics",
      "datasets",
      "introduction",
      "visualization",
    ]) {
      expect(
        source.includes(`id === "${id}"`),
        `the exact-section routing condition must include ${id}`,
      ).toBe(true);
    }
  });
});
