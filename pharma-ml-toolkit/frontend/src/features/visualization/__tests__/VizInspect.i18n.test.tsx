import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./vizStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ArtifactView } from "@/services/artifacts/client";
import { en, fa, fmt, fmtN } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r561 — the thirty-rounds firing continuing, the
 * firing's final lane) — the Visualization page-body's Inspect stage
 * lane rides the live locale through the ``vizInspect`` branch: the
 * verdict card's title and description, the stat verdict's two-slot
 * summary template, the VIZ-4 echo's one-slot aria template, the
 * interactive branch's three-slot summary template with the sha256
 * digest template, the express row-cap note and the exported-figure
 * aria, the table branch's one-slot summary template, the report
 * branch's title/figures summary template with the stages template,
 * and the honest empty state — while every VALUE stays machine: the
 * figure/trace vocabulary (the stat kind, the trace_types, the
 * traces/express source), the stats dict's own keys and numbers (the
 * column names from the backend), the sha256 fingerprint and the byte
 * count, the 5000-row cap number, the report's own title, stages and
 * figure count, the request keys, and the backend's own route paths —
 * so only the chrome localizes.
 *
 * PROVENANCE (the honest split of r561): the dictionary branch
 * (``vizInspect``) and the page ride were staged by this same
 * concurrent authoring session (batch C, wave 3, the final lane); this
 * twin is the lane's verification layer. The English values are
 * byte-identical to the stage's pre-flight literals (the JSX
 * `&apos;` entities and the multi-line prose normalized to the
 * rendered characters — the frozen anchors below); the Persian is a
 * real translation under the flight-1 rules (the machine tokens stay
 * Latin inside the Persian prose). Services are mocked at the network
 * boundary only (the PlotlyFigure preview is stubbed at the component
 * boundary the way the interactive-lane suite stubs it); the page,
 * its state machines, the stage-gated render, and the DOM are the
 * real ones. The neighbor stages' own chrome (the family chips on
 * Choose Visualization, the Generate button, the mode pair on
 * Variables) rides its sibling lanes and stays byte-stable English
 * here — the drives click them by their existing labels.
 */

vi.mock("@/components/demo/DemoDataSection", () => ({
  DemoDataSection: () => <section aria-label="demo data stub" />,
}));

// the plotly preview is stubbed at the component boundary (the
// interactive-lane suite's own pattern) — the VIZ-4/VIZ-5 echoes
// render through it with their composed aria labels
vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: { readonly ariaLabel: string }) => (
    <div data-testid="plotly-stub" aria-label={props.ariaLabel} />
  ),
}));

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

const vizMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  stat: vi.fn(),
  interactive: vi.fn(),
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
      interactive: vizMocks.interactive,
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
      kinds: ["box", "histogram", "ecdf", "regression", "clustermap", "pairgrid"],
      formats: ["PNG", "SVG"],
      backend: "pharmaml.viz.statplots",
    },
    {
      family: "interactive",
      kinds: ["traces (scatter|bar|heatmap)", "express (scatter|line|bar|histogram)"],
      formats: ["html"],
      backend: "pharmaml.viz.interactive",
    },
    {
      family: "table",
      kinds: ["csv", "tsv", "xlsx", "md", "json", "html"],
      formats: ["csv", "tsv", "xlsx", "md", "json", "html"],
      backend: "pharmaml.viz.tables",
    },
    {
      family: "report",
      kinds: ["metrics", "tables", "stat"],
      formats: ["html"],
      backend: "pharmaml.viz.reports",
    },
  ],
  palette: [],
  export_formats: ["csv"],
  report_themes: ["auto"],
};

function artifact(overrides: Partial<ArtifactView> = {}): ArtifactView {
  return {
    artifact_id: "art-0400",
    kind: "figure",
    filename: "histogram.png",
    content_type: "image/png",
    size_bytes: 8192,
    sha256: "e".repeat(64),
    created_at: "2026-11-30T10:00:00Z",
    meta: { family: "stat", kind: "histogram" },
    provenance: {},
    download_url: "/api/v1/artifacts/art-0400/download",
    ...overrides,
  };
}

/** The stat lane's REAL stats dict — the backend's own verdict, with
 *  the VIZ-4 echo block the preview renders through. */
const STAT_RESULT = {
  kind: "histogram",
  n_points: 40,
  stats: { n: 40, mean: 12.5, std: 11.25, min: 2.4, max: 48.6 },
  artifact: artifact(),
  data: {
    values: [2.4, 5.2, 9.8, 16.6, 28.1, 48.6],
    x: null,
    y: null,
    matrix: null,
    row_labels: null,
    col_labels: null,
  },
};

/** The interactive lane's deterministic answer (the sha256
 *  fingerprint is the engine's own determinism pin). */
const INTERACTIVE_RESULT = {
  source: "traces",
  figure: {
    data: [
      {
        type: "scatter",
        name: "parabola",
        mode: "markers",
        x: [0, 1, 2, 3, 4],
        y: [0, 1, 4, 9, 16],
      },
      { type: "bar", name: "delta", x: ["a", "b", "c"], y: [3, 5, 2] },
    ],
    layout: {
      title: "Study 42",
      x_title: "dose",
      y_title: "response",
      x_log: false,
      y_log: false,
      template: "plotly",
    },
    json: '{"data": [], "layout": {}}',
  },
  n_traces: 2,
  trace_types: ["bar", "scatter"],
  html_sha256: "780eaf507ffadc3b" + "0".repeat(48),
  html_bytes: 4244,
  row_cap_applied: false,
  artifact: artifact({
    artifact_id: "art-0300",
    kind: "html",
    filename: "interactive-figure.html",
    content_type: "text/html; charset=utf-8",
    meta: { family: "interactive", source: "traces", n_traces: 2 },
  }),
};

const TABLE_RESULT = {
  artifact: artifact({
    artifact_id: "art-0200",
    kind: "table",
    filename: "visualization-table.csv",
    content_type: "text/csv",
  }),
  rows: 10,
};

const REPORT_BODY = {
  title: "PharmaML results",
  stages: ["metrics", "tables", "stat"],
  figures: 3,
  artifact: artifact({
    artifact_id: "art-0100",
    kind: "report",
    filename: "report.html",
    content_type: "text/html; charset=utf-8",
  }),
};

beforeEach(() => {
  vi.clearAllMocks();
  vizMocks.catalog.mockReset().mockResolvedValue(CATALOG);
  artifactsMocks.list.mockReset().mockResolvedValue([]);
  artifactsMocks.view.mockReset();
  artifactsMocks.delete.mockReset();
  artifactsMocks.download.mockReset();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [] });
  datasetsMocks.view.mockReset();
  datasetsMocks.column.mockReset();
  vizMocks.stat.mockReset().mockResolvedValue(STAT_RESULT);
  vizMocks.interactive.mockReset().mockResolvedValue(INTERACTIVE_RESULT);
  vizMocks.exportTable.mockReset().mockResolvedValue(TABLE_RESULT);
  vizMocks.report.mockReset().mockResolvedValue({
    mode: "sync",
    ...REPORT_BODY,
  });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** The stat generate: the default stat/histogram family over the
 *  values sample, then the walk onto the Inspect stage (the exact
 *  reading order a user follows). */
async function runStatAndInspect(): Promise<void> {
  await gotoStage("Generate");
  await userEvent.click(screen.getByRole("button", { name: "Generate" }));
  await waitFor(() => {
    expect(vizMocks.stat).toHaveBeenCalledTimes(1);
  });
  await gotoStage("Inspect");
}

describe("the Visualization page-body's Inspect stage lane under the live locale (phase 6 r561)", () => {
  it("renders the verdict card's chrome from the dictionary with the machine stats dict", async () => {
    await renderAtStage("Inspect");
    await waitFor(() => {
      expect(vizMocks.catalog).toHaveBeenCalled();
    });
    // before any generation the honest empty state rides the
    // dictionary (the card itself is stage-gated, not result-gated)
    expect(
      screen.getByText(en.vizInspect.emptyState),
    ).toBeInTheDocument();

    await runStatAndInspect();

    // the verdict card's title and description ride the dictionary
    // (the English values are the pre-flight literals)
    expect(
      await screen.findByText(en.vizInspect.resultTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.vizInspect.resultDescription),
    ).toBeInTheDocument();
    // the stat verdict's summary rides the two-slot template over
    // the machine kind and count
    expect(
      screen.getByText(
        fmtN(en.vizInspect.statSummaryTemplate, ["histogram", "40"]),
      ),
    ).toBeInTheDocument();

    // every VALUE stays machine: the stats dict's own keys and
    // numbers (type-aware, formatted), the artifact's own filename
    for (const cell of ["n", "mean", "std", "min", "max"]) {
      expect(screen.getByText(cell)).toBeInTheDocument();
    }
    expect(screen.getByText("40")).toBeInTheDocument();
    expect(screen.getByText("12.5000")).toBeInTheDocument();
    expect(screen.getByText("11.2500")).toBeInTheDocument();
    expect(screen.getByText("2.4000")).toBeInTheDocument();
    expect(screen.getByText("48.6000")).toBeInTheDocument();

    // the VIZ-4 echo rides the one-slot aria template over the
    // machine kind (the preview itself is the stubbed component)
    expect(
      screen.getByLabelText(fmt(en.vizInspect.statEchoAriaTemplate, "histogram")),
    ).toBeInTheDocument();

    // the request pin: the stat generate rides the route's own
    // payload shape (the default histogram over the values sample)
    const payload = vizMocks.stat.mock.calls[0]?.[0];
    expect(payload.kind).toBe("histogram");
    expect(payload.withArtifact).toBe(true);
    expect(payload.values).toHaveLength(40);
    // the empty state is gone once a result exists
    expect(
      screen.queryByText(en.vizInspect.emptyState),
    ).not.toBeInTheDocument();
  });

  it("renders the interactive branch through the dictionary with the machine fingerprint and the row-cap note", async () => {
    // the express row-cap note composes when the engine capped the
    // frame — the machine 5000 rides inside the dictionary's note
    vizMocks.interactive.mockResolvedValueOnce({
      ...INTERACTIVE_RESULT,
      row_cap_applied: true,
    });
    await renderAtStage("Choose Visualization");
    await userEvent.click(
      screen.getByRole("button", {
        name: /Interactive figure \(traces \/ express/,
      }),
    );
    await gotoStage("Generate");
    await userEvent.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => {
      expect(vizMocks.interactive).toHaveBeenCalledTimes(1);
    });
    await gotoStage("Inspect");

    // the three-slot summary template over the machine count, trace
    // vocabulary and source
    expect(
      await screen.findByText(
        fmtN(en.vizInspect.interactiveSummaryTemplate, [
          "2",
          "bar, scatter",
          "traces",
        ]),
      ),
    ).toBeInTheDocument();
    // the digest line rides the two-slot template with the row-cap
    // note appended — the sha256 fingerprint, the byte count and
    // the 5000-row cap are the machine's own verdict
    expect(
      screen.getByText(/780eaf507ffadc3b… · 4244 B/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/the express lane capped the frame at 5000 rows/),
    ).toBeInTheDocument();
    // the exported figure's aria rides the dictionary
    expect(
      screen.getByLabelText(en.vizInspect.interactiveExportAria),
    ).toBeInTheDocument();
    // the machine artifact row
    expect(screen.getByText("interactive-figure.html")).toBeInTheDocument();

    // the request pin: the traces lane rides the parsed sample (the
    // route's own payload shape)
    const payload = vizMocks.interactive.mock.calls[0]?.[0];
    expect(payload.traces).toHaveLength(2);
    expect(payload.datasetId).toBeNull();
    expect(payload.expressKind).toBeNull();
  });

  it("renders the table and report branches through the dictionary", async () => {
    await renderAtStage("Choose Visualization");
    await userEvent.click(
      screen.getByRole("button", { name: "Table export" }),
    );
    await gotoStage("Generate");
    await userEvent.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => {
      expect(vizMocks.exportTable).toHaveBeenCalledTimes(1);
    });
    await gotoStage("Inspect");
    // the table branch's one-slot summary over the machine row count
    expect(
      screen.getByText(fmtN(en.vizInspect.tableSummaryTemplate, ["10"])),
    ).toBeInTheDocument();
    expect(screen.getByText("visualization-table.csv")).toBeInTheDocument();
    expect(vizMocks.exportTable.mock.calls[0]?.[0]?.format).toBe("csv");

    // the report branch: the sync mode flip rides the Variables
    // stage's mode pair (the r559 lane's own dictionary label)
    await gotoStage("Choose Visualization");
    await userEvent.click(
      screen.getByRole("button", { name: /HTML report \(managed job\)/ }),
    );
    await gotoStage("Variables");
    await userEvent.click(
      screen.getByRole("button", { name: en.vizVariables.reportModeSyncLabel }),
    );
    await gotoStage("Generate");
    await userEvent.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => {
      expect(vizMocks.report).toHaveBeenCalledTimes(1);
    });
    await gotoStage("Inspect");
    // the report summary rides the two-slot template over the
    // machine title and figure count; the stages line rides the
    // one-slot template over the backend's own stage names
    expect(
      screen.getByText(
        fmtN(en.vizInspect.reportSummaryTemplate, ["PharmaML results", "3"]),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        fmtN(en.vizInspect.reportStagesTemplate, ["metrics · tables · stat"]),
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("report.html")).toBeInTheDocument();
    expect(vizMocks.report.mock.calls[0]?.[0]?.mode).toBe("sync");
  });

  it("drives the verified download from the result row: the digest status composes from the machine answer", async () => {
    // the interactive result's own artifact row carries the download
    // lane (the stat verdict renders no row — only the stats dict +
    // the VIZ-4 echo do)
    await renderAtStage("Choose Visualization");
    await userEvent.click(
      screen.getByRole("button", {
        name: /Interactive figure \(traces \/ express/,
      }),
    );
    await gotoStage("Generate");
    await userEvent.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => {
      expect(vizMocks.interactive).toHaveBeenCalledTimes(1);
    });
    await gotoStage("Inspect");
    expect(
      await screen.findByText("interactive-figure.html"),
    ).toBeInTheDocument();

    // the download rides the artifact registry lane (the §15
    // token-header raw lane), the digest verified locally
    artifactsMocks.download.mockResolvedValueOnce({
      blob: new Blob(["figure"], { type: "text/html" }),
      filename: "interactive-figure.html",
      sha256: "a".repeat(64),
      actual_sha256: "a".repeat(64),
      digest_verified: true,
    });
    URL.createObjectURL = vi.fn(() => "blob:inspect");
    URL.revokeObjectURL = vi.fn();
    await userEvent.click(
      screen.getByRole("button", { name: "Download" }),
    );
    // the request pin: the row's own artifact id
    await waitFor(() => {
      expect(artifactsMocks.download).toHaveBeenCalledWith("art-0300");
    });
    expect(
      await screen.findByText(/digest verified: aaaaaaaaaaaaaaaa…/),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine values stay", async () => {
    await renderAtStage("Inspect");
    await runStatAndInspect();

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the verdict card's chrome follows the live locale
    expect(screen.getByText(fa.vizInspect.resultTitle)).toBeInTheDocument();
    expect(
      screen.getByText(fa.vizInspect.resultDescription),
    ).toBeInTheDocument();
    // the composed summary rides the Persian two-slot template over
    // the machine kind and count
    expect(
      screen.getByText(
        fmtN(fa.vizInspect.statSummaryTemplate, ["histogram", "40"]),
      ),
    ).toBeInTheDocument();

    // every VALUE stays machine: the stats dict's own keys and
    // numbers and the VIZ-4 echo's aria template over the machine
    // kind survive the switch
    expect(screen.getByText("mean")).toBeInTheDocument();
    expect(screen.getByText("12.5000")).toBeInTheDocument();
    expect(
      screen.getByLabelText(fmt(fa.vizInspect.statEchoAriaTemplate, "histogram")),
    ).toBeInTheDocument();

    // the English chrome is gone
    expect(
      screen.queryByText(en.vizInspect.resultTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(en.vizInspect.emptyState),
    ).not.toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the whole lane in Persian from the start: the empty state and the generated verdict", async () => {
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the stage-nav drive rides the shell's own Persian stage label
    await renderAtStage(fa.stageVocabulary.visualization.inspect.label);
    // the honest empty state rides the Persian before any generation
    expect(
      await screen.findByText(fa.vizInspect.emptyState),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.vizInspect.resultTitle),
    ).toBeInTheDocument();

    // the generate drive under the Persian chrome (the Generate
    // button is the neighbor stage's own byte-stable English chrome)
    await gotoStage(fa.stageVocabulary.visualization.generate.label);
    await userEvent.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => {
      expect(vizMocks.stat).toHaveBeenCalledTimes(1);
    });
    await gotoStage(fa.stageVocabulary.visualization.inspect.label);

    // the Persian verdict: the composed summary template over the
    // machine kind and count, with the stats dict machine verbatim
    expect(
      await screen.findByText(
        fmtN(fa.vizInspect.statSummaryTemplate, ["histogram", "40"]),
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("mean")).toBeInTheDocument();
    expect(screen.getByText("12.5000")).toBeInTheDocument();
    // the English chrome never rendered in this drive
    expect(
      screen.queryByText(en.vizInspect.resultTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(en.vizInspect.emptyState),
    ).not.toBeInTheDocument();
  });
});

describe("the r561 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales with the frozen anchors and the Latin machine tokens", () => {
    expect(Object.keys(fa.vizInspect).sort()).toEqual(
      Object.keys(en.vizInspect).sort(),
    );
    expect(Object.keys(en.vizInspect)).toHaveLength(12);

    // the frozen English anchors (the LIVE en values, exact string
    // equality — the pre-flight literals verbatim, the JSX entities
    // and multi-line prose normalized to the rendered characters)
    expect(en.vizInspect.resultTitle).toBe("The result");
    expect(en.vizInspect.resultDescription).toBe(
      "Every number below is the backend's own verdict — the statplots stats dict (type-aware, bounded), the report's own stages and figure count. Nothing is client-side imputed.",
    );
    expect(en.vizInspect.statSummaryTemplate).toBe("{0} stats — {1} points");
    expect(en.vizInspect.statEchoAriaTemplate).toBe(
      "the {0} figure's own arrays, inline",
    );
    expect(en.vizInspect.interactiveSummaryTemplate).toBe(
      "interactive figure — {0} trace(s) · {1} · {2} lane",
    );
    expect(en.vizInspect.interactiveDigestTemplate).toBe(
      "sha256 {0}… · {1} B — byte-identical across identical requests (the engine's determinism pin)",
    );
    expect(en.vizInspect.rowCapNote).toBe(
      " · the express lane capped the frame at 5000 rows",
    );
    expect(en.vizInspect.interactiveExportAria).toBe(
      "the exported interactive figure's own traces, inline",
    );
    expect(en.vizInspect.tableSummaryTemplate).toBe("table — {0} rows");
    expect(en.vizInspect.reportSummaryTemplate).toBe(
      "report “{0}” · {1} figures",
    );
    expect(en.vizInspect.reportStagesTemplate).toBe("stages: {0}");
    expect(en.vizInspect.emptyState).toBe(
      "generate a figure first (stage four)",
    );

    // the Latin machine tokens stay Latin inside the LIVE Persian
    // prose (the backend module name, the hash vocabulary, the byte
    // unit, the express source, the cap number, the trace noun)
    expect(fa.vizInspect.resultDescription).toContain("statplots");
    expect(fa.vizInspect.interactiveDigestTemplate).toContain("sha256");
    expect(fa.vizInspect.interactiveDigestTemplate).toContain("B");
    expect(fa.vizInspect.rowCapNote).toContain("express");
    expect(fa.vizInspect.rowCapNote).toContain("5000");
    expect(fa.vizInspect.interactiveSummaryTemplate).toContain("trace(s)");
    expect(fa.vizInspect.interactiveExportAria).toContain("trace");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const key of Object.keys(fa.vizInspect)) {
      expect(
        fa.vizInspect[key as keyof typeof fa.vizInspect],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian anchor pinned literally (the empty state)
    expect(fa.vizInspect.emptyState).toBe(
      "پیش از هر چیز یک شکل تولید کنید (مرحلهٔ چهار)",
    );
  });
});
