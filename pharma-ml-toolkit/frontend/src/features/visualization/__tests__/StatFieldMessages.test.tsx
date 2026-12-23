import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderAtStage, gotoStage } from "./vizStageNav";
import { ApiError } from "@/services/api/client";

/**
 * part33 Phase 3.2 — the field-specific validation message lane.
 *
 * The generic "API 422" banner is not enough for the six StatPlots
 * kinds: this suite pins the §3.2 contract — every lane's own refusal
 * (the page's paste-lane parsers, the pre-flight asserts, and the
 * backend's own route/engine 422s arriving through vizApi.stat) lands
 * as an actionable message anchored at the exact selector it indicts
 * (the textarea's own aria-describedby), the raw structured detail
 * rides an expandable diagnostics disclosure on the Generate stage,
 * and the non-lane errors keep the honest generic banner.
 *
 * Services are mocked at the network boundary only; the component,
 * its state machine, and the DOM are the real ones.
 */

const artifactsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  view: vi.fn(),
  delete: vi.fn(),
  download: vi.fn(),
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

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: { readonly ariaLabel: string }) => (
    <div data-testid="plotly-stub" aria-label={props.ariaLabel} />
  ),
}));

const CATALOG = {
  families: [
    {
      family: "stat",
      kinds: [
        "box",
        "histogram",
        "ecdf",
        "regression",
        "clustermap",
        "pairgrid",
      ],
      formats: ["PNG", "SVG"],
      backend: "pharmaml.viz.statplots",
    },
  ],
  palette: [],
  export_formats: ["csv"],
  report_themes: ["auto"],
};

const VALUES_SAMPLE = ["1.5", "2.5", "3.5", "4.5"].join("\n");
const MATRIX_SAMPLE = [
  "312.4 2.10 68.1",
  "289.7 1.55 74.9",
  "341.2 3.02 51.3",
  "266.3 0.87 92.6",
  "377.8 2.64 63.0",
].join("\n");

async function setup() {
  const user = userEvent.setup();
  await renderAtStage("Variables");
  await screen.findByRole("button", { name: "histogram" });
  return user;
}

/** Open the select-source stage's paste lanes. */
async function openPasteLanes(user: ReturnType<typeof userEvent.setup>) {
  await gotoStage("Select Dataset/Analysis Result");
  const values = screen.getByPlaceholderText(/one value per line/);
  await user.clear(values);
  return values;
}

/** The lane alert anchored at one paste-lane textarea, by placeholder. */
function laneAlertId(textarea: HTMLElement): string {
  expect(textarea).toHaveAttribute("aria-describedby");
  const describedBy = textarea.getAttribute("aria-describedby") ?? "";
  const id = describedBy.split(/\s+/).find((token) =>
    token.startsWith("stat-lane-"),
  );
  expect(id).toBeDefined();
  return id as string;
}

describe("part33 Phase 3.2 — the field-specific validation messages", () => {
  beforeEach(() => {
    artifactsMocks.list.mockReset();
    artifactsMocks.view.mockReset();
    artifactsMocks.delete.mockReset();
    artifactsMocks.download.mockReset();
    vizMocks.catalog.mockReset();
    vizMocks.stat.mockReset();
    artifactsMocks.list.mockResolvedValue([]);
    vizMocks.catalog.mockResolvedValue(CATALOG);
    vizMocks.stat.mockResolvedValue({
      kind: "histogram",
      n_points: 4,
      stats: { n: 4, n_bins: 3 },
      artifact: null,
      data: { values: [1.5, 2.5, 3.5, 4.5] },
    });
  });

  it("a paste-lane parse refusal anchors at its own textarea, no request leaves", async () => {
    const user = await setup();
    const values = await openPasteLanes(user);
    await user.type(values, "1.5\n2.5\nthree");
    await gotoStage("Generate");
    await user.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
    expect(vizMocks.stat).not.toHaveBeenCalled();
    // the message names the exact lane and entry — never a bare "API 422"
    expect(screen.getByRole("alert").textContent).toContain(
      "the values lane",
    );
    expect(screen.getByRole("alert").textContent).toContain(
      "is not a finite number",
    );
    // the raw diagnostics disclosure carries the pre-flight shape
    expect(screen.getByText(/Validation diagnostics/)).toBeInTheDocument();
    // the alert is anchored at the values textarea itself
    await gotoStage("Select Dataset/Analysis Result");
    const anchored = screen.getByPlaceholderText(/one value per line/);
    const id = laneAlertId(anchored);
    const alert = document.getElementById(id);
    expect(alert).not.toBeNull();
    expect(alert?.getAttribute("role")).toBe("alert");
    expect(alert?.textContent).toContain("the values lane");
  });

  it("the backend's own 422 anchors at the indicted lane with the raw detail preserved", async () => {
    const user = await setup();
    await user.click(screen.getByRole("button", { name: "pairgrid" }));
    await gotoStage("Select Dataset/Analysis Result");
    await user.type(
      screen.getByPlaceholderText(/matrix — one row per line/),
      MATRIX_SAMPLE,
    );
    vizMocks.stat.mockRejectedValueOnce(
      new ApiError(
        422,
        "pairgrid: constant column(s) — Pearson r is undefined; drop or jitter the constant columns",
      ),
    );
    await gotoStage("Generate");
    await user.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
    expect(screen.getByRole("alert").textContent).toContain(
      "constant column(s)",
    );
    // the expandable diagnostics preserve the HTTP status + raw detail
    const disclosure = screen.getByText(/Validation diagnostics/);
    expect(disclosure).toBeInTheDocument();
    const details = disclosure.closest("details");
    expect(details).not.toBeNull();
    await user.click(disclosure);
    expect(screen.getByText(/422/)).toBeInTheDocument();
    expect(screen.getByText(/matrix/)).toBeInTheDocument();
    // the alert rides the matrix lane's own textarea
    await gotoStage("Select Dataset/Analysis Result");
    const matrixTextarea = screen.getByPlaceholderText(/matrix — one row/);
    const id = laneAlertId(matrixTextarea);
    const alert = document.getElementById(id);
    expect(alert?.textContent).toContain("constant column(s)");
  });

  it("the engine's constant-column precondition is mirrored pre-flight — no request leaves", async () => {
    const user = await setup();
    await user.click(screen.getByRole("button", { name: "pairgrid" }));
    await gotoStage("Select Dataset/Analysis Result");
    // the third column is constant — Pearson r is undefined over it
    await user.type(
      screen.getByPlaceholderText(/matrix — one row per line/),
      ["312.4 2.10 7.0", "289.7 1.55 7.0", "341.2 3.02 7.0", "266.3 0.87 7.0", "377.8 2.64 7.0"].join("\n"),
    );
    await gotoStage("Generate");
    await user.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
    expect(screen.getByRole("alert").textContent).toContain(
      "pairgrid constant column(s) at index 2",
    );
    expect(screen.getByRole("alert").textContent).toContain(
      "drop or jitter the constant columns",
    );
    expect(vizMocks.stat).not.toHaveBeenCalled();
    // the pre-flight shape rides the diagnostics
    expect(screen.getByText(/pre-flight \(no request sent\)/)).toBeInTheDocument();
  });

  it("the object-wrapped 422 detail unwraps verbatim and anchors at the pair lane", async () => {
    const user = await setup();
    await user.click(screen.getByRole("button", { name: "regression" }));
    await gotoStage("Select Dataset/Analysis Result");
    await user.type(
      screen.getByPlaceholderText(/regression x — one per line/),
      "1\n2\n3\n4\n5",
    );
    await user.type(
      screen.getByPlaceholderText(/regression y — one per line/),
      "1\n2\n3\n4\n5",
    );
    vizMocks.stat.mockRejectedValueOnce(
      new ApiError(422, { detail: "x has 5 points; y has 4" }),
    );
    await gotoStage("Generate");
    await user.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
    expect(screen.getByRole("alert").textContent).toContain(
      "x has 5 points; y has 4",
    );
    await gotoStage("Select Dataset/Analysis Result");
    const xTextarea = screen.getByPlaceholderText(/regression x — one/);
    const id = laneAlertId(xTextarea);
    const alert = document.getElementById(id);
    expect(alert?.textContent).toContain("x has 5 points");
  });

  it("the regression pre-flight blames the lane that is actually missing", async () => {
    const user = await setup();
    await user.click(screen.getByRole("button", { name: "regression" }));
    await gotoStage("Select Dataset/Analysis Result");
    await user.type(
      screen.getByPlaceholderText(/regression x — one per line/),
      "1\n2\n3\n4",
    );
    await gotoStage("Generate");
    await user.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
    });
    expect(screen.getByRole("alert").textContent).toContain(
      "regression needs both x",
    );
    expect(vizMocks.stat).not.toHaveBeenCalled();
    // the blame rides the y lane — the one the user left empty
    await gotoStage("Select Dataset/Analysis Result");
    const yTextarea = screen.getByPlaceholderText(/regression y — one/);
    const id = laneAlertId(yTextarea);
    expect(document.getElementById(id)?.textContent).toContain(
      "regression needs both x",
    );
  });

  it("the non-lane errors keep the honest generic banner, no guessed field", async () => {
    const user = await setup();
    const values = await openPasteLanes(user);
    await user.type(values, VALUES_SAMPLE);
    vizMocks.stat.mockRejectedValueOnce(
      new ApiError(500, { detail: "internal engine failure" }),
    );
    await gotoStage("Generate");
    await user.click(screen.getByRole("button", { name: "Generate" }));
    // the honest generic banner carries the message (the ErrorBanner
    // itself is a role="alert" — the no-guessed-field clause rides the
    // textareas' own aria-describedby anchors below)
    await waitFor(() => {
      expect(screen.getAllByText(/internal engine failure/).length).toBeGreaterThan(0);
    });
    // and no textarea carries a describedBy anchor
    await gotoStage("Select Dataset/Analysis Result");
    const valuesTextarea = screen.getByPlaceholderText(/one value per line/);
    expect(valuesTextarea.getAttribute("aria-describedby")).toBeNull();
  });

  it("a clean run leaves no field errors and no diagnostics", async () => {
    const user = await setup();
    const values = await openPasteLanes(user);
    await user.type(values, VALUES_SAMPLE);
    await gotoStage("Generate");
    await user.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => {
      expect(vizMocks.stat).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByText(/Validation diagnostics/)).toBeNull();
  });
});
