import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderAtStage } from "./vizStageNav";
import { ApiError } from "@/services/api/client";
import type {
  ArtifactView,
  WorkflowSummaryRow,
} from "@/services/artifacts/client";

/**
 * R436 (part26 Phase 10 / R19) — the comparison-only cross-workflow
 * lane as a component-level user flow:
 *
 *   the rollup     — the stage-seven table renders every workflow's
 *                    owned rows with a Select toggle; the unowned row
 *                    (this page's own outputs) carries no toggle —
 *                    unowned artifacts are never classified as
 *                    cross-workflow;
 *   the pull       — selecting a workflow loads ITS OWN registry rows
 *                    through the same typed `artifactsApi.list` lane
 *                    with the `workflow` filter (the bounded pull);
 *   the refusal    — a comparison set spanning only ONE workflow is
 *                    refused with the explanation naming the
 *                    two-distinct-workflow-IDs requirement; no
 *                    comparison cards render;
 *   the comparison — two distinct workflows with one picked artifact
 *                    each compare: the source IDs, the run IDs (the
 *                    run_id, falling back to job_id), the kinds and
 *                    the compatibility verdict all render;
 *   the verdict    — same kind = format-compatible; different kinds
 *                    carry the explicit no-metric-comparability note
 *                    (honest, never a fabricated equivalence);
 *   the failure    — a workflow pull that fails surfaces verbatim and
 *                    deselects the workflow honestly.
 *
 * Services are mocked at the network boundary only; the component,
 * its comparison gate, and the DOM are the real ones.
 */

const artifactsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  view: vi.fn(),
  delete: vi.fn(),
  download: vi.fn(),
  workflowSummary: vi.fn(),
}));
vi.mock("@/services/artifacts/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/artifacts/client")>();
  // the REAL parseArtifactView rides the page under test; only the
  // network boundary is faked
  return {
    ...actual,
    artifactsApi: {
      ...actual.artifactsApi,
      list: artifactsMocks.list,
      view: artifactsMocks.view,
      delete: artifactsMocks.delete,
      download: artifactsMocks.download,
      workflowSummary: artifactsMocks.workflowSummary,
    },
  };
});

const vizMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  stat: vi.fn(),
  concentrationProfile: vi.fn(),
  doseAccumulation: vi.fn(),
  mdSeries: vi.fn(),
  exportTable: vi.fn(),
  report: vi.fn(),
}));
vi.mock("@/services/visualization/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/visualization/client")>();
  return {
    ...actual,
    vizApi: {
      ...actual.vizApi,
      catalog: vizMocks.catalog,
      stat: vizMocks.stat,
      concentrationProfile: vizMocks.concentrationProfile,
      doseAccumulation: vizMocks.doseAccumulation,
      mdSeries: vizMocks.mdSeries,
      exportTable: vizMocks.exportTable,
      report: vizMocks.report,
    },
  };
});

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: () => ({
    snapshot: null,
    cancel: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: vi.fn() },
}));

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

// the raw REST client — stubbed so no accidental fetch ever leaves
vi.mock("@/services/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/client")>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } };
});

const CATALOG = {
  families: [
    {
      family: "stat",
      kinds: ["histogram"],
      formats: ["PNG", "SVG"],
      backend: "matplotlib",
    },
  ],
  palette: [],
  export_formats: ["csv"],
  report_themes: ["auto"],
};

const artifact = (overrides: Partial<ArtifactView> = {}): ArtifactView => ({
  artifact_id: "art-0001",
  kind: "figure",
  filename: "solubility-histogram.png",
  content_type: "image/png",
  size_bytes: 2048,
  sha256: "a".repeat(64),
  created_at: "2026-11-25T09:00:00Z",
  meta: { engine: "matplotlib" },
  provenance: {},
  download_url: "/api/v1/artifacts/art-0001/download",
  ...overrides,
});

/** The ML workflow's owned rows (a ROC figure with a run_id + a table). */
const ML_ROWS: readonly ArtifactView[] = [
  artifact({
    artifact_id: "art-ml-1",
    kind: "figure",
    filename: "roc-curve.png",
    sha256: "c".repeat(64),
    provenance: { workflow: "ml", run_id: "run-ml-1" },
    meta: { family: "roc", units: "TPR vs FPR" },
  }),
];

/** The docking workflow's owned rows (a figure with a job_id + a table). */
const DOCK_ROWS: readonly ArtifactView[] = [
  artifact({
    artifact_id: "art-dock-1",
    kind: "figure",
    filename: "poses-vs-control.png",
    sha256: "d".repeat(64),
    provenance: { workflow: "docking", job_id: "job-dock-9" },
    meta: { family: "poses-vs-control", units: "kcal/mol" },
  }),
  artifact({
    artifact_id: "art-dock-2",
    kind: "table",
    filename: "docking-leaderboard.csv",
    content_type: "text/csv",
    sha256: "e".repeat(64),
    provenance: { workflow: "docking", job_id: "job-dock-9" },
    meta: {},
  }),
];

const SUMMARY: readonly WorkflowSummaryRow[] = [
  {
    workflow: "ml",
    count: 1,
    kinds: { figure: 1 },
    total_bytes: 2048,
    newest_created_at: "2026-11-25T09:00:00Z",
  },
  {
    workflow: "docking",
    count: 2,
    kinds: { figure: 1, table: 1 },
    total_bytes: 4096,
    newest_created_at: "2026-11-26T09:00:00Z",
  },
  {
    workflow: null,
    count: 0,
    kinds: {},
    total_bytes: 0,
    newest_created_at: null,
  },
];

describe("the comparison-only cross-workflow lane (R436 / part26 Phase 10 / R19)", () => {
  // part27 Phase 5 (r458) — the walkthrough shape: the cross-workflow
  // rollup rides the FOLDED compare stage (the r442 draft's stage-7
  // lane now shares stage 6 with the filter/compare pane — the walk
  // opens the folded stage exactly the way a user does).
  const renderAtCompareStage = () => renderAtStage("Compare");

  beforeEach(() => {
    artifactsMocks.list.mockReset();
    artifactsMocks.view.mockReset();
    artifactsMocks.delete.mockReset();
    artifactsMocks.download.mockReset();
    artifactsMocks.workflowSummary.mockReset();
    vizMocks.catalog.mockReset();
    // the mount pull serves the unowned registry (empty keeps stage 1
    // quiet); the per-workflow pulls answer by their filter below
    artifactsMocks.list.mockImplementation(async (filters?: { workflow?: string }) => {
      if (filters?.workflow === "ml") {
        return ML_ROWS;
      }
      if (filters?.workflow === "docking") {
        return DOCK_ROWS;
      }
      return [];
    });
    artifactsMocks.workflowSummary.mockResolvedValue(SUMMARY);
    vizMocks.catalog.mockResolvedValue(CATALOG);
  });

  it("renders the rollup with a Select toggle per workflow row — the unowned row carries none", async () => {
    await renderAtCompareStage();

    await screen.findByText("Cross-workflow comparison");
    expect(
      await screen.findByRole("button", {
        name: "select the ml workflow for comparison",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: "select the docking workflow for comparison",
      }),
    ).toBeInTheDocument();
    // the unowned row never becomes a cross-workflow candidate
    const unownedRow = screen.getByText("unowned (this page)").closest("tr");
    expect(unownedRow?.textContent).toContain("—");
    expect(unownedRow?.querySelector("button")).toBeNull();
  });

  it("selecting a workflow loads its own rows through the workflow filter", async () => {
    await renderAtCompareStage();

    await userEvent.click(
      await screen.findByRole("button", {
        name: "select the ml workflow for comparison",
      }),
    );
    await waitFor(() => {
      expect(artifactsMocks.list).toHaveBeenCalledWith({
        workflow: "ml",
        limit: 20,
      });
    });
    // the picker appears once the rows arrive
    expect(
      await screen.findByLabelText("the ml artifact to compare"),
    ).toBeInTheDocument();
  });

  it("refuses a one-workflow comparison with the two-distinct-workflows explanation", async () => {
    await renderAtCompareStage();

    await userEvent.click(
      await screen.findByRole("button", {
        name: "select the ml workflow for comparison",
      }),
    );
    const picker = await screen.findByLabelText("the ml artifact to compare");
    await userEvent.selectOptions(picker, "art-ml-1");
    await userEvent.click(
      screen.getByRole("button", { name: "Compare across workflows" }),
    );

    // the refusal rides an alert (the bridge banner may also be
    // present — the refusal is the one carrying the gate's wording)
    await waitFor(() => {
      const alerts = screen.getAllByRole("alert");
      expect(
        alerts.some((alert) =>
          alert.textContent?.includes("at least TWO distinct workflow IDs"),
        ),
      ).toBe(true);
    });
    // no comparison cards render for a refused set
    expect(screen.queryByText(/^The comparison — /)).toBeNull();
    expect(screen.queryByText("run-ml-1")).toBeNull();
  });

  it("compares two distinct workflows — source IDs, run IDs and the verdict render", async () => {
    await renderAtCompareStage();

    await userEvent.click(
      await screen.findByRole("button", {
        name: "select the ml workflow for comparison",
      }),
    );
    await userEvent.click(
      screen.getByRole("button", {
        name: "select the docking workflow for comparison",
      }),
    );
    await userEvent.selectOptions(
      await screen.findByLabelText("the ml artifact to compare"),
      "art-ml-1",
    );
    await userEvent.selectOptions(
      await screen.findByLabelText("the docking artifact to compare"),
      "art-dock-1",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Compare across workflows" }),
    );

    expect(
      await screen.findByText("The comparison — 2 artifacts across 2 workflows"),
    ).toBeInTheDocument();
    // the source IDs
    expect(screen.getByText("art-ml-1")).toBeInTheDocument();
    expect(screen.getByText("art-dock-1")).toBeInTheDocument();
    // the run IDs — run_id direct, job_id through the fallback
    expect(screen.getByText("run-ml-1")).toBeInTheDocument();
    expect(screen.getByText("job-dock-9")).toBeInTheDocument();
    // the verdict: same kind = format-compatible, honestly worded
    // (the line joins kind + family + units — match its parts)
    expect(
      screen.getByText(/same artifact kind \(figure\) — format-compatible/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/different figure families \(roc, poses-vs-control\)/),
    ).toBeInTheDocument();
  });

  it("carries the honest no-metric-comparability verdict across different kinds", async () => {
    await renderAtCompareStage();

    await userEvent.click(
      await screen.findByRole("button", {
        name: "select the ml workflow for comparison",
      }),
    );
    await userEvent.click(
      screen.getByRole("button", {
        name: "select the docking workflow for comparison",
      }),
    );
    await userEvent.selectOptions(
      await screen.findByLabelText("the ml artifact to compare"),
      "art-ml-1",
    );
    // the docking TABLE — a different artifact kind
    await userEvent.selectOptions(
      await screen.findByLabelText("the docking artifact to compare"),
      "art-dock-2",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Compare across workflows" }),
    );

    expect(
      await screen.findByText(/different artifact kinds \(figure, table\)/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/no metric comparability is implied/),
    ).toBeInTheDocument();
  });

  it("surfaces a workflow pull failure verbatim and deselects the workflow", async () => {
    artifactsMocks.list.mockImplementation(async (filters?: { workflow?: string }) => {
      if (filters?.workflow === "ml") {
        throw new ApiError(500, { detail: "registry read failed" });
      }
      return [];
    });
    await renderAtCompareStage();

    await userEvent.click(
      await screen.findByRole("button", {
        name: "select the ml workflow for comparison",
      }),
    );
    // the failure surfaces verbatim
    await waitFor(() => {
      const banners = screen.getAllByRole("alert");
      expect(
        banners.some((banner) =>
          banner.textContent?.includes("registry read failed"),
        ),
      ).toBe(true);
    });
    // and the workflow is deselected honestly — no picker, no pick
    expect(
      screen.queryByLabelText("the ml artifact to compare"),
    ).toBeNull();
  });
});
