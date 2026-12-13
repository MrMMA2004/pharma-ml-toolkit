import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./vizStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type {
  ArtifactView,
  WorkflowSummaryRow,
} from "@/services/artifacts/client";
import type { StatResponse } from "@/services/visualization/client";
import { en, fa, fmt, fmtN } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r560 — the Compare stage lane, the Visualization
 * page-body's second lane, the thirty-rounds firing continuing) — the
 * folded stage's own chrome rides the live locale through the
 * ``vizCompare`` branch: the Filter & compare card's title and
 * description, the kind-filter chips (the "all" chip with its count,
 * the per-kind chip template, the refresh button), the compare pair's
 * latest/previous header template with the four record-field row
 * labels and the digest-verified download button, the two honest
 * empty states, and the Cross-workflow card (title and description,
 * the empty state, the sr-only caption, the six table headers, the
 * unowned row template over the machine ownership token, the
 * select/deselect pair with the aria template and the two button
 * labels, the comparison-set heading with the two-slot gate note, the
 * per-workflow picker with its busy and no-rows notes, its label and
 * aria template, the empty option and the filename/kind option
 * template, the compare button, the build-a-set empty state, and the
 * comparison view's two-slot heading and record-caption templates with
 * the nine field row labels and the not-stated fallback) — while every
 * VALUE stays machine: the registry's own artifact kinds (figure,
 * table), the producing workflow ids (ml, docking, md) and their owned
 * row values (filenames, run_id/job_id references, families, units,
 * sha256 prefixes, KiB, timestamps), the ownership token (unowned)
 * and the request keys (unowned, workflow, limit), the handler-
 * composed refusal and compatibility-verdict prose, and the backend's
 * own route paths — so only the chrome localizes.
 *
 * PROVENANCE (the honest split of r560): the dictionary branch
 * (``vizCompare``) and the page ride were staged by this same
 * concurrent authoring session (batch C, wave 3, lane 2); this twin
 * is the lane's verification layer. The English values are
 * byte-identical to the stage's pre-flight literals (the JSX
 * `&apos;`/`&quot;` entities normalized to the rendered characters —
 * the frozen anchors below); the Persian is a real translation under
 * the flight-1 rules (machine tokens stay Latin inside the Persian
 * prose). Services are mocked at the network boundary only; the page,
 * its state machines, the stage-gated render, and the DOM are the
 * real ones.
 */

vi.mock("@/components/demo/DemoDataSection", () => ({
  DemoDataSection: () => <section aria-label="demo data stub" />,
}));

const datasetsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  view: vi.fn(),
  column: vi.fn(),
}));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: {
    list: datasetsMocks.list,
    view: datasetsMocks.view,
    column: datasetsMocks.column,
  },
}));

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
  interactive: vi.fn(),
  exportTable: vi.fn(),
  report: vi.fn(),
  concentrationProfile: vi.fn(),
  doseAccumulation: vi.fn(),
  mdSeries: vi.fn(),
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
      interactive: vizMocks.interactive,
      exportTable: vizMocks.exportTable,
      report: vizMocks.report,
      concentrationProfile: vizMocks.concentrationProfile,
      doseAccumulation: vizMocks.doseAccumulation,
      mdSeries: vizMocks.mdSeries,
    },
  };
});

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: () => ({ snapshot: null, cancel: vi.fn(), refresh: vi.fn() }),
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
  return {
    ...actual,
    api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
  };
});

const CATALOG = {
  families: [
    {
      family: "stat",
      kinds: ["box", "histogram", "ecdf", "regression"],
      formats: ["PNG", "SVG"],
      backend: "matplotlib",
    },
  ],
  palette: [],
  export_formats: ["csv"],
  report_themes: ["auto", "light"],
};

function artifact(overrides: Partial<ArtifactView> = {}): ArtifactView {
  return {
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
  };
}

/** This page's own unowned outputs — the registry the filter narrows. */
const UNOWNED_ROWS: readonly ArtifactView[] = [
  artifact({ artifact_id: "viz-fig-1", filename: "solubility-histogram.png" }),
  artifact({
    artifact_id: "viz-fig-2",
    filename: "solubility-ecdf.png",
    sha256: "b".repeat(64),
  }),
  artifact({
    artifact_id: "viz-tab-1",
    kind: "table",
    filename: "values-table.csv",
    content_type: "text/csv",
    sha256: "c".repeat(64),
  }),
];

/** The ML workflow's owned row (a ROC figure carrying a run_id). */
const ML_ROWS: readonly ArtifactView[] = [
  artifact({
    artifact_id: "art-ml-1",
    filename: "roc-curve.png",
    sha256: "c".repeat(64),
    provenance: { workflow: "ml", run_id: "run-ml-1" },
    meta: { family: "roc", units: "TPR vs FPR" },
  }),
];

/** The docking workflow's owned row (a figure carrying a job_id; its
 *  units are honestly not stated). */
const DOCK_ROWS: readonly ArtifactView[] = [
  artifact({
    artifact_id: "art-dock-1",
    filename: "poses-vs-control.png",
    sha256: "d".repeat(64),
    provenance: { workflow: "docking", job_id: "job-dock-9" },
    meta: { family: "poses-vs-control" },
  }),
];

/** The rollup the backend's workflow-summary lane serves (the unowned
 *  row carries no toggle — unowned is never cross-workflow). */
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
    workflow: "md",
    count: 1,
    kinds: { table: 1 },
    total_bytes: 1024,
    newest_created_at: "2026-11-27T09:00:00Z",
  },
  {
    workflow: null,
    count: 0,
    kinds: {},
    total_bytes: 0,
    newest_created_at: null,
  },
];

/** The two stat figures the generate lane registers (the pair's memory). */
const GENERATED_FIRST = artifact({
  artifact_id: "viz-hist-1",
  filename: "solubility-histogram.png",
  created_at: "2026-11-25T09:00:00Z",
});
const GENERATED_SECOND = artifact({
  artifact_id: "viz-hist-2",
  filename: "logp-histogram.png",
  sha256: "b".repeat(64),
  created_at: "2026-11-26T09:00:00Z",
});
const PASTED = [1.5, 2.5, 3.5, 4.5, 5.5, 6.5];
const statAnswer = (artifactRow: ArtifactView): StatResponse => ({
  kind: "histogram",
  n_points: PASTED.length,
  stats: { mean: 3.5 },
  artifact: artifactRow,
  data: {
    values: PASTED,
    x: null,
    y: null,
    matrix: null,
    row_labels: null,
    col_labels: null,
  },
});

beforeEach(() => {
  vi.clearAllMocks();
  vizMocks.catalog.mockReset().mockResolvedValue(CATALOG);
  // the mount pull serves the unowned registry; the per-workflow pulls
  // answer by their filter below
  artifactsMocks.list.mockReset().mockImplementation(
    async (filters?: { workflow?: string }) => {
      if (filters?.workflow === "ml") {
        return ML_ROWS;
      }
      if (filters?.workflow === "docking") {
        return DOCK_ROWS;
      }
      if (filters?.workflow === "md") {
        return [];
      }
      return UNOWNED_ROWS;
    },
  );
  artifactsMocks.view.mockReset();
  artifactsMocks.delete.mockReset();
  artifactsMocks.download.mockReset();
  artifactsMocks.workflowSummary.mockReset().mockResolvedValue(SUMMARY);
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [] });
  datasetsMocks.view.mockReset();
  datasetsMocks.column.mockReset();
  vizMocks.stat.mockReset();
  vizMocks.interactive.mockReset();
  vizMocks.exportTable.mockReset();
  vizMocks.report.mockReset();
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Select a producing workflow in the rollup the way a user does. */
async function selectWorkflow(workflow: string): Promise<void> {
  await userEvent.click(
    screen.getByRole("button", {
      name: fmtN(en.vizCompare.selectWorkflowAriaTemplate, [
        en.vizCompare.selectWord,
        workflow,
      ]),
    }),
  );
}

/** Generate two stat figures the way a user does — the pair card's
 *  own memory fills only through the real generate lane. */
async function generateTwoFigures(): Promise<void> {
  let statRuns = 0;
  vizMocks.stat.mockImplementation(async () => {
    statRuns += 1;
    return statRuns === 1 ? statAnswer(GENERATED_FIRST) : statAnswer(GENERATED_SECOND);
  });
  await renderAtStage("Select Dataset/Analysis Result");
  // the paste lane mounts with SAMPLE_VALUES pre-populated — clear it
  // before typing the pair's own values (the honest user's flow)
  await userEvent.clear(
    screen.getByPlaceholderText(/one value per line/),
  );
  await userEvent.type(
    screen.getByPlaceholderText(/one value per line/),
    PASTED.map((value) => String(value)).join("\n"),
  );
  await gotoStage("Generate");
  await userEvent.click(screen.getByRole("button", { name: "Generate" }));
  await waitFor(() => {
    expect(vizMocks.stat).toHaveBeenCalledTimes(1);
  });
  await userEvent.click(screen.getByRole("button", { name: "Generate" }));
  await waitFor(() => {
    expect(vizMocks.stat).toHaveBeenCalledTimes(2);
  });
  await gotoStage("Compare");
}

describe("the Visualization page-body's Compare stage lane under the live locale (phase 6 r560)", () => {
  it("renders the Filter & compare card's chrome from the dictionary with the machine kind chips", async () => {
    await renderAtStage("Compare");
    // the mount pull rides the unowned lane — the request pin
    await waitFor(() => {
      expect(artifactsMocks.list).toHaveBeenCalledWith({ unowned: true });
    });

    // the card's title and description ride the dictionary (the
    // English values are the pre-flight literals)
    expect(screen.getByText(en.vizCompare.filterCompareTitle)).toBeInTheDocument();
    expect(
      screen.getByText(en.vizCompare.filterCompareDescription),
    ).toBeInTheDocument();
    // the chips ride the templates over the machine kinds and counts
    expect(
      screen.getByRole("button", {
        name: fmt(en.vizCompare.allKindsChipTemplate, "3"),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: fmtN(en.vizCompare.kindChipTemplate, ["figure", "2"]),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: fmtN(en.vizCompare.kindChipTemplate, ["table", "1"]),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.vizCompare.refreshButton }),
    ).toBeInTheDocument();
    // the pair empty state is honest — nothing was generated yet
    expect(screen.getByText(en.vizCompare.needTwoEmptyState)).toBeInTheDocument();
    // no pair cards render (the pair memory is empty)
    expect(screen.queryByText(en.vizCompare.latestLabel)).not.toBeInTheDocument();
  });

  it("renders the Cross-workflow rollup chrome and re-fires the registry pulls on the refresh drive", async () => {
    await renderAtStage("Compare");

    // the rollup card rides the dictionary
    expect(
      await screen.findByText(en.vizCompare.crossWorkflowTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.vizCompare.crossWorkflowDescription),
    ).toBeInTheDocument();
    expect(screen.getByText(en.vizCompare.rollupCaption)).toBeInTheDocument();
    // the six table headers ride the dictionary
    for (const header of [
      en.vizCompare.headerWorkflow,
      en.vizCompare.headerArtifacts,
      en.vizCompare.headerKinds,
      en.vizCompare.headerBytes,
      en.vizCompare.headerNewest,
      en.vizCompare.headerCompare,
    ]) {
      expect(
        screen.getByRole("columnheader", { name: header }),
      ).toBeInTheDocument();
    }
    // the unowned row rides the template over the machine ownership token
    expect(
      screen.getByText(fmt(en.vizCompare.unownedRowTemplate, "unowned")),
    ).toBeInTheDocument();
    // the select toggles ride the aria template over the machine ids
    for (const workflow of ["ml", "docking", "md"]) {
      expect(
        screen.getByRole("button", {
          name: fmtN(en.vizCompare.selectWorkflowAriaTemplate, [
            en.vizCompare.selectWord,
            workflow,
          ]),
        }),
      ).toBeInTheDocument();
    }
    // the machine VALUES stay verbatim: the workflow ids, the kinds
    // ×n cells, the KiB, the timestamps, and the unowned row's honest
    // zero/dash
    expect(screen.getByText("figure ×1")).toBeInTheDocument();
    expect(screen.getByText("figure ×1, table ×1")).toBeInTheDocument();
    expect(screen.getByText("table ×1")).toBeInTheDocument();
    expect(screen.getByText("2.0 KiB")).toBeInTheDocument();
    expect(screen.getByText("0.0 KiB")).toBeInTheDocument();
    expect(screen.getByText("2026-11-25 09:00:00")).toBeInTheDocument();
    // the build-a-set empty state rides the dictionary (nothing is
    // selected yet)
    expect(screen.getByText(en.vizCompare.buildSetEmptyState)).toBeInTheDocument();

    // a click drive in-stage: the refresh re-fires BOTH registry pulls
    await userEvent.click(
      screen.getByRole("button", { name: en.vizCompare.refreshButton }),
    );
    await waitFor(() => {
      expect(artifactsMocks.workflowSummary).toHaveBeenCalledTimes(2);
    });
    await waitFor(() => {
      expect(artifactsMocks.list).toHaveBeenCalledWith({ unowned: true });
    });

    // a second click drive: the md workflow's pull is empty — the
    // owns-nothing picker note rides the dictionary and the picker
    // never arms (nothing to pick from)
    await userEvent.click(
      screen.getByRole("button", {
        name: fmtN(en.vizCompare.selectWorkflowAriaTemplate, [
          en.vizCompare.selectWord,
          "md",
        ]),
      }),
    );
    expect(
      await screen.findByText(en.vizCompare.workflowOwnsNothingNote),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText(
        fmt(en.vizCompare.artifactToCompareAriaTemplate, "md"),
      ),
    ).toBeNull();
  });

  it("drives the pair card open: two generated artifacts render the latest/previous template, the record fields and the downloads", async () => {
    await generateTwoFigures();

    // the pair headers ride the two-slot template over the role labels
    // and the machine kind
    expect(
      screen.getByText(
        fmtN(en.vizCompare.pairRoleKindTemplate, [
          en.vizCompare.latestLabel,
          "figure",
        ]),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        fmtN(en.vizCompare.pairRoleKindTemplate, [
          en.vizCompare.previousLabel,
          "figure",
        ]),
      ),
    ).toBeInTheDocument();
    // the record-field row labels ride the dictionary (both cards)
    for (const label of [
      en.vizCompare.filenameLabel,
      en.vizCompare.sizeLabel,
      en.vizCompare.shaRowLabel,
      en.vizCompare.createdLabel,
    ]) {
      expect(screen.getAllByText(label)).toHaveLength(2);
    }
    // the machine VALUES stay verbatim: the filenames, the KiB, the
    // digest prefixes, the timestamps
    expect(screen.getByText("solubility-histogram.png")).toBeInTheDocument();
    expect(screen.getByText("logp-histogram.png")).toBeInTheDocument();
    // the two pair cards + the rollup's own ml-row total (the machine
    // summary line renders the same 2.0 KiB value — three cells honest)
    expect(screen.getAllByText("2.0 KiB")).toHaveLength(3);
    expect(screen.getByText("aaaaaaaaaaaaaaaa…")).toBeInTheDocument();
    expect(screen.getByText("bbbbbbbbbbbbbbbb…")).toBeInTheDocument();
    // the timestamps ride both the pair cards and the rollup rows —
    // multiple occurrences are the honest shape
    expect(screen.getAllByText("2026-11-25 09:00:00").length).toBeGreaterThan(0);
    expect(screen.getAllByText("2026-11-26 09:00:00").length).toBeGreaterThan(0);
    // the digest-verified download button rides the dictionary (both)
    expect(
      screen.getAllByRole("button", {
        name: en.vizCompare.downloadVerifiedButton,
      }),
    ).toHaveLength(2);
    // the honest empty state is gone (the pair is full)
    expect(
      screen.queryByText(en.vizCompare.needTwoEmptyState),
    ).not.toBeInTheDocument();
  });

  it("drives the cross-workflow comparison: the request pin, the picker templates, the gate note, the heading and the machine verdict", async () => {
    await renderAtStage("Compare");

    // the pull rides the bounded workflow filter — the request pin
    await selectWorkflow("ml");
    await waitFor(() => {
      expect(artifactsMocks.list).toHaveBeenCalledWith({
        workflow: "ml",
        limit: 20,
      });
    });
    // the picker appears: the label span and the aria template ride
    // the dictionary; the empty option and the filename/kind option
    // template carry the machine values
    const mlPicker = await screen.findByLabelText(
      fmt(en.vizCompare.artifactToCompareAriaTemplate, "ml"),
    );
    expect(screen.getByText(en.vizCompare.artifactToCompareLabel)).toBeInTheDocument();
    expect(
      within(mlPicker).getByText(en.vizCompare.pickOneOption),
    ).toBeInTheDocument();
    expect(
      within(mlPicker).getByText(
        fmtN(en.vizCompare.artifactOptionTemplate, ["roc-curve.png", "figure"]),
      ),
    ).toBeInTheDocument();
    await userEvent.selectOptions(mlPicker, "art-ml-1");
    // the comparison-set heading and the two-slot gate note ride the
    // dictionary over the machine counts
    expect(
      screen.getByText(en.vizCompare.comparisonSetHeading),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fmtN(en.vizCompare.gateNoteTemplate, ["1", "1"])),
    ).toBeInTheDocument();
    // the build-a-set empty state yielded to the live set
    expect(
      screen.queryByText(en.vizCompare.buildSetEmptyState),
    ).not.toBeInTheDocument();

    // the selected row's button label swaps through the dictionary
    await selectWorkflow("docking");
    const dockPicker = await screen.findByLabelText(
      fmt(en.vizCompare.artifactToCompareAriaTemplate, "docking"),
    );
    await userEvent.selectOptions(dockPicker, "art-dock-1");
    expect(
      screen.getByText(fmtN(en.vizCompare.gateNoteTemplate, ["2", "2"])),
    ).toBeInTheDocument();
    const mlToggle = screen.getByRole("button", {
      name: fmtN(en.vizCompare.selectWorkflowAriaTemplate, [
        en.vizCompare.deselectWord,
        "ml",
      ]),
    });
    expect(mlToggle).toHaveTextContent(en.vizCompare.selectedButton);

    // the comparison itself: the heading rides the two-slot template
    // over the machine counts
    await userEvent.click(
      screen.getByRole("button", {
        name: en.vizCompare.compareAcrossWorkflowsButton,
      }),
    );
    expect(
      await screen.findByText(
        fmtN(en.vizCompare.comparisonHeadingTemplate, ["2", "2"]),
      ),
    ).toBeInTheDocument();
    // the record cards: the caption template over the machine
    // filename, the nine field row labels, and the machine values
    expect(
      screen.getByText(
        fmt(en.vizCompare.comparisonRecordCaptionTemplate, "roc-curve.png"),
      ),
    ).toBeInTheDocument();
    for (const label of [
      en.vizCompare.sourceIdLabel,
      en.vizCompare.runIdLabel,
      en.vizCompare.kindLabel,
      en.vizCompare.filenameLabel,
      en.vizCompare.sizeLabel,
      en.vizCompare.shaRowLabel,
      en.vizCompare.familyLabel,
      en.vizCompare.unitsLabel,
      en.vizCompare.createdLabel,
    ]) {
      expect(screen.getAllByText(label)).toHaveLength(2);
    }
    // the honestly not-stated fallback rides the dictionary (the
    // docking figure's units)
    expect(screen.getByText(en.vizCompare.notStatedLabel)).toBeInTheDocument();
    // the machine VALUES stay verbatim: the ids, the run/job
    // references, the kinds, the families, the units, the filenames
    expect(screen.getByText("art-ml-1")).toBeInTheDocument();
    expect(screen.getByText("art-dock-1")).toBeInTheDocument();
    expect(screen.getByText("run-ml-1")).toBeInTheDocument();
    expect(screen.getByText("job-dock-9")).toBeInTheDocument();
    expect(screen.getAllByText("figure")).toHaveLength(2);
    expect(screen.getByText("roc")).toBeInTheDocument();
    expect(screen.getByText("poses-vs-control")).toBeInTheDocument();
    expect(screen.getByText("TPR vs FPR")).toBeInTheDocument();
    expect(screen.getByText("roc-curve.png")).toBeInTheDocument();
    expect(screen.getByText("poses-vs-control.png")).toBeInTheDocument();
    // the verdict stays the handler-composed machine prose
    expect(
      screen.getByText(/same artifact kind \(figure\) — format-compatible/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/different figure families \(roc, poses-vs-control\)/),
    ).toBeInTheDocument();
    // the digest-verified downloads ride the dictionary (both records)
    expect(
      screen.getAllByRole("button", {
        name: en.vizCompare.downloadVerifiedButton,
      }),
    ).toHaveLength(2);
  });

  it("refuses the one-workflow set with the handler-composed machine refusal", async () => {
    await renderAtStage("Compare");
    await selectWorkflow("ml");
    await userEvent.selectOptions(
      await screen.findByLabelText(
        fmt(en.vizCompare.artifactToCompareAriaTemplate, "ml"),
      ),
      "art-ml-1",
    );
    await userEvent.click(
      screen.getByRole("button", {
        name: en.vizCompare.compareAcrossWorkflowsButton,
      }),
    );
    // the refusal rides the alert and stays the machine prose verbatim
    expect(
      await screen.findByText(
        /Comparison refused — the generic Visualization surface compares only ACROSS workflows/,
      ),
    ).toBeInTheDocument();
    // no comparison cards render for a refused set
    expect(
      screen.queryByText(
        fmtN(en.vizCompare.comparisonHeadingTemplate, ["1", "1"]),
      ),
    ).toBeNull();
    expect(screen.queryByText("run-ml-1")).toBeNull();
  });

  it("rides the busy label from the dictionary while the workflow pull runs (the request pin)", async () => {
    artifactsMocks.list.mockImplementation(async (filters?: { workflow?: string }) => {
      if (filters?.workflow === "ml") {
        return new Promise(() => undefined);
      }
      return UNOWNED_ROWS;
    });
    await renderAtStage("Compare");
    await selectWorkflow("ml");
    // the busy label rides the dictionary while the pull is in flight
    expect(
      await screen.findByText(en.vizCompare.loadingWorkflowArtifactsLabel),
    ).toBeInTheDocument();
    // the comparison-set heading and the gate note render under the
    // busy picker (0 picked across 1 workflow)
    expect(
      screen.getByText(en.vizCompare.comparisonSetHeading),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fmtN(en.vizCompare.gateNoteTemplate, ["0", "1"])),
    ).toBeInTheDocument();
    // the pull rides the SAME bounded workflow filter — the request pin
    await waitFor(() => {
      expect(artifactsMocks.list).toHaveBeenCalledWith({
        workflow: "ml",
        limit: 20,
      });
    });
  });

  it("renders the honest empty states when the registry and the rollup hold nothing", async () => {
    artifactsMocks.list.mockReset().mockResolvedValue([]);
    artifactsMocks.workflowSummary.mockReset().mockResolvedValue([]);
    await renderAtStage("Compare");
    // the rollup's empty state rides the dictionary
    expect(
      await screen.findByText(en.vizCompare.noWorkflowArtifactsEmptyState),
    ).toBeInTheDocument();
    // the kind chips collapse to the honest all (0)
    expect(
      screen.getByRole("button", {
        name: fmt(en.vizCompare.allKindsChipTemplate, "0"),
      }),
    ).toBeInTheDocument();
    // the pair's empty state rides the dictionary
    expect(screen.getByText(en.vizCompare.needTwoEmptyState)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.vizCompare.refreshButton }),
    ).toBeInTheDocument();
    expect(artifactsMocks.workflowSummary).toHaveBeenCalled();
  });

  it("switches to Persian at runtime: the pair card, the rollup and the comparison chrome follow, the machine values stay", async () => {
    await generateTwoFigures();
    // the cross-workflow comparison on top of the generated pair
    await selectWorkflow("ml");
    await userEvent.selectOptions(
      await screen.findByLabelText(
        fmt(en.vizCompare.artifactToCompareAriaTemplate, "ml"),
      ),
      "art-ml-1",
    );
    await selectWorkflow("docking");
    await userEvent.selectOptions(
      await screen.findByLabelText(
        fmt(en.vizCompare.artifactToCompareAriaTemplate, "docking"),
      ),
      "art-dock-1",
    );
    await userEvent.click(
      screen.getByRole("button", {
        name: en.vizCompare.compareAcrossWorkflowsButton,
      }),
    );
    expect(
      await screen.findByText(
        fmtN(en.vizCompare.comparisonHeadingTemplate, ["2", "2"]),
      ),
    ).toBeInTheDocument();

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the Filter & compare card follows
    expect(screen.getByText(fa.vizCompare.filterCompareTitle)).toBeInTheDocument();
    // the pair card follows: the header template over the Persian role
    // labels and the machine kind, the field labels (the pair cards AND
    // the comparison records), the downloads
    expect(
      screen.getByText(
        fmtN(fa.vizCompare.pairRoleKindTemplate, [
          fa.vizCompare.latestLabel,
          "figure",
        ]),
      ),
    ).toBeInTheDocument();
    expect(screen.getAllByText(fa.vizCompare.filenameLabel)).toHaveLength(4);
    expect(
      screen.getAllByRole("button", {
        name: fa.vizCompare.downloadVerifiedButton,
      }),
    ).toHaveLength(4);
    // the rollup follows: the headers, the unowned row template over
    // the machine ownership token
    expect(screen.getByText(fa.vizCompare.crossWorkflowTitle)).toBeInTheDocument();
    for (const header of [
      fa.vizCompare.headerWorkflow,
      fa.vizCompare.headerKinds,
      fa.vizCompare.headerNewest,
    ]) {
      expect(
        screen.getByRole("columnheader", { name: header }),
      ).toBeInTheDocument();
    }
    expect(
      screen.getByText(fmt(fa.vizCompare.unownedRowTemplate, "unowned")),
    ).toBeInTheDocument();
    // the comparison follows: the two-slot heading and the record
    // caption over the machine counts and filenames
    expect(
      screen.getByText(
        fmtN(fa.vizCompare.comparisonHeadingTemplate, ["2", "2"]),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        fmt(fa.vizCompare.comparisonRecordCaptionTemplate, "roc-curve.png"),
      ),
    ).toBeInTheDocument();
    // the gate note and the comparison-set heading follow
    expect(
      screen.getByText(fmtN(fa.vizCompare.gateNoteTemplate, ["2", "2"])),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.vizCompare.comparisonSetHeading),
    ).toBeInTheDocument();

    // every VALUE stays machine: the workflow ids (the rollup rows and
    // the picker headers), the artifact ids, the run/job references, the
    // kinds, the families, the units, the filenames, and the digest
    // prefixes survive the switch
    expect(screen.getAllByText("ml").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText("docking").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("art-ml-1")).toBeInTheDocument();
    expect(screen.getByText("art-dock-1")).toBeInTheDocument();
    expect(screen.getByText("run-ml-1")).toBeInTheDocument();
    expect(screen.getByText("job-dock-9")).toBeInTheDocument();
    expect(screen.getAllByText("figure").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("roc")).toBeInTheDocument();
    expect(screen.getByText("TPR vs FPR")).toBeInTheDocument();
    expect(screen.getByText("roc-curve.png")).toBeInTheDocument();
    expect(screen.getByText("bbbbbbbbbbbbbbbb…")).toBeInTheDocument();
    // the handler-composed machine prose survives the switch
    expect(
      screen.getByText(/same artifact kind \(figure\) — format-compatible/),
    ).toBeInTheDocument();

    // the English chrome is gone
    expect(
      screen.queryByText(en.vizCompare.crossWorkflowTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: en.vizCompare.compareAcrossWorkflowsButton,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(en.vizCompare.comparisonSetHeading),
    ).not.toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the whole lane in Persian from the start: the aria templates, the busy label, the request pin", async () => {
    artifactsMocks.list.mockImplementation(async (filters?: { workflow?: string }) => {
      if (filters?.workflow === "ml") {
        return new Promise(() => undefined);
      }
      return UNOWNED_ROWS;
    });
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the stage-nav drive rides the shell's own Persian stage label
    await renderAtStage(fa.stageVocabulary.visualization.compare.label);

    // the Persian chrome renders from the start
    expect(screen.getByText(fa.vizCompare.filterCompareTitle)).toBeInTheDocument();
    expect(screen.getByText(fa.vizCompare.crossWorkflowTitle)).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: fmt(fa.vizCompare.allKindsChipTemplate, "3"),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: fmtN(fa.vizCompare.kindChipTemplate, ["figure", "2"]),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fmt(fa.vizCompare.unownedRowTemplate, "unowned")),
    ).toBeInTheDocument();

    // the select drive under the Persian aria template — the machine
    // workflow id rides the slot
    await userEvent.click(
      screen.getByRole("button", {
        name: fmtN(fa.vizCompare.selectWorkflowAriaTemplate, [
          fa.vizCompare.selectWord,
          "ml",
        ]),
      }),
    );
    // the busy label rides the Persian dictionary while the pull runs
    expect(
      await screen.findByText(fa.vizCompare.loadingWorkflowArtifactsLabel),
    ).toBeInTheDocument();
    // the request pin is the same bounded workflow filter
    await waitFor(() => {
      expect(artifactsMocks.list).toHaveBeenCalledWith({
        workflow: "ml",
        limit: 20,
      });
    });
    // the machine VALUES stay machine: the workflow ids, the kinds ×n
    // cells, the KiB
    expect(screen.getByText("figure ×1")).toBeInTheDocument();
    expect(screen.getByText("figure ×1, table ×1")).toBeInTheDocument();
    expect(screen.getByText("2.0 KiB")).toBeInTheDocument();
    // the English chrome never rendered in this drive
    expect(
      screen.queryByText(en.vizCompare.filterCompareTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: en.vizCompare.refreshButton }),
    ).not.toBeInTheDocument();
  });
});

describe("the r560 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales with the frozen anchors and the Latin machine tokens", () => {
    expect(Object.keys(fa.vizCompare).sort()).toEqual(
      Object.keys(en.vizCompare).sort(),
    );
    expect(Object.keys(en.vizCompare)).toHaveLength(50);

    // the frozen English anchors (the LIVE en values, exact string
    // equality — the pre-flight literals verbatim, the JSX entities
    // normalized to the rendered characters)
    expect(en.vizCompare.filterCompareTitle).toBe("Filter & compare");
    expect(en.vizCompare.crossWorkflowTitle).toBe("Cross-workflow comparison");
    expect(en.vizCompare.selectWorkflowAriaTemplate).toBe(
      "{0} the {1} workflow for comparison",
    );
    expect(en.vizCompare.gateNoteTemplate).toBe(
      "the gate: {0} artifact(s) picked across {1} workflow(s) — the comparison requires artifacts from at least TWO distinct workflow IDs",
    );
    expect(en.vizCompare.comparisonHeadingTemplate).toBe(
      "The comparison — {0} artifacts across {1} workflows",
    );
    expect(en.vizCompare.comparisonRecordCaptionTemplate).toBe(
      "The {0} comparison record",
    );
    expect(en.vizCompare.unownedRowTemplate).toBe("{0} (this page)");
    expect(en.vizCompare.pickOneOption).toBe("— pick one —");
    expect(en.vizCompare.downloadVerifiedButton).toBe(
      "Download (digest-verified)",
    );
    expect(en.vizCompare.compareAcrossWorkflowsButton).toBe(
      "Compare across workflows",
    );
    expect(en.vizCompare.loadingWorkflowArtifactsLabel).toBe(
      "loading this workflow's artifacts…",
    );
    expect(en.vizCompare.needTwoEmptyState).toBe(
      "generate artifacts first — the compare pane needs two",
    );
    expect(en.vizCompare.notStatedLabel).toBe("not stated");
    expect(en.vizCompare.crossWorkflowDescription).toBe(
      'Workflow-owned artifacts live under their producing workflows\' result cards (the ML, deep-learning, docking and MD pages); this rollup compares them across families. Unowned artifacts (this page\'s own outputs) roll up under "unowned" and are never classified as cross-workflow. The comparison requires artifacts from at least TWO distinct workflow IDs — select workflows in the table, pick one artifact each, and compare.',
    );

    // the Latin machine tokens stay Latin inside the LIVE Persian
    // prose (the ownership token, the hash vocabulary, the workflow
    // ids, the digest lane)
    for (const [value, token] of [
      [fa.vizCompare.filterCompareDescription, "unowned"],
      [fa.vizCompare.filterCompareDescription, "sha256"],
      [fa.vizCompare.crossWorkflowDescription, "unowned"],
      [fa.vizCompare.crossWorkflowDescription, "ML"],
      [fa.vizCompare.crossWorkflowDescription, "deep-learning"],
      [fa.vizCompare.crossWorkflowDescription, "docking"],
      [fa.vizCompare.crossWorkflowDescription, "MD"],
      [fa.vizCompare.noWorkflowArtifactsEmptyState, "dock"],
      [fa.vizCompare.noWorkflowArtifactsEmptyState, "trajectory"],
      [fa.vizCompare.downloadVerifiedButton, "digest"],
      [fa.vizCompare.shaRowLabel, "sha256"],
    ] as const) {
      expect(value).toContain(token);
    }

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const key of Object.keys(fa.vizCompare)) {
      expect(
        fa.vizCompare[key as keyof typeof fa.vizCompare],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian anchor pinned literally (the busy label)
    expect(fa.vizCompare.loadingWorkflowArtifactsLabel).toBe(
      "در حالِ بارگیریِ مصنوع‌هایِ این گردش‌کار…",
    );
  });
});
